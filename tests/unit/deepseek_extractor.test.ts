import '../setup';
import { DeepSeekExtractor } from '../../src/extractors/deepseek';
import { Message } from '../../src/core/message';
import * as fix from '../fixtures/dom.fixtures';

describe('DeepSeekExtractor', () => {
  let ex: DeepSeekExtractor;
  beforeEach(() => { ex = new DeepSeekExtractor(); (global as any).setPageURL('https://chat.deepseek.com/c/test'); });

  describe('分享页面检测', () => {
    test('/share/', () => { (global as any).setPageURL('https://chat.deepseek.com/share/abc'); expect(ex.isSharePage()).toBe(true); });
    test('/a/chat/s/', () => { (global as any).setPageURL('https://chat.deepseek.com/a/chat/s/123'); expect(ex.isSharePage()).toBe(true); });
    test('普通聊天页', () => { (global as any).setPageURL('https://chat.deepseek.com/c/abc'); expect(ex.isSharePage()).toBe(false); });
  });

  describe('L1 标题提取', () => {
    test('有效标题', () => {
      Object.defineProperty(document, 'title', { value: 'HTTPS证书验证详解 - DeepSeek', writable: true, configurable: true });
      expect((ex as any).extractTitle([])).toBe('HTTPS证书验证详解');
    });
    test('通用标题 DeepSeek', () => {
      Object.defineProperty(document, 'title', { value: 'DeepSeek', writable: true, configurable: true });
      expect((ex as any).extractTitle([])).toBeNull();
    });
    test('探索未至之境', () => {
      Object.defineProperty(document, 'title', { value: 'DeepSeek - 探索未至之境', writable: true, configurable: true });
      expect((ex as any).extractTitle([])).toBeNull();
    });
  });

  describe('容器定位', () => {
    test('找到对话容器', () => {
      document.body.innerHTML = (fix as any).createDeepSeekFixture();
      expect((ex as any).findContainer()).not.toBeNull();
    });
  });

  describe('内容启发式角色识别', () => {
    test('代码块+长文→助手', () => {
      const e = document.createElement('div');
      const pad = '详细解释如下，这是很长的内容来达到启发式阈值要求。'.repeat(20); // ~500 chars
      e.innerHTML = `<p>${pad}</p><pre><code>def qsort(arr):\n  if len(arr)<=1:return arr\n  p=arr[len(arr)//2]\n  return qsort([x for x in arr if x<p])+[p]+qsort([x for x in arr if x>p])</code></pre>`;
      expect((ex as any).detectRoleByContent(e)).toBe('assistant');
    });
    test('以请开头的短问句→用户', () => {
      const e = document.createElement('div'); e.textContent = '请用 Python 写一个快速排序？';
      expect((ex as any).detectRoleByContent(e)).toBe('user');
    });
    test('以问号结尾→用户', () => {
      const e = document.createElement('div'); e.textContent = '这个算法的时间复杂度是多少？';
      expect((ex as any).detectRoleByContent(e)).toBe('user');
    });
    test('含表格+长文→助手', () => {
      const e = document.createElement('div');
      const pad = '以下是详细对比表格，通过多维度分析各方案的差异和优劣。'.repeat(10);
      e.innerHTML = `<p>${pad}</p><table><tr><td>data</td></tr></table>`;
      expect((ex as any).detectRoleByContent(e)).toBe('assistant');
    });
    test('含列表+长文→助手', () => {
      const e = document.createElement('div');
      const pad = '以下列出详细的实施步骤和注意事项供参考，每个要点都需要仔细阅读和理解。'.repeat(15);
      e.innerHTML = `<p>${pad}</p><ol><li>第一步：准备工作</li><li>第二步：执行核心操作</li><li>第三步：验证结果</li></ol>`;
      expect((ex as any).detectRoleByContent(e)).toBe('assistant');
    });
    test('500+字→助手', () => {
      const e = document.createElement('div'); e.textContent = 'A'.repeat(600);
      expect((ex as any).detectRoleByContent(e)).toBe('assistant');
    });
  });

  describe('SVG className 安全处理', () => {
    test('SVG 不导致报错', () => {
      const e = document.createElement('div'); e.innerHTML = '<svg class="icon"><path/></svg><span>ok</span>';
      expect(() => (ex as any).detectRole(e)).not.toThrow();
    });
  });

  describe('代码块清理', () => {
    test('清除 python复制下载', () => {
      const e = document.createElement('div'); e.innerHTML = '<pre><code>python复制下载\nprint("hi")\n</code></pre>';
      (ex as any).cleanCodeBlockUIText(e);
      expect(e.textContent).not.toContain('复制下载'); expect(e.textContent).toContain('print("hi")');
    });
    test('清除按钮', () => {
      const e = document.createElement('div'); e.innerHTML = '<pre><button class="copy-btn">复制</button><code>code</code></pre>';
      (ex as any).cleanCodeBlockUIText(e);
      expect(e.querySelector('button')).toBeNull();
    });
  });

  describe('完整提取', () => {
    test('extract() 模板方法成功', async () => {
      document.body.innerHTML = (fix as any).createDeepSeekFixture();
      const r = await ex.extract();
      expect(r.success).toBe(true); expect(r.conversation!.source).toBe('deepseek');
      expect(r.conversation!.messageCount).toBeGreaterThanOrEqual(2);
    });
    test('消息角色正确', async () => {
      document.body.innerHTML = (fix as any).createDeepSeekFixture();
      const msgs = await (ex as any).extractMessages((ex as any).findContainer()!);
      expect(msgs.filter((m: Message) => m.isUser).length).toBeGreaterThan(0);
      expect(msgs.filter((m: Message) => m.isAssistant).length).toBeGreaterThan(0);
    });
    test('跳过短内容', async () => {
      document.body.innerHTML = (fix as any).createDeepSeekFixture();
      const c = (ex as any).findContainer()!;
      const short = document.createElement('div'); short.className = 'ds-message'; short.textContent = 'OK';
      c.appendChild(short);
      const msgs = await (ex as any).extractMessages(c);
      expect(msgs.filter((m: Message) => m.content === 'OK').length).toBe(0);
    });
    test('preExtract 展开思维区域', async () => {
      document.body.innerHTML = '<div class="thinking-section"><button class="expand-thinking">展开</button><p>推理过程</p></div>';
      await (ex as any).preExtract();
      const t = document.querySelector('[class*="thinking"]') as HTMLElement;
      expect(t.style.maxHeight).toBe('none');
    });
    test('text复制下载 被清理', () => {
      const e = document.createElement('div'); e.innerHTML = '<pre><code>text复制下载\nconst x=1;</code></pre>';
      (ex as any).cleanCodeBlockUIText(e);
      expect(e.textContent).not.toContain('text复制下载');
    });
    test('500+字→助手', () => { const e = document.createElement('div'); e.textContent = 'A'.repeat(600); expect((ex as any).detectRoleByContent(e)).toBe('assistant'); });
    test('无特征内容返回 null', () => { const e = document.createElement('div'); e.textContent = 'ok'; expect((ex as any).detectRoleByContent(e)).toBeNull(); });
    test('好的开头→助手', () => { const e = document.createElement('div'); e.textContent = '好的，让我来详细解释这个问题。首先我们需要理解基本概念，然后逐步深入分析。以下是详细的分析过程。根据相关资料，总结来说需要注意以下几点。'.repeat(10); expect((ex as any).detectRoleByContent(e)).toBe('assistant'); });
    test('帮我开头→用户', () => { const e = document.createElement('div'); e.textContent = '帮我写一个排序算法？'; expect((ex as any).detectRoleByContent(e)).toBe('user'); });
    test('如何开头→用户', () => { const e = document.createElement('div'); e.textContent = '如何优化这个SQL查询？'; expect((ex as any).detectRoleByContent(e)).toBe('user'); });
    test('短问句无复杂格式→用户', () => { const e = document.createElement('div'); e.textContent = '能解释一下吗？'; expect((ex as any).detectRoleByContent(e)).toBe('user'); });
  });

  describe('接口兜底', () => {
    afterEach(() => { delete (global as any).fetch; });

    test('接口条数 > DOM 条数时切到接口结果，标题也来自接口', async () => {
      document.body.innerHTML = (fix as any).createDeepSeekFixture();
      (global as any).setPageURL('https://chat.deepseek.com/a/chat/s/sess-1');
      (global as any).fetch = jest.fn(async () => ({
        ok: true,
        json: async () => ({
          code: 0,
          data: {
            biz_code: 0,
            biz_data: {
              chat_session: { title: '接口标题' },
              chat_messages: [
                { role: 'user', fragments: [{ type: 'REQUEST', content: 'q1' }] },
                { role: 'assistant', fragments: [{ type: 'RESPONSE', content: 'a1' }] },
                { role: 'user', fragments: [{ type: 'REQUEST', content: 'q2' }] },
                { role: 'assistant', fragments: [{ type: 'RESPONSE', content: 'a2' }] },
                { role: 'user', fragments: [{ type: 'REQUEST', content: 'q3' }] },
                { role: 'assistant', fragments: [{ type: 'RESPONSE', content: 'a3' }] }
              ]
            }
          }
        })
      }));

      const r = await ex.extract();
      expect(r.success).toBe(true);
      expect(r.conversation!.messageCount).toBe(6);
      expect(r.conversation!.title).toBe('接口标题');
    });

    test('DOM 正常且接口不可用时仍用 DOM', async () => {
      document.body.innerHTML = (fix as any).createDeepSeekFixture();
      (global as any).setPageURL('https://chat.deepseek.com/c/whatever');
      delete (global as any).fetch;
      const r = await ex.extract();
      expect(r.success).toBe(true);
      expect(r.conversation!.messageCount).toBeGreaterThanOrEqual(2);
    });
  });
});
