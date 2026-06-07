/**
 * @fileoverview 千问 / Kimi / 豆包 / Gemini L1 提取器 (TypeScript)
 *
 * 每个站点一个类，继承 BaseExtractor，覆写站点特定的选择器和逻辑。
 */

import type { MessageRole } from '../core/types';
import { BaseExtractor } from './base_extractor';
import { Message, Attachment } from '../core/message';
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

  // ── 选择器：基于真实 Gemini DOM（Angular 自定义元素）──

  private static readonly CONTAINERS = [
    '#chat-history',
    'infinite-scroller',
    '.chat-history-scroll-container',
    '.conversation-container',
    '[role="main"]',
    'main'
  ];

  private static readonly MSG_SELECTORS = [
    'model-response, user-query',
    'model-response',
    'user-query',
    '[class*="model-response"], [class*="user-query"]',
    '.conversation-container > *'
  ];

  // ── 前置处理 ──

  protected async preExtract(): Promise<void> {
    // 不点击任何元素，避免误触"重试"/"重新生成"/导航等按钮
    // 折叠内容通过 getDeepTextContent() 穿透 Shadow DOM 获取完整文本
    await this.sleep(300);
  }

  // ── 对话存在性检查 ──

  private hasConversation(): boolean {
    try {
      return document.querySelector('user-query') !== null ||
             document.querySelector('model-response') !== null ||
             document.querySelector('.conversation-container') !== null;
    } catch { return false; }
  }

  // ── 容器 ──

  protected findContainer(): HTMLElement | null {
    if (!this.hasConversation()) {
      throw new Error('未检测到 Gemini 对话内容（页面无 user-query 或 model-response 元素）。请确保已进入对话页面。');
    }
    for (const sel of GeminiExtractor.CONTAINERS) {
      try {
        const el = document.querySelector<HTMLElement>(sel);
        if (el && el.children.length > 0) {
          console.log(`[${this._name}] Found container via: "${sel}"`);
          return el;
        }
      } catch { /* skip */ }
    }
    return super.findContainer();
  }

  // ── 提取消息 ──

  protected async extractMessages(container: HTMLElement): Promise<Message[]> {
    const elements = this.findElements(container, GeminiExtractor.MSG_SELECTORS);
    console.log(`[${this._name}] Found ${elements.length} message elements`);

    return elements
      .map(el => {
        const role = this.detectRole(el);
        const content = this.extractContent(el);
        return new Message({ role, content: content.textContent, htmlContent: content.htmlContent, attachments: content.attachments });
      })
      .filter(m => m.content.length >= 3);
  }

  // ── 角色判断：标签名优先 ──

  protected detectRole(element: HTMLElement): MessageRole {
    // 策略1：Gemini 自定义元素标签名最可靠
    const tag = element.tagName.toLowerCase();
    if (tag === 'user-query') return 'user';
    if (tag === 'model-response') return 'assistant';

    // 策略2：data 属性
    const dr = element.getAttribute('data-message-role') ??
               element.getAttribute('data-role') ??
               element.getAttribute('data-sender');
    if (dr) {
      const l = dr.toLowerCase();
      if (l === 'user' || l === 'human') return 'user';
      if (l === 'model' || l === 'assistant' || l === 'gemini') return 'assistant';
    }

    // 策略3：标签名包含推断
    if (tag.includes('user')) return 'user';
    if (tag.includes('model') || tag.includes('assistant') || tag.includes('response')) return 'assistant';

    // 策略4：class 名（SVG-safe）
    const cls = this.safeGetClass(element);
    if (/user|human|sent|you|self/.test(cls)) return 'user';
    if (/assistant|model|gemini|bot|received|reply/.test(cls)) return 'assistant';

    // 策略5：助手消息可能包含搜索引用
    if (element.querySelector('[class*="source"]')) return 'assistant';

    return super.detectRole(element);
  }

  // ── 内容提取：避免截断 ──

  protected extractContent(element: HTMLElement): { textContent: string; htmlContent: string; attachments: Attachment[] } {
    const clone = element.cloneNode(true) as HTMLElement;

    // 移除 UI 噪音
    ['button', '[role="button"]', '[class*="toolbar"]', '[class*="action"]', '[class*="menu"]',
     '[class*="footer"]', '[class*="feedback"]', '[class*="rating"]', 'nav', 'header'].forEach(sel => {
      clone.querySelectorAll(sel).forEach(n => n.remove());
    });

    // 处理代码执行输出
    clone.querySelectorAll('[class*="execution"]').forEach(exec => {
      const output = exec.textContent?.trim();
      if (output) {
        const pre = document.createElement('pre');
        pre.textContent = `[代码执行输出]\n${output}`;
        exec.replaceWith(pre);
      }
    });

    // 获取完整渲染文本
    const fullText = DomUtils.getRenderedText(clone);

    // 尝试找内容区，但必须验证它包含大部分文本（>=80%），否则用完整文本
    const contentAreaSels = [
      '.markdown.markdown-main-panel',
      '[id*="model-response-message-content"]',
      'message-content',
      '.query-text',
      'user-query-content',
      '[class*="markdown"]',
      '[class*="content"]'
    ];

    let contentEl: HTMLElement = clone;
    for (const sel of contentAreaSels) {
      try {
        const found = clone.querySelector<HTMLElement>(sel);
        if (found) {
          const foundText = DomUtils.getRenderedText(found);
          if (foundText.length > 30 && foundText.length >= fullText.length * 0.8) {
            contentEl = found;
            break;
          }
        }
      } catch { /* skip */ }
    }

    return {
      textContent: DomUtils.cleanText(
        contentEl === clone ? fullText : DomUtils.getRenderedText(contentEl)
      ),
      htmlContent: contentEl.innerHTML ?? '',
      attachments: this.extractAttachments(element)
    };
  }

  // ── 辅助方法 ──

  /** 查找消息元素，带去重 */
  private findElements(container: HTMLElement, selectors: string[]): HTMLElement[] {
    for (const sel of selectors) {
      try {
        const all = Array.from(container.querySelectorAll<HTMLElement>(sel));
        if (all.length > 1) {
          // 去重：过滤嵌套的内层匹配
          const keep = all.filter(el => !all.some(other => other !== el && other.contains(el)));
          if (keep.length > 1) {
            console.log(`[${this._name}] Found ${keep.length} elements via "${sel}" (filtered from ${all.length})`);
            return keep;
          }
        }
      } catch { /* skip */ }
    }

    // 结构指纹发现
    const result = DomUtils.discoverMessageElements(container);
    if (result.elements.length > 0) {
      const geminiEls = result.elements.filter(el => {
        const t = el.tagName.toLowerCase();
        return t === 'user-query' || t === 'model-response';
      });
      if (geminiEls.length > 0 || result.confidence > 0.5) {
        return result.elements;
      }
    }

    // 最后回退：验证包含 Gemini 元素
    const children = Array.from(container.children) as HTMLElement[];
    const hasGemini = children.some(el => {
      const t = el.tagName.toLowerCase();
      return t === 'user-query' || t === 'model-response';
    });
    return hasGemini ? children : [];
  }

  /** SVG-safe className */
  private safeGetClass(el: HTMLElement): string {
    const cn = (el as any).className;
    if (typeof cn === 'string') return cn.toLowerCase();
    if (cn && typeof (cn as any).baseVal === 'string') return (cn as any).baseVal.toLowerCase();
    return (el.getAttribute('class') ?? '').toLowerCase();
  }

  /** 深层文本提取（穿透 Shadow DOM） */
  private getDeepTextContent(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    let text = '';
    if ((el as any).shadowRoot) for (const c of Array.from((el as any).shadowRoot.childNodes) as Node[]) text += this.getDeepTextContent(c);
    for (const c of Array.from(el.childNodes)) text += this.getDeepTextContent(c);
    return text;
  }
}
