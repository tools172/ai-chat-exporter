/**
 * @fileoverview Message / Attachment 数据模型
 *
 * 设计模式：值对象 (Value Object)
 * - 不可变数据载体，构造时验证，无 setter
 */

import type {
  AttachmentData, AttachmentType, MessageData,
  MessageRole, MessageJSON
} from './types';

// ═══════════════════════════════════════════
// Attachment
// ═══════════════════════════════════════════

export class Attachment implements AttachmentData {
  public readonly type: AttachmentType;
  public readonly url: string;
  public readonly name: string;
  public readonly alt: string;

  constructor(params: {
    type: AttachmentType;
    url: string;
    name?: string;
    alt?: string;
  }) {
    this.type = params.type;
    this.url = params.url;
    this.name = params.name ?? '';
    this.alt = params.alt ?? '';
  }

  /** 工厂方法：从图片元素创建 */
  static fromImageElement(img: HTMLImageElement): Attachment {
    return new Attachment({
      type: 'image',
      url: img.src || '',
      alt: img.alt || ''
    });
  }

  /** Markdown 表示 */
  toMarkdown(): string {
    if (this.type === 'image') {
      return `![${this.alt}](${this.url})`;
    }
    if (this.type === 'file') {
      return `📎 [${this.name || this.url}](${this.url})`;
    }
    return `[附件: ${this.url}](${this.url})`;
  }
}

// ═══════════════════════════════════════════
// Message
// ═══════════════════════════════════════════

export class Message implements MessageData {
  public readonly role: MessageRole;
  public readonly content: string;
  public readonly htmlContent: string;
  public readonly timestamp: Date | null;
  public readonly attachments: readonly AttachmentData[];
  public readonly markdownContent?: string;

  private static readonly VALID_ROLES: readonly MessageRole[] =
    ['user', 'assistant', 'system'];

  constructor(params: {
    role: MessageRole;
    content: string;
    htmlContent?: string;
    timestamp?: Date | null;
    attachments?: AttachmentData[];
    markdownContent?: string;
  }) {
    this.validateRole(params.role);
    this.role = params.role;
    this.content = params.content;
    this.htmlContent = params.htmlContent ?? '';
    this.timestamp = params.timestamp ?? null;
    this.attachments = Object.freeze([...(params.attachments ?? [])]);
    this.markdownContent = params.markdownContent;
  }

  private validateRole(role: string): asserts role is MessageRole {
    if (!(Message.VALID_ROLES as readonly string[]).includes(role)) {
      throw new Error(
        `Invalid role: "${role}". Must be one of: ${Message.VALID_ROLES.join(', ')}`
      );
    }
  }

  get hasAttachments(): boolean {
    return this.attachments.length > 0;
  }

  get isUser(): boolean {
    return this.role === 'user';
  }

  get isAssistant(): boolean {
    return this.role === 'assistant';
  }

  toJSON(): MessageJSON {
    return {
      role: this.role,
      content: this.content,
      htmlContent: this.htmlContent,
      timestamp: this.timestamp ? this.timestamp.toISOString() : null,
      attachments: this.attachments.map(a => ({
        type: a.type, url: a.url, name: a.name, alt: a.alt
      }))
    };
  }
}
