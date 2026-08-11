import '../setup';
import { Message } from '../../src/core/message';
import { Conversation, ConversationBuilder, detectSite } from '../../src/core/conversation';

const u = (t: string) => new Message({ role: 'user', content: t });
const a = (t: string) => new Message({ role: 'assistant', content: t });

describe('Conversation', () => {
  test('基本属性', () => {
    const c = new Conversation({ title: 'T', source: 'deepseek', url: 'u', messages: [u('Q'), a('A')], sourceLabel: 'DS' });
    expect(c.title).toBe('T'); expect(c.source).toBe('deepseek'); expect(c.sourceLabel).toBe('DS');
    expect(c.messageCount).toBe(2);
  });
  test('消息数组冻结不可变', () => {
    const c = new Conversation({ title: 'T', source: 'deepseek', url: 'u', messages: [u('Q')] });
    expect(() => (c.messages as any).push(a('A'))).toThrow();
    expect(c.messageCount).toBe(1);
  });
  test('无 sourceLabel 用 source', () => {
    const c = new Conversation({ title: 'T', source: 'gemini', url: 'u', messages: [] });
    expect(c.sourceLabel).toBe('Google Gemini');
  });
  test('exportTime 自动设置', () => {
    const before = Date.now();
    const c = new Conversation({ title: 'T', source: 'deepseek', url: 'u', messages: [] });
    expect(c.exportTime.getTime()).toBeGreaterThanOrEqual(before);
  });
  test('messageCount', () => {
    expect(new Conversation({ title: 'T', source: 'deepseek' as const, url: 'https://x.com', messages: [u('a'), a('b'), u('c')] }).messageCount).toBe(3);
  });
  test('userMessageCount / assistantMessageCount', () => {
    const c = new Conversation({ title: 'T', source: 'deepseek' as const, url: 'https://x.com', messages: [u('a'), a('b'), u('c'), a('d'), u('e')] });
    expect(c.userMessageCount).toBe(3); expect(c.assistantMessageCount).toBe(2);
  });
  test('isEmpty', () => {
    expect(new Conversation({ title: 'T', source: 'deepseek' as const, url: 'https://x.com', messages: [] }).isEmpty).toBe(true);
    expect(new Conversation({ title: 'T', source: 'deepseek' as const, url: 'https://x.com', messages: [u('hi')] }).isEmpty).toBe(false);
  });
  test('exportTimeString 返回中文格式', () => {
    const s = new Conversation({ title: 'T', source: 'deepseek' as const, url: 'https://x.com', messages: [] }).exportTimeString;
    expect(typeof s).toBe('string'); expect(s.length).toBeGreaterThan(10);
  });
  test('toJSON', () => {
    const c = new Conversation({ title: 'TC', source: 'kimi', url: 'u', messages: [u('Q'), a('A')], sourceLabel: 'Kimi' });
    const j = c.toJSON();
    expect(j.title).toBe('TC'); expect(j.source).toBe('kimi');
    expect((j.messages as any).length).toBe(2);
  });
});

describe('ConversationBuilder', () => {
  test('建造者链式调用', () => {
    const c = new ConversationBuilder().setTitle('My').setSource('deepseek').setUrl('https://x.com')
      .setSourceLabel('DS').addMessage(u('Hi')).addMessage(a('Yo')).build();
    expect(c.title).toBe('My'); expect(c.source).toBe('deepseek');
    expect(c.url).toBe('https://x.com'); expect(c.messageCount).toBe(2);
  });
  test('未设 URL 用 location.href', () => {
    const c = new ConversationBuilder().setSource('deepseek').addMessage(u('Hi')).build();
    expect(c.url).toBeTruthy();
  });
  test('L3: 首条用户消息作标题', () => {
    const c = new ConversationBuilder().setSource('deepseek').addMessage(u('How to sort?')).build();
    expect(c.title).toContain('How to sort');
  });
  test('L3: 长标题截断', () => {
    const c = new ConversationBuilder().setSource('deepseek').addMessage(u('A'.repeat(50))).build();
    expect(c.title).toContain('...');
  });
  test('L3: 有助手无用户时用助手消息', () => {
    const c = new ConversationBuilder().setSource('deepseek').addMessage(a('Welcome to the chat!')).build();
    expect(c.title).toContain('Welcome');
  });
  test('批量 addMessages', () => {
    const c = new ConversationBuilder().setSource('kimi').addMessages([u('a'), a('b'), u('c')]).build();
    expect(c.messageCount).toBe(3);
  });
  test('addMessages 过滤非 Message', () => {
    const c = new ConversationBuilder().setSource('kimi')
      .addMessages([u('ok'), { role: 'user', content: 'bad' } as any, a('also ok')]).build();
    expect(c.messageCount).toBe(2);
  });
  test('addMessage 忽略非 Message', () => {
    const c = new ConversationBuilder().setSource('kimi').addMessage({ foo: 'bar' } as any).build();
    expect(c.messageCount).toBe(0);
  });
  test('空对话默认标题', () => {
    const c = new ConversationBuilder().setSource('gemini').setTitle('Empty').build();
    expect(c.title).toBe('Empty');
  });
});

describe('detectSite', () => {
  test('DeepSeek', () => { (global as any).setPageURL('https://chat.deepseek.com/'); expect(detectSite()).toBe('deepseek'); });
  test('Qwen', () => { (global as any).setPageURL('https://tongyi.aliyun.com/'); expect(detectSite()).toBe('qwen'); });
  test('Qwen 新域名 qianwen.com', () => { (global as any).setPageURL('https://qianwen.com/chat/1fe1fb4a73084340be895ae12b6b2f7a'); expect(detectSite()).toBe('qwen'); });
  test('Qwen 新域名 www.qianwen.com', () => { (global as any).setPageURL('https://www.qianwen.com/'); expect(detectSite()).toBe('qwen'); });
  test('Qwen 国际版 chat.qwen.ai', () => { (global as any).setPageURL('https://chat.qwen.ai/'); expect(detectSite()).toBe('qwen'); });
  test('Kimi', () => { (global as any).setPageURL('https://kimi.moonshot.cn/'); expect(detectSite()).toBe('kimi'); });
  test('Doubao', () => { (global as any).setPageURL('https://www.doubao.com/'); expect(detectSite()).toBe('doubao'); });
  test('Gemini', () => { (global as any).setPageURL('https://gemini.google.com/'); expect(detectSite()).toBe('gemini'); });
  test('未知', () => { (global as any).setPageURL('https://example.com/'); expect(detectSite()).toBe('unknown'); });
});
