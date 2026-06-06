/**
 * @fileoverview 通用结构分析提取器 (L2) — TypeScript
 *
 * 不依赖具体 class 名，使用 DOM 结构指纹 + 视觉启发式进行通用消息提取。
 * 当 L1 站点专用提取器失效时自动接管。
 */

import type { MessageRole } from '../core/types';
import { BaseExtractor } from './base_extractor';
import { Message } from '../core/message';
import { DomUtils } from '../utils/dom_utils';

export class StructuralExtractor extends BaseExtractor {
  private roleStats: Record<string, number> = { user: 0, assistant: 0 };

  constructor() {
    super();
    this._name = '结构分析器 (L2)';
    this._layer = 'L2';
  }

  protected async preExtract(): Promise<void> {
    console.log(`[${this._name}] Starting structural analysis...`);
    this.roleStats = { user: 0, assistant: 0 };
  }

  protected async extractMessages(container: HTMLElement): Promise<Message[]> {
    const { elements, signature, confidence } = DomUtils.discoverMessageElements(container);
    console.log(`[${this._name}] Pattern: "${signature}" (${elements.length} els, ${(confidence * 100).toFixed(1)}% conf)`);

    if (elements.length === 0) throw new Error('Structural analysis found no message elements');
    if (confidence < 0.3) console.warn(`[${this._name}] Low confidence: ${(confidence * 100).toFixed(1)}%`);

    const messages: Message[] = [];
    for (const el of elements) {
      try {
        const role = this.detectRole(el);
        const content = this.extractContent(el);
        if (content.textContent.length < 2) continue;
        messages.push(new Message({ role, content: content.textContent, htmlContent: content.htmlContent, attachments: content.attachments }));
        this.roleStats[role] = (this.roleStats[role] || 0) + 1;
      } catch (err) { console.warn(`[${this._name}] Skip:`, err); }
    }

    this.validateRoleDistribution();
    console.log(`[${this._name}] Extracted ${messages.length} msgs (u:${this.roleStats.user}, a:${this.roleStats.assistant})`);
    return messages;
  }

  protected detectRole(element: HTMLElement): MessageRole {
    const dr = element.getAttribute('data-role') ??
               element.getAttribute('data-sender') ??
               element.getAttribute('data-message-role');
    if (dr) {
      const l = dr.toLowerCase();
      if (/user|human|you/.test(l)) return 'user';
      if (/assistant|ai|bot|model|reply/.test(l)) return 'assistant';
    }

    const cls = (element.className || '').toLowerCase();
    if (/\b(user|human|sent|self|question|you)\b/.test(cls)) return 'user';
    if (/\b(assistant|ai|bot|reply|answer|model|received)\b/.test(cls)) return 'assistant';

    const style = getComputedStyle(element);
    const parentStyle = element.parentElement ? getComputedStyle(element.parentElement) : null;

    const ml = parseFloat(style.marginLeft) || 0;
    const mr = parseFloat(style.marginRight) || 0;
    if (ml > mr * 2 && ml > 50) return 'user';
    if (mr > ml * 2 && mr > 50) return 'assistant';

    if (parentStyle?.display === 'flex') {
      if (parentStyle.justifyContent.includes('flex-end') || parentStyle.justifyContent.includes('end')) return 'user';
      if (parentStyle.justifyContent.includes('flex-start') || parentStyle.justifyContent.includes('start')) return 'assistant';
    }

    if (element.querySelector('img[src*="avatar"], img[src*="logo"], img[class*="avatar"], [class*="avatar"] img, img[alt*="AI"]')) {
      return 'assistant';
    }

    const bg = style.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      const rgb = bg.match(/[\d.]+/g);
      if (rgb && rgb.length >= 3) {
        const brightness = (parseFloat(rgb[0]) * 299 + parseFloat(rgb[1]) * 587 + parseFloat(rgb[2]) * 114) / 1000;
        if (brightness < 180) return 'user';
        if (brightness >= 180 && brightness < 252) return 'assistant';
      }
    }

    return this.inferByAlternation(element);
  }

  private inferByAlternation(element: HTMLElement): MessageRole {
    const known = this.roleStats.user + this.roleStats.assistant;
    if (known === 0) {
      const container = this.findContainer();
      if (container) {
        const idx = Array.from(container.children).indexOf(element);
        return idx % 2 === 0 ? 'user' : 'assistant';
      }
      return 'assistant';
    }
    return this.roleStats.user > this.roleStats.assistant ? 'assistant' : 'user';
  }

  private validateRoleDistribution(): void {
    const total = this.roleStats.user + this.roleStats.assistant;
    if (total === 0) return;
    const ratio = this.roleStats.user / total;
    if (ratio === 1 || ratio === 0) {
      console.warn(`[${this._name}] All msgs classified as single role! Heuristic may have failed.`);
    }
  }
}
