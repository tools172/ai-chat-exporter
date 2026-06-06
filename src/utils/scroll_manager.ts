/**
 * @fileoverview 滚动管理器 (TypeScript)
 *
 * 设计模式：状态模式 — 管理自动滚动的状态转换
 */

import type { ScrollState, ScrollResult, ScrollOptions } from '../core/types';
import { DomUtils } from './dom_utils';

export class ScrollManager {
  private container: HTMLElement | null;
  private maxScrolls: number;
  private scrollStep: number;
  private waitAfterScroll: number;
  private stableWait: number;
  private timeout: number;

  private _state: ScrollState = 'idle';
  private scrollCount = 0;
  private lastMessageCount = 0;
  private stableSince: number | null = null;
  private onProgressCb: ((evt: { state: ScrollState; scrollCount: number; messageCount: number; progress: number }) => void) | null = null;

  constructor(opts: ScrollOptions = {}) {
    this.container = opts.container ?? null;
    this.maxScrolls = opts.maxScrolls ?? 200;
    this.scrollStep = opts.scrollStep ?? 500;
    this.waitAfterScroll = opts.waitAfterScroll ?? 800;
    this.stableWait = opts.stableWait ?? 3000;
    this.timeout = opts.timeout ?? 120000;
  }

  get state(): ScrollState { return this._state; }
  get progress(): number { return Math.min(this.scrollCount / this.maxScrolls, 1); }

  onProgress(cb: (evt: { state: ScrollState; scrollCount: number; messageCount: number; progress: number }) => void): void {
    this.onProgressCb = cb;
  }

  async start(): Promise<ScrollResult> {
    if (this._state === 'scrolling') return { success: false, state: 'scrolling', scrollCount: this.scrollCount };
    this.reset();
    this.transitionTo('scrolling' as ScrollState);

    if (!this.container) this.container = this.findScrollContainer();
    if (!this.container) { this.transitionTo('error' as ScrollState); return { success: false, state: 'error', scrollCount: 0 }; }

    this.lastMessageCount = this.countMessages();
    const startTime = Date.now();

    while ((this._state as string) === 'scrolling' && this.scrollCount < this.maxScrolls) {
      this.doScrollUp(this.scrollStep);
      this.scrollCount++;
      await this.sleep(this.waitAfterScroll);

      const current = this.countMessages();
      if (current > this.lastMessageCount) {
        this.lastMessageCount = current;
        this.stableSince = null;
        this.notifyProgress();
      } else {
        if (this.stableSince === null) this.stableSince = Date.now();
        else if (Date.now() - this.stableSince >= this.stableWait) {
          console.log('[ScrollManager] Stable — reached top');
          this.transitionTo('complete');
          break;
        }
      }

      if (this.container.scrollTop === 0) {
        await this.sleep(this.stableWait);
        if (this.countMessages() === this.lastMessageCount) {
          this.transitionTo('complete');
          break;
        }
      }

      if (Date.now() - startTime > this.timeout) { this.transitionTo('timeout'); break; }
    }

    if (this.scrollCount >= this.maxScrolls && (this._state as string) === 'scrolling') this.transitionTo('complete' as ScrollState);
    return { success: this._state === 'complete', state: this._state, scrollCount: this.scrollCount };
  }

  private doScrollUp(dist: number): void {
    if (this.container) this.container.scrollTo({ top: Math.max(0, this.container.scrollTop - dist), behavior: 'instant' });
  }

  private findScrollContainer(): HTMLElement | null {
    const chat = DomUtils.findChatContainer();
    if (chat) {
      const style = getComputedStyle(chat);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll' || chat.scrollHeight > chat.clientHeight) return chat;
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
      const s = getComputedStyle(el);
      if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 100) return el;
    }
    return null;
  }

  private countMessages(): number {
    if (!this.container) return 0;
    return DomUtils.discoverMessageElements(this.container).elements.length;
  }

  private transitionTo(newState: ScrollState): void {
    this._state = newState;
    console.log(`[ScrollManager] → ${newState} (scrolls: ${this.scrollCount})`);
    this.notifyProgress();
  }

  private notifyProgress(): void {
    this.onProgressCb?.({ state: this._state, scrollCount: this.scrollCount, messageCount: this.lastMessageCount, progress: this.progress });
  }

  private reset(): void {
    this._state = 'idle'; this.scrollCount = 0; this.lastMessageCount = 0; this.stableSince = null;
  }

  private sleep(ms: number): Promise<void> { return new Promise(r => setTimeout(r, ms)); }
}
