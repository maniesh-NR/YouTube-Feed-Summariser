import type { ChatModelId } from './chat-models-and-usage';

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

export interface ChatPrefs {
  activeRoleId: string;
  includeVideoContext: boolean;
  activeThreadId: string;
  selectedContextVideoId: string;
  drawerWidth: number;
  selectedModel: ChatModelId;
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
