/**
 * @fileoverview Markdown 导出器 (TypeScript)
 *
 * 设计模式：策略模式 — 将 Conversation 导出为 Markdown
 */

import type { ExporterOptions, DownloadResult, MessageRole } from './types';
import { Conversation } from './conversation';
import { Message } from './message';

const DEFAULT_OPTIONS: ExporterOptions = {
  includeTimestamp: true,
  includeSourceInfo: true,
  roleLabels: {
    user: '🧑 用户',
    assistant: '🤖 助手',
    system: '📢 系统'
  }
};

export class MarkdownExporter {
  private options: ExporterOptions;
  private codeBlockMap: Map<string, string> = new Map();

  constructor(options?: Partial<ExporterOptions>) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  setOptions(opts: Partial<ExporterOptions>): void {
    Object.assign(this.options, opts);
  }

  /** 主入口：导出为 Markdown 字符串 */
  export(conv: Conversation): string {
    if (!(conv instanceof Conversation)) {
      throw new Error('MarkdownExporter.export() requires a Conversation instance');
    }
    const lines: string[] = [];
    lines.push(this.buildHeader(conv));

    for (const msg of conv.messages) {
      lines.push('');
      lines.push(this.buildMessageBlock(msg));
    }

    lines.push('');
    lines.push('---');
    lines.push(`*由 AI Chat Exporter 于 ${conv.exportTimeString} 导出*`);
    return lines.join('\n');
  }

  /** 触发放下载（Markdown） */
  download(conv: Conversation): DownloadResult {
    return this.downloadAs(conv, 'md');
  }

  /** 触发放下载（JSONL） */
  downloadJSONL(conv: Conversation): DownloadResult {
    return this.downloadAs(conv, 'jsonl');
  }

  /**
   * 序列化为 JSONL：首行会话元数据，其后每行一条消息。
   * 每条消息单字段 content（消息正文）：有 htmlContent 时转 Markdown，否则为纯文本——与主流
   * agent 会话记录格式（OpenAI messages 风格 role/content）一致，不含 HTML、无冗余字段。
   */
  toJSONL(conv: Conversation): string {
    if (!(conv instanceof Conversation)) {
      throw new Error('MarkdownExporter.toJSONL() requires a Conversation instance');
    }
    const lines: string[] = [];
    lines.push(JSON.stringify({
      type: 'metadata',
      title: conv.title,
      source: conv.source,
      sourceLabel: conv.sourceLabel,
      url: conv.url,
      exportTime: conv.exportTime.toISOString(),
      messageCount: conv.messageCount
    }));
    for (const msg of conv.messages) {
      lines.push(JSON.stringify({
        type: 'message',
        role: msg.role,
        content: this.messageToMarkdown(msg),
        timestamp: msg.timestamp ? msg.timestamp.toISOString() : null,
        attachments: msg.attachments.map(a => ({
          type: a.type, url: a.url, name: a.name, alt: a.alt
        }))
      }));
    }
    return lines.join('\n') + '\n';
  }

  /** 单条消息的 Markdown 表示：把消息的 HTML 结构转换为 Markdown（供 JSONL 使用，避免夹杂 HTML） */
  messageToMarkdown(msg: Message): string {
    if (msg.markdownContent) return msg.markdownContent;
    if (!msg.htmlContent) return msg.content;
    return this.htmlToMarkdown(msg.htmlContent);
  }

  /** 按格式触发放下载 */
  private downloadAs(conv: Conversation, ext: 'md' | 'jsonl'): DownloadResult {
    const content = ext === 'jsonl' ? this.toJSONL(conv) : this.export(conv);
    const blob = new Blob([content], {
      type: ext === 'jsonl' ? 'application/x-ndjson;charset=utf-8' : 'text/markdown;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const filename = this.buildFilename(conv, ext);

    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    return { filename, content };
  }

  private buildFilename(conv: Conversation, ext: string): string {
    const safeTitle = conv.title.replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, '_').substring(0, 100);
    return `${safeTitle}_${conv.source}.${ext}`;
  }

  // ── 私有方法 ──

  private buildHeader(conv: Conversation): string {
    const p: string[] = [`# ${conv.title}`, ''];
    if (this.options.includeSourceInfo) {
      p.push(`> **来源**: ${conv.sourceLabel}`);
      p.push(`> **URL**: ${conv.url}`);
      p.push(`> **导出时间**: ${conv.exportTimeString}`);
      p.push(`> **消息数**: ${conv.messageCount} (用户: ${conv.userMessageCount}, 助手: ${conv.assistantMessageCount})`);
      p.push('');
    }
    p.push('---');
    return p.join('\n');
  }

  private buildMessageBlock(msg: Message): string {
    const lines: string[] = [];
    const label = this.options.roleLabels[msg.role] || msg.role;
    lines.push(`### ${label}`);

    if (this.options.includeTimestamp && msg.timestamp) {
      lines.push(`*${msg.timestamp.toLocaleString('zh-CN')}*`);
      lines.push('');
    }

    if (msg.markdownContent) {
      lines.push(msg.markdownContent);
    } else if (msg.htmlContent) {
      lines.push(this.htmlToMarkdown(msg.htmlContent));
    } else {
      lines.push(this.escapeMarkdownText(msg.content));
    }

    if (msg.hasAttachments) {
      lines.push('');
      msg.attachments.forEach(a => {
        // Attachment type has toMarkdown, but our AttachmentData interface may vary
        lines.push(`![${a.alt}](${a.url})`);
      });
    }

    return lines.join('\n');
  }

  private htmlToMarkdown(html: string): string {
    if (!html) return '';
    const container = document.createElement('div');
    container.innerHTML = html;
    this.codeBlockMap = new Map();
    let counter = 0;

    // 预处理：保护代码块 + 从 Gemini header 提取语言标签
    // 注意：必须先处理 pre:not(:has(code))，再处理 pre code。
    // 否则 pre code 替换 <code> 后同一个 <pre> 又匹配 pre:not(:has(code))，产生双重 ```

    // 处理没有 <code> 的裸 <pre> 元素（先处理）。
    // 不用 `pre:not(:has(code))` —— jsdom/nwsapi 在 DOM 含 `/` 类名（如 Tailwind `from-black/30`）时 :has() 编译崩溃
    container.querySelectorAll('pre').forEach(pre => {
      if (pre.querySelector('code')) return; // 含 <code> 的交给下一步的 pre code，避免双重 ```
      const ph = `%%CB_${counter++}%%`;
      this.codeBlockMap.set(ph, `\`\`\`\n${(pre.textContent ?? '').trim()}\n\`\`\``);
      pre.innerHTML = ph;
    });

    // 处理 <pre><code>（带 code 的 pre）
    container.querySelectorAll('pre code').forEach(block => {
      const ph = `%%CB_${counter++}%%`;
      const code = block.textContent ?? '';
      // 优先从 className 取语言，其次从 Gemini 的 code-block-decoration header 取
      let lang = block.className.match(/language-(\w+)/)?.[1] ?? '';
      if (!lang) {
        // Gemini 把语言标签渲染在 <pre> 前的 <div class="code-block-decoration header-formatted"> 中
        const codeBlock = block.closest('[class*="code-block"]');
        if (codeBlock) {
          const header = codeBlock.querySelector('[class*="header-formatted"], [class*="code-block-decoration"]');
          if (header) {
            const headerText = (header.textContent ?? '').trim();
            if (headerText.length > 0 && headerText.length < 20) {
              lang = headerText.toLowerCase();
            }
          }
        }
      }
      this.codeBlockMap.set(ph, `\`\`\`${lang}\n${code.trim()}\n\`\`\``);
      const pre = block.closest('pre');
      if (pre) pre.innerHTML = ph;
    });

    // 移除代码块语言标签 header，避免在 Markdown 中产生多余文本
    container.querySelectorAll('[class*="code-block-decoration"],[class*="header-formatted"]').forEach(header => {
      const text = (header.textContent ?? '').trim();
      if (text.length > 0 && text.length < 20) {
        header.remove();
      }
    });

    container.querySelectorAll('code:not(pre code)').forEach(code => {
      const ph = `%%IC_${counter++}%%`;
      // 存原始内容（不加反引号），由 convertNode 的 case 'code' 统一包裹一次，避免双反引号 ````x````
      this.codeBlockMap.set(ph, (code.textContent ?? '').trim());
      code.innerHTML = ph;
    });

    let result = this.convertNode(container).trim();

    // 还原占位符
    this.codeBlockMap.forEach((value, key) => {
      result = result.replace(key, value);
    });

    return result;
  }

  private convertNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? '';
      if (this.codeBlockMap.has(text.trim())) {
        return this.codeBlockMap.get(text.trim())!;
      }
      return text;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const children = Array.from(el.childNodes).map(c => this.convertNode(c)).join('');

    switch (tag) {
      case 'p': return `\n\n${children}\n\n`;
      case 'br': return '\n';
      case 'strong': case 'b': return `**${children}**`;
      case 'em': case 'i': return `*${children}*`;
      case 'code': return `\`${children}\``;
      case 'pre': return `\n\n${children}\n\n`;
      case 'h1': return `\n# ${children}\n`;
      case 'h2': return `\n## ${children}\n`;
      case 'h3': return `\n### ${children}\n`;
      case 'h4': return `\n#### ${children}\n`;
      case 'h5': return `\n##### ${children}\n`;
      case 'h6': return `\n###### ${children}\n`;
      case 'ul': return `\n${this.convertList(el, false)}\n`;
      case 'ol': return `\n${this.convertList(el, true)}\n`;
      case 'li': return children;
      case 'a': {
        const href = el.getAttribute('href') ?? '#';
        return `[${children}](${href})`;
      }
      case 'img': {
        const src = el.getAttribute('src') ?? '';
        const alt = el.getAttribute('alt') ?? '';
        return `![${alt}](${src})`;
      }
      case 'blockquote': return `\n> ${children.replace(/\n/g, '\n> ')}\n`;
      case 'hr': return '\n---\n';
      case 'table': return `\n${this.convertTable(el)}\n`;
      case 'thead': case 'tbody': case 'tfoot': return children;
      case 'tr': return `${children}\n`;
      case 'th': return `| ${children.trim()} `;
      case 'td': return `| ${children.trim()} `;
      default: return children;
    }
  }

  private convertList(el: HTMLElement, ordered: boolean): string {
    const items = el.querySelectorAll(':scope > li');
    return Array.from(items).map((li, i) => {
      const prefix = ordered ? `${i + 1}. ` : '- ';
      return `${prefix}${Array.from(li.childNodes).map(c => this.convertNode(c)).join('').trim()}`;
    }).join('\n');
  }

  private convertTable(table: HTMLElement): string {
    const rows = table.querySelectorAll('tr');
    if (rows.length === 0) return '';
    const result: string[] = [];
    let isHeader = true;

    rows.forEach(row => {
      const cells = row.querySelectorAll('th, td');
      const contents = Array.from(cells).map(c =>
        Array.from(c.childNodes).map(n => this.convertNode(n)).join('').trim()
      );
      result.push(`| ${contents.join(' | ')} |`);
      if (isHeader && cells.length > 0) {
        result.push(`| ${contents.map(() => '---').join(' | ')} |`);
        isHeader = false;
      }
    });

    return result.join('\n');
  }

  private escapeMarkdownText(text: string): string {
    if (!text) return '';
    return text
      .replace(/([*_~`#])/g, '\\$1')
      .replace(/^>/gm, '\\>');
  }
}
