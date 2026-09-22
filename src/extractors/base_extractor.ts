/**
 * @fileoverview 提取器基类 — TypeScript 抽象类
 *
 * 设计模式：模板方法 (Template Method)
 * - 定义提取流程骨架，子类覆写钩子方法
 * - 子类必须实现 extractMessages()
 */

import type {
  IExtractor, ExtractionLayer, ExtractionResultData,
  ExtractionMetadata, ContentExtraction, MessageRole
} from '../core/types';
import { Message } from '../core/message';
import { Attachment } from '../core/message';
import { Conversation, ConversationBuilder, detectSite, getSiteLabel } from '../core/conversation';
import { DomUtils } from '../utils/dom_utils';

// ═══════════════════════════════════════════
// ExtractionResult
// ═══════════════════════════════════════════

export class ExtractionResult implements ExtractionResultData {
  constructor(
    public readonly success: boolean,
    public readonly conversation: Conversation | null,
    public readonly layer: ExtractionLayer,
    public readonly error: string = '',
    public readonly metadata: ExtractionMetadata = { messageCount: 0, extractor: '' }
  ) {}
}

// ═══════════════════════════════════════════
// BaseExtractor
// ═══════════════════════════════════════════

export abstract class BaseExtractor implements IExtractor {
  protected _name: string = 'Base';
  protected _layer: ExtractionLayer = 'L1';
  protected _builder: ConversationBuilder = new ConversationBuilder();

  /**
   * 为 true 时表示该提取器会自行完成滚动加载（如虚拟列表的滚动累积），
   * pipeline 将跳过通用的 ScrollManager 自动滚动，避免重复/干扰。
   */
  public handlesOwnScroll = false;

  get name(): string { return this._name; }
  get layer(): ExtractionLayer { return this._layer; }

  // ═══ 模板方法 ═══

  async extract(): Promise<ExtractionResultData> {
    try {
      await this.preExtract();

      const container = this.findContainer();
      if (!container) throw new Error('Cannot find chat container');

      const messages = await this.extractMessages(container);
      if (!messages || messages.length === 0) throw new Error('No messages extracted');

      const title = this.extractTitle(messages);
      const conversation = this.buildConversation(messages, title);
      this.postExtract(conversation);

      const isValid = this.validate(messages);
      if (!isValid) {
        console.warn(`[${this._name}] Validation failed: missing user or assistant messages`);
      }

      return new ExtractionResult(true, conversation, this._layer, '', {
        messageCount: messages.length, extractor: this._name, validated: isValid
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[${this._name}] Extraction failed:`, msg);
      return new ExtractionResult(false, null, this._layer, msg, {
        messageCount: 0, extractor: this._name
      });
    }
  }

  // ═══ 钩子方法（子类覆写）═══

  protected async preExtract(): Promise<void> { /* 默认空 */ }

  protected findContainer(): HTMLElement | null {
    return DomUtils.findChatContainer();
  }

  /** 核心抽象方法：从容器中提取消息 */
  protected abstract extractMessages(container: HTMLElement): Promise<Message[]>;

  protected detectRole(element: HTMLElement): MessageRole {
    const inferred = DomUtils.inferRoleByStyle(element);
    return inferred === 'unknown' ? 'assistant' : inferred;
  }

  protected extractContent(element: HTMLElement): ContentExtraction {
    return {
      textContent: DomUtils.cleanText(element.textContent ?? ''),
      htmlContent: DomUtils.getInnerHTML(element),
      attachments: this.extractAttachments(element)
    };
  }

  // ═══ 三层标题提取 ═══

  /**
   * L2: 通用 DOM 标题提取
   * 子类可覆写实现 L1 站点专用逻辑。
   * 返回 null 表示降级到 L3（ConversationBuilder 内容兜底）。
   */
  protected extractTitle(_messages: Message[]): string | null {
    try {
      const dt = document.title;
      if (dt && dt.length > 2 && dt.length < 200) {
        const generic = [/^DeepSeek\s*[-–—]\s*探索未至之境$/, /^DeepSeek$/,
          /^通义千问$/, /^豆包$/, /^Gemini$/, /来自分享/, /Shared Conversation/i];
        if (!generic.some(p => p.test(dt.trim()))) {
          const cleaned = dt.replace(/\s*[-–—|]\s*(DeepSeek|通义千问|Kimi|豆包|Gemini|ChatGPT)\s*$/i, '').trim();
          if (cleaned.length > 2) return cleaned;
        }
      }
    } catch { /* DOM 不可用 */ }

    try {
      for (const sel of ['h1', '[class*="conversation-title"]', '[class*="chat-title"]']) {
        const el = document.querySelector<HTMLElement>(sel);
        if (el?.textContent && el.textContent.trim().length > 2 && !/来自分享/i.test(el.textContent)) {
          return el.textContent.trim();
        }
      }
    } catch { /* DOM 不可用 */ }

    return null; // 降级到 L3
  }

  protected postExtract(_conversation: Conversation): void { /* 默认空 */ }

  // ═══ 辅助方法 ═══

  protected extractAttachments(element: HTMLElement): Attachment[] {
    const atts: Attachment[] = [];
    element.querySelectorAll<HTMLImageElement>('img:not([class*="avatar"]):not([class*="icon"])').forEach(img => {
      if (img.src && !img.src.startsWith('data:image/svg')) {
        atts.push(Attachment.fromImageElement(img));
      }
    });
    return atts;
  }

  protected buildConversation(messages: Message[], title: string | null = null): Conversation {
    const source = detectSite();
    const builder = this._builder
      .setSource(source)
      .setSourceLabel(getSiteLabel(source))
      .setUrl(window.location.href)
      .addMessages(messages);
    if (title) builder.setTitle(title);
    return builder.build();
  }

  validate(messages: Message[] | null | undefined): boolean {
    if (!messages || messages.length === 0) return false;
    return messages.some(m => m.isUser) && messages.some(m => m.isAssistant);
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
