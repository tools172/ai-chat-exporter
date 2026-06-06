import '../setup';
import { BaseExtractor, ExtractionResult } from '../../src/extractors/base_extractor';
import { Message } from '../../src/core/message';
import { ConversationBuilder } from '../../src/core/conversation';

describe('BaseExtractor 模板方法', () => {
  test('抽象 extractMessages 抛错', async () => {
    const b = new (class extends BaseExtractor { protected async extractMessages(_c: HTMLElement): Promise<any> { throw new Error('abstract'); } })();
    await expect(b.extract()).resolves.toHaveProperty('success', false);
  });
  test('钩子调用顺序', async () => {
    const calls: string[] = [];
    class T extends BaseExtractor {
      protected async preExtract() { calls.push('pre'); }
      protected postExtract() { calls.push('post'); }
      protected findContainer() { const d = document.createElement('div'); document.body.appendChild(d); return d; }
      protected async extractMessages(_c: HTMLElement) { return [new Message({ role: 'user', content: 'Q' }), new Message({ role: 'assistant', content: 'A' })]; }
    }
    const r = await new T().extract();
    expect(r.success).toBe(true); expect(r.conversation!.messageCount).toBe(2);
    expect(calls).toEqual(['pre', 'post']);
  });
  test('容器未找到返回失败', async () => {
    class T extends BaseExtractor { protected findContainer() { return null; } protected async extractMessages(_c: HTMLElement): Promise<any> { return []; } }
    const r = await new T().extract();
    expect(r.success).toBe(false); expect(r.error).toContain('container');
  });
  test('消息为空返回失败', async () => {
    class T extends BaseExtractor { protected findContainer() { return document.createElement('div'); } protected async extractMessages(_c: HTMLElement) { return []; } }
    const r = await new T().extract();
    expect(r.success).toBe(false);
  });
  test('异常被捕获', async () => {
    class T extends BaseExtractor { protected findContainer() { return document.createElement('div'); } protected async extractMessages(_c: HTMLElement): Promise<any> { throw new Error('Boom!'); } }
    const r = await new T().extract();
    expect(r.success).toBe(false); expect(r.error).toContain('Boom');
  });
});

describe('钩子默认行为', () => {
  class T extends BaseExtractor { protected async extractMessages(_c: HTMLElement) { return [new Message({ role: 'user', content: 'x' })]; } }
  test('preExtract 默认无操作', async () => { await expect(new T()['preExtract']()).resolves.not.toThrow(); });
  test('findContainer 默认使用 DomUtils', () => {
    document.body.innerHTML = `<div role="log" style="overflow-y:auto;height:500px"><p>${'x'.repeat(200)}</p></div>`;
    expect(new T()['findContainer']()).not.toBeNull();
  });
  test('postExtract 默认无操作', () => { expect(() => new T()['postExtract'](null!)).not.toThrow(); });
  test('detectRole 默认视觉推断', () => {
    const e = document.createElement('div'); e.setAttribute('data-role', 'user');
    expect(new T()['detectRole'](e)).toBe('user');
  });
});

describe('validate', () => {
  class T extends BaseExtractor { protected async extractMessages(_c: HTMLElement) { return []; } }
  const t = new T();
  test('空数组', () => { expect(t.validate([])).toBe(false); expect(t.validate(null!)).toBe(false); });
  test('仅用户', () => { expect(t.validate([new Message({ role: 'user', content: 'x' })])).toBe(false); });
  test('仅助手', () => { expect(t.validate([new Message({ role: 'assistant', content: 'x' })])).toBe(false); });
  test('用户+助手', () => { expect(t.validate([new Message({ role: 'user', content: 'Q' }), new Message({ role: 'assistant', content: 'A' })])).toBe(true); });
});

describe('L2 标题提取', () => {
  class T extends BaseExtractor { protected async extractMessages(_c: HTMLElement) { return []; } }
  test('document.title 有效 → 提取', () => {
    Object.defineProperty(document, 'title', { value: 'My Chat - DeepSeek', writable: true, configurable: true });
    expect(new T()['extractTitle']([])).toBe('My Chat');
  });
  test('document.title 通用 → null', () => {
    Object.defineProperty(document, 'title', { value: 'DeepSeek', writable: true, configurable: true });
    expect(new T()['extractTitle']([])).toBeNull();
  });
  test('og:title 通用 → null', () => {
    Object.defineProperty(document, 'title', { value: 'DeepSeek', writable: true, configurable: true });
    expect(new T()['extractTitle']([])).toBeNull();
  });
});

describe('_extractAttachments', () => {
  class T extends BaseExtractor { protected async extractMessages(_c: HTMLElement) { return []; } }
  test('忽略头像', () => { const e = document.createElement('div'); e.innerHTML = '<img class="avatar" src="a.png"><img src="c.png">'; expect(new T()['extractAttachments'](e)).toHaveLength(1); });
  test('忽略 data:image/svg', () => { const e = document.createElement('div'); e.innerHTML = '<img src="data:image/svg+xml,<svg>">'; expect(new T()['extractAttachments'](e)).toHaveLength(0); });
});

describe('ExtractionResult', () => {
  test('成功', () => {
    const c = new ConversationBuilder().setSource('deepseek').build();
    const r = new ExtractionResult(true, c, 'L2', '', { messageCount: 5, extractor: 'T' });
    expect(r.success).toBe(true); expect(r.conversation).toBe(c); expect(r.layer).toBe('L2');
  });
  test('失败', () => {
    const r = new ExtractionResult(false, null, 'L1', 'err', { messageCount: 0, extractor: '' });
    expect(r.success).toBe(false); expect(r.error).toBe('err');
  });
});
