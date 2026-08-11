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
      ['qianwen.com', 'qwen'],
      ['qwen.ai', 'qwen'],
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
      .replace(/ /g, ' ')                       // &nbsp; → 普通空格
      .replace(/\r\n/g, '\n').replace(/\r/g, '\n')  // 统一换行符
      .replace(/\n{2,}/g, '\n\n')               // 2+ 连续空行 → 1 个空行
      .trim();
  }

  /**
   * 渲染感知的文本提取 —— 模拟浏览器空白折叠行为
   *
   * textContent 会保留 HTML 源码中所有嵌套缩进的空格和换行，
   * 但浏览器渲染时块级元素之间的空白会被折叠。
   * 本方法遍历 DOM 树，按渲染规则生成文本：
   * - 块级元素（div,p,h1-h6,li,...）→ 内容前后换行
   * - 内联元素（span,a,b,...）→ 内容拼接，连续空白折叠为一个空格
   * - <pre>/<code> → 保留原始格式
   * - 隐藏元素（display:none, hidden, aria-hidden）→ 跳过
   */
  static getRenderedText(element: HTMLElement): string {
    const BLOCK_TAGS = new Set([
      'div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'li', 'section', 'article', 'header', 'footer', 'nav',
      'main', 'table', 'tr', 'ul', 'ol', 'blockquote', 'hr',
      'br', 'pre', 'form', 'fieldset'
    ]);

    const lines: string[] = [];
    const inlineBuffer: string[] = [];

    const flushInline = () => {
      const text = inlineBuffer.join('').replace(/\s+/g, ' ').trim();
      if (text) lines.push(text);
      inlineBuffer.length = 0;
    };

    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        inlineBuffer.push(node.textContent || '');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      // 隐藏元素跳过（含屏幕阅读器专用标签）
      if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return;
      const cls = (el.className || '').toLowerCase();
      if (cls.includes('cdk-visually-hidden') || cls.includes('screen-reader')) return;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return;

      // <pre>/<code> 保留原始格式
      if (tag === 'pre' || tag === 'code') {
        flushInline();
        lines.push((el.textContent || '').replace(/\t/g, '    ').trimEnd());
        return;
      }

      // <br> 强制换行
      if (tag === 'br') {
        flushInline();
        return;
      }

      const isBlock = BLOCK_TAGS.has(tag);
      if (isBlock) flushInline();

      // 遍历子节点（含 Shadow DOM）
      if ((el as any).shadowRoot) {
        for (const child of Array.from((el as any).shadowRoot.childNodes) as Node[]) {
          walk(child);
        }
      }
      for (const child of Array.from(el.childNodes) as Node[]) {
        walk(child);
      }

      if (isBlock) flushInline();
    };

    walk(element);
    flushInline();

    return lines.join('\n').trim();
  }

  static getInnerHTML(element: HTMLElement): string {
    return (element.shadowRoot ?? element).innerHTML;
  }
}
