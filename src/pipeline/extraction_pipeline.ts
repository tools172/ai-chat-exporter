/**
 * @fileoverview 提取管道 (TypeScript)
 *
 * 设计模式：责任链 (Chain of Responsibility)
 * L1 → L2 → L3 自动故障转移
 */

import type { ProgressCallback, ExtractionLayer, SiteId } from '../core/types';
import { IExtractor } from '../core/types';
import { BaseExtractor } from '../extractors/base_extractor';
import { DeepSeekExtractor } from '../extractors/deepseek';
import { QwenExtractor, KimiExtractor, DoubaoExtractor, GeminiExtractor } from '../extractors/site_extractors';
import { StructuralExtractor } from '../extractors/structural_extractor';
import { LLMExtractor } from '../extractors/llm_extractor';
import type { ConversationData } from '../core/types';
import { Conversation } from '../core/conversation';
import { MarkdownExporter } from '../core/exporter';
import { DomUtils } from '../utils/dom_utils';
import { ScrollManager } from '../utils/scroll_manager';
import { detectSite } from '../core/conversation';

interface ChainEntry {
  extractor: BaseExtractor;
  label: string;
}

export interface PipelineResult {
  success: boolean;
  conversation: ConversationData | null;
  usedLayer: string;
  errors: string[];
}

export class ExtractionPipeline {
  private chain: ChainEntry[] = [];
  private listeners: ProgressCallback[] = [];
  private _state: string = 'idle';
  private options: { enableL3: boolean; autoScroll: boolean };

  constructor(options: { enableL3?: boolean; autoScroll?: boolean } = {}) {
    this.options = { enableL3: options.enableL3 !== false, autoScroll: options.autoScroll !== false };
  }

  get state(): string { return this._state; }

  onProgress(cb: ProgressCallback): void { this.listeners.push(cb); }

  async execute(): Promise<PipelineResult> {
    this._state = 'running';
    this.setupChain();

    // 步骤0：自动滚动加载完整历史（处理虚拟滚动/懒加载）
    // 若某个提取器自行处理滚动（如 DeepSeek 虚拟列表滚动累积），则跳过通用滚动
    const selfScroll = this.chain.some(entry => entry.extractor.handlesOwnScroll);
    if (this.options.autoScroll && !selfScroll) {
      this.notify({ phase: 'scroll', message: '正在加载完整对话历史...' });
      try {
        const sm = new ScrollManager();
        sm.onProgress(p => {
          this.notify({ phase: 'scroll', message: `加载历史中... (${p.scrollCount} 次)` });
        });
        const sr = await sm.start();
        console.log(`[Pipeline] Scroll: ${sr.state}, scrolls: ${sr.scrollCount}`);
      } catch (err) {
        console.warn('[Pipeline] Scroll failed (continuing):', err);
      }
    }

    const errors: string[] = [];
    let conversation: ConversationData | null = null;
    let usedLayer = '';
    let terminalError: string | null = null;
    const layerResults: { conversation: ConversationData; usedLayer: string; label: string; qualityScore: number }[] = [];

    for (const { extractor, label } of this.chain) {
      if (terminalError) {
        console.log(`[Pipeline] Skipping ${label} — terminal error: ${terminalError}`);
        break;
      }

      this.notify({ phase: 'extract', message: `Trying ${label}...`, layer: extractor.layer });
      console.log(`[Pipeline] Trying ${label}...`);

      try {
        const result = await extractor.extract();
        if (result.success && result.conversation && !result.conversation.isEmpty) {
          const qualityScore = this.assessQuality(result.conversation);
          console.log(`[Pipeline] ✅ ${label} succeeded (${result.conversation.messageCount} msgs, quality: ${qualityScore}/100)`);

          layerResults.push({
            conversation: result.conversation,
            usedLayer: extractor.layer,
            label,
            qualityScore
          });

          // L1 质量达标 → 直接使用
          if (extractor.layer === 'L1' && qualityScore >= 50) {
            console.log(`[Pipeline] L1 quality OK (${qualityScore}), using L1 result`);
            break;
          }

          // L1 质量不足 → 降级 L2
          if (extractor.layer === 'L1' && qualityScore < 50) {
            console.warn(`[Pipeline] ⚠️ L1 quality LOW (${qualityScore}), trying L2 as fallback...`);
            continue;
          }

          // L2/L3 成功
          break;
        }
        const reason = result.error || 'Empty conversation';
        errors.push(`${label}: ${reason}`);
        console.warn(`[Pipeline] ❌ ${label} failed: ${reason}`);

        if (this.isNoContentError(reason)) {
          terminalError = reason;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${label}: ${msg}`);
        console.warn(`[Pipeline] ❌ ${label} threw: ${msg}`);

        if (this.isNoContentError(msg)) {
          terminalError = msg;
        }
      }
    }

    // 多层结果比较，选最优
    if (layerResults.length > 1) {
      const best = this.pickBest(layerResults);
      conversation = best.conversation;
      usedLayer = best.usedLayer;
    } else if (layerResults.length === 1) {
      conversation = layerResults[0].conversation;
      usedLayer = layerResults[0].usedLayer;
    }

    // 终端错误且无结果
    if (terminalError && !conversation) {
      this._state = 'error';
      this.notify({ phase: 'error', message: terminalError });
      return { success: false, conversation: null, usedLayer: '', errors: [terminalError] };
    }

    if (conversation) {
      this._state = 'done';
      this.notify({ phase: 'done', message: `Success (${usedLayer}, ${conversation!.messageCount} msgs)` });
      return { success: true, conversation: conversation as ConversationData, usedLayer, errors };
    }

    this._state = 'error';
    this.notify({ phase: 'error', message: `All layers failed: ${errors.join('; ')}` });
    return { success: false, conversation: null, usedLayer: '', errors };
  }

  /** 判断是否为终端错误（无对话内容，不可恢复，不应降级到后续层） */
  private isNoContentError(msg: string): boolean {
    return /未检测到.*对话|no conversation|没有.*对话|无.*对话|not.*found|cannot find/i.test(msg);
  }

  /** 质量评估：对提取结果打分（0-100） */
  private assessQuality(conv: ConversationData): number {
    const msgs = conv.messages;
    const total = msgs.length;
    let score = 100;

    const hasUser = msgs.some((m: any) => m.isUser);
    const hasAssistant = msgs.some((m: any) => m.isAssistant);
    if (!hasUser || !hasAssistant) { score -= 50; }

    const avgLen = msgs.reduce((s: number, m: any) => s + m.content.length, 0) / total;
    if (avgLen < 20) { score -= 40; }
    else if (avgLen < 50) { score -= 20; }

    try {
      const container = DomUtils.findChatContainer();
      if (container && container.children.length > 0) {
        const ratio = total / container.children.length;
        if (ratio < 0.3) { score -= 30; }
        else if (ratio < 0.5) { score -= 15; }
      }
    } catch { /* DOM 不可用 */ }

    try {
      const cc = DomUtils.findChatContainer();
      if (cc?.textContent) {
        const pageLen = cc.textContent.trim().length;
        const extLen = msgs.reduce((s: number, m: any) => s + m.content.length, 0);
        if (pageLen > 0) {
          const ratio = extLen / pageLen;
          if (ratio < 0.1) { score -= 40; }
          else if (ratio < 0.3) { score -= 20; }
        }
      }
    } catch { /* DOM 不可用 */ }

    return Math.max(0, score);
  }

  /** 从多层结果中选最优 */
  private pickBest(results: { conversation: ConversationData; usedLayer: string; label: string; qualityScore: number }[]): typeof results[0] {
    const scored = results.map(r => ({
      ...r,
      composite: r.conversation.messageCount * 10 +
        r.conversation.messages.reduce((s: number, m: any) => s + m.content.length, 0) / r.conversation.messageCount +
        r.qualityScore * 2
    }));
    scored.sort((a, b) => b.composite - a.composite);
    return scored[0];
  }

  private setupChain(): void {
    this.chain = [];
    const site = detectSite();

    const l1Map: Record<SiteId, (() => BaseExtractor) | null> = {
      deepseek: () => new DeepSeekExtractor(),
      qwen: () => new QwenExtractor(),
      kimi: () => new KimiExtractor(),
      doubao: () => new DoubaoExtractor(),
      gemini: () => new GeminiExtractor(),
      unknown: null
    };

    const factory = l1Map[site];
    if (factory) this.chain.push({ extractor: factory(), label: `L1 - ${site}` });
    else console.log('[Pipeline] Unknown site, skipping L1');

    this.chain.push({ extractor: new StructuralExtractor(), label: 'L2 - 结构分析' });
    if (this.options.enableL3) this.chain.push({ extractor: new LLMExtractor(), label: 'L3 - LLM' });
  }

  private notify(event: { phase: string; message: string; layer?: string }): void {
    this.listeners.forEach(fn => { try { fn(event as any); } catch { /* */ } });
  }
}

/** 外观模式：快速导出 */
export async function quickExport(): Promise<{ success: boolean; filename?: string; content?: string; usedLayer?: string; error?: string }> {
  const pipeline = new ExtractionPipeline();
  const exporter = new MarkdownExporter();

  return new Promise(resolve => {
    pipeline.execute().then(result => {
      if (result.success && result.conversation) {
        try {
          const { filename, content } = exporter.download(result.conversation as unknown as Conversation);
          resolve({ success: true, filename, content, usedLayer: result.usedLayer });
        } catch (err) {
          resolve({ success: false, error: `Download failed: ${err}` });
        }
      } else {
        resolve({ success: false, error: result.errors.join('; ') });
      }
    });
  });
}
