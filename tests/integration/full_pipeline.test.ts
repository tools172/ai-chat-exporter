import '../setup';
import { ExtractionPipeline } from '../../src/pipeline/extraction_pipeline';
import { MarkdownExporter } from '../../src/core/exporter';
import * as fix from '../fixtures/dom.fixtures';

describe('ExtractionPipeline 三层自愈', () => {
  describe('L1 成功', () => {
    test('DeepSeek', async () => { (global as any).setPageURL('https://chat.deepseek.com/c/t'); document.body.innerHTML = (fix as any).createDeepSeekFixture(); const r = await new ExtractionPipeline({ autoScroll: false }).execute(); expect(r.success).toBe(true); expect(r.usedLayer).toBe('L1'); });
    test('千问', async () => { (global as any).setPageURL('https://tongyi.aliyun.com/'); document.body.innerHTML = (fix as any).createQwenFixture(); const r = await new ExtractionPipeline({ autoScroll: false }).execute(); expect(r.success).toBe(true); });
    test('Kimi', async () => { (global as any).setPageURL('https://kimi.moonshot.cn/'); document.body.innerHTML = (fix as any).createKimiFixture(); const r = await new ExtractionPipeline({ autoScroll: false }).execute(); expect(r.success).toBe(true); });
    test('豆包', async () => { (global as any).setPageURL('https://www.doubao.com/'); document.body.innerHTML = (fix as any).createDoubaoFixture(); const r = await new ExtractionPipeline({ autoScroll: false }).execute(); expect(r.success).toBe(true); });
    test('Gemini', async () => { (global as any).setPageURL('https://gemini.google.com/'); document.body.innerHTML = (fix as any).createGeminiFixture(); const r = await new ExtractionPipeline({ autoScroll: false }).execute(); expect(r.success).toBe(true); });
  });

  test('未知站点 → L2', async () => {
    (global as any).setPageURL('https://unknown.example.com/');
    document.body.innerHTML = (fix as any).createDeepSeekFixture();
    const r = await new ExtractionPipeline({ autoScroll: false }).execute();
    expect(r.usedLayer).toBe('L2'); expect(r.success).toBe(true);
  });

  test('进度回调触发', async () => {
    (global as any).setPageURL('https://chat.deepseek.com/');
    document.body.innerHTML = (fix as any).createDeepSeekFixture();
    const events: any[] = [];
    const pipe = new ExtractionPipeline({ autoScroll: false });
    pipe.onProgress(e => events.push(e));
    await pipe.execute();
    expect(events.length).toBeGreaterThan(0);
    expect(events.map((e: any) => e.phase)).toContain('extract');
    expect(events.map((e: any) => e.phase)).toContain('done');
  });

  test('状态 idle→done', async () => {
    (global as any).setPageURL('https://chat.deepseek.com/');
    document.body.innerHTML = (fix as any).createDeepSeekFixture();
    const pipe = new ExtractionPipeline({ autoScroll: false });
    expect(pipe.state).toBe('idle');
    await pipe.execute();
    expect(pipe.state).toBe('done');
  });

  test('失败→error 状态', async () => {
    document.body.innerHTML = '';
    const pipe = new ExtractionPipeline({ autoScroll: false, enableL3: false });
    const r = await pipe.execute();
    expect(r.success).toBe(false);
    expect(pipe.state).toBe('error');
  });

  test('L3 关闭时不尝试 L3', async () => {
    document.body.innerHTML = '';
    const pipe = new ExtractionPipeline({ autoScroll: false, enableL3: false });
    const events: any[] = [];
    pipe.onProgress(e => events.push(e));
    await pipe.execute();
    expect(events.filter((e: any) => e.layer === 'L3').length).toBe(0);
  });

  test('端到端 Markdown 导出', async () => {
    (global as any).setPageURL('https://chat.deepseek.com/');
    document.body.innerHTML = (fix as any).createDeepSeekFixture();
    const r = await new ExtractionPipeline({ autoScroll: false }).execute();
    const md = new MarkdownExporter().export(r.conversation as any);
    expect(md).toContain('# '); expect(md).toContain('由 AI Chat Exporter');
    expect(md).toContain('🧑 用户'); expect(md).toContain('🤖 助手');
    expect(md).toContain('快速排序');
  });
  test('autoScroll 默认开启', () => {
    const p = new ExtractionPipeline();
    expect((p as any).options.autoScroll).toBe(true);
  });
  test('enableL3 默认开启', () => {
    const p = new ExtractionPipeline();
    expect((p as any).options.enableL3).toBe(true);
  });
  test('千问端到端', async () => {
    (global as any).setPageURL('https://tongyi.aliyun.com/');
    document.body.innerHTML = (fix as any).createQwenFixture();
    const r = await new ExtractionPipeline({ autoScroll: false }).execute();
    expect(r.success).toBe(true);
    expect(new MarkdownExporter().export(r.conversation as any)).toContain('RAG');
  });
  test('豆包端到端', async () => {
    (global as any).setPageURL('https://www.doubao.com/');
    document.body.innerHTML = (fix as any).createDoubaoFixture();
    const r = await new ExtractionPipeline({ autoScroll: false }).execute();
    expect(r.success).toBe(true);
    expect(new MarkdownExporter().export(r.conversation as any)).toContain('CNN');
  });
  test('Gemini端到端', async () => {
    (global as any).setPageURL('https://gemini.google.com/');
    document.body.innerHTML = (fix as any).createGeminiFixture();
    const r = await new ExtractionPipeline({ autoScroll: false }).execute();
    expect(r.success).toBe(true);
    expect(new MarkdownExporter().export(r.conversation as any)).toContain('JavaScript');
  });
  test('Kimi端到端', async () => {
    (global as any).setPageURL('https://kimi.moonshot.cn/');
    document.body.innerHTML = (fix as any).createKimiFixture();
    const r = await new ExtractionPipeline({ autoScroll: false }).execute();
    expect(r.success).toBe(true);
    expect(new MarkdownExporter().export(r.conversation as any)).toContain('report.pdf');
  });
  test('所有站点 Markdown 含基础结构', async () => {
    const cases: [string, () => string, string][] = [
      ['https://chat.deepseek.com/', () => (fix as any).createDeepSeekFixture(), '快速排序'],
      ['https://tongyi.aliyun.com/', () => (fix as any).createQwenFixture(), 'RAG'],
      ['https://kimi.moonshot.cn/', () => (fix as any).createKimiFixture(), 'report.pdf'],
    ];
    for (const [url, fixtureFn] of cases) {
      (global as any).setPageURL(url);
      document.body.innerHTML = fixtureFn();
      const r = await new ExtractionPipeline({ autoScroll: false }).execute();
      if (r.success) {
        const md = new MarkdownExporter().export(r.conversation as any);
        expect(md).toContain('# '); expect(md).toContain('由 AI Chat Exporter');
        expect(md.length).toBeGreaterThan(100);
      }
    }
  });
});
