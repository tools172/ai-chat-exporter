/**
 * @fileoverview 通用虚拟列表爬虫 (TypeScript)
 *
 * 现代 AI 聊天站点普遍用虚拟列表渲染消息：DOM 里只保留可见窗口内的条目，
 * 滚走即被回收。因此「抓当前 DOM」永远只能拿到一小段。
 *
 * 本爬虫从列表顶部逐步滚到底部，每滚一步对当前可见条目做一次快照，
 * 按稳定 key 去重，首次见到某条目时才调用 extract() 抽取其内容，
 * 从而累积出完整、有序（顶→底即时间顺序）的消息列表。
 */

export interface CrawlOptions<T> {
  /** 起始容器（消息容器），爬虫会从中定位真正可滚动的元素 */
  container: HTMLElement;
  /** 虚拟列表条目选择器，例如 '[data-virtual-list-item-key]' */
  itemSelector: string;
  /** 稳定 key 属性名，例如 'data-virtual-list-item-key' */
  keyAttribute: string;
  /** 对单个条目的内容抽取（返回 null 表示跳过该条） */
  extract: (item: HTMLElement) => T | null;
  /** 每次滚动步长（px） */
  step?: number;
  /** 每步滚动后等待渲染的时间（ms） */
  waitAfterStep?: number;
  /** 最大滚动步数（防死循环） */
  maxSteps?: number;
  /** 总超时（ms） */
  timeout?: number;
}

/** 对当前可见条目做一次快照，返回 key → 元素（按 DOM 顺序） */
export function snapshotItems(
  container: HTMLElement,
  itemSelector: string,
  keyAttribute: string
): Map<string, HTMLElement> {
  const seen = new Map<string, HTMLElement>();
  container.querySelectorAll<HTMLElement>(itemSelector).forEach(item => {
    const key = item.getAttribute(keyAttribute);
    if (key && !seen.has(key)) seen.set(key, item);
  });
  return seen;
}

/** 定位真正可滚动的元素：自身 → 祖先 → 后代 → 兜底返回自身 */
export function findScrollable(container: HTMLElement): HTMLElement {
  if (isScrollable(container)) return container;

  let el = container.parentElement;
  while (el) {
    if (isScrollable(el)) return el;
    el = el.parentElement;
  }

  for (const c of Array.from(container.querySelectorAll<HTMLElement>('*'))) {
    if (isScrollable(c)) return c;
  }

  return container;
}

function isScrollable(el: HTMLElement): boolean {
  const style = getComputedStyle(el);
  return (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
    el.scrollHeight > el.clientHeight + 50;
}

function setScrollTop(el: HTMLElement, top: number): void {
  try {
    if (typeof (el as any).scrollTo === 'function') {
      (el as any).scrollTo({ top, behavior: 'instant' });
    }
  } catch { /* jsdom 无布局，忽略 */ }
  el.scrollTop = top;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function snapshot<T>(
  scroller: HTMLElement,
  seen: Map<string, T>,
  itemSelector: string,
  keyAttribute: string,
  extract: (item: HTMLElement) => T | null
): void {
  snapshotItems(scroller, itemSelector, keyAttribute).forEach((item, key) => {
    if (seen.has(key)) return;
    try {
      const value = extract(item);
      if (value != null) seen.set(key, value);
    } catch { /* 单条抽取失败不影响整体 */ }
  });
}

/**
 * 从顶部滚到底部，累积去重后的条目。
 * 返回的数组顺序即首次出现顺序（顶→底 = 时间正序）。
 */
export async function crawlVirtualList<T>(options: CrawlOptions<T>): Promise<T[]> {
  const {
    container,
    itemSelector,
    keyAttribute,
    extract,
    step = 200,
    waitAfterStep = 150,
    maxSteps = 2000,
    timeout = 120000,
  } = options;

  const scroller = findScrollable(container);
  const seen = new Map<string, T>();
  const start = Date.now();

  // 先滚到顶部，从最早的消息开始
  setScrollTop(scroller, 0);
  await sleep(waitAfterStep);
  snapshot(scroller, seen, itemSelector, keyAttribute, extract);

  let steps = 0;
  while (steps < maxSteps) {
    const bottom = scroller.scrollHeight - scroller.clientHeight;
    const current = scroller.scrollTop;
    if (current + scroller.clientHeight >= bottom - 1) break;

    setScrollTop(scroller, Math.min(current + step, bottom));
    steps++;
    await sleep(waitAfterStep);
    snapshot(scroller, seen, itemSelector, keyAttribute, extract);

    if (Date.now() - start > timeout) break;
  }

  // 底部再做一次快照，确保末条不丢
  setScrollTop(scroller, scroller.scrollHeight);
  await sleep(waitAfterStep);
  snapshot(scroller, seen, itemSelector, keyAttribute, extract);

  return Array.from(seen.values());
}
