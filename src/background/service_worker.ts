/**
 * @fileoverview 后台 Service Worker (TypeScript)
 *
 * Chrome Extension V3 — 单例运行，管理存储和消息路由。
 */

import type { LLMConfig } from '../core/types';

const DEFAULT_LLM_CONFIG: LLMConfig = {
  apiKey: '', apiEndpoint: 'https://api.openai.com/v1/chat/completions',
  model: 'gpt-4o-mini', maxTokens: 4096, enabled: false
};

chrome.runtime.onInstalled.addListener(details => {
  console.log('[Background] Installed/updated:', details.reason);
  if (details.reason === 'install') {
    chrome.storage.sync.set({
      llmConfig: DEFAULT_LLM_CONFIG,
      preferences: { autoScroll: true, includeTimestamp: true, includeSourceInfo: true }
    });
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action === 'get_config') {
    chrome.storage.sync.get(['llmConfig', 'preferences'], result => sendResponse(result));
    return true;
  }
  if (msg.action === 'save_config') {
    chrome.storage.sync.set({ llmConfig: msg.llmConfig, preferences: msg.preferences }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
  return false;
});

chrome.runtime.onConnect.addListener(port => {
  if (port.name === 'export-channel') {
    console.log('[Background] Export channel connected');
    port.onDisconnect.addListener(() => console.log('[Background] Channel disconnected'));
  }
});

console.log('[Background] Service Worker started');
