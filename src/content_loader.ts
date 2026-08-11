/**
 * @fileoverview Content Script 入口 (TypeScript)
 *
 * 设计模式：中介者 — 协调 Popup ↔ ExtractionPipeline
 */

import { ExtractionPipeline } from './pipeline/extraction_pipeline';
import { MarkdownExporter } from './core/exporter';
import { detectSite, getSiteLabel, Conversation } from './core/conversation';
import { DomUtils } from './utils/dom_utils';

class ContentLoader {
  private isRunning = false;

  init(): void {
    console.log('[ContentLoader] Initializing...');
    const site = detectSite();
    if (site !== 'unknown') {
      console.log(`[ContentLoader] Detected: ${site} (${getSiteLabel(site)})`);
    }
    chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
      this.handleMessage(req, sendResponse);
      return true; // keep channel open
    });
    console.log('[ContentLoader] Ready');
  }

  private async handleMessage(
    req: { action: string; format?: string },
    sendResponse: (resp: Record<string, unknown>) => void
  ): Promise<void> {
    switch (req.action) {
      case 'detect_site':
        sendResponse(this.detectSiteInfo());
        break;
      case 'export':
        sendResponse({ status: 'started' });
        await this.runExport(req.format === 'jsonl' ? 'jsonl' : 'md');
        break;
      case 'get_status':
        sendResponse({ isRunning: this.isRunning });
        break;
      default:
        sendResponse({ error: `Unknown action: ${req.action}` });
    }
  }

  private detectSiteInfo(): Record<string, unknown> {
    const site = detectSite();
    const container = DomUtils.findChatContainer();
    return {
      site,
      siteLabel: site !== 'unknown' ? getSiteLabel(site) : 'Unknown',
      url: window.location.href,
      hasChat: !!container,
      messagePreview: container ? (container.textContent ?? '').substring(0, 100) : ''
    };
  }

  private async runExport(format: 'md' | 'jsonl' = 'md'): Promise<void> {
    if (this.isRunning) {
      this.sendToPopup({ type: 'error', message: '已有导出任务在运行' });
      return;
    }
    this.isRunning = true;
    const pipeline = new ExtractionPipeline();
    const exporter = new MarkdownExporter();

    pipeline.onProgress(event => this.sendToPopup({
      type: 'progress', phase: event.phase, message: event.message, layer: event.layer as string ?? ''
    }));

    try {
      const result = await pipeline.execute();
      if (result.success && result.conversation) {
        const { filename, content } = format === 'jsonl'
          ? exporter.downloadJSONL(result.conversation as Conversation)
          : exporter.download(result.conversation as Conversation);
        this.sendToPopup({
          type: 'result', success: true, filename,
          usedLayer: result.usedLayer,
          messageCount: result.conversation.messageCount,
          contentPreview: content.substring(0, 500)
        });
      } else {
        this.sendToPopup({
          type: 'result', success: false,
          error: result.errors.join('; ')
        });
      }
    } catch (err) {
      this.sendToPopup({ type: 'error', message: `导出异常: ${err}` });
    } finally {
      this.isRunning = false;
    }
  }

  private sendToPopup(msg: Record<string, unknown>): void {
    try { chrome.runtime.sendMessage(msg).catch(() => { /* popup closed */ }); } catch { /* */ }
  }
}

// 启动
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new ContentLoader().init());
} else {
  new ContentLoader().init();
}
