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
    // 不应双反引号（``map()`` 是 bug）
    expect(md).not.toContain('``map()``');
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
  test('含 / 的 class（Tailwind）不影响裸 <pre> 处理，也不双围栏', () => {
    // jsdom/nwsapi 的 :has() 遇到 from-black/30 会崩溃；用 querySelector('code') 过滤替代
    const html = '<div class="from-black/30 pointer-events-none"></div><pre>bare</pre><pre><code>console.log(1)</code></pre>';
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: html })]));
    expect(md).toContain('```\nbare\n```');
    expect(md).toContain('```\nconsole.log(1)\n```');
    expect(md).toContain('bare'); expect(md).toContain('console.log(1)');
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
  test('markdownContent 原样直出（不转义）', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: 'raw', markdownContent: '# 标题\n```py\nprint(1)\n```\n*斜体*' })]));
    expect(md).toContain('# 标题');
    expect(md).toContain('```py');
    expect(md).toContain('*斜体*');
    expect(md).not.toContain('\\*斜体\\*');
  });
  test('markdownContent 优先于 htmlContent', () => {
    const md = ex.export(mc([new Message({ role: 'assistant', content: '', htmlContent: '<p>html</p>', markdownContent: '**md**' })]));
    expect(md).toContain('**md**');
    expect(md).not.toContain('html');
  });
});

describe('JSONL 导出', () => {
  let ex: MarkdownExporter;
  beforeEach(() => { ex = new MarkdownExporter(); });

  test('metadata 行 + 每消息一行的结构', () => {
    const conv = mc([new Message({ role: 'user', content: 'Q' }), new Message({ role: 'assistant', content: 'A' })], 'TestConv');
    const jsonl = ex.toJSONL(conv);
    const lines = jsonl.trim().split('\n');
    expect(lines).toHaveLength(3);
    const meta = JSON.parse(lines[0]);
    expect(meta.type).toBe('metadata');
    expect(meta.title).toBe('TestConv');
    expect(meta.messageCount).toBe(2);
    const u = JSON.parse(lines[1]);
    expect(u.type).toBe('message');
    expect(u.role).toBe('user');
    expect(u.content).toBe('Q');
    const a = JSON.parse(lines[2]);
    expect(a.role).toBe('assistant');
    expect(a.content).toBe('A');
  });

  test('每行都是合法 JSON：content 为正文(Markdown)，无冗余字段、不含 html', () => {
    const conv = mc([new Message({ role: 'assistant', content: 'A', htmlContent: '<p><strong>B</strong> <em>I</em></p>', timestamp: new Date('2026-06-06T12:00:00.000Z') })]);
    const jsonl = ex.toJSONL(conv);
    for (const line of jsonl.trim().split('\n')) {
      expect(() => JSON.parse(line)).not.toThrow();
    }
    const msg = JSON.parse(jsonl.trim().split('\n')[1]);
    expect(msg.role).toBe('assistant');
    // content 就是消息正文：有 HTML 时已转 Markdown（OpenAI messages 风格，无重复字段）
    expect(msg.content).toContain('**B**');
    expect(msg.content).toContain('*I*');
    expect(msg.markdown).toBeUndefined();
    expect(msg.timestamp).toBe('2026-06-06T12:00:00.000Z');
    // 不夹带原始 HTML
    expect(msg.htmlContent).toBeUndefined();
    expect(msg.content).not.toMatch(/<[a-z][^>]*>/);
  });

  test('无 htmlContent 的消息 content 保持纯文本', () => {
    const conv = mc([new Message({ role: 'user', content: '纯文本 Q', htmlContent: '' })]);
    const msg = JSON.parse(ex.toJSONL(conv).trim().split('\n')[1]);
    expect(msg.content).toBe('纯文本 Q');
    expect(msg.markdown).toBeUndefined();
  });

  test('附件序列化', () => {
    const { Attachment } = require('../../src/core/message');
    const m = new Message({ role: 'user', content: 'Look', attachments: [new Attachment({ type: 'image', url: 'x.jpg', alt: 'X' })] });
    const jsonl = ex.toJSONL(mc([m]));
    const msg = JSON.parse(jsonl.trim().split('\n')[1]);
    expect(msg.attachments).toHaveLength(1);
    expect(msg.attachments[0].url).toBe('x.jpg');
  });

  test('markdownContent 在 JSONL 中作为 content 直出', () => {
    const conv = mc([new Message({ role: 'assistant', content: 'raw', markdownContent: '# T\n```py\nprint(1)\n```' })]);
    const msg = JSON.parse(ex.toJSONL(conv).trim().split('\n')[1]);
    expect(msg.content).toBe('# T\n```py\nprint(1)\n```');
    expect(msg.htmlContent).toBeUndefined();
  });

  test('非 Conversation 抛错', () => {
    expect(() => ex.toJSONL(null as any)).toThrow();
    expect(() => ex.toJSONL({} as any)).toThrow();
  });

  test('downloadJSONL 下载 .jsonl 文件', () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const origClick = HTMLAnchorElement.prototype.click;
    (URL as any).createObjectURL = () => 'blob:test';
    (URL as any).revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = jest.fn();
    try {
      const r = ex.downloadJSONL(mc([new Message({ role: 'user', content: 'Q' })]));
      expect(r.filename).toMatch(/\.jsonl$/);
      expect(r.content).toContain('"type":"metadata"');
    } finally {
      (URL as any).createObjectURL = origCreate;
      (URL as any).revokeObjectURL = origRevoke;
      HTMLAnchorElement.prototype.click = origClick;
    }
  });
});
