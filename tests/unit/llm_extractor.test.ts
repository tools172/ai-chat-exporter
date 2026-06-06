import '../setup';
import { LLMExtractor } from '../../src/extractors/llm_extractor';

describe('LLMExtractor (L3)', () => {
  let ex: LLMExtractor;
  beforeEach(() => { ex = new LLMExtractor(); });

  describe('isAvailable', () => {
    test('启用且有Key→true', async () => { (ex as any).config.enabled = true; (ex as any).config.apiKey = 'sk-1'; expect(await ex.isAvailable()).toBe(true); });
    test('未启用→false', async () => { (ex as any).config.enabled = false; (ex as any).config.apiKey = 'sk-1'; expect(await ex.isAvailable()).toBe(false); });
    test('无Key→false', async () => { (ex as any).config.enabled = true; (ex as any).config.apiKey = ''; expect(await ex.isAvailable()).toBe(false); });
  });

  describe('preExtract', () => {
    test('未启用抛错', async () => { (ex as any).config.enabled = false; await expect(ex['preExtract']()).rejects.toThrow(/disabled/); });
    test('无Key抛错', async () => { (ex as any).config.enabled = true; (ex as any).config.apiKey = ''; await expect(ex['preExtract']()).rejects.toThrow(/API key/); });
    test('配置完整不抛错', async () => { (ex as any).config.enabled = true; (ex as any).config.apiKey = 'sk-test'; await expect(ex['preExtract']()).resolves.not.toThrow(); });
  });

  test('extractTitle 返回 null', () => { expect((ex as any).extractTitle([])).toBeNull(); });

  describe('_collectFullPageText', () => {
    test('从 DOM 收集文本块', () => {
      document.body.innerHTML = `<div id="chat" role="log"><div><p>M1</p></div><div><p>M2</p></div></div>`;
      const t = (ex as any).collectFullPageText();
      expect(t).toContain('M1'); expect(t).toContain('[1]');
    });
  });

  describe('_buildPrompt', () => {
    test('包含编号文本和指令', () => {
      const p = (ex as any).buildPrompt('[1] Hello\n\n[2] World');
      expect(p).toContain('[1]'); expect(p).toContain('user'); expect(p).toContain('valid JSON');
    });
  });

  describe('_parseLLMResponse', () => {
    test('标准 JSON', () => {
      const ms = (ex as any).parseLLMResponse(JSON.stringify({ title: 'T', messages: [{ role: 'user', content: 'Q' }, { role: 'assistant', content: 'A' }] }));
      expect(ms).toHaveLength(2); expect(ms[0].role).toBe('user');
    });
    test('```json``` 包裹', () => {
      const ms = (ex as any).parseLLMResponse('```json\n' + JSON.stringify({ messages: [{ role: 'user', content: 'test' }] }) + '\n```');
      expect(ms).toHaveLength(1);
    });
    test('文本中嵌套 JSON', () => {
      const ms = (ex as any).parseLLMResponse('Here: {"title":"T","messages":[{"role":"user","content":"x"}]} end');
      expect(ms).toHaveLength(1);
    });
    test('无效 JSON 抛错', () => { expect(() => (ex as any).parseLLMResponse('not json')).toThrow(); });
    test('缺少 messages 抛错', () => { expect(() => (ex as any).parseLLMResponse('{"title":"x"}')).toThrow(); });
    test('空内容过滤', () => {
      const ms = (ex as any).parseLLMResponse(JSON.stringify({ messages: [{ role: 'user', content: 'ok' }, { role: 'assistant', content: '' }] }));
      expect(ms).toHaveLength(1);
    });
    test('标题存入 builder', () => {
      (ex as any).parseLLMResponse(JSON.stringify({ title: 'Custom', messages: [{ role: 'user', content: 'x' }] }));
      expect((ex as any)._builder._title).toBe('Custom');
    });
  });

  test('config.maxTokens 有默认值', () => { expect((ex as any).config.maxTokens).toBe(4096); });

  test('extract 无真实 API 返回失败', async () => {
    document.body.innerHTML = '<div><p>Hello</p></div>';
    (ex as any).config.enabled = true; (ex as any).config.apiKey = 'sk-test';
    const r = await ex.extract();
    expect(r.success).toBe(false);
  });
});
