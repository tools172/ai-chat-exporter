/**
 * @fileoverview 核心类型定义
 *
 * 整个扩展的共享类型/接口，作为所有模块的契约。
 */

// ═══════════════════════════════════════════
// 附件
// ═══════════════════════════════════════════

/** 附件类型 */
export type AttachmentType = 'image' | 'file' | 'audio' | 'video' | 'unknown';

/** 附件接口 */
export interface AttachmentData {
  readonly type: AttachmentType;
  readonly url: string;
  readonly name: string;
  readonly alt: string;
}

// ═══════════════════════════════════════════
// 消息
// ═══════════════════════════════════════════

/** 消息角色 */
export type MessageRole = 'user' | 'assistant' | 'system';

/** 消息接口 */
export interface MessageData {
  readonly role: MessageRole;
  readonly content: string;
  readonly htmlContent: string;
  readonly timestamp: Date | null;
  readonly attachments: readonly AttachmentData[];
  /** 可选：内容已是 Markdown 时原样输出（如接口兜底路径），不再走 HTML→MD 或纯文本转义 */
  readonly markdownContent?: string;
}

/** Message 可序列化格式 */
export interface MessageJSON {
  role: MessageRole;
  content: string;
  htmlContent: string;
  timestamp: string | null;
  attachments: Pick<AttachmentData, 'type' | 'url' | 'name' | 'alt'>[];
}

// ═══════════════════════════════════════════
// 对话
// ═══════════════════════════════════════════

/** 站点标识 */
export type SiteId = 'deepseek' | 'qwen' | 'kimi' | 'doubao' | 'gemini' | 'unknown';

/** 站点信息 */
export interface SiteInfo {
  id: SiteId;
  label: string;
  hostnames: string[];
}

/** 对话接口 */
export interface ConversationData {
  readonly title: string;
  readonly source: SiteId;
  readonly sourceLabel: string;
  readonly url: string;
  readonly exportTime: Date;
  readonly exportTimeString: string;
  readonly messages: readonly MessageData[];
  readonly messageCount: number;
  readonly userMessageCount: number;
  readonly assistantMessageCount: number;
  readonly isEmpty: boolean;
  toJSON(): Record<string, unknown>;
}

// ═══════════════════════════════════════════
// 提取器
// ═══════════════════════════════════════════

/** 提取层 */
export type ExtractionLayer = 'L1' | 'L2' | 'L3';

/** 提取器元信息 */
export interface ExtractionMetadata {
  readonly messageCount: number;
  readonly extractor: string;
  [key: string]: unknown;
}

/** 提取结果 */
export interface ExtractionResultData {
  readonly success: boolean;
  readonly conversation: ConversationData | null;
  readonly layer: ExtractionLayer;
  readonly error: string;
  readonly metadata: ExtractionMetadata;
}

/** 提取器接口（策略模式） */
export interface IExtractor {
  readonly name: string;
  readonly layer: ExtractionLayer;
  extract(): Promise<ExtractionResultData>;
}

// ═══════════════════════════════════════════
// LLM 配置
// ═══════════════════════════════════════════

export interface LLMConfig {
  apiKey: string;
  apiEndpoint: string;
  model: string;
  maxTokens: number;
  enabled: boolean;
}

// ═══════════════════════════════════════════
// 导出器
// ═══════════════════════════════════════════

export interface ExporterOptions {
  includeTimestamp: boolean;
  includeSourceInfo: boolean;
  roleLabels: Record<MessageRole, string>;
}

export interface DownloadResult {
  filename: string;
  content: string;
}

// ═══════════════════════════════════════════
// 进度事件
// ═══════════════════════════════════════════

export type ProgressPhase = 'scroll' | 'extract' | 'done' | 'error';

export interface ProgressEvent {
  phase: ProgressPhase;
  message: string;
  layer?: string;
  detail?: Record<string, unknown>;
}

export type ProgressCallback = (event: ProgressEvent) => void;

// ═══════════════════════════════════════════
// DOM 相关
// ═══════════════════════════════════════════

/** 消息元素发现结果 */
export interface MessageDiscoveryResult {
  elements: HTMLElement[];
  signature: string;
  confidence: number;
}

/** 内容提取结果 */
export interface ContentExtraction {
  textContent: string;
  htmlContent: string;
  attachments: AttachmentData[];
}

// ═══════════════════════════════════════════
// 滚动管理
// ═══════════════════════════════════════════

export type ScrollState = 'idle' | 'scrolling' | 'complete' | 'timeout' | 'error';

export interface ScrollResult {
  success: boolean;
  state: ScrollState;
  scrollCount: number;
}

export interface ScrollOptions {
  container?: HTMLElement;
  maxScrolls?: number;
  scrollStep?: number;
  waitAfterScroll?: number;
  stableWait?: number;
  timeout?: number;
}
