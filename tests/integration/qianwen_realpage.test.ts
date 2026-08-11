/**
 * 千问 qianwen.com 真实页面集成测试 (TypeScript)
 *
 * 使用用户保存的 qianwen 对话页面验证：
 * 1. 提取的是当前会话的真实消息（而非侧边栏历史会话标题）
 * 2. 用户提问 / 助手回复内容完整
 * 3. Markdown 输出质量（段落不粘连、无 HTML 残留）
 */
import '../setup';
import * as fs from 'fs';
import * as path from 'path';
import { ExtractionPipeline } from '../../src/pipeline/extraction_pipeline';
import { MarkdownExporter } from '../../src/core/exporter';

const FIXTURE_DIR = path.resolve(__dirname, '..', 'fixtures', 'qianwen_chat_page');

function loadFixture(): void {
  const htmlFile = fs.readdirSync(FIXTURE_DIR).find(f => f.endsWith('.html'));
  if (!htmlFile) throw new Error(`No HTML file found in ${FIXTURE_DIR}`);

  const html = fs.readFileSync(path.join(FIXTURE_DIR, htmlFile), 'utf-8');
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  const bodyContent = bodyMatch ? bodyMatch[1] : html;
  document.body.innerHTML = bodyContent;
  (global as any).setPageURL('https://qianwen.com/chat/1fe1fb4a73084340be895ae12b6b2f7a');
}

describe('千问真实页面测试 (qianwen.com)', () => {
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
    test('应提取当前会话的 2 条消息（1 user + 1 assistant），而非侧边栏历史标题', () => {
      expect(conv).not.toBeNull();
      expect(conv!.messageCount).toBe(2);
      expect(conv!.userMessageCount).toBe(1);
      expect(conv!.assistantMessageCount).toBe(1);
    });

    test('用户消息应包含实际提问内容', () => {
      const userMsgs = conv!.messages.filter((m: any) => m.isUser);
      expect(userMsgs[0].content).toMatch(/国产化电脑/);
      expect(userMsgs[0].content).toMatch(/凯大师/);
    });

    test('用户消息不应包含侧边栏历史标题（如"高中数学"）', () => {
      const userMsgs = conv!.messages.filter((m: any) => m.isUser);
      expect(userMsgs[0].content).not.toMatch(/高中数学|Cache-Control|Git直接推送/);
    });

    test('助手消息应包含完整回复内容（足够长）', () => {
      const assistantMsgs = conv!.messages.filter((m: any) => m.isAssistant);
      expect(assistantMsgs[0].content.length).toBeGreaterThan(500);
      expect(assistantMsgs[0].content).toMatch(/统信UOS|deepin-wine|Linux/);
    });

    test('标题应为会话主题（首条用户消息），而非通用品牌名', () => {
      expect(conv!.title).not.toMatch(/^千问/);
      expect(conv!.title).toMatch(/凯大师|国产化电脑|Win32/);
    });
  });

  // ═══════════════════ Markdown 质量 ═══════════════════

  describe('整体 Markdown 质量', () => {
    test('应包含 Markdown 标题和角色标签', () => {
      expect(markdown).toMatch(/^# .+$/m);
      expect(markdown).toMatch(/^### 🧑/m);
      expect(markdown).toMatch(/^### 🤖/m);
    });

    test('段落不应粘连（qk-md-paragraph 归一化为 <p>）', () => {
      // 助手回复包含多个自然段，导出后应有多行正文
      const bodyLines = markdown.split('\n').filter(l => /^[^#>\s]/.test(l) && l.trim().length > 20);
      expect(bodyLines.length).toBeGreaterThan(3);
      // 相邻正文行不应被合并成单行（段落间应有空行）
      expect(markdown).not.toMatch(/。是的，目前的/);
    });

    test('应包含列表和行内代码', () => {
      expect(markdown).toMatch(/^\s*[-*] /m);          // 无序列表
      expect(markdown).toMatch(/`[^`]+`/);              // 行内代码（如 %APPDATA%）
    });

    test('不应包含 HTML 标签残留', () => {
      expect(markdown).not.toMatch(/<div/);
      expect(markdown).not.toMatch(/qk-md|qk-markdown/);
      expect(markdown).not.toMatch(/<svg/);
    });

    test('导出信息应正确', () => {
      expect(markdown).toMatch(/来源.*通义千问/);
      expect(markdown).toMatch(/导出时间/);
      expect(markdown).toMatch(/消息数.*2/);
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
