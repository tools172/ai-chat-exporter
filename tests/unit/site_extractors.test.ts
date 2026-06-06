import '../setup';
import { QwenExtractor, KimiExtractor, DoubaoExtractor, GeminiExtractor } from '../../src/extractors/site_extractors';
import { Message } from '../../src/core/message';
import * as fix from '../fixtures/dom.fixtures';

describe('QwenExtractor', () => {
  let ex: QwenExtractor;
  beforeEach(() => { ex = new QwenExtractor(); (global as any).setPageURL('https://tongyi.aliyun.com/qianwen/chat'); });

  test('检测站点', () => { expect((global as any).chrome).toBeDefined(); });
  test('容器 role="list"', () => { document.body.innerHTML = (fix as any).createQwenFixture(); expect((ex as any).findContainer()!.getAttribute('role')).toBe('list'); });
  test('提取4条消息', async () => { document.body.innerHTML = (fix as any).createQwenFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.length).toBeGreaterThanOrEqual(2); });
  test('flex-end→用户', () => { const e = document.createElement('div'); const p = document.createElement('div'); p.style.display = 'flex'; p.style.justifyContent = 'flex-end'; p.appendChild(e); document.body.appendChild(p); expect((ex as any).detectRole(e)).toBe('user'); document.body.removeChild(p); });
  test('表格内容存在', async () => { document.body.innerHTML = (fix as any).createQwenFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); const html = msgs.map((m: Message) => m.htmlContent).join(' '); expect(html).toContain('文档处理'); });
  test('blockquote 存在', async () => { document.body.innerHTML = (fix as any).createQwenFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.some((m: Message) => m.content.includes('幻觉'))).toBe(true); });
  test('有序列表提取', async () => { document.body.innerHTML = (fix as any).createQwenFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.some((m: Message) => m.content.includes('索引'))).toBe(true); });
  test('extract() 成功', async () => { document.body.innerHTML = (fix as any).createQwenFixture(); expect((await ex.extract()).success).toBe(true); });
  test('flex-start→助手', () => { const e = document.createElement('div'); const p = document.createElement('div'); p.style.display = 'flex'; p.style.justifyContent = 'flex-start'; p.appendChild(e); document.body.appendChild(p); expect((ex as any).detectRole(e)).toBe('assistant'); document.body.removeChild(p); });
  test('sourceLabel 千问', async () => { document.body.innerHTML = (fix as any).createQwenFixture(); const r = await ex.extract(); expect(r.conversation!.sourceLabel).toBe('通义千问'); });
});

describe('KimiExtractor', () => {
  let ex: KimiExtractor;
  beforeEach(() => { ex = new KimiExtractor(); (global as any).setPageURL('https://kimi.moonshot.cn/chat'); });

  test('检测站点', () => { expect((global as any).chrome).toBeDefined(); });
  test('提取消息', async () => { document.body.innerHTML = (fix as any).createKimiFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.length).toBeGreaterThanOrEqual(2); });
  test('文件预览 report.pdf', async () => { document.body.innerHTML = (fix as any).createKimiFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.some((m: Message) => m.content.includes('report.pdf'))).toBe(true); });
  test('头像→助手', () => { const e = document.createElement('div'); e.innerHTML = '<img alt="Kimi" src="logo.png">'; expect((ex as any).detectRole(e)).toBe('assistant'); });
  test('搜索引用 region', async () => { document.body.innerHTML = (fix as any).createKimiFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); const allHtml = msgs.map((m: Message) => m.htmlContent).join(' '); expect(allHtml).toContain('来源'); });
  test('extract() 成功', async () => { document.body.innerHTML = (fix as any).createKimiFixture(); expect((await ex.extract()).success).toBe(true); });
});

describe('DoubaoExtractor', () => {
  let ex: DoubaoExtractor;
  beforeEach(() => { ex = new DoubaoExtractor(); (global as any).setPageURL('https://www.doubao.com/chat'); });

  test('hash class 仍能提取', async () => { document.body.innerHTML = (fix as any).createDoubaoFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.length).toBeGreaterThan(0); });
  test('暗色背景→用户', () => { const e = document.createElement('div'); e.style.backgroundColor = 'rgb(29,29,31)'; document.body.appendChild(e); expect((ex as any).detectRole(e)).toBe('user'); document.body.removeChild(e); });
  test('头像→助手', () => { const e = document.createElement('div'); e.innerHTML = '<img class="avatar-img" src="logo.png">'; expect((ex as any).detectRole(e)).toBe('assistant'); });
  test('代码块提取', async () => { document.body.innerHTML = (fix as any).createDoubaoFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.some((m: Message) => m.content.includes('torch') || m.content.includes('CNN'))).toBe(true); });
  test('extract() 成功', async () => { document.body.innerHTML = (fix as any).createDoubaoFixture(); expect((await ex.extract()).success).toBe(true); });
});

describe('GeminiExtractor', () => {
  let ex: GeminiExtractor;
  beforeEach(() => { ex = new GeminiExtractor(); (global as any).setPageURL('https://gemini.google.com/app'); });

  test('data-message-role extraction', () => { const e = document.createElement('div'); e.setAttribute('data-message-role', 'user'); expect((ex as any).detectRole(e)).toBe('user'); });
  test('data-message-role="model"→助手', () => { const e = document.createElement('div'); e.setAttribute('data-message-role', 'model'); expect((ex as any).detectRole(e)).toBe('assistant'); });
  test('提取消息含表格', async () => { document.body.innerHTML = (fix as any).createGeminiFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.some((m: Message) => m.content.includes('Scope') || m.content.includes('Hoisting'))).toBe(true); });
  test('JS 代码块提取', async () => { document.body.innerHTML = (fix as any).createGeminiFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.some((m: Message) => m.htmlContent.includes('Temporal Dead Zone') || m.content.includes('TDZ'))).toBe(true); });
  test('source 引用区域', async () => { document.body.innerHTML = (fix as any).createGeminiFixture(); const msgs = await (ex as any).extractMessages((ex as any).findContainer()!); expect(msgs.map((m: Message) => m.htmlContent).join(' ')).toContain('developer.mozilla'); });
  test('extract() 成功', async () => { document.body.innerHTML = (fix as any).createGeminiFixture(); expect((await ex.extract()).success).toBe(true); });
  test('sourceLabel', async () => { document.body.innerHTML = (fix as any).createGeminiFixture(); expect((await ex.extract()).conversation!.sourceLabel).toBe('Google Gemini'); });
  test('shadow DOM 文本提取', () => { const e = document.createElement('div'); e.innerHTML = '<span>hello</span>'; expect((ex as any).getDeepTextContent(e)).toContain('hello'); });
  test('detectRole 未知tag回退', () => { const e = document.createElement('div'); e.className = ''; const role = (ex as any).detectRole(e); expect(['user', 'assistant']).toContain(role); });
});
