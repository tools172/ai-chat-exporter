/**
 * @fileoverview DeepSeek 提取器 (L1) — TypeScript
 *
 * 支持：聊天页面 (/c/) + 分享页面 (/share/, /a/chat/s/)
 * 分享页面使用 CSS Modules hash class，需内容启发式角色识别
 */

import type { MessageRole } from '../core/types';
import { BaseExtractor } from './base_extractor';
import { Message } from '../core/message';
import { DomUtils } from '../utils/dom_utils';
import { crawlVirtualList } from '../utils/virtual_list_crawler';
import { getDeepSeekApiExtraction, type DeepSeekApiResult } from './deepseek_api';

// ═══════════════════════════ 选择器配置 ═══════════════════════════

const SEL = {
  containers: [
    '[class*="chat"] [class*="list"]', '[class*="conversation"]',
    '[class*="message-list"]', '[class*="chat-container"]',
    '[class*="share"] [class*="content"]', 'article', 'main'
  ],
  messages: [
    '[class*="ds-message"]', '[class*="message"]', '[class*="chat-item"]',
    '[class*="turn"]', '[class*="section"]', '[data-role]'
  ],
  userMarkers: ['user', 'human', 'sent', 'question'],
  assistantMarkers: [
    'assistant', 'ds-assistant-message-main-content', 'ds-markdown',
    'ai', 'bot', 'reply', 'answer', 'received', 'deepseek'
  ],
  thinkingRegion: ['[class*="thinking"]', '[class*="reasoning"]', '[class*="thought"]'],
  contentArea: ['[class*="content"]', '[class*="text"]', '[class*="body"]', '[class*="markdown"]'],
  excludeSelectors: [
    'button', '[role="button"]', '[class*="toolbar"]', '[class*="action"]',
    '[class*="code-header"]', '[class*="copy-btn"]', 'nav', 'header'
  ],
  codeUITextPatterns: [
    /\b(text|html|css|js|javascript|python|bash|shell|json|yaml|xml|sql|java|go|rust|cpp|typescript|php|ruby|swift|kotlin)\s*$/gim,
    /^(复制下载|复制|下载|copy|download)\s*$/gim,
    /(text|html|css|js|javascript|python|bash|shell|json|yaml|xml|sql|java|go|rust|cpp|typescript|php|ruby|swift|kotlin)(复制下载|复制|下载|copy|download)/gi
  ]
};

// ═══════════════════════════ DeepSeek 提取器 ═══════════════════════════

export class DeepSeekExtractor extends BaseExtractor {
  /** 接口兜底返回的标题（优先于 document.title 使用） */
  private apiTitle: string | null = null;

  constructor() {
    super();
    this._name = 'DeepSeek (L1)';
    this._layer = 'L1';
    // DeepSeek 用虚拟列表，滚动累积由本提取器自行完成，跳过 pipeline 的通用自动滚动
    this.handlesOwnScroll = true;
  }

  isSharePage(): boolean {
    return /\/share\//.test(window.location.pathname) ||
           /\/a\/chat\/s\//.test(window.location.pathname);
  }

  // ── L1 标题提取 ──

  protected extractTitle(_messages: Message[]): string | null {
    if (this.apiTitle && this.apiTitle.length > 1) {
      console.log(`[${this._name}] L1 title (api): "${this.apiTitle}"`);
      return this.apiTitle;
    }
    try {
      const dt = document.title || '';
      if (dt === 'DeepSeek' || dt === 'DeepSeek - 探索未至之境' || dt.includes('探索未至之境')) {
        return null; // 通用标题 → 降级
      }
      const cleaned = dt.replace(/\s*[-–—]\s*DeepSeek\s*$/i, '').trim();
      if (cleaned.length > 1) {
        console.log(`[${this._name}] L1 title: "${cleaned}"`);
        return cleaned;
      }
    } catch { /* DOM 不可用 */ }
    return super.extractTitle(_messages);
  }

  // ── 钩子实现 ──

  protected async preExtract(): Promise<void> {
    console.log(`[${this._name}] Pre-extraction${this.isSharePage() ? ' (share page)' : ''}...`);
    this.expandThinkingSections();
  }

  protected findContainer(): HTMLElement | null {
    for (const sel of SEL.containers) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el && el.children.length > 1) {
        console.log(`[${this._name}] Container: "${sel}"`);
        return el;
      }
    }
    return super.findContainer();
  }

  protected async extractMessages(container: HTMLElement): Promise<Message[]> {
    // ── 1. DOM 主线（虚拟列表走滚动累积，否则走静态 DOM）──
    let domMessages: Message[] = [];
    try {
      domMessages = await this.extractFromDom(container);
    } catch (err) {
      console.warn(`[${this._name}] DOM extraction failed:`, err);
    }
    console.log(`[${this._name}] DOM extracted ${domMessages.length} msgs`);

    // ── 2. 接口完整性校验 / 兜底 ──
    let apiResult: DeepSeekApiResult | null = null;
    try {
      apiResult = await getDeepSeekApiExtraction();
    } catch (err) {
      console.warn(`[${this._name}] API extraction failed:`, err);
    }

    if (apiResult) {
      if (apiResult.title) this.apiTitle = apiResult.title;
      console.log(`[${this._name}] API extracted ${apiResult.messages.length} msgs`);
      if (apiResult.messages.length > domMessages.length) {
        console.log(`[${this._name}] API has more msgs (${apiResult.messages.length} > ${domMessages.length}), using API result`);
        return apiResult.messages;
      }
    }

    if (domMessages.length === 0) throw new Error('No messages extracted');
    return domMessages;
  }

  /** DOM 提取入口：虚拟列表 → 滚动累积；否则 → 静态 DOM 提取 */
  private async extractFromDom(container: HTMLElement): Promise<Message[]> {
    const hasVirtualList = container.querySelectorAll<HTMLElement>('[data-virtual-list-item-key]').length > 0;
    if (hasVirtualList) return this.crawlVirtualList(container);
    return this.extractFromStaticDom(container);
  }

  /** 滚动虚拟列表，按 data-virtual-list-item-key 去重累积全量消息 */
  private async crawlVirtualList(container: HTMLElement): Promise<Message[]> {
    console.log(`[${this._name}] Virtual list detected, crawling...`);
    return crawlVirtualList<Message>({
      container,
      itemSelector: '[data-virtual-list-item-key]',
      keyAttribute: 'data-virtual-list-item-key',
      extract: item => this.extractMessageFromItem(item)
    });
  }

  /** 从单个虚拟列表条目抽取消息（复用角色识别 + 内容提取） */
  private extractMessageFromItem(item: HTMLElement): Message | null {
    const msgEl = item.querySelector<HTMLElement>('.ds-message') ?? item;
    const role = this.detectRole(msgEl);
    const content = this.extractContent(msgEl);
    if (content.textContent.length < 3) return null;
    return new Message({ role, content: content.textContent, htmlContent: content.htmlContent, attachments: content.attachments });
  }

  /** 静态 DOM 提取（保留原逻辑，供非虚拟列表页面与测试 fixture 使用） */
  private async extractFromStaticDom(container: HTMLElement): Promise<Message[]> {
    const elements = this.findMessageElements(container);
    console.log(`[${this._name}] Found ${elements.length} elements`);

    const messages: Message[] = [];
    for (const el of elements) {
      try {
        const role = this.detectRole(el);
        const content = this.extractContent(el);
        if (content.textContent.length < 3) continue;
        messages.push(new Message({ role, content: content.textContent, htmlContent: content.htmlContent, attachments: content.attachments }));
      } catch (err) {
        console.warn(`[${this._name}] Skip element:`, err);
      }
    }
    return messages;
  }

  /** 安全获取 class 字符串（兼容 SVG 元素——className 不是 string） */
  private safeGetClass(el: Element): string {
    const cn = (el as any).className;
    if (typeof cn === 'string') return cn.toLowerCase();
    if (cn && typeof cn.baseVal === 'string') return cn.baseVal.toLowerCase();
    return (el.getAttribute('class') || '').toLowerCase();
  }

  protected detectRole(element: HTMLElement): MessageRole {
    const ownClass = this.safeGetClass(element);
    const dataRole = element.getAttribute('data-role') ?? element.getAttribute('data-sender');

    // 收集子元素 class（分享页面标记在子元素上）
    const childClasses: string[] = [];
    element.querySelectorAll('*').forEach(c => childClasses.push(this.safeGetClass(c)));
    const allClassText = ownClass + ' ' + childClasses.join(' ');

    if (dataRole) {
      const l = dataRole.toLowerCase();
      if (/user|human/.test(l)) return 'user';
      if (/assistant|ai/.test(l)) return 'assistant';
    }

    for (const m of SEL.userMarkers) { if (ownClass.includes(m)) return 'user'; }
    for (const m of SEL.assistantMarkers) { if (allClassText.includes(m)) return 'assistant'; }

    const labelRole = this.detectRoleByTextLabel(element);
    if (labelRole) return labelRole;

    const contentRole = this.detectRoleByContent(element);
    if (contentRole) return contentRole;

    return super.detectRole(element);
  }

  protected extractContent(element: HTMLElement) {
    const clone = element.cloneNode(true) as HTMLElement;
    SEL.excludeSelectors.forEach(sel => clone.querySelectorAll(sel).forEach(n => n.remove()));
    this.cleanCodeBlockUIText(clone);

    let contentEl: HTMLElement = clone;
    for (const sel of SEL.contentArea) {
      const found = clone.querySelector<HTMLElement>(sel);
      if (found && (found.textContent?.trim().length ?? 0) > 10) { contentEl = found; break; }
    }

    return {
      textContent: DomUtils.cleanText(contentEl.textContent ?? ''),
      htmlContent: contentEl.innerHTML ?? '',
      attachments: this.extractAttachments(element)
    };
  }

  // ── 私有方法 ──

  private findMessageElements(container: HTMLElement): HTMLElement[] {
    // 策略1：DeepSeek 真实类名 ds-message（分享页和聊天页通用）
    const dsMessages = container.querySelectorAll<HTMLElement>('[class*="ds-message"]');
    if (dsMessages.length > 1) {
      console.log(`[${this._name}] Found ${dsMessages.length} ds-message elements`);
      return Array.from(dsMessages);
    }

    // 策略2：回退选择器
    for (const sel of SEL.messages) {
      if (sel === '[class*="ds-message"]') continue;
      const all = Array.from(container.querySelectorAll<HTMLElement>(sel));
      if (all.length > 1) {
        const keep = all.filter(el =>
          !all.some(other => other !== el && other.contains(el))
        );
        console.log(`[${this._name}] Found ${keep.length} via "${sel}" (${all.length} total)`);
        if (keep.length > 1) return keep;
      }
    }

    // 策略3：结构指纹
    const result = DomUtils.discoverMessageElements(container);
    if (result.elements.length > 1) {
      console.log(`[${this._name}] Structural: ${result.elements.length} elements`);
      return result.elements;
    }

    return Array.from(container.children) as HTMLElement[];
  }

  private detectRoleByTextLabel(element: HTMLElement): MessageRole | null {
    const labels = element.querySelectorAll<HTMLElement>(
      'span:first-child, div:first-child, strong:first-child, [class*="label"], [class*="role"], [class*="badge"]'
    );
    const texts: string[] = [];
    labels.forEach(el => { const t = (el.textContent ?? '').trim().toLowerCase(); if (t.length > 1 && t.length < 15) texts.push(t); });
    const firstText = this.getFirstDirectText(element).toLowerCase();
    if (firstText.length > 1 && firstText.length < 15) texts.push(firstText);

    const userLabels = ['用户', 'user', 'human', '我', 'me', '你', 'you'];
    const asstLabels = ['deepseek', '助手', 'assistant', 'ai', 'bot', '回答', '回复'];

    for (const t of texts) {
      if (userLabels.some(l => t === l || t.startsWith(l))) return 'user';
      if (asstLabels.some(l => t === l || t.startsWith(l))) return 'assistant';
    }
    return null;
  }

  private detectRoleByContent(element: HTMLElement): MessageRole | null {
    const text = (element.textContent ?? '').trim();
    const html = element.innerHTML ?? '';
    const len = text.length;
    if (len < 3) return null;

    const asstSignals = [
      html.includes('<pre') || html.includes('<code'),
      html.includes('<table') || html.includes('<th'),
      html.includes('<ol') || html.includes('<ul'),
      html.includes('<blockquote'),
      len > 500,
      /\b(总结|概述|以下|首先|根据|建议|需要注意)\b/.test(text),
      /^\s*(好的|当然|这是|以下是)/.test(text)
    ];
    const asstScore = asstSignals.filter(Boolean).length;

    const userSignals = [
      /[？?]$/.test(text.trim()),
      /^(请|帮我|如何|怎么|什么|为什么|能否|可不|能帮)/.test(text),
      len < 100 && len > 3,
      !html.includes('<pre') && !html.includes('<code') && !html.includes('<table') && !html.includes('<ol'),
      /^[^。！；\n]+$/.test(text.trim())
    ];
    const userScore = userSignals.filter(Boolean).length;

    if (asstScore >= 3 && userScore <= 1) return 'assistant';
    if (userScore >= 3 && asstScore <= 1) return 'user';
    if (asstScore >= 2 && userScore === 0) return 'assistant';
    if (userScore >= 2 && asstScore === 0) return 'user';
    if (len > 300 && asstScore >= 1) return 'assistant';
    if (len < 60 && /[？?]/.test(text)) return 'user';

    return null;
  }

  private getFirstDirectText(element: HTMLElement): string {
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = (node.textContent ?? '').trim();
        if (t) return t;
      }
    }
    return '';
  }

  private expandThinkingSections(): void {
    SEL.thinkingRegion.forEach(sel => {
      document.querySelectorAll<HTMLElement>(sel).forEach(el => {
        el.querySelector<HTMLElement>('button, [role="button"]')?.click();
        el.style.maxHeight = 'none';
        el.style.overflow = 'visible';
      });
    });
  }

  private cleanCodeBlockUIText(root: HTMLElement): void {
    root.querySelectorAll<HTMLElement>('pre, [class*="code"]').forEach(block => {
      block.querySelectorAll<HTMLElement>('button, [class*="toolbar"], [class*="copy"], [class*="header"]')
        .forEach(el => el.remove());
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const textNodes: Text[] = [];
      while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
      textNodes.forEach(tn => {
        let text = tn.textContent ?? '';
        SEL.codeUITextPatterns.forEach(p => { text = text.replace(p, ''); });
        tn.textContent = text;
      });
    });
  }
}
