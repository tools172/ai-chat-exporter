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
    if (this.options.autoScroll) {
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

    for (const { extractor, label } of this.chain) {
      this.notify({ phase: 'extract', message: `Trying ${label}...`, layer: extractor.layer });
      console.log(`[Pipeline] Trying ${label}...`);

      try {
        const result = await extractor.extract();
        if (result.success && result.conversation && !result.conversation.isEmpty) {
          conversation = result.conversation;
          usedLayer = extractor.layer;
          console.log(`[Pipeline] ✅ ${label} succeeded (${conversation!.messageCount} msgs)`);
          break;
        }
        const reason = result.error || 'Empty conversation';
        errors.push(`${label}: ${reason}`);
        console.warn(`[Pipeline] ❌ ${label} failed: ${reason}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${label}: ${msg}`);
        console.warn(`[Pipeline] ❌ ${label} threw: ${msg}`);
      }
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
export async function quickExport(): Promise<{ success: boolean; filename?: string; markdown?: string; usedLayer?: string; error?: string }> {
  const pipeline = new ExtractionPipeline();
  const exporter = new MarkdownExporter();

  return new Promise(resolve => {
    pipeline.execute().then(result => {
      if (result.success && result.conversation) {
        try {
          const { filename, markdown } = exporter.download(result.conversation as unknown as Conversation);
          resolve({ success: true, filename, markdown, usedLayer: result.usedLayer });
        } catch (err) {
          resolve({ success: false, error: `Download failed: ${err}` });
        }
      } else {
        resolve({ success: false, error: result.errors.join('; ') });
      }
    });
  });
}
