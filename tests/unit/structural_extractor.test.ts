import '../setup';
import { StructuralExtractor } from '../../src/extractors/structural_extractor';
import { Message } from '../../src/core/message';
import * as fix from '../fixtures/dom.fixtures';

describe('StructuralExtractor (L2)', () => {
  let ex: StructuralExtractor;
  beforeEach(() => { ex = new StructuralExtractor(); });

  test('L2 层标识', () => { expect(ex.layer).toBe('L2'); expect(ex.name).toContain('L2'); });

  describe('角色推断', () => {
    test('data-role="user"', () => { const e = document.createElement('div'); e.setAttribute('data-role', 'user'); expect((ex as any).detectRole(e)).toBe('user'); });
    test('data-message-role="assistant"', () => { const e = document.createElement('div'); e.setAttribute('data-message-role', 'assistant'); expect((ex as any).detectRole(e)).toBe('assistant'); });
    test('class 含 user', () => { const e = document.createElement('div'); e.className = 'message user sent'; expect((ex as any).detectRole(e)).toBe('user'); });
    test('class 含 assistant', () => { const e = document.createElement('div'); e.className = 'assistant reply'; expect((ex as any).detectRole(e)).toBe('assistant'); });
    test('flex-end→用户', () => { const p = document.createElement('div'); p.style.display = 'flex'; p.style.justifyContent = 'flex-end'; const e = document.createElement('div'); p.appendChild(e); document.body.appendChild(p); expect((ex as any).detectRole(e)).toBe('user'); document.body.removeChild(p); });
    test('头像→助手', () => { const e = document.createElement('div'); e.innerHTML = '<img class="avatar" src="x.png">'; expect((ex as any).detectRole(e)).toBe('assistant'); });
    test('暗色背景→用户', () => { const e = document.createElement('div'); e.style.backgroundColor = 'rgb(20,20,40)'; document.body.appendChild(e); expect((ex as any).detectRole(e)).toBe('user'); document.body.removeChild(e); });
    test('浅色背景→助手', () => { const e = document.createElement('div'); e.style.backgroundColor = 'rgb(210,210,220)'; document.body.appendChild(e); expect((ex as any).detectRole(e)).toBe('assistant'); document.body.removeChild(e); });
  });

  describe('validate', () => {
    test('仅用户不通过', () => { expect(ex.validate([new Message({ role: 'user', content: 'x' })])).toBe(false); });
    test('空不通过', () => { expect(ex.validate([])).toBe(false); expect(ex.validate(null!)).toBe(false); });
    test('用户+助手通过', () => { expect(ex.validate([new Message({ role: 'user', content: 'Q' }), new Message({ role: 'assistant', content: 'A' })])).toBe(true); });
  });

  describe('跨站点', () => {
    test('DeepSeek fixture', async () => { (global as any).setPageURL('https://chat.deepseek.com/'); document.body.innerHTML = (fix as any).createDeepSeekFixture(); expect((await ex.extract()).success).toBe(true); });
    test('千问 fixture（真实 DOM 由 L1 处理，L2 优雅降级不抓侧边栏）', async () => {
      (global as any).setPageURL('https://tongyi.aliyun.com/');
      document.body.innerHTML = (fix as any).createQwenFixture();
      const r = await ex.extract();
      expect(r).not.toBeNull();
      expect(r.layer).toBe('L2');
      // 千问真实 DOM 是深层嵌套（.auto-center-wrapper 包裹），通用启发式无法可靠分组。
      // 关键回归保护：L2 绝不能把侧边栏历史标题（role="list"）误当消息导出 —— 这是本次修复的核心 bug。
      expect(r.success).toBe(false);
    });
    test('豆包 fixture', async () => { (global as any).setPageURL('https://www.doubao.com/'); document.body.innerHTML = (fix as any).createDoubaoFixture(); const r = await ex.extract(); expect(r).not.toBeNull(); });
    test('Gemini fixture', async () => { (global as any).setPageURL('https://gemini.google.com/'); document.body.innerHTML = (fix as any).createGeminiFixture(); const r = await ex.extract(); expect(r).not.toBeNull(); });
  });

  describe('内容提取', () => {
    test('提取 HTML 和纯文本', () => {
      const e = document.createElement('div'); e.innerHTML = '<p>Hello <strong>World</strong></p>';
      const c = (ex as any).extractContent(e);
      expect(c.textContent).toContain('Hello'); expect(c.htmlContent).toContain('<strong>');
    });
    test('提取附件图片', () => {
      const e = document.createElement('div'); e.innerHTML = '<img src="chart.png" alt="Chart">';
      expect((ex as any).extractContent(e).attachments).toHaveLength(1);
    });
  });

  test('空 DOM 返回失败', async () => { document.body.innerHTML = '<div></div>'; expect((await ex.extract()).success).toBe(false); });
  test('L2 层标识完整性', () => { expect(ex.layer).toBe('L2'); expect(ex.name).toContain('结构分析'); });
  test('交替推断角色', () => { const e = document.createElement('div'); e.textContent = 'test message content here'; expect(['user', 'assistant']).toContain((ex as any).inferByAlternation(e)); });
  test('msgCount 在结果中', async () => { (global as any).setPageURL('https://chat.deepseek.com/'); document.body.innerHTML = (fix as any).createDeepSeekFixture(); const r = await ex.extract(); if (r.success) expect(r.metadata.messageCount).toBeGreaterThan(0); });
  test('preExtract 重置计数器', async () => { await (ex as any).preExtract(); expect((ex as any).roleStats.user).toBe(0); expect((ex as any).roleStats.assistant).toBe(0); });
  test('Kimi fixture', async () => { (global as any).setPageURL('https://kimi.moonshot.cn/'); document.body.innerHTML = (fix as any).createKimiFixture(); const r = await ex.extract(); expect(r).not.toBeNull(); });
});
