/**
 * Gemini 真实页面集成测试 (TypeScript)
 *
 * 使用用户保存的 gemini003 对话页面验证：
 * 1. 多轮对话（2 轮 = 4 条消息）
 * 2. 代码块格式（无双重 ```，语言标签正确）
 * 3. 内容质量与 Markdown 输出
 */
import '../setup';
import * as fs from 'fs';
import * as path from 'path';
import { ExtractionPipeline } from '../../src/pipeline/extraction_pipeline';
import { MarkdownExporter } from '../../src/core/exporter';

const FIXTURE_DIR = path.resolve(__dirname, '..', 'fixtures', 'gemini003');

function loadFixture(): void {
  const files = fs.readdirSync(FIXTURE_DIR);
  const htmlFile = files.find(f => f.endsWith('.html') && !f.includes('_files'));
  if (!htmlFile) throw new Error(`No HTML file found in ${FIXTURE_DIR}`);

  let html = fs.readFileSync(path.join(FIXTURE_DIR, htmlFile), 'utf-8');
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  const bodyContent = bodyMatch ? bodyMatch[1] : html;
  document.body.innerHTML = bodyContent;
  (global as any).setPageURL('https://gemini.google.com/app/60b49a0a09ba0874');
}

describe('Gemini 真实页面测试 (gemini003 TS)', () => {
  jest.setTimeout(30000);

  let markdown: string;
  let conv: any;

  beforeAll(async () => {
    loadFixture();

    const pipeline = new ExtractionPipeline({ autoScroll: false, enableL3: false });
    const result = await pipeline.execute();
    conv = result.conversation;

    const exporter = new MarkdownExporter();
    markdown = exporter.export(conv as any);
  });

  // ═══════════════════ 消息提取 ═══════════════════

  describe('消息提取', () => {
    test('应提取 2 轮对话（4 条消息：2 user + 2 assistant）', () => {
      expect(conv).not.toBeNull();
      expect(conv!.messageCount).toBe(4);
      expect(conv!.userMessageCount).toBe(2);
      expect(conv!.assistantMessageCount).toBe(2);
    });

    test('标题不应为空', () => {
      expect(conv!.title.length).toBeGreaterThan(2);
    });

    test('用户消息应包含实际提问内容', () => {
      const userMsgs = conv!.messages.filter((m: any) => m.isUser);
      expect(userMsgs[0].content).toMatch(/关闭|web.*安全|WebView2/i);
      expect(userMsgs[1].content).toMatch(/纯前端|cors|跨域|fetch/i);
    });

    test('用户消息不应以 "你说" 开头', () => {
      const userMsgs = conv!.messages.filter((m: any) => m.isUser);
      userMsgs.forEach((msg: any) => {
        const firstChars = msg.content.trimStart().substring(0, 30);
        // "你说" 是 Gemini 的 UI 标签，不应成为消息开头
        expect(firstChars).not.toMatch(/^你说/);
      });
    });

    test('助手消息应包含技术内容（足够长）', () => {
      const assistantMsgs = conv!.messages.filter((m: any) => m.isAssistant);
      expect(assistantMsgs[0].content.length).toBeGreaterThan(500);
      expect(assistantMsgs[1].content.length).toBeGreaterThan(500);
    });
  });

  // ═══════════════════ 代码块格式 ═══════════════════

  describe('代码块格式', () => {
    test('不应出现双重 ```（连续两个代码围栏）', () => {
      const lines = markdown.split('\n');
      for (let i = 0; i < lines.length - 1; i++) {
        const current = lines[i].trim();
        const next = lines[i + 1].trim();
        expect(current === '```' && next === '```').toBe(false);
      }
    });

    test('代码块应有语言标签（json/bash/javascript/rust/typescript）', () => {
      expect(markdown).toMatch(/```json/);
      expect(markdown).toMatch(/```bash/);
      expect(markdown).toMatch(/```javascript/);
      expect(markdown).toMatch(/```rust/);
      expect(markdown).toMatch(/```typescript/);
    });

    test('``` 数量应为偶数（配对）', () => {
      const fenceCount = (markdown.match(/^```/gm) || []).length;
      expect(fenceCount % 2).toBe(0);
    });

    test('每个代码块应包含实际代码内容', () => {
      expect(markdown).toMatch(/```json\s*\n\s*\{/);          // JSON
      expect(markdown).toMatch(/```bash\s*\n\s*npm/);          // Bash
      expect(markdown).toMatch(/```javascript\s*\n\s*import/); // JavaScript
      expect(markdown).toMatch(/```rust\s*\n\s*\/\//);         // Rust
      expect(markdown).toMatch(/```typescript\s*\n/);          // TypeScript
    });
  });

  // ═══════════════════ Markdown 质量 ═══════════════════

  describe('整体 Markdown 质量', () => {
    test('应包含 Markdown 标题和角色标签', () => {
      expect(markdown).toMatch(/^# .+$/m);
      expect(markdown).toMatch(/^### .+$/m);
    });

    test('应包含粗体和行内代码', () => {
      expect(markdown).toMatch(/\*\*[^*]+\*\*/);
      expect(markdown).toMatch(/`[^`]+`/);
    });

    test('不应包含 HTML 标签残留', () => {
      expect(markdown).not.toMatch(/<code-block/);
      expect(markdown).not.toMatch(/<response-element/);
      expect(markdown).not.toMatch(/ng-star-inserted/);
      expect(markdown).not.toMatch(/_ngcontent/);
    });

    test('消息间应有明确分隔', () => {
      const userLabels = (markdown.match(/^### 🧑/gm) || []);
      const assistantLabels = (markdown.match(/^### 🤖/gm) || []);
      expect(userLabels.length).toBe(2);
      expect(assistantLabels.length).toBe(2);
    });

    test('导出信息应正确', () => {
      expect(markdown).toMatch(/来源.*Google Gemini/);
      expect(markdown).toMatch(/导出时间/);
      expect(markdown).toMatch(/消息数.*4/);
    });
  });

  // ═══════════════════ 管道质量门禁 ═══════════════════

  describe('管道质量', () => {
    test('应使用 L1 提取器', async () => {
      loadFixture();
      const pipeline = new ExtractionPipeline({ autoScroll: false, enableL3: false });
      const result = await pipeline.execute();
      expect(result.success).toBe(true);
      expect(result.usedLayer).toBe('L1');
    });
  });
});
