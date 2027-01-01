import {
  DEFAULT_CHAT_ROLE_ID,
  DEFAULT_THREAD_TITLE,
  MAX_ROLE_INSTRUCTION_CHARS,
  MAX_ROLE_LABEL_CHARS,
  MAX_CUSTOM_ROLES,
  MAX_VIDEO_SUMMARY_CONTEXT_CHARS,
  PRESET_CHAT_ROLES,
  type ChatMessage,
  type ChatSystemRole,
  type ChatThread,
  type ChatVideoContext
} from '../chat-types-and-constants';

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
