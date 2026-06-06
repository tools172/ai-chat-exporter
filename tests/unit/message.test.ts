import '../setup';
import { Message, Attachment } from '../../src/core/message';

describe('Attachment', () => {
  test('创建 image 附件', () => {
    const a = new Attachment({ type: 'image', url: 'x.jpg', alt: 'test' });
    expect(a.type).toBe('image'); expect(a.url).toBe('x.jpg'); expect(a.alt).toBe('test');
  });
  test('创建 file 附件', () => {
    const a = new Attachment({ type: 'file', url: 'doc.pdf', name: 'doc.pdf' });
    expect(a.type).toBe('file'); expect(a.name).toBe('doc.pdf');
  });
  test('未提供可选参数使用默认值', () => {
    const a = new Attachment({ type: 'unknown', url: 'x' });
    expect(a.name).toBe(''); expect(a.alt).toBe('');
  });
  test('fromImageElement 工厂方法', () => {
    const img = document.createElement('img'); img.src = 'photo.jpg'; img.alt = 'A photo';
    const a = Attachment.fromImageElement(img);
    expect(a.type).toBe('image'); expect(a.url).toContain('photo.jpg');
  });
  test('fromImageElement 无 alt', () => {
    const img = document.createElement('img'); img.src = 'p.jpg';
    expect(Attachment.fromImageElement(img).alt).toBe('');
  });
  test('toMarkdown image', () => {
    expect(new Attachment({ type: 'image', url: 'x.jpg', alt: 'X' }).toMarkdown()).toBe('![X](x.jpg)');
  });
  test('toMarkdown file 有名称', () => {
    const a = new Attachment({ type: 'file', url: 'd.pdf', name: 'd.pdf' });
    expect(a.toMarkdown()).toContain('📎');
  });
  test('toMarkdown file 无名称用URL', () => {
    const a = new Attachment({ type: 'file', url: 'd.pdf' });
    expect(a.toMarkdown()).toContain('d.pdf');
  });
  test('toMarkdown unknown', () => {
    expect(new Attachment({ type: 'unknown', url: 'x' }).toMarkdown()).toContain('[附件:');
  });
});

describe('Message', () => {
  test('创建用户消息', () => {
    const m = new Message({ role: 'user', content: 'Hello' });
    expect(m.role).toBe('user'); expect(m.content).toBe('Hello');
    expect(m.htmlContent).toBe(''); expect(m.timestamp).toBeNull();
  });
  test('创建助手消息含 HTML 和时间戳', () => {
    const ts = new Date('2026-06-06T12:00:00Z');
    const m = new Message({ role: 'assistant', content: 'R', htmlContent: '<p>R</p>', timestamp: ts });
    expect(m.htmlContent).toBe('<p>R</p>'); expect(m.timestamp).toBe(ts);
  });
  test('创建 system 消息', () => {
    expect(new Message({ role: 'system', content: 'Sys' }).role).toBe('system');
  });
  test('无效角色抛错', () => {
    expect(() => new Message({ role: 'admin' as any, content: 'x' })).toThrow(/Invalid role/);
    expect(() => new Message({ role: '' as any, content: 'x' })).toThrow();
  });
  test('支持附件', () => {
    const a = new Attachment({ type: 'image', url: 'x.jpg' });
    const m = new Message({ role: 'user', content: 'x', attachments: [a] });
    expect(m.attachments).toHaveLength(1);
  });
  test('hasAttachments', () => {
    const a = new Attachment({ type: 'image', url: 'x.jpg' });
    expect(new Message({ role: 'user', content: 'x', attachments: [a] }).hasAttachments).toBe(true);
    expect(new Message({ role: 'user', content: 'x' }).hasAttachments).toBe(false);
  });
  test('isUser / isAssistant', () => {
    expect(new Message({ role: 'user', content: 'x' }).isUser).toBe(true);
    expect(new Message({ role: 'user', content: 'x' }).isAssistant).toBe(false);
    expect(new Message({ role: 'assistant', content: 'x' }).isAssistant).toBe(true);
  });
  test('toJSON 序列化', () => {
    const ts = new Date('2026-06-06T12:00:00Z');
    const m = new Message({ role: 'user', content: 'Q', timestamp: ts });
    const j = m.toJSON();
    expect(j.role).toBe('user'); expect(j.timestamp).toBe('2026-06-06T12:00:00.000Z');
  });
  test('toJSON null 时间戳', () => {
    expect(new Message({ role: 'user', content: 'x' }).toJSON().timestamp).toBeNull();
  });
  test('toJSON 空附件', () => {
    expect(new Message({ role: 'user', content: 'x' }).toJSON().attachments).toEqual([]);
  });
  test('空内容可接受', () => {
    expect(new Message({ role: 'user', content: '' }).content).toBe('');
  });
  test('超长内容可处理', () => {
    const s = 'a'.repeat(10000);
    expect(new Message({ role: 'assistant', content: s }).content.length).toBe(10000);
  });
  test('特殊字符内容', () => {
    const s = '`*_~#>\n\\t\r\x00';
    expect(new Message({ role: 'user', content: s }).content).toBe(s);
  });
  test('emoji 内容', () => {
    expect(new Message({ role: 'user', content: '🚀' }).content).toBe('🚀');
  });
  test('附件序列化结构完整', () => {
    const a = new Attachment({ type: 'image', url: 'x.jpg', alt: 'X', name: 'x' });
    const m = new Message({ role: 'user', content: 'x', attachments: [a] });
    const j = m.toJSON();
    expect(j.attachments[0].type).toBe('image');
    expect(j.attachments[0].url).toBe('x.jpg');
  });
  test('无附件时 toJSON 返回空数组', () => {
    expect(new Message({ role: 'system', content: 'S' }).toJSON().attachments).toEqual([]);
  });
});
