/**
 * @fileoverview LLM 辅助提取器 (L3) — TypeScript
 *
 * 三层自愈架构的最终兜底。
 * 一次 API 调用同时提取标题和消息列表。
 */

import type { LLMConfig } from '../core/types';
import { BaseExtractor } from './base_extractor';
import { Message } from '../core/message';
import { DomUtils } from '../utils/dom_utils';

interface LLMResponse {
  title?: string;
  messages: Array<{ role: string; content: string }>;
}

export class LLMExtractor extends BaseExtractor {
  private config: LLMConfig = {
    apiKey: '', apiEndpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini', maxTokens: 4096, enabled: false
  };

  constructor() {
    super();
    this._name = 'LLM 辅助提取器 (L3)';
    this._layer = 'L3';
  }

  async isAvailable(): Promise<boolean> {
    await this.loadConfig();
    return this.config.enabled && !!this.config.apiKey;
  }

  /** L3 不单独提取标题 — 标题在 extractMessages() 的一次 API 调用中一并提取 */
  protected extractTitle(_messages: Message[]): null {
    return null;
  }

  protected async preExtract(): Promise<void> {
    await this.loadConfig();
    if (!this.config.enabled) throw new Error('LLM extractor is disabled.');
    if (!this.config.apiKey) throw new Error('API key not configured.');
    console.log(`[${this._name}] Ready (model: ${this.config.model})`);
  }

  protected async extractMessages(_container: HTMLElement): Promise<Message[]> {
    const pageText = this.collectFullPageText();
    if (pageText.length < 10) throw new Error('Page text too short for LLM analysis');
    console.log(`[${this._name}] Sending ${pageText.length} chars to LLM...`);

    const prompt = this.buildPrompt(pageText);
    const response = await this.callLLM(prompt);
    return this.parseLLMResponse(response);
  }

  // ── 私有方法 ──

  private collectFullPageText(): string {
    const source = DomUtils.findChatContainer() ?? document.body;
    const blocks: string[] = [];
    const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = (node.textContent ?? '').trim();
      if (text.length <= 1) continue;
      const parent = node.parentElement;
      const isBlock = parent && ['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SECTION', 'ARTICLE', 'BLOCKQUOTE', 'PRE'].includes(parent.tagName);
      if (isBlock) blocks.push(text);
      else if (blocks.length > 0) blocks[blocks.length - 1] += ' ' + text;
      else blocks.push(text);
    }
    return blocks.map((t, i) => `[${i + 1}] ${t}`).join('\n\n');
  }

  private buildPrompt(pageText: string): string {
    return `Analyze the numbered text blocks below from an AI chat page. Group consecutive blocks into messages, determine "user" or "assistant" role. Output ONLY valid JSON:

{
  "title": "Brief topic from first user message",
  "messages": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}

${pageText.substring(0, 15000)}`;
  }

  private async callLLM(prompt: string): Promise<string> {
    const resp = await fetch(this.config.apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${this.config.apiKey}` },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          { role: 'system', content: 'You are a precise data extraction tool. Always output valid JSON.' },
          { role: 'user', content: prompt }
        ],
        max_tokens: this.config.maxTokens,
        temperature: 0.1
      })
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`LLM API error (${resp.status}): ${errText.substring(0, 200)}`);
    }

    const data = await resp.json();
    return data.choices?.[0]?.message?.content ?? '';
  }

  private parseLLMResponse(responseText: string): Message[] {
    let jsonStr = responseText.trim();
    const m = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (m) jsonStr = m[1].trim();
    const s = jsonStr.indexOf('{'), e = jsonStr.lastIndexOf('}');
    if (s !== -1 && e !== -1 && e > s) jsonStr = jsonStr.substring(s, e + 1);

    let parsed: LLMResponse;
    try { parsed = JSON.parse(jsonStr); }
    catch (err) { throw new Error(`LLM response is not valid JSON: ${(err as Error).message}`); }

    if (!parsed.messages?.length) throw new Error('No valid messages in LLM response');

    if (parsed.title) this._builder.setTitle(parsed.title);

    return parsed.messages
      .filter(m => m.content?.trim().length > 0)
      .map(m => new Message({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content.trim()
      }));
  }

  private async loadConfig(): Promise<void> {
    return new Promise(resolve => {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        chrome.storage.sync.get(['llmConfig'], result => {
          if (result.llmConfig) Object.assign(this.config, result.llmConfig);
          resolve();
        });
      } else resolve();
    });
  }
}
