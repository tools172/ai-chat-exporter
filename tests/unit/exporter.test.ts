import '../setup';
import { MarkdownExporter } from '../../src/core/exporter';
import { Message } from '../../src/core/message';
import { ConversationBuilder } from '../../src/core/conversation';

function mc(msgs: Message[], title = 'Test') {
  return new ConversationBuilder().setTitle(title).setSource('deepseek').addMessages(msgs).build() as any;
}

describe('MarkdownExporter', () => {
  let ex: MarkdownExporter;
  beforeEach(() => { ex = new MarkdownExporter(); });

  test('导出基础对话', () => {
    const md = ex.export(mc([new Message({ role: 'user', content: 'Q' }), new Message({ role: 'assistant', content: 'A' })]));
    expect(md).toContain('# Test'); expect(md).toContain('🧑 用户'); expect(md).toContain('🤖 助手'); expect(md).toContain('来源');
  });
  test('非 Conversation 抛错', () => {
    expect(() => ex.export(null as any)).toThrow(); expect(() => ex.export({} as any)).toThrow();
  });
  test('来源信息默认包含', () => {
    const md = ex.export(mc([new Message({ role: 'user', content: 'Q' })]));
    expect(md).toContain('**来源**'); expect(md).toContain('**URL**');
  });
  test('关闭来源信息', () => {
    ex.setOptions({ includeSourceInfo: false });
    expect(ex.export(mc([new Message({ role: 'user', content: 'Q' })]))).not.toContain('**来源**');
  });
  test('导出页脚', () => {
    expect(ex.export(mc([new Message({ role: 'user', content: 'Q' })]))).toContain('由 AI Chat Exporter');
  });
  // HTML 转换测试
  test('加粗 <strong>/<b>', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<p><strong>B</strong> <b>B2</b></p>' })]));
    expect(md).toContain('**B**'); expect(md).toContain('**B2**');
  });
  test('斜体 <em>/<i>', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<p><em>I</em> <i>I2</i></p>' })]));
    expect(md).toContain('*I*'); expect(md).toContain('*I2*');
  });
  test('代码块 <pre><code> → 围栏', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<pre><code class="language-py">print("hi")</code></pre>' })]));
    expect(md).toContain('```py'); expect(md).toContain('print("hi")'); expect(md).toContain('```');
  });
  test('行内代码 <code>', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<p>Use <code>map()</code></p>' })]));
    expect(md).toContain('`map()`');
  });
  test('无序列表', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<ul><li>A</li><li>B</li></ul>' })]));
    expect(md).toContain('- A'); expect(md).toContain('- B');
  });
  test('有序列表', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<ol><li>1st</li><li>2nd</li></ol>' })]));
    expect(md).toContain('1. 1st'); expect(md).toContain('2. 2nd');
  });
  test('表格', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<table><tr><th>K</th></tr><tr><td>V</td></tr></table>' })]));
    expect(md).toContain('| K |'); expect(md).toContain('| V |'); expect(md).toContain('---');
  });
  test('链接', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<a href="https://x.com">link</a>' })]));
    expect(md).toContain('[link](https://x.com)');
  });
  test('图片', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<img src="p.jpg" alt="photo">' })]));
    expect(md).toContain('![photo](p.jpg)');
  });
  test('引用', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<blockquote>Q</blockquote>' })]));
    expect(md).toContain('> Q');
  });
  test('标题 h1~h3', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<h1>H1</h1><h2>H2</h2><h3>H3</h3>' })]));
    expect(md).toContain('# H1'); expect(md).toContain('## H2'); expect(md).toContain('### H3');
  });
  test('分隔线 <hr>', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<p>a</p><hr><p>b</p>' })]));
    expect(md).toContain('---');
  });
  test('嵌套格式', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<p><strong>B <em>I</em></strong></p>' })]));
    expect(md).toContain('**B *I***');
  });
  test('代码块内特殊字符保留', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<pre><code>function *gen() { yield 1; }\nconst x = a && b;</code></pre>' })]));
    expect(md).toContain('*gen'); expect(md).toContain('yield');
  });
  test('空 HTML 不报错', () => {
    expect(() => ex.export(mc([new Message({ role: 'assistant', content: '' })]))).not.toThrow();
  });
  test('纯文本转义', () => {
    const md = ex.export(mc([new Message({ role: 'user', content: '*bold* `code` #h' })]));
    expect(md).toContain('\\*bold\\*');
  });
  test('角色标签', () => {
    const md = ex.export(mc([new Message({ role: 'user', content: 'U' }), new Message({ role: 'assistant', content: 'A' }), new Message({ role: 'system', content: 'S' })]));
    expect(md).toContain('🧑 用户'); expect(md).toContain('🤖 助手'); expect(md).toContain('📢 系统');
  });
  test('自定义角色标签', () => {
    ex.setOptions({ roleLabels: { user: 'Human', assistant: 'AI', system: 'Sys' } });
    const md = ex.export(mc([new Message({ role: 'user', content: 'U' })]));
    expect(md).toContain('Human');
  });
  test('时间戳显示', () => {
    const ts = new Date('2026-06-06T12:00:00');
    const md = ex.export(mc([new Message({ role: 'user', content: 'Q', timestamp: ts })]));
    expect(md).toContain('2026');
  });
  test('关闭时间戳', () => {
    ex.setOptions({ includeTimestamp: false });
    const ts = new Date();
    const md = ex.export(mc([new Message({ role: 'user', content: 'Q', timestamp: ts })]));
    const lines = md.split('\n');
    expect(lines.some((l, i) => /^\*\d{4}\//.test(l) && i > 0 && lines[i - 1].startsWith('### '))).toBe(false);
  });
  test('附件在 Markdown 中显示', () => {
    const { Attachment } = require('../../src/core/message');
    const m = new Message({ role: 'user', content: 'Look', attachments: [new Attachment({ type: 'image', url: 'x.jpg', alt: 'X' })] });
    expect(ex.export(mc([m]))).toContain('![X](x.jpg)');
  });
  test('Conversation 空消息不报错', () => {
    expect(() => ex.export(new ConversationBuilder().setSource('deepseek').build() as any)).not.toThrow();
  });
  test('Conversation 所有角色消息正常', () => {
    const msgs = [new Message({ role: 'system', content: 'Sys' }), new Message({ role: 'user', content: 'U' }), new Message({ role: 'assistant', content: 'A' })];
    const md = ex.export(mc(msgs));
    expect(md).toContain('📢'); expect(md).toContain('🧑'); expect(md).toContain('🤖');
  });
  test('纯文本不转义已干净内容', () => {
    const md = ex.export(mc([new Message({ role: 'user', content: 'simple text' })]));
    expect(md).toContain('simple text');
  });
  test('超长对话不报错', () => {
    const msgs = Array.from({ length: 50 }, (_, i) => new Message({ role: i % 2 ? 'assistant' : 'user', content: `msg ${i}` }));
    expect(() => ex.export(mc(msgs))).not.toThrow();
  });
  test('多嵌套 HTML 正确转换', () => {
    const m = new Message({ role: 'assistant', content: '', htmlContent: '<div><p>Outer <em>inner <strong>deep</strong></em></p></div>' });
    expect(ex.export(mc([m]))).toContain('*inner **deep***');
  });
});
