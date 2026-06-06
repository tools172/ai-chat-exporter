/**
 * @fileoverview 千问 / Kimi / 豆包 / Gemini L1 提取器 (TypeScript)
 *
 * 每个站点一个类，继承 BaseExtractor，覆写站点特定的选择器和逻辑。
 */

import type { MessageRole } from '../core/types';
import { BaseExtractor } from './base_extractor';
import { Message } from '../core/message';
import { DomUtils } from '../utils/dom_utils';

// ═══════════════════ 千问 (Qwen) ═══════════════════

export class QwenExtractor extends BaseExtractor {
  constructor() { super(); this._name = '通义千问 (L1)'; this._layer = 'L1'; }

  protected async preExtract(): Promise<void> { await this.sleep(500); }

  protected findContainer(): HTMLElement | null {
    for (const sel of ['[role="list"]', '[class*="chat"] [class*="list"]', '[class*="conversation"]']) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el && el.children.length > 1) return el;
    }
    return super.findContainer();
  }

  protected async extractMessages(container: HTMLElement): Promise<Message[]> {
    const elements = this.findElements(container, ['[role="listitem"]', '[class*="message-item"]', '[class*="chat-item"]']);
    console.log(`[${this._name}] Found ${elements.length} elements`);

    return elements
      .map(el => {
        const role = this.detectRole(el);
        const content = this.extractContent(el);
        return new Message({ role, content: content.textContent, htmlContent: content.htmlContent, attachments: content.attachments });
      })
      .filter(m => m.content.length >= 2);
  }

  protected detectRole(element: HTMLElement): MessageRole {
    const cls = (element.className || '').toLowerCase();
    if (/user|human|sent|self|right/.test(cls)) return 'user';
    if (/assistant|ai|bot|received|left|reply/.test(cls)) return 'assistant';

    const parent = element.parentElement;
    if (parent) {
      const ps = getComputedStyle(parent);
      if (ps.justifyContent.includes('flex-end') || ps.justifyContent.includes('end')) return 'user';
      if (ps.justifyContent.includes('flex-start') || ps.justifyContent.includes('start')) return 'assistant';
    }

    const style = getComputedStyle(element);
    if (style.alignSelf === 'flex-end') return 'user';
    if (style.alignSelf === 'flex-start') return 'assistant';

    return super.detectRole(element);
  }

  private findElements(container: HTMLElement, selectors: string[]): HTMLElement[] {
    for (const sel of selectors) {
      try {
        const els = container.querySelectorAll<HTMLElement>(sel);
        if (els.length > 1) return Array.from(els);
      } catch { /* skip */ }
    }
    const result = DomUtils.discoverMessageElements(container);
    return result.elements.length > 0 ? result.elements : Array.from(container.children) as HTMLElement[];
  }
}

// ═══════════════════ Kimi ═══════════════════

export class KimiExtractor extends BaseExtractor {
  constructor() { super(); this._name = 'Kimi (L1)'; this._layer = 'L1'; }

  protected async preExtract(): Promise<void> { await this.sleep(300); }

  protected findContainer(): HTMLElement | null {
    for (const sel of ['[class*="chat"] [class*="list"]', '[class*="conversation"]', '[class*="message-list"]', 'main [class*="scroll"]']) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el && el.children.length > 1) return el;
    }
    return super.findContainer();
  }

  protected async extractMessages(container: HTMLElement): Promise<Message[]> {
    const elements = this.findElements(container, ['[class*="message"]', '[class*="chat-item"]', '[class*="turn"]']);
    return elements
      .map(el => {
        const role = this.detectRole(el);
        const content = this.extractContent(el);
        return new Message({ role, content: content.textContent, htmlContent: content.htmlContent, attachments: content.attachments });
      })
      .filter(m => m.content.length >= 2);
  }

  protected detectRole(element: HTMLElement): MessageRole {
    const cls = (element.className || '').toLowerCase();
    const dr = element.getAttribute('data-role') ?? element.getAttribute('data-type') ?? element.getAttribute('data-sender');
    if (dr) { const l = dr.toLowerCase(); if (/user|human/.test(l)) return 'user'; if (/assistant|ai|kimi/.test(l)) return 'assistant'; }
    if (/user|human|sent|question|self/.test(cls)) return 'user';
    if (/assistant|ai|bot|reply|answer|received|kimi/.test(cls)) return 'assistant';
    if (element.querySelector('img[alt*="Kimi"], img[src*="logo"], img[src*="avatar"]')) return 'assistant';
    return super.detectRole(element);
  }

  private findElements(container: HTMLElement, selectors: string[]): HTMLElement[] {
    for (const sel of selectors) {
      const els = container.querySelectorAll<HTMLElement>(sel);
      if (els.length > 1) return Array.from(els);
    }
    const result = DomUtils.discoverMessageElements(container);
    return result.elements.length > 0 ? result.elements : Array.from(container.children) as HTMLElement[];
  }
}

// ═══════════════════ 豆包 (Doubao) ═══════════════════

export class DoubaoExtractor extends BaseExtractor {
  constructor() { super(); this._name = '豆包 (L1)'; this._layer = 'L1'; }

  protected async preExtract(): Promise<void> { await this.sleep(500); }

  protected findContainer(): HTMLElement | null {
    for (const sel of ['[role="log"]', '[role="list"]', '[class*="conversation"]', 'main']) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el && el.children.length > 1) return el;
    }
    return super.findContainer();
  }

  protected async extractMessages(container: HTMLElement): Promise<Message[]> {
    const elements = this.findElements(container, ['[role="listitem"]', '[class*="message"]', '[class*="item"]']);
    return elements
      .map(el => {
        const role = this.detectRole(el);
        const content = this.extractContent(el);
        return new Message({ role, content: content.textContent, htmlContent: content.htmlContent, attachments: content.attachments });
      })
      .filter(m => m.content.length >= 3);
  }

  protected detectRole(element: HTMLElement): MessageRole {
    const cls = (element.className || '').toLowerCase();
    const dr = element.getAttribute('data-role') ?? element.getAttribute('data-sender');
    if (dr) { const l = dr.toLowerCase(); if (/user|human/.test(l)) return 'user'; if (/assistant|ai|bot/.test(l)) return 'assistant'; }
    if (/user|human|sent|self|right/.test(cls)) return 'user';
    if (/assistant|ai|bot|received|left|reply/.test(cls)) return 'assistant';
    if (element.querySelector('img[class*="avatar"], [class*="avatar"] img')) return 'assistant';
    return super.detectRole(element);
  }

  private findElements(container: HTMLElement, selectors: string[]): HTMLElement[] {
    for (const sel of selectors) {
      try { const els = container.querySelectorAll<HTMLElement>(sel); if (els.length > 1) return Array.from(els); } catch { /* skip */ }
    }
    const result = DomUtils.discoverMessageElements(container);
    return result.elements.length > 0 ? result.elements : Array.from(container.children) as HTMLElement[];
  }
}

// ═══════════════════ Gemini ═══════════════════

export class GeminiExtractor extends BaseExtractor {
  constructor() { super(); this._name = 'Gemini (L1)'; this._layer = 'L1'; }

  protected async preExtract(): Promise<void> {
    ['[class*="show-more"]', '[class*="expand"]', '[aria-expanded="false"]'].forEach(sel => {
      document.querySelectorAll<HTMLElement>(sel).forEach(btn => { try { btn.click(); } catch { /* */ } });
    });
    await this.sleep(500);
  }

  protected findContainer(): HTMLElement | null {
    for (const sel of ['[role="main"]', '[role="log"]', 'main']) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) return el;
    }
    return super.findContainer();
  }

  protected async extractMessages(container: HTMLElement): Promise<Message[]> {
    const elements = this.findElements(container, [
      'gemini-message', 'message-content', '[role="listitem"]',
      '[data-message-role]', '[class*="message"]', '[class*="response"]'
    ]);
    return elements
      .map(el => {
        const role = this.detectRole(el);
        const text = this.getDeepTextContent(el);
        const content = this.extractContent(el);
        return new Message({ role, content: DomUtils.cleanText(text || content.textContent), htmlContent: content.htmlContent, attachments: content.attachments });
      })
      .filter(m => m.content.length >= 3);
  }

  protected detectRole(element: HTMLElement): MessageRole {
    const dr = element.getAttribute('data-message-role') ??
               element.getAttribute('data-role') ??
               element.getAttribute('data-sender');
    if (dr) {
      const l = dr.toLowerCase();
      if (l === 'user' || l === 'human') return 'user';
      if (l === 'model' || l === 'assistant' || l === 'gemini') return 'assistant';
    }

    const tag = element.tagName.toLowerCase();
    if (tag.includes('user')) return 'user';
    if (tag.includes('model') || tag.includes('assistant') || tag.includes('response')) return 'assistant';

    const cls = (element.className || '').toLowerCase();
    if (/user|human|sent|you|self/.test(cls)) return 'user';
    if (/assistant|model|gemini|bot|received|reply/.test(cls)) return 'assistant';

    return super.detectRole(element);
  }

  private findElements(container: HTMLElement, selectors: string[]): HTMLElement[] {
    for (const sel of selectors) {
      try { const els = container.querySelectorAll<HTMLElement>(sel); if (els.length > 1) return Array.from(els); } catch { /* skip */ }
    }
    const result = DomUtils.discoverMessageElements(container);
    return result.elements.length > 0 ? result.elements : Array.from(container.children) as HTMLElement[];
  }

  private getDeepTextContent(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    let text = '';
    if (el.shadowRoot) for (const c of Array.from(el.shadowRoot.childNodes)) text += this.getDeepTextContent(c);
    for (const c of Array.from(el.childNodes)) text += this.getDeepTextContent(c);
    return text;
  }
}
