/**
 * @fileoverview DeepSeek 内部数据接口客户端 (TypeScript)
 *
 * DOM 抓取受虚拟列表限制只能拿到可见窗口；这里直接复用 DeepSeek 网页前端自己
 * 拉取聊天记录用的内部接口，作为「完整性兜底」：
 *   - 会话页  /a/:agentId/s/:sessionId  → GET /api/v0/chat/history_messages?chat_session_id=<id>
 *   - 分享页  /share/:shareId           → GET /api/v0/share/content?share_id=<id>
 *
 * 注意：history_messages 不要带 cache_version 参数——那是增量缓存，命中时返回空数组。
 *
 * 原始消息格式（与前端 main bundle 中 t7 转换器一致）：
 *   { message_id, parent_id, role, inserted_at, fragments:[...], thinking_enabled, ... }
 * 片段取值（对应前端 nm.CF）：
 *   - 用户内容   = fragments 中 type === "REQUEST" 的 content
 *   - 助手内容   = 首个 type ∈ {RESPONSE, TEMPLATE_RESPONSE} 且 content 非空的片段
 *   - 思考过程   = 所有 type === "THINK" 的 content
 */

import type { MessageRole } from '../core/types';
import { Message } from '../core/message';

// ── 原始接口类型 ──

interface RawFragment { type?: string; content?: string; }
interface RawMessage {
  role?: string;
  message_id?: number | string;
  parent_id?: number | string | null;
  inserted_at?: number;
  fragments?: RawFragment[];
}

export interface DeepSeekApiResult {
  title: string;
  messages: Message[];
}

// ── 纯解析逻辑（可单测） ──

/** 原始 role → 消息角色（大小写不敏感） */
export function roleFromRaw(raw: RawMessage): MessageRole {
  return (raw.role || '').toLowerCase() === 'assistant' ? 'assistant' : 'user';
}

/** 取第一个 type ∈ types 且 content 非空的片段内容 */
export function extractFragmentContent(raw: RawMessage, types: string[]): string {
  const fragments = raw.fragments ?? [];
  const frag = fragments.find(f => types.includes(f.type ?? '') && (f.content ?? '').length > 0);
  return frag?.content ?? '';
}

/** 取所有 type === "THINK" 的思考内容（按序拼接） */
export function extractThinkingContent(raw: RawMessage): string {
  return (raw.fragments ?? [])
    .filter(f => (f.type ?? '') === 'THINK')
    .map(f => f.content ?? '')
    .filter(c => c.length > 0)
    .join('\n\n');
}

/** 把原始消息数组解析为 Message[]（内容为 Markdown） */
export function parseDeepSeekMessages(rawMessages: RawMessage[]): Message[] {
  const messages: Message[] = [];
  for (const raw of rawMessages ?? []) {
    const role = roleFromRaw(raw);
    const content = role === 'user'
      ? extractFragmentContent(raw, ['REQUEST'])
      : extractFragmentContent(raw, ['RESPONSE', 'TEMPLATE_RESPONSE']);
    const thinking = role === 'assistant' ? extractThinkingContent(raw) : '';

    if (!content && !thinking) continue;

    let markdown = content;
    if (thinking) {
      const quoted = thinking.split('\n').map(l => (l ? `> ${l}` : '>')).join('\n');
      markdown = `> 💭 思考过程\n${quoted}${content ? `\n\n${content}` : ''}`;
    }

    messages.push(new Message({
      role,
      content: markdown,
      markdownContent: markdown,
      timestamp: raw.inserted_at ? new Date(raw.inserted_at * 1000) : null
    }));
  }
  return messages;
}

// ── 接口请求 ──

async function fetchBizData(url: string): Promise<Record<string, unknown> | null> {
  try {
    const resp = await fetch(window.location.origin + url, { credentials: 'include' });
    if (!resp.ok) return null;
    const json = await resp.json();
    const bizCode = (json?.data as any)?.biz_code;
    const bizData = (json?.data as any)?.biz_data;
    if (bizCode !== 0 || !bizData) return null;
    return bizData as Record<string, unknown>;
  } catch {
    return null; // 兜底允许失败
  }
}

async function fetchShareContent(shareId: string): Promise<DeepSeekApiResult | null> {
  const biz = await fetchBizData(`/api/v0/share/content?share_id=${encodeURIComponent(shareId)}`);
  if (!biz) return null;
  return {
    title: (biz.title as string) ?? '',
    messages: parseDeepSeekMessages(biz.messages as RawMessage[] ?? [])
  };
}

async function fetchChatHistory(sessionId: string): Promise<DeepSeekApiResult | null> {
  const biz = await fetchBizData(`/api/v0/chat/history_messages?chat_session_id=${encodeURIComponent(sessionId)}`);
  if (!biz) return null;
  const chatSession = (biz.chat_session as Record<string, unknown>) ?? {};
  return {
    title: (chatSession.title as string) ?? '',
    messages: parseDeepSeekMessages(biz.chat_messages as RawMessage[] ?? [])
  };
}

// ── URL 解析 ──

function matchId(pathname: string, pattern: RegExp): string | null {
  const m = pathname.match(pattern);
  return m ? m[1] : null;
}

/** 分享页 /share/<shareId> */
function getShareId(): string | null {
  return matchId(window.location.pathname, /\/share\/([\w-]+)/);
}

/** 会话页 /a/:agentId/s/:sessionId */
function getSessionId(): string | null {
  return matchId(window.location.pathname, /\/a\/[^/]+\/s\/([\w-]+)/);
}

/**
 * 根据当前 URL 选择合适的接口并返回完整对话。
 * 任何失败返回 null（由调用方回退到 DOM 结果）。
 */
export async function getDeepSeekApiExtraction(): Promise<DeepSeekApiResult | null> {
  if (typeof fetch === 'undefined') return null;

  const shareId = getShareId();
  if (shareId) return fetchShareContent(shareId);

  const sessionId = getSessionId();
  if (sessionId) return fetchChatHistory(sessionId);

  return null;
}
