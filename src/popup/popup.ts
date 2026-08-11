/**
 * @fileoverview Popup 控制器 (TypeScript)
 *
 * 设计模式：观察者 + 中介者
 */

import type { LLMConfig, ProgressEvent } from '../core/types';

class PopupController {
  private els: Record<string, HTMLElement | HTMLInputElement | HTMLButtonElement> = {};
  private currentTabId: number | null = null;
  private isExporting = false;
  private siteReady = false;

  async init(): Promise<void> {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length > 0) this.currentTabId = tabs[0].id!;

    this.cacheElements();
    await this.loadSettings();
    await this.detectSite();
    this.bindEvents();
    console.log('[Popup] Ready');
  }

  private cacheElements(): void {
    const ids = ['status-dot', 'site-name', 'btn-export-md', 'btn-export-jsonl', 'progress-section',
      'progress-fill', 'progress-text', 'result-box',
      'llm-enabled', 'llm-endpoint', 'llm-key', 'llm-model', 'btn-save-settings', 'save-status'];
    ids.forEach(id => this.els[id] = document.getElementById(id)!);
  }

  private bindEvents(): void {
    (this.els['btn-export-md'] as HTMLButtonElement).addEventListener('click', () => this.startExport('md'));
    (this.els['btn-export-jsonl'] as HTMLButtonElement).addEventListener('click', () => this.startExport('jsonl'));
    (this.els['btn-save-settings'] as HTMLButtonElement).addEventListener('click', () => this.saveSettings());
    chrome.runtime.onMessage.addListener((msg, sender) => this.handleContentMessage(msg, sender));
  }

  private async detectSite(): Promise<void> {
    try {
      const resp = await chrome.tabs.sendMessage(this.currentTabId!, { action: 'detect_site' });
      if (resp?.site && resp.site !== 'unknown') {
        // 已知站点 → 使用站点专用 L1 提取器
        (this.els['status-dot'] as HTMLElement).className = 'status-dot active';
        (this.els['site-name'] as HTMLElement).textContent = `${resp.siteLabel} — 已检测到对话`;
        this.setSiteReady(true);
      } else if (resp?.site) {
        // 未知站点 → 仍可通过通用结构分析 (L2) / LLM (L3) 提取
        (this.els['status-dot'] as HTMLElement).className = 'status-dot active';
        (this.els['site-name'] as HTMLElement).textContent = '未知站点 — 将尝试通用提取';
        this.setSiteReady(true);
      } else {
        (this.els['status-dot'] as HTMLElement).className = 'status-dot inactive';
        (this.els['site-name'] as HTMLElement).textContent = '未检测到支持的对话页面';
        this.setSiteReady(false);
      }
    } catch {
      // 无 content script 响应（如 chrome:// 等受限页面）
      (this.els['status-dot'] as HTMLElement).className = 'status-dot inactive';
      (this.els['site-name'] as HTMLElement).textContent = '无法连接到页面';
      this.setSiteReady(false);
    }
  }

  /** 站点就绪状态：同时控制 MD / JSONL 两个按钮的可点击 */
  private setSiteReady(ready: boolean): void {
    this.siteReady = ready;
    (this.els['btn-export-md'] as HTMLButtonElement).disabled = !ready;
    (this.els['btn-export-jsonl'] as HTMLButtonElement).disabled = !ready;
  }

  private async startExport(format: 'md' | 'jsonl'): Promise<void> {
    if (this.isExporting) return;
    this.isExporting = true;
    const mdBtn = this.els['btn-export-md'] as HTMLButtonElement;
    const jlBtn = this.els['btn-export-jsonl'] as HTMLButtonElement;
    mdBtn.disabled = true;
    jlBtn.disabled = true;
    const active = format === 'md' ? mdBtn : jlBtn;
    active.innerHTML = '<span>⏳ 导出中...</span>';
    (this.els['progress-section'] as HTMLElement).classList.remove('hidden');
    (this.els['result-box'] as HTMLElement).classList.add('hidden');
    this.updateProgress(0, '正在启动...');

    try {
      await chrome.tabs.sendMessage(this.currentTabId!, { action: 'export', format });
    } catch (err) {
      this.showError(`发送失败: ${err}`);
    }
  }

  private handleContentMessage(msg: { type: string; phase?: string; message?: string; layer?: string; success?: boolean; filename?: string; messageCount?: number; usedLayer?: string; error?: string }, sender: chrome.runtime.MessageSender): void {
    if (sender.tab?.id !== this.currentTabId) return;
    switch (msg.type) {
      case 'progress': this.handleProgress(msg); break;
      case 'result': this.handleResult(msg); break;
      case 'error': this.showError(msg.message ?? 'Unknown error'); break;
    }
  }

  private handleProgress(msg: { phase?: string; message?: string; layer?: string }): void {
    const { phase, message: text, layer } = msg;
    let pct = 0, status = text ?? '';
    switch (phase) {
      case 'scroll': pct = 20; status = `📜 ${text}`; break;
      case 'extract': pct = layer === 'L1' ? 40 : layer === 'L2' ? 60 : 80; status = `🔍 [${layer}] ${text}`; break;
      case 'done': pct = 100; status = `✅ ${text}`; break;
      case 'error': pct = 0; status = `❌ ${text}`; break;
    }
    this.updateProgress(pct, status);
  }

  /** 复位 MD / JSONL 两个按钮（标签恢复，可点性回到站点就绪状态） */
  private resetButtons(): void {
    const mdBtn = this.els['btn-export-md'] as HTMLButtonElement;
    const jlBtn = this.els['btn-export-jsonl'] as HTMLButtonElement;
    mdBtn.disabled = !this.siteReady;
    jlBtn.disabled = !this.siteReady;
    mdBtn.innerHTML = '<span class="btn-icon">📄</span><span>导出对话  (.md)</span>';
    jlBtn.innerHTML = '<span class="btn-icon">🧾</span><span>导出对话  (.jsonl)</span>';
  }

  private handleResult(msg: { success?: boolean; filename?: string; usedLayer?: string; messageCount?: number; error?: string }): void {
    this.isExporting = false;
    this.resetButtons();
    (this.els['progress-section'] as HTMLElement).classList.add('hidden');

    if (msg.success) {
      (this.els['result-box'] as HTMLElement).className = 'result success';
      (this.els['result-box'] as HTMLElement).innerHTML =
        `✅ 导出成功!<br>文件: ${msg.filename}<br>提取层: ${msg.usedLayer}<br>消息数: ${msg.messageCount}`;
    } else {
      this.showError(msg.error ?? '导出失败');
    }
    setTimeout(() => window.close(), 3000);
  }

  private showError(msg: string): void {
    this.isExporting = false;
    this.resetButtons();
    (this.els['progress-section'] as HTMLElement).classList.add('hidden');
    (this.els['result-box'] as HTMLElement).className = 'result error';
    (this.els['result-box'] as HTMLElement).textContent = `❌ ${msg}`;
  }

  private updateProgress(pct: number, text: string): void {
    (this.els['progress-fill'] as HTMLElement).style.width = `${pct}%`;
    (this.els['progress-text'] as HTMLElement).textContent = text;
  }

  private async loadSettings(): Promise<void> {
    return new Promise(resolve => {
      chrome.storage.sync.get(['llmConfig'], result => {
        const cfg: LLMConfig = result.llmConfig ?? {};
        (this.els['llm-enabled'] as HTMLInputElement).checked = cfg.enabled ?? false;
        (this.els['llm-endpoint'] as HTMLInputElement).value = cfg.apiEndpoint ?? 'https://api.openai.com/v1/chat/completions';
        (this.els['llm-key'] as HTMLInputElement).value = cfg.apiKey ?? '';
        (this.els['llm-model'] as HTMLInputElement).value = cfg.model ?? 'gpt-4o-mini';
        resolve();
      });
    });
  }

  private async saveSettings(): Promise<void> {
    const cfg: LLMConfig = {
      enabled: (this.els['llm-enabled'] as HTMLInputElement).checked,
      apiEndpoint: (this.els['llm-endpoint'] as HTMLInputElement).value.trim(),
      apiKey: (this.els['llm-key'] as HTMLInputElement).value.trim(),
      model: (this.els['llm-model'] as HTMLInputElement).value.trim(),
      maxTokens: 4096
    };
    return new Promise(resolve => {
      chrome.storage.sync.set({ llmConfig: cfg }, () => {
        (this.els['save-status'] as HTMLElement).classList.remove('hidden');
        setTimeout(() => (this.els['save-status'] as HTMLElement).classList.add('hidden'), 2000);
        resolve();
      });
    });
  }
}

document.addEventListener('DOMContentLoaded', () => new PopupController().init());
