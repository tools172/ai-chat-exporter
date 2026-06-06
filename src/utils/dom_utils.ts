/**
 * @fileoverview DOM 工具类 — TypeScript 版
 *
 * 提供结构指纹、容器发现、角色推断等通用 DOM 操作。
 * 全部静态方法，不依赖实例状态。
 */

import type { MessageRole, MessageDiscoveryResult, SiteId } from '../core/types';

export class DomUtils {
  /** 获取元素结构指纹签名 */
  static getStructuralSignature(element: Node, maxDepth = 5): string {
    if (maxDepth <= 0 || element.nodeType !== Node.ELEMENT_NODE) return '';
    const el = element as HTMLElement;
    const children = Array.from(el.children);
    if (children.length === 0) return el.tagName;

    const sigs = children
      .map(c => this.getStructuralSignature(c, maxDepth - 1))
      .filter(s => s.length > 0);

    const aggregated = this.aggregateSignatures(sigs);
    return `${el.tagName}>${aggregated.join('+')}`;
  }

  private static aggregateSignatures(sigs: string[]): string[] {
    if (sigs.length === 0) return [];
    const result: string[] = [];
    let count = 1;
    for (let i = 1; i <= sigs.length; i++) {
      if (i < sigs.length && sigs[i] === sigs[i - 1]) {
        count++;
      } else {
        result.push(count > 1 ? `${count}*${sigs[i - 1]}` : sigs[i - 1]);
        count = 1;
      }
    }
    return result;
  }

  /** 查找主对话容器 */
  static findChatContainer(): HTMLElement {
    for (const sel of ['[role="log"]', '[role="list"]', '[role="feed"]', '[role="main"]']) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el && (el.textContent?.length ?? 0) > 100) return el;
    }

    const scrollables: Array<{ el: HTMLElement; score: number }> = [];
    document.querySelectorAll<HTMLElement>('*').forEach(el => {
      const style = getComputedStyle(el);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        const rect = el.getBoundingClientRect();
        if (rect.width > 200 && rect.height > 300) {
          scrollables.push({
            el,
            score: rect.width * rect.height * Math.log((el.textContent?.length ?? 0) + 1)
          });
        }
      }
    });
    scrollables.sort((a, b) => b.score - a.score);
    if (scrollables.length > 0) return scrollables[0].el as HTMLElement;

    return document.querySelector('main') ?? document.querySelector('article') ?? document.body;
  }

  /** 发现容器中的消息元素模式 */
  static discoverMessageElements(container: HTMLElement): MessageDiscoveryResult {
    const children = Array.from(container.children) as HTMLElement[];
    if (children.length < 2) return { elements: [], signature: '', confidence: 0 };

    const sigMap = new Map<string, HTMLElement[]>();
    children.forEach(child => {
      const sig = this.getStructuralSignature(child, 4);
      if (!sigMap.has(sig)) sigMap.set(sig, []);
      sigMap.get(sig)!.push(child);
    });

    const valid = Array.from(sigMap.entries())
      .filter(([, els]) => {
        const avg = els.reduce((s, e) => s + (e.textContent?.length ?? 0), 0) / els.length;
        return avg > 5;
      })
      .sort((a, b) => b[1].length - a[1].length);

    if (valid.length === 0) return { elements: [], signature: '', confidence: 0 };
    const [sig, els] = valid[0];
    return { elements: els, signature: sig, confidence: Math.round((els.length / children.length) * 100) / 100 };
  }

  /** 通过视觉样式推断角色 */
  static inferRoleByStyle(element: HTMLElement): MessageRole | 'unknown' {
    const dataRole = element.getAttribute('data-role') ??
                     element.getAttribute('data-sender') ??
                     element.getAttribute('data-message-role');
    if (dataRole) {
      const l = dataRole.toLowerCase();
      if (/user|human/.test(l)) return 'user';
      if (/assistant|ai|bot|model/.test(l)) return 'assistant';
    }

    const cls = (element.className || '').toLowerCase();
    if (/\b(user|human|sent|self|question)\b/.test(cls)) return 'user';
    if (/\b(assistant|ai|bot|reply|answer|model|received)\b/.test(cls)) return 'assistant';

    const style = getComputedStyle(element);
    const ml = parseFloat(style.marginLeft) || 0;
    const mr = parseFloat(style.marginRight) || 0;
    if (ml > mr * 2 && ml > 50) return 'user';
    if (mr > ml * 2 && mr > 50) return 'assistant';

    const bg = style.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      const rgb = bg.match(/[\d.]+/g);
      if (rgb && rgb.length >= 3) {
        const brightness = (parseFloat(rgb[0]) * 299 + parseFloat(rgb[1]) * 587 + parseFloat(rgb[2]) * 114) / 1000;
        if (brightness < 180) return 'user';
        if (brightness < 252) return 'assistant';
      }
    }

    if (element.querySelector('img[class*="avatar"], [class*="avatar"] img, img[alt*="AI"]'))
      return 'assistant';

    return 'unknown';
  }

  static detectSite(): SiteId {
    const hostname = window.location.hostname;
    const map: [string, SiteId][] = [
      ['chat.deepseek.com', 'deepseek'],
      ['tongyi.aliyun.com', 'qwen'],
      ['kimi.moonshot.cn', 'kimi'],
      ['doubao.com', 'doubao'],
      ['gemini.google.com', 'gemini'],
    ];
    for (const [domain, site] of map) {
      if (hostname.includes(domain)) return site;
    }
    return 'unknown';
  }

  static cleanText(text: string | null | undefined): string {
    if (!text) return '';
    return text
      .replace(/ /g, ' ')
      .replace(/\r\n/g, '\n').replace(/\r/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  static getInnerHTML(element: HTMLElement): string {
    return (element.shadowRoot ?? element).innerHTML;
  }
}
