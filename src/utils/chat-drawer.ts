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
}

export interface ChatThread {
  id: string;
  title: string;
  roleId: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  videoTitle?: string;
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
export const MAX_CHAT_THREADS = 25;
export const MAX_CHAT_MESSAGE_CHARS = 12000;
export const MAX_THREAD_TITLE_CHARS = 64;
export const MAX_CUSTOM_ROLES = 20;
export const MAX_ROLE_LABEL_CHARS = 60;
export const MAX_ROLE_INSTRUCTION_CHARS = 2000;
export const MAX_VIDEO_SUMMARY_CONTEXT_CHARS = 8000;
export const DEFAULT_THREAD_TITLE = 'New conversation';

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
    out.push({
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
        : {})
    });
  }
  return out.slice(-MAX_CHAT_MESSAGES);
}

export function deriveThreadTitleFromMessage(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return DEFAULT_THREAD_TITLE;
  if (cleaned.length <= MAX_THREAD_TITLE_CHARS) return cleaned;
  return `${cleaned.slice(0, MAX_THREAD_TITLE_CHARS - 1).trimEnd()}…`;
}

export function createChatThread(
  options: {
    id?: string;
    title?: string;
    roleId?: string;
    messages?: ChatMessage[];
    videoTitle?: string;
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
    ...(options.videoTitle && options.videoTitle.trim() ? { videoTitle: options.videoTitle.trim().slice(0, 140) } : {})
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
      ...(videoTitle ? { videoTitle } : {})
    });
  }
  return out
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CHAT_THREADS);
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
    ...(summary ? { summary } : {})
  };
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

export function normalizeChatPrefs(raw: unknown): {
  activeRoleId: string;
  includeVideoContext: boolean;
  activeThreadId: string;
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
  const includeVideoContext = obj.includeVideoContext !== false;
  return { activeRoleId, includeVideoContext, activeThreadId };
}
