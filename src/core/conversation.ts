/**
 * @fileoverview Conversation 数据模型
 *
 * 设计模式：建造者模式 (Builder)
 */

import type { ConversationData, SiteId } from './types';
import { Message } from './message';

// ═══════════════════════════════════════════
// 站点信息注册表
// ═══════════════════════════════════════════

const SITE_LABELS: Record<SiteId, string> = {
  deepseek: 'DeepSeek',
  qwen: '通义千问',
  kimi: 'Kimi',
  doubao: '豆包',
  gemini: 'Google Gemini',
  unknown: 'Unknown'
};

/** 根据 hostname 检测站点 */
export function detectSite(): SiteId {
  const hostname = window.location.hostname;
  const map: [RegExp, SiteId][] = [
    [/chat\.deepseek\.com/, 'deepseek'],
    [/tongyi\.aliyun\.com/, 'qwen'],
    [/qianwen\.com/, 'qwen'],
    [/qwen\.ai/, 'qwen'],
    [/kimi\.moonshot\.cn/, 'kimi'],
    [/doubao\.com/, 'doubao'],
    [/gemini\.google\.com/, 'gemini'],
  ];
  for (const [re, site] of map) {
    if (re.test(hostname)) return site;
  }
  return 'unknown';
}

export function getSiteLabel(site: SiteId): string {
  return SITE_LABELS[site] || site;
}

// ═══════════════════════════════════════════
// Conversation
// ═══════════════════════════════════════════

export class Conversation implements ConversationData {
  public readonly title: string;
  public readonly source: SiteId;
  public readonly sourceLabel: string;
  public readonly url: string;
  public readonly exportTime: Date;
  public readonly messages: readonly Message[];

  constructor(params: {
    title: string;
    source: SiteId;
    url: string;
    messages: Message[];
    sourceLabel?: string;
  }) {
    this.title = params.title;
    this.source = params.source;
    this.url = params.url;
    this.sourceLabel = params.sourceLabel ?? SITE_LABELS[params.source] ?? params.source;
    this.exportTime = new Date();
    this.messages = Object.freeze([...params.messages]);
  }

  get messageCount(): number { return this.messages.length; }
  get userMessageCount(): number { return this.messages.filter(m => m.isUser).length; }
  get assistantMessageCount(): number { return this.messages.filter(m => m.isAssistant).length; }
  get isEmpty(): boolean { return this.messages.length === 0; }

  get exportTimeString(): string {
    return this.exportTime.toLocaleString('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  }

  toJSON(): Record<string, unknown> {
    return {
      title: this.title, source: this.source,
      sourceLabel: this.sourceLabel, url: this.url,
      exportTime: this.exportTime.toISOString(),
      messageCount: this.messageCount,
      messages: this.messages.map(m => m.toJSON())
    };
  }
}

// ═══════════════════════════════════════════
// ConversationBuilder
// ═══════════════════════════════════════════

export class ConversationBuilder {
  private _title = '';
  private _source: SiteId = 'unknown';
  private _url = '';
  private _sourceLabel = '';
  private _messages: Message[] = [];

  setTitle(title: string): this {
    this._title = title;
    return this;
  }

  setSource(source: SiteId): this {
    this._source = source;
    return this;
  }

  setSourceLabel(label: string): this {
    this._sourceLabel = label;
    return this;
  }

  setUrl(url: string): this {
    this._url = url;
    return this;
  }

  addMessage(message: Message): this {
    if (message instanceof Message) {
      this._messages.push(message);
    }
    return this;
  }

  addMessages(messages: Message[]): this {
    this._messages.push(...messages.filter(m => m instanceof Message));
    return this;
  }

  build(): Conversation {
    return new Conversation({
      title: this._title || this.generateDefaultTitle(),
      source: this._source,
      url: this._url || window.location.href,
      messages: this._messages,
      sourceLabel: this._sourceLabel
    });
  }

  /** L3: 内容兜底标题生成 */
  private generateDefaultTitle(): string {
    const now = new Date();
    const dateStr = now.toLocaleDateString('zh-CN');

    // 策略1：第一条用户消息
    const firstUser = this._messages.find(m => m.isUser);
    if (firstUser) {
      const preview = firstUser.content.substring(0, 30);
      return `${dateStr} - ${preview}${firstUser.content.length > 30 ? '...' : ''}`;
    }

    // 策略2：meta og:title（过滤通用标题）
    try {
      const og = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
      if (og?.content && !/(来自分享|DeepSeek|Shared)/i.test(og.content)) {
        return `${dateStr} - ${og.content.substring(0, 50)}`;
      }
    } catch { /* DOM 不可用 */ }

    // 策略3：document.title
    try {
      const dt = document.title;
      if (dt && !/(DeepSeek|探索未至|通义千问|Kimi|豆包|Gemini)/i.test(dt)) {
        return `${dateStr} - ${dt.replace(/\s*[-–—].*$/, '').substring(0, 50)}`;
      }
    } catch { /* DOM 不可用 */ }

    // 策略4：第一条助手消息
    const firstAsst = this._messages.find(m => m.isAssistant);
    if (firstAsst) {
      const preview = firstAsst.content.substring(0, 30);
      return `${dateStr} - ${preview}${firstAsst.content.length > 30 ? '...' : ''}`;
    }

    return `${dateStr} - 未命名对话`;
  }
}
