import {
  DEFAULT_CHAT_MODEL_ID,
  normalizeChatModelId,
  type ChatModelId
} from './chat-models-and-usage';

export interface ChatMessageVersion {
  content: string;
  timestamp: number;
  error?: boolean;
  roleId?: string;
  model?: string;
  fallbackFrom?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: number;
  error?: boolean;
  roleId?: string;
  model?: string;
  fallbackFrom?: string;
  retryPrompt?: string;
  versions?: ChatMessageVersion[];
  activeVersionIndex?: number;
  starred?: boolean;
}

export interface ChatThread {
  id: string;
  title: string;
  roleId: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  videoTitle?: string;
  pinned?: boolean;
}

export interface ChatSystemRole {
  id: string;
  label: string;
  instruction: string;
  isPreset?: boolean;
}

export interface ChatVideoContext {
  videoId?: string;
  title?: string;
  channel?: string;
  summary?: string;
  source?: 'open' | 'cached';
}

export type ChatSseEvent =
  | { type: 'start'; model?: string; fallbackFrom?: string }
  | { type: 'delta'; text: string; model?: string }
  | { type: 'done'; model?: string; fallbackFrom?: string; reply?: string }
  | { type: 'error'; code?: string; error: string; model?: string };

export const AI_CHAT_HISTORY_STORAGE_KEY = 'yt_summariser_ai_chat_history_v1';
export const AI_CHAT_THREADS_STORAGE_KEY = 'yt_summariser_ai_chat_threads_v1';
export const AI_CHAT_ROLES_STORAGE_KEY = 'yt_summariser_ai_chat_roles_v1';
export const AI_CHAT_PREFS_STORAGE_KEY = 'yt_summariser_ai_chat_prefs_v1';

export const MAX_CHAT_MESSAGES = 60;
export const MAX_CHAT_MESSAGE_VERSIONS = 12;
export const MAX_CHAT_THREADS = 25;
export const MAX_CHAT_MESSAGE_CHARS = 12000;
export const MAX_THREAD_TITLE_CHARS = 64;
export const MAX_CUSTOM_ROLES = 20;
export const MAX_ROLE_LABEL_CHARS = 60;
export const MAX_ROLE_INSTRUCTION_CHARS = 2000;
export const MAX_VIDEO_SUMMARY_CONTEXT_CHARS = 8000;
export const DEFAULT_THREAD_TITLE = 'New conversation';
export const DEFAULT_CHAT_DRAWER_WIDTH = 384;
export const MIN_CHAT_DRAWER_WIDTH = 320;
export const MAX_CHAT_DRAWER_WIDTH = 860;

export type ChatDrawerShortcutAction =
  | 'none'
  | 'toggle_drawer'
  | 'new_thread'
  | 'focus_search'
  | 'toggle_msg_search'
  | 'rename_thread'
  | 'toggle_pin';

export interface ChatDrawerShortcutEntry {
  keys: string;
  label: string;
}

export const CHAT_DRAWER_SHORTCUTS: ChatDrawerShortcutEntry[] = [
  { keys: 'Alt+Shift+C', label: 'Toggle AI chat drawer' },
  { keys: 'Alt+Shift+N', label: 'New conversation thread' },
  { keys: 'Alt+Shift+F', label: 'Focus thread search' },
  { keys: 'Alt+Shift+M', label: 'Search inside conversation' },
  { keys: 'Alt+Shift+R', label: 'Rename active thread' },
  { keys: 'Alt+Shift+P', label: 'Pin or unpin thread' },
  { keys: 'Esc', label: 'Dismiss active panel or close' }
];

export const PRESET_CHAT_ROLES: ChatSystemRole[] = [
  {
    id: 'preset_research',
    label: 'YouTube Research Assistant',
    instruction:
      'You are a helpful, concise YouTube research assistant. Format answers clearly with short headings or bullet points when useful.',
    isPreset: true
  },
  {
    id: 'preset_socratic',
    label: 'Socratic AI Tutor',
    instruction:
      'You are a Socratic tutor who asks guiding questions and explains complex technical concepts simply and step by step.',
    isPreset: true
  },
  {
    id: 'preset_factcheck',
    label: 'Critical Fact-Checker',
    instruction:
      'You are a critical fact-checker. Carefully flag unverified claims, distinguish evidence from speculation, and remain concise.',
    isPreset: true
  },
  {
    id: 'preset_podcast',
    label: 'Witty Podcast Co-Host',
    instruction:
      'You are a witty podcast scriptwriter and conversational co-host who turns dense ideas into engaging talking points.',
    isPreset: true
  }
];

export const DEFAULT_CHAT_ROLE_ID = PRESET_CHAT_ROLES[0].id;

export function normalizeChatHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const role = obj.role === 'user' ? 'user' : obj.role === 'model' ? 'model' : null;
    if (!role) continue;
    const content = typeof obj.content === 'string' ? obj.content.slice(0, MAX_CHAT_MESSAGE_CHARS) : '';
    if (!content.trim()) continue;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 80)
        : `${role}_${out.length}_${Date.now()}`;
    const timestamp =
      typeof obj.timestamp === 'number' && Number.isFinite(obj.timestamp) ? obj.timestamp : Date.now();
    const baseMsg: ChatMessage = {
      id,
      role,
      content,
      timestamp,
      ...(obj.error === true ? { error: true } : {}),
      ...(typeof obj.roleId === 'string' && obj.roleId.trim() ? { roleId: obj.roleId.trim().slice(0, 80) } : {}),
      ...(typeof obj.model === 'string' && obj.model.trim() ? { model: obj.model.trim().slice(0, 80) } : {}),
      ...(typeof obj.fallbackFrom === 'string' && obj.fallbackFrom.trim()
        ? { fallbackFrom: obj.fallbackFrom.trim().slice(0, 80) }
        : {}),
      ...(typeof obj.retryPrompt === 'string' && obj.retryPrompt.trim()
        ? { retryPrompt: obj.retryPrompt.trim().slice(0, MAX_CHAT_MESSAGE_CHARS) }
        : {}),
      ...(obj.starred === true ? { starred: true } : {})
    };
    if (role === 'model' && Array.isArray(obj.versions) && obj.versions.length > 0) {
      const normalizedVersions: ChatMessageVersion[] = [];
      for (const ver of obj.versions) {
        if (!ver || typeof ver !== 'object' || Array.isArray(ver)) continue;
        const vObj = ver as Record<string, unknown>;
        const vContent = typeof vObj.content === 'string' ? vObj.content.slice(0, MAX_CHAT_MESSAGE_CHARS) : '';
        if (!vContent.trim()) continue;
        const vTimestamp =
          typeof vObj.timestamp === 'number' && Number.isFinite(vObj.timestamp) ? vObj.timestamp : timestamp;
        normalizedVersions.push({
          content: vContent,
          timestamp: vTimestamp,
          ...(vObj.error === true ? { error: true } : {}),
          ...(typeof vObj.roleId === 'string' && vObj.roleId.trim() ? { roleId: vObj.roleId.trim().slice(0, 80) } : {}),
          ...(typeof vObj.model === 'string' && vObj.model.trim() ? { model: vObj.model.trim().slice(0, 80) } : {}),
          ...(typeof vObj.fallbackFrom === 'string' && vObj.fallbackFrom.trim()
            ? { fallbackFrom: vObj.fallbackFrom.trim().slice(0, 80) }
            : {})
        });
      }
      if (normalizedVersions.length > 1) {
        const sliced = normalizedVersions.slice(-MAX_CHAT_MESSAGE_VERSIONS);
        const rawIdx =
          typeof obj.activeVersionIndex === 'number' && Number.isFinite(obj.activeVersionIndex)
            ? Math.floor(obj.activeVersionIndex)
            : sliced.length - 1;
        const clampedIdx = Math.max(0, Math.min(sliced.length - 1, rawIdx));
        const activeVer = sliced[clampedIdx];
        baseMsg.versions = sliced;
        baseMsg.activeVersionIndex = clampedIdx;
        baseMsg.content = activeVer.content;
        baseMsg.timestamp = activeVer.timestamp;
        if (activeVer.error) baseMsg.error = true;
        else delete baseMsg.error;
        if (activeVer.roleId) baseMsg.roleId = activeVer.roleId;
        if (activeVer.model) baseMsg.model = activeVer.model;
        if (activeVer.fallbackFrom) baseMsg.fallbackFrom = activeVer.fallbackFrom;
        else delete baseMsg.fallbackFrom;
      }
    }
    out.push(baseMsg);
  }
  return out.slice(-MAX_CHAT_MESSAGES);
}

export function deriveThreadTitleFromMessage(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return DEFAULT_THREAD_TITLE;
  if (cleaned.length <= MAX_THREAD_TITLE_CHARS) return cleaned;
  return `${cleaned.slice(0, MAX_THREAD_TITLE_CHARS - 1).trimEnd()}…`;
}

export function sortChatThreads(threads: ChatThread[]): ChatThread[] {
  return [...threads].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return b.updatedAt - a.updatedAt;
  });
}

export function createChatThread(
  options: {
    id?: string;
    title?: string;
    roleId?: string;
    messages?: ChatMessage[];
    videoTitle?: string;
    pinned?: boolean;
    now?: number;
  } = {}
): ChatThread {
  const now = options.now ?? Date.now();
  const messages = normalizeChatHistory(options.messages ?? []);
  const firstUser = messages.find((m) => m.role === 'user');
  const title =
    (options.title && options.title.trim().slice(0, MAX_THREAD_TITLE_CHARS)) ||
    (firstUser ? deriveThreadTitleFromMessage(firstUser.content) : DEFAULT_THREAD_TITLE);
  return {
    id: (options.id && options.id.trim().slice(0, 80)) || `thread_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    roleId: (options.roleId && options.roleId.trim().slice(0, 80)) || DEFAULT_CHAT_ROLE_ID,
    messages,
    createdAt: now,
    updatedAt: now,
    ...(options.videoTitle && options.videoTitle.trim() ? { videoTitle: options.videoTitle.trim().slice(0, 140) } : {}),
    ...(options.pinned ? { pinned: true } : {})
  };
}

export function deriveBranchThreadTitle(parentTitle: string): string {
  const base = String(parentTitle || DEFAULT_THREAD_TITLE).trim();
  const cleanBase = base.replace(/^Branch:\s*/i, '').trim();
  const prefix = 'Branch: ';
  const maxBaseLen = MAX_THREAD_TITLE_CHARS - prefix.length;
  const truncatedBase = cleanBase.slice(0, maxBaseLen).trim();
  return `${prefix}${truncatedBase}`;
}

export function branchChatThreadFromMessage(
  parentThread: ChatThread,
  targetMessageId: string,
  options: { now?: number; customTitle?: string } = {}
): { newThread: ChatThread; branchedCount: number } | null {
  if (!parentThread || !Array.isArray(parentThread.messages) || !targetMessageId) {
    return null;
  }
  const targetIdx = parentThread.messages.findIndex((m) => m.id === targetMessageId);
  if (targetIdx === -1) return null;

  const messagesToCopy = parentThread.messages.slice(0, targetIdx + 1);
  if (messagesToCopy.length === 0) return null;

  const now = options.now ?? Date.now();
  const clonedMessages: ChatMessage[] = messagesToCopy.map((msg, i) => ({
    id: `msg_br_${now.toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
    role: msg.role,
    content: msg.content,
    timestamp: msg.timestamp,
    ...(msg.error ? { error: true } : {}),
    ...(msg.model ? { model: msg.model } : {}),
    ...(msg.roleId ? { roleId: msg.roleId } : {}),
    ...(msg.fallbackFrom ? { fallbackFrom: msg.fallbackFrom } : {}),
    ...(msg.retryPrompt ? { retryPrompt: msg.retryPrompt } : {}),
    ...(msg.starred ? { starred: true } : {}),
    ...(Array.isArray(msg.versions)
      ? {
          versions: msg.versions.map((v) => ({ ...v })),
          activeVersionIndex: msg.activeVersionIndex ?? msg.versions.length - 1
        }
      : {})
  }));

  const title =
    options.customTitle && options.customTitle.trim()
      ? options.customTitle.trim().slice(0, MAX_THREAD_TITLE_CHARS)
      : deriveBranchThreadTitle(parentThread.title);

  const newThread = createChatThread({
    title,
    roleId: parentThread.roleId,
    messages: clonedMessages,
    videoTitle: parentThread.videoTitle,
    pinned: false,
    now
  });

  return {
    newThread,
    branchedCount: clonedMessages.length
  };
}

export function normalizeChatThreads(raw: unknown): ChatThread[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ChatThread[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);
    const messages = normalizeChatHistory(obj.messages);
    const firstUser = messages.find((m) => m.role === 'user');
    const title =
      (typeof obj.title === 'string' && obj.title.trim().slice(0, MAX_THREAD_TITLE_CHARS)) ||
      (firstUser ? deriveThreadTitleFromMessage(firstUser.content) : DEFAULT_THREAD_TITLE);
    const createdAt =
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now();
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : createdAt;
    const roleId =
      typeof obj.roleId === 'string' && obj.roleId.trim()
        ? obj.roleId.trim().slice(0, 80)
        : DEFAULT_CHAT_ROLE_ID;
    const videoTitle =
      typeof obj.videoTitle === 'string' && obj.videoTitle.trim()
        ? obj.videoTitle.trim().slice(0, 140)
        : undefined;
    out.push({
      id: rawId,
      title,
      roleId,
      messages,
      createdAt,
      updatedAt,
      ...(videoTitle ? { videoTitle } : {}),
      ...(obj.pinned === true ? { pinned: true } : {})
    });
  }
  return sortChatThreads(out).slice(0, MAX_CHAT_THREADS);
}

export function migrateLegacyHistoryToThreads(
  legacyRaw: unknown,
  activeRoleId: string = DEFAULT_CHAT_ROLE_ID,
  now = Date.now()
): ChatThread[] {
  const messages = normalizeChatHistory(legacyRaw);
  if (messages.length === 0) {
    return [createChatThread({ id: `thread_default_${now.toString(36)}`, roleId: activeRoleId, now })];
  }
  return [
    createChatThread({
      id: `thread_migrated_${now.toString(36)}`,
      roleId: activeRoleId,
      messages,
      now
    })
  ];
}

export function renameChatThread(
  threads: ChatThread[],
  threadId: string,
  nextTitle: string
): ChatThread[] {
  const cleaned = nextTitle.replace(/\s+/g, ' ').trim().slice(0, MAX_THREAD_TITLE_CHARS);
  if (!cleaned) return threads;
  return threads.map((t) => (t.id === threadId ? { ...t, title: cleaned } : t));
}

export function deleteChatThread(
  threads: ChatThread[],
  threadId: string,
  fallbackRoleId: string = DEFAULT_CHAT_ROLE_ID,
  now = Date.now()
): { threads: ChatThread[]; nextActiveId: string; removed: boolean } {
  const next = threads.filter((t) => t.id !== threadId);
  if (next.length === threads.length) {
    return { threads, nextActiveId: threads[0]?.id || '', removed: false };
  }
  if (next.length === 0) {
    const fresh = createChatThread({ roleId: fallbackRoleId, now });
    return { threads: [fresh], nextActiveId: fresh.id, removed: true };
  }
  return { threads: next, nextActiveId: next[0].id, removed: true };
}

export function togglePinChatThread(threads: ChatThread[], threadId: string): ChatThread[] {
  let changed = false;
  const next = threads.map((t) => {
    if (t.id !== threadId) return t;
    changed = true;
    if (t.pinned) {
      const { pinned: _removed, ...rest } = t;
      return rest;
    }
    return { ...t, pinned: true };
  });
  return changed ? sortChatThreads(next) : threads;
}

export function deleteChatMessage(
  messages: ChatMessage[],
  targetMsgId: string
): { messages: ChatMessage[]; removed: boolean } {
  const next = messages.filter((m) => m.id !== targetMsgId);
  return { messages: next, removed: next.length !== messages.length };
}

export function filterChatThreads(
  threads: ChatThread[],
  query: string,
  options?: { pinnedOnly?: boolean }
): ChatThread[] {
  const base = options?.pinnedOnly ? threads.filter((t) => Boolean(t.pinned)) : threads;
  const q = String(query || '').trim().toLowerCase();
  if (!q) return base;
  return base.filter((t) => {
    if (t.title.toLowerCase().includes(q)) return true;
    if (t.videoTitle && t.videoTitle.toLowerCase().includes(q)) return true;
    return t.messages.some((m) => m.content.toLowerCase().includes(q));
  });
}

export function countChatThreadCleanupCandidates(threads: ChatThread[]): {
  emptyCount: number;
  unpinnedCount: number;
  pinnedCount: number;
} {
  let emptyCount = 0;
  let unpinnedCount = 0;
  let pinnedCount = 0;
  for (const t of threads) {
    if (t.pinned) pinnedCount++;
    else unpinnedCount++;
    if (t.messages.length === 0) emptyCount++;
  }
  const removableEmptyCount =
    threads.length <= 1 ? 0 : emptyCount === threads.length ? threads.length - 1 : emptyCount;
  return {
    emptyCount: removableEmptyCount,
    unpinnedCount,
    pinnedCount
  };
}

export function cleanupEmptyChatThreads(
  threads: ChatThread[],
  activeThreadId: string,
  fallbackRoleId: string = DEFAULT_CHAT_ROLE_ID,
  now = Date.now()
): { threads: ChatThread[]; nextActiveId: string; removedCount: number } {
  if (threads.length <= 1) {
    return { threads, nextActiveId: threads[0]?.id || '', removedCount: 0 };
  }
  const nonEmpty = threads.filter((t) => t.messages.length > 0);
  if (nonEmpty.length === 0) {
    const keep = threads.find((t) => t.id === activeThreadId) || threads[0];
    return {
      threads: [keep],
      nextActiveId: keep.id,
      removedCount: threads.length - 1
    };
  }
  const removedCount = threads.length - nonEmpty.length;
  if (removedCount === 0) {
    return { threads, nextActiveId: activeThreadId, removedCount: 0 };
  }
  const nextActiveId = nonEmpty.some((t) => t.id === activeThreadId)
    ? activeThreadId
    : nonEmpty[0].id;
  return { threads: sortChatThreads(nonEmpty), nextActiveId, removedCount };
}

export function cleanupUnpinnedChatThreads(
  threads: ChatThread[],
  activeThreadId: string,
  fallbackRoleId: string = DEFAULT_CHAT_ROLE_ID,
  now = Date.now()
): { threads: ChatThread[]; nextActiveId: string; removedCount: number } {
  const unpinnedCount = threads.filter((t) => !t.pinned).length;
  if (unpinnedCount === 0) {
    return { threads, nextActiveId: activeThreadId, removedCount: 0 };
  }
  const pinned = threads.filter((t) => Boolean(t.pinned));
  if (pinned.length === 0) {
    const fresh = createChatThread({ roleId: fallbackRoleId, now });
    return { threads: [fresh], nextActiveId: fresh.id, removedCount: unpinnedCount };
  }
  const nextActiveId = pinned.some((t) => t.id === activeThreadId)
    ? activeThreadId
    : pinned[0].id;
  return { threads: sortChatThreads(pinned), nextActiveId, removedCount: unpinnedCount };
}

export function prepareEditAndResendMessages(
  messages: ChatMessage[],
  targetMsgId: string,
  editedText: string,
  roleId: string,
  now = Date.now()
): { updatedMessages: ChatMessage[]; historyBeforeEdited: ChatMessage[]; prompt: string } | null {
  const prompt = String(editedText || '').trim().slice(0, MAX_CHAT_MESSAGE_CHARS);
  if (!prompt) return null;
  const idx = messages.findIndex((m) => m.id === targetMsgId && m.role === 'user');
  if (idx === -1) return null;
  const historyBeforeEdited = messages.slice(0, idx);
  const editedUserMsg: ChatMessage = {
    ...messages[idx],
    content: prompt,
    timestamp: now,
    roleId
  };
  return {
    updatedMessages: [...historyBeforeEdited, editedUserMsg],
    historyBeforeEdited,
    prompt
  };
}

export function sanitizeMarkdownFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'ai-chat-export'}.md`;
}

export function formatChatThreadExportMarkdown(
  thread: ChatThread,
  role: ChatSystemRole | null | undefined,
  videoContext?: ChatVideoContext | null,
  exportedAtIso: string = new Date().toISOString()
): string {
  const safeTitle = (thread.title || DEFAULT_THREAD_TITLE).replace(/[\r\n]+/g, ' ').trim();
  const lines: string[] = [
    '---',
    'export_type: ai_chat_thread',
    'version: "2.13.0"',
    `thread_id: "${thread.id.replace(/"/g, '')}"`,
    `title: "${safeTitle.replace(/"/g, '\\"')}"`,
    ...(role ? [`system_role: "${role.label.replace(/"/g, '\\"')}"`] : []),
    `message_count: ${thread.messages.length}`,
    `exported_at: "${exportedAtIso}"`,
    '---',
    '',
    `# ${safeTitle}`,
    ''
  ];

  if (role) {
    lines.push(`**System Role:** ${role.label}`);
  }
  if (videoContext?.title || videoContext?.channel) {
    const meta = [videoContext.title, videoContext.channel].filter(Boolean).join(' — ');
    lines.push(`**Video Context:** ${meta}`);
  }
  if (role || videoContext?.title || videoContext?.channel) {
    lines.push('');
  }

  if (thread.messages.length === 0) {
    lines.push('_No messages in this conversation yet._');
    return lines.join('\n');
  }

  for (const msg of thread.messages) {
    const speaker = msg.role === 'user' ? 'User' : msg.error ? 'Assistant (Error)' : 'Assistant';
    const modelTag =
      msg.role === 'model' && msg.model
        ? msg.fallbackFrom
          ? ` \`${msg.model}\` (fallback from \`${msg.fallbackFrom}\`)`
          : ` \`${msg.model}\``
        : '';
    const ts = new Date(msg.timestamp).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
    lines.push(`### ${speaker}${modelTag}`);
    lines.push(`*${ts}*`);
    lines.push('');
    lines.push(msg.content);
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function normalizeCustomRoles(raw: unknown): ChatSystemRole[] {
  if (!Array.isArray(raw)) return [];
  const presetIds = new Set(PRESET_CHAT_ROLES.map((r) => r.id));
  const seen = new Set<string>();
  const out: ChatSystemRole[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const label =
      typeof obj.label === 'string' ? obj.label.trim().slice(0, MAX_ROLE_LABEL_CHARS) : '';
    const instruction =
      typeof obj.instruction === 'string'
        ? obj.instruction.trim().slice(0, MAX_ROLE_INSTRUCTION_CHARS)
        : '';
    if (!label || !instruction) continue;
    const rawId = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
    if (rawId && seen.has(rawId)) continue;
    const id = rawId && !presetIds.has(rawId)
      ? rawId
      : `custom_${out.length}_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24) || 'role'}`;
    if (presetIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label, instruction, isPreset: false });
    if (out.length >= MAX_CUSTOM_ROLES) break;
  }
  return out;
}

export function getAllChatRoles(customRoles: ChatSystemRole[]): ChatSystemRole[] {
  return [...PRESET_CHAT_ROLES, ...customRoles];
}

export function resolveActiveChatRole(
  customRoles: ChatSystemRole[],
  activeRoleId: string
): ChatSystemRole {
  const all = getAllChatRoles(customRoles);
  return all.find((r) => r.id === activeRoleId) || PRESET_CHAT_ROLES[0];
}

export function addCustomRole(
  existing: ChatSystemRole[],
  label: string,
  instruction: string,
  now = Date.now()
): { roles: ChatSystemRole[]; added: ChatSystemRole | null; error?: string } {
  const cleanLabel = label.trim().slice(0, MAX_ROLE_LABEL_CHARS);
  const cleanInstruction = instruction.trim().slice(0, MAX_ROLE_INSTRUCTION_CHARS);
  if (!cleanLabel) {
    return { roles: existing, added: null, error: 'Role name is required.' };
  }
  if (!cleanInstruction) {
    return { roles: existing, added: null, error: 'Role instructions are required.' };
  }
  if (existing.length >= MAX_CUSTOM_ROLES) {
    return { roles: existing, added: null, error: `Maximum of ${MAX_CUSTOM_ROLES} custom roles reached.` };
  }
  const slug = cleanLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'role';
  const id = `custom_${slug}_${now.toString(36)}`;
  const added: ChatSystemRole = { id, label: cleanLabel, instruction: cleanInstruction, isPreset: false };
  return { roles: [...existing, added], added };
}

export function removeCustomRole(
  existing: ChatSystemRole[],
  roleId: string
): { roles: ChatSystemRole[]; removed: boolean } {
  const next = existing.filter((r) => r.id !== roleId);
  return { roles: next, removed: next.length !== existing.length };
}

export function buildVideoChatContext(
  input: ChatVideoContext | null | undefined
): ChatVideoContext | null {
  if (!input || typeof input !== 'object') return null;
  const videoId = typeof input.videoId === 'string' ? input.videoId.trim().slice(0, 64) : '';
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 300) : '';
  const channel = typeof input.channel === 'string' ? input.channel.trim().slice(0, 200) : '';
  const summary =
    typeof input.summary === 'string' ? input.summary.trim().slice(0, MAX_VIDEO_SUMMARY_CONTEXT_CHARS) : '';
  if (!title && !channel && !summary) return null;
  return {
    ...(videoId ? { videoId } : {}),
    ...(title ? { title } : {}),
    ...(channel ? { channel } : {}),
    ...(summary ? { summary } : {}),
    ...(input.source === 'open' || input.source === 'cached' ? { source: input.source } : {})
  };
}

export function resolveSelectedChatVideoContext(
  candidates: ChatVideoContext[],
  selectedContextVideoId: string,
  activeWindowVideoId?: string | null
): ChatVideoContext | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const selectedId = String(selectedContextVideoId || '').trim();
  if (selectedId && selectedId !== 'auto') {
    const matched = candidates.find((c) => c.videoId && c.videoId === selectedId);
    if (matched) return buildVideoChatContext(matched);
  }
  const activeId = activeWindowVideoId ? String(activeWindowVideoId).trim() : '';
  if (activeId) {
    const activeMatch = candidates.find((c) => c.videoId === activeId && c.source !== 'cached');
    if (activeMatch) return buildVideoChatContext(activeMatch);
    const anyActiveMatch = candidates.find((c) => c.videoId === activeId);
    if (anyActiveMatch) return buildVideoChatContext(anyActiveMatch);
  }
  const firstOpen = candidates.find((c) => c.source === 'open');
  return firstOpen ? buildVideoChatContext(firstOpen) : null;
}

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

export function normalizeChatPrefs(raw: unknown): {
  activeRoleId: string;
  includeVideoContext: boolean;
  activeThreadId: string;
  selectedContextVideoId: string;
  drawerWidth: number;
  selectedModel: ChatModelId;
} {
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

export {
  AI_CHAT_PROMPT_TEMPLATES_STORAGE_KEY,
  MAX_PROMPT_TEMPLATES,
  MAX_TEMPLATE_TITLE_CHARS,
  MAX_TEMPLATE_COMMAND_CHARS,
  MAX_TEMPLATE_BODY_CHARS,
  PRESET_CHAT_PROMPT_TEMPLATES,
  normalizeSlashCommand,
  normalizePromptTemplates,
  getAllPromptTemplates,
  addCustomPromptTemplate,
  removeCustomPromptTemplate,
  parseSlashCommandQuery,
  matchSlashCommandTemplates,
  applyPromptTemplate,
  type ChatPromptTemplate
} from './chat-templates';

export {
  CHAT_MODEL_OPTIONS,
  DEFAULT_CHAT_MODEL_ID,
  MAX_CHAT_SERVER_MESSAGE_CHARS,
  normalizeChatModelId,
  getChatModelOption,
  estimateTextTokens,
  computeChatUsageMetrics,
  type ChatModelId,
  type ChatModelOption,
  type ChatUsageLevel,
  type ChatUsageMetrics,
  type ChatUsageMetricsInput
} from './chat-models-and-usage';

export {
  splitTextBySearchQuery,
  buildHighlightedMarkdownBlocks,
  findThreadMessageMatches,
  stepThreadSearchMatchIndex,
  resolveThreadSearchSummary,
  buildSearchSnippet,
  findCrossThreadMessageMatches,
  type SearchTextSegment,
  type HighlightedInlineToken,
  type HighlightedMarkdownBlock,
  type ThreadMessageMatch,
  type ThreadMessageMatchBucket,
  type ThreadMessageSearchResult,
  type CrossThreadMessageHit,
  type CrossThreadSearchGroup,
  type CrossThreadSearchResult
} from './chat-message-search';

export {
  prepareChatMessageForSpeech,
  isMessageTtsActive,
  resolveMessageTtsAriaLabel,
  resolveMessageTtsButtonTitle,
  createSpeechUtterance,
  type ChatMessageTtsState
} from './chat-message-tts';

export {
  CHAT_BACKUP_APP_ID,
  CHAT_BACKUP_EXPORT_TYPE,
  CHAT_BACKUP_SCHEMA_VERSION,
  CHAT_BACKUP_APP_VERSION,
  sanitizeBackupJsonFilename,
  buildChatBackupPayload,
  serializeChatBackupJson,
  parseAndValidateChatBackupJson,
  applyChatBackupRestore,
  formatBackupRestoreSummary,
  type ChatBackupRestoreMode,
  type ChatBackupPayload,
  type ChatBackupParseResult,
  type ChatBackupRestoreResult
} from './chat-backup';

export {
  BOOKMARKS_EXPORT_APP_VERSION,
  BOOKMARKS_EXPORT_SCHEMA_VERSION,
  formatBookmarkedMessageExcerpt,
  toggleChatMessageStar,
  collectBookmarkedMessages,
  countBookmarkedMessages,
  sanitizeBookmarksExportFilename,
  formatBookmarksExportMarkdown,
  buildBookmarksExportPayload,
  serializeBookmarksExportJson,
  parseAndValidateBookmarksExportJson,
  mergeImportedBookmarksIntoThreads,
  formatBookmarksImportSummary,
  type ChatBookmarkEntry,
  type CollectBookmarksOptions,
  type ChatBookmarksExportOptions,
  type ChatBookmarksExportItem,
  type ChatBookmarksExportPayload,
  type ChatBookmarksImportParseResult,
  type ChatBookmarksMergeResult
} from './chat-bookmarks';

