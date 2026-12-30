import {
  DEFAULT_CHAT_MODEL_ID,
  normalizeChatModelId
} from './chat-models-and-usage';
import {
  DEFAULT_CHAT_DRAWER_WIDTH,
  DEFAULT_CHAT_ROLE_ID,
  MAX_CHAT_DRAWER_WIDTH,
  MAX_CHAT_MESSAGE_VERSIONS,
  MIN_CHAT_DRAWER_WIDTH,
  type ChatDrawerShortcutAction,
  type ChatMessage,
  type ChatMessageVersion,
  type ChatPrefs,
  type ChatSseEvent
} from './chat-types-and-constants';

export function formatChatMessageTimestamp(ts: number, now: number = Date.now()): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return '';
  const date = new Date(ts);
  const ref = new Date(now);
  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const sameDay =
    date.getFullYear() === ref.getFullYear() &&
    date.getMonth() === ref.getMonth() &&
    date.getDate() === ref.getDate();
  if (sameDay) return timeStr;
  const sameYear = date.getFullYear() === ref.getFullYear();
  const dateStr = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' })
  });
  return `${dateStr}, ${timeStr}`;
}

export function formatChatMessageIsoTimestamp(ts: number): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return '';
  return new Date(ts).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function buildChatHistoryPayload(
  messages: ChatMessage[]
): Array<{ role: 'user' | 'model'; content: string }> {
  return messages
    .filter((m) => !m.error && (m.role === 'user' || m.role === 'model') && m.content.trim())
    .slice(-24)
    .map((m) => ({ role: m.role, content: m.content }));
}

export function parseSseChunkBuffer(
  buffer: string,
  incomingChunk: string
): { events: ChatSseEvent[]; rest: string } {
  const combined = (buffer + incomingChunk).replace(/\r\n/g, '\n');
  const parts = combined.split('\n\n');
  const rest = parts.pop() ?? '';
  const events: ChatSseEvent[] = [];

  for (const block of parts) {
    const dataLines = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim());
    if (dataLines.length === 0) continue;
    const rawJson = dataLines.join('\n');
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      if (parsed.type === 'delta' && typeof parsed.text === 'string') {
        events.push({
          type: 'delta',
          text: parsed.text,
          model: typeof parsed.model === 'string' ? parsed.model : undefined
        });
      } else if (parsed.type === 'done') {
        events.push({
          type: 'done',
          model: typeof parsed.model === 'string' ? parsed.model : undefined,
          fallbackFrom: typeof parsed.fallbackFrom === 'string' ? parsed.fallbackFrom : undefined,
          reply: typeof parsed.reply === 'string' ? parsed.reply : undefined
        });
      } else if (parsed.type === 'start') {
        events.push({
          type: 'start',
          model: typeof parsed.model === 'string' ? parsed.model : undefined,
          fallbackFrom: typeof parsed.fallbackFrom === 'string' ? parsed.fallbackFrom : undefined
        });
      } else if (parsed.type === 'error' && typeof parsed.error === 'string') {
        events.push({
          type: 'error',
          code: typeof parsed.code === 'string' ? parsed.code : undefined,
          error: parsed.error,
          model: typeof parsed.model === 'string' ? parsed.model : undefined
        });
      }
    } catch {
      // Skip malformed partial frame cleanly
    }
  }

  return { events, rest };
}

export function clampChatDrawerWidth(rawWidth: unknown, viewportWidth?: number): number {
  const num = typeof rawWidth === 'number' ? rawWidth : Number(rawWidth);
  const maxByViewport =
    typeof viewportWidth === 'number' && Number.isFinite(viewportWidth) && viewportWidth > 0
      ? Math.max(MIN_CHAT_DRAWER_WIDTH, Math.min(MAX_CHAT_DRAWER_WIDTH, Math.floor(viewportWidth - 32)))
      : MAX_CHAT_DRAWER_WIDTH;
  if (!Number.isFinite(num) || num <= 0) {
    return Math.min(DEFAULT_CHAT_DRAWER_WIDTH, maxByViewport);
  }
  return Math.max(MIN_CHAT_DRAWER_WIDTH, Math.min(maxByViewport, Math.round(num)));
}

export function resolveChatDrawerShortcutAction(input: {
  key?: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isOpen: boolean;
}): ChatDrawerShortcutAction {
  const key = String(input.key || '').toLowerCase();
  const code = String(input.code || '');
  const alt = Boolean(input.altKey);
  const shift = Boolean(input.shiftKey);
  const ctrlOrMeta = Boolean(input.ctrlKey || input.metaKey);

  if (!alt || !shift || ctrlOrMeta) return 'none';

  if (key === 'c' || code === 'KeyC') return 'toggle_drawer';
  if (!input.isOpen) return 'none';

  if (key === 'n' || code === 'KeyN') return 'new_thread';
  if (key === 'f' || code === 'KeyF') return 'focus_search';
  if (key === 'm' || code === 'KeyM') return 'toggle_msg_search';
  if (key === 'r' || code === 'KeyR') return 'rename_thread';
  if (key === 'p' || code === 'KeyP') return 'toggle_pin';
  return 'none';
}

export function normalizeChatPrefs(raw: unknown): ChatPrefs {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const activeRoleId =
    typeof obj.activeRoleId === 'string' && obj.activeRoleId.trim()
      ? obj.activeRoleId.trim().slice(0, 80)
      : DEFAULT_CHAT_ROLE_ID;
  const activeThreadId =
    typeof obj.activeThreadId === 'string' && obj.activeThreadId.trim()
      ? obj.activeThreadId.trim().slice(0, 80)
      : '';
  const selectedContextVideoId =
    typeof obj.selectedContextVideoId === 'string' && obj.selectedContextVideoId.trim()
      ? obj.selectedContextVideoId.trim().slice(0, 64)
      : 'auto';
  const includeVideoContext = obj.includeVideoContext !== false;
  const drawerWidth = clampChatDrawerWidth(obj.drawerWidth);
  const selectedModel = normalizeChatModelId(obj.selectedModel ?? DEFAULT_CHAT_MODEL_ID);
  return {
    activeRoleId,
    includeVideoContext,
    activeThreadId,
    selectedContextVideoId,
    drawerWidth,
    selectedModel
  };
}

export interface InPlaceRegeneratePlan {
  targetIdx: number;
  targetMsgId: string;
  prompt: string;
  historyBeforeUser: ChatMessage[];
  isError: boolean;
  previousContent: string;
}

export function prepareInPlaceRegeneratePlan(
  messages: ChatMessage[],
  targetMsgId: string
): InPlaceRegeneratePlan | null {
  const targetIdx = messages.findIndex((m) => m.id === targetMsgId);
  if (targetIdx === -1) return null;
  const target = messages[targetIdx];
  if (target.role !== 'model') return null;

  let prompt = (target.retryPrompt || '').trim();
  let userTurnIdx = -1;
  for (let i = targetIdx - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      userTurnIdx = i;
      if (!prompt) prompt = messages[i].content.trim();
      break;
    }
  }
  if (!prompt) return null;

  const historyBeforeUser =
    userTurnIdx >= 0 ? messages.slice(0, userTurnIdx) : messages.slice(0, targetIdx);

  return {
    targetIdx,
    targetMsgId: target.id,
    prompt,
    historyBeforeUser,
    isError: Boolean(target.error),
    previousContent: target.content
  };
}

function toVersionSnapshot(msg: {
  content: string;
  timestamp: number;
  error?: boolean;
  roleId?: string;
  model?: string;
  fallbackFrom?: string;
}): ChatMessageVersion {
  return {
    content: msg.content,
    timestamp: msg.timestamp,
    ...(msg.error ? { error: true } : {}),
    ...(msg.roleId ? { roleId: msg.roleId } : {}),
    ...(msg.model ? { model: msg.model } : {}),
    ...(msg.fallbackFrom ? { fallbackFrom: msg.fallbackFrom } : {})
  };
}

export function getChatMessageVersions(msg: ChatMessage): ChatMessageVersion[] {
  if (Array.isArray(msg.versions) && msg.versions.length > 0) {
    return msg.versions;
  }
  return [toVersionSnapshot(msg)];
}

export function applyChatMessageVersionSnapshot(
  msg: ChatMessage,
  snapshot: ChatMessageVersion,
  versions: ChatMessageVersion[],
  activeVersionIndex: number
): ChatMessage {
  const next: ChatMessage = {
    ...msg,
    content: snapshot.content,
    timestamp: snapshot.timestamp,
    versions,
    activeVersionIndex
  };
  if (snapshot.error) next.error = true;
  else delete next.error;
  if (snapshot.roleId) next.roleId = snapshot.roleId;
  if (snapshot.model) next.model = snapshot.model;
  if (snapshot.fallbackFrom) next.fallbackFrom = snapshot.fallbackFrom;
  else delete next.fallbackFrom;
  return next;
}

export function appendChatMessageVersion(
  msg: ChatMessage,
  nextSnapshot: ChatMessageVersion
): ChatMessage {
  const existing = getChatMessageVersions(msg);
  const cleanNext = toVersionSnapshot(nextSnapshot);
  const combined = [...existing, cleanNext].slice(-MAX_CHAT_MESSAGE_VERSIONS);
  const activeIdx = combined.length - 1;
  return applyChatMessageVersionSnapshot(msg, combined[activeIdx], combined, activeIdx);
}

export function replaceActiveChatMessageVersion(
  msg: ChatMessage,
  updatedSnapshot: ChatMessageVersion
): ChatMessage {
  const existing = getChatMessageVersions(msg);
  const rawIdx =
    typeof msg.activeVersionIndex === 'number' && Number.isFinite(msg.activeVersionIndex)
      ? Math.floor(msg.activeVersionIndex)
      : existing.length - 1;
  const activeIdx = Math.max(0, Math.min(existing.length - 1, rawIdx));
  const cleanNext = toVersionSnapshot(updatedSnapshot);
  const updatedList = existing.map((v, i) => (i === activeIdx ? cleanNext : v));
  return applyChatMessageVersionSnapshot(msg, cleanNext, updatedList, activeIdx);
}

export function selectChatMessageVersion(msg: ChatMessage, targetIndex: number): ChatMessage {
  const versions = getChatMessageVersions(msg);
  if (versions.length === 0) return msg;
  const clamped = Math.max(0, Math.min(versions.length - 1, Math.floor(targetIndex)));
  return applyChatMessageVersionSnapshot(msg, versions[clamped], versions, clamped);
}
