/**
 * 真实页面集成测试 (TypeScript)
 *
 * 使用 deepseek_chat_page 真实 DeepSeek 对话页 HTML 验证完整提取流程
 */
import '../setup';
import * as fs from 'fs';
import * as path from 'path';
import { DeepSeekExtractor } from '../../src/extractors/deepseek';
import { ExtractionPipeline } from '../../src/pipeline/extraction_pipeline';
import { MarkdownExporter } from '../../src/core/exporter';
import { Message } from '../../src/core/message';

const FIXTURE_PATH = path.resolve(
  __dirname, '..', 'fixtures', 'deepseek_chat_page', 'HTTPS证书验证详解 - DeepSeek.html'
);

function loadFixture() {
  let html = fs.readFileSync(FIXTURE_PATH, 'utf-8');
  html = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
  document.body.innerHTML = html;
  (global as any).setPageURL('https://chat.deepseek.com/a/chat/s/8ea12c60-f68d-48b0-946d-7169581a94e0');
}

describe('真实页面集成测试 (TS)', () => {
  test('fixture 文件存在', () => {
    expect(fs.existsSync(FIXTURE_PATH)).toBe(true);
  });

  test('DOM 中应有 6 个 ds-message', () => {
    loadFixture();
    expect(document.querySelectorAll('[class*="ds-message"]').length).toBe(6);
  });

  test('L1 提取器 extractMessages — 6 条 (3用户+3助手)', async () => {
    loadFixture();
    const ex = new DeepSeekExtractor();
    const c = (ex as any).findContainer()!;
    const msgs = await (ex as any).extractMessages(c);
    expect(msgs.length).toBe(6);
    expect(msgs.filter((m: Message) => m.isUser).length).toBe(3);
    expect(msgs.filter((m: Message) => m.isAssistant).length).toBe(3);
  });

  test('管道端到端 — 完整 6 条', async () => {
    loadFixture();
    Object.defineProperty(document, 'title', {
      value: 'HTTPS证书验证详解 - DeepSeek', writable: true, configurable: true
    });
    const pipeline = new ExtractionPipeline({ autoScroll: false });
    const r = await pipeline.execute();
    expect(r.success).toBe(true);
    expect(r.conversation!.messageCount).toBe(6);
    expect(r.conversation!.userMessageCount).toBe(3);
    expect(r.conversation!.assistantMessageCount).toBe(3);
  });

  test('Markdown 导出 — 第 3 条助手回复完整', async () => {
    loadFixture();
    Object.defineProperty(document, 'title', {
      value: 'HTTPS证书验证详解 - DeepSeek', writable: true, configurable: true
    });
    const pipeline = new ExtractionPipeline({ autoScroll: false });
    const r = await pipeline.execute();
    const exporter = new MarkdownExporter();
    const md = exporter.export(r.conversation as any);

    const userMsgs = [...md.matchAll(/### 🧑 用户/g)];
    const asstMsgs = [...md.matchAll(/### 🤖 助手/g)];
    expect(userMsgs.length).toBe(3);
    expect(asstMsgs.length).toBe(3);

    expect(md).toContain('X.509 v3');
    expect(md).toContain('服务器证书');
    expect(md).toContain('客户端证书');
  });

  test('SVG className 不导致报错', () => {
    loadFixture();
    const els = document.querySelectorAll('[class*="ds-message"]');
    const ex = new DeepSeekExtractor();
    expect(() => (ex as any).detectRole(els[5] as HTMLElement)).not.toThrow();
  });
  test('标题正确提取', async () => {
    loadFixture();
    Object.defineProperty(document, 'title', { value: 'HTTPS证书验证详解 - DeepSeek', writable: true, configurable: true });
    const ex = new DeepSeekExtractor();
    expect((ex as any).extractTitle([])).toBe('HTTPS证书验证详解');
  });
  test('角色交替正确', async () => {
    loadFixture();
    const ex = new DeepSeekExtractor();
    const msgs = await (ex as any).extractMessages((ex as any).findContainer()!);
    expect(msgs[0].isUser).toBe(true);
    expect(msgs[1].isAssistant).toBe(true);
    expect(msgs[2].isUser).toBe(true);
  });
  test('导出文件包含页脚', async () => {
    loadFixture();
    Object.defineProperty(document, 'title', { value: 'HTTPS证书验证详解 - DeepSeek', writable: true, configurable: true });
    const pipe = new ExtractionPipeline({ autoScroll: false });
    const r = await pipe.execute();
    const md = new MarkdownExporter().export(r.conversation as any);
    expect(md).toContain('由 AI Chat Exporter');
  });
});
