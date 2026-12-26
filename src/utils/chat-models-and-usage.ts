export type ChatModelId = 'gemini-helium' | 'gemini-3.5-flash-lite' | 'gemini-3.8-flash';

export interface ChatModelOption {
  id: ChatModelId;
  label: string;
  shortLabel: string;
  tierLabel: string;
  description: string;
  requestBudgetTokens: number;
  maxDraftChars: number;
}

export const DEFAULT_CHAT_MODEL_ID: ChatModelId = 'gemini-helium';
export const MAX_CHAT_SERVER_MESSAGE_CHARS = 8000;
export const MAX_CHAT_SYSTEM_CHARS = 2000;
export const MAX_CHAT_HISTORY_TURNS = 24;
export const MAX_CHAT_TURN_CHARS = 6000;
export const MAX_CHAT_CONTEXT_SUMMARY_CHARS = 12000;

export const CHAT_MODEL_OPTIONS: readonly ChatModelOption[] = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    shortLabel: 'Helium',
    tierLabel: 'Default',
    description: 'Fast all-round Gemini model for video research and Q&A',
    requestBudgetTokens: 12000,
    maxDraftChars: MAX_CHAT_SERVER_MESSAGE_CHARS
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    shortLabel: '3.5 Lite',
    tierLabel: 'Fast Lite',
    description: 'Lowest-latency responses for quick lookups and follow-ups',
    requestBudgetTokens: 10000,
    maxDraftChars: MAX_CHAT_SERVER_MESSAGE_CHARS
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    shortLabel: '3.8 Flash',
    tierLabel: 'Balanced',
    description: 'Higher reasoning depth for technical comparisons and synthesis',
    requestBudgetTokens: 16000,
    maxDraftChars: MAX_CHAT_SERVER_MESSAGE_CHARS
  }
];

export function normalizeChatModelId(raw: unknown): ChatModelId {
  if (typeof raw !== 'string') return DEFAULT_CHAT_MODEL_ID;
  const trimmed = raw.trim();
  const matched = CHAT_MODEL_OPTIONS.find((m) => m.id === trimmed);
  return matched ? matched.id : DEFAULT_CHAT_MODEL_ID;
}

export function getChatModelOption(raw: unknown): ChatModelOption {
  const id = normalizeChatModelId(raw);
  return CHAT_MODEL_OPTIONS.find((m) => m.id === id) || CHAT_MODEL_OPTIONS[0];
}

export function estimateTextTokens(raw: unknown): number {
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const cjkMatches = trimmed.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkLen = Math.max(0, trimmed.length - cjkCount);
  return Math.max(1, cjkCount + Math.ceil(nonCjkLen / 4));
}

export type ChatUsageLevel = 'normal' | 'elevated' | 'critical';

export interface ChatUsageMetricsInput {
  draftText: string;
  systemInstruction?: string;
  historyMessages?: Array<{ role: 'user' | 'model'; content: string; error?: boolean }>;
  includeVideoContext?: boolean;
  videoContext?: {
    title?: string;
    channel?: string;
    summary?: string;
  } | null;
  modelId?: string;
}

export interface ChatUsageMetrics {
  model: ChatModelOption;
  draftChars: number;
  draftTrimmedChars: number;
  maxDraftChars: number;
  draftPct: number;
  draftOverLimit: boolean;
  draftTokens: number;
  systemChars: number;
  systemTokens: number;
  historyTurnsIncluded: number;
  historyChars: number;
  historyTokens: number;
  contextChars: number;
  contextTokens: number;
  totalPromptChars: number;
  totalPromptTokens: number;
  budgetTokens: number;
  budgetPct: number;
  level: ChatUsageLevel;
  statusLabel: string;
}

export function computeChatUsageMetrics(input: ChatUsageMetricsInput): ChatUsageMetrics {
  const model = getChatModelOption(input.modelId);
  const draftRaw = typeof input.draftText === 'string' ? input.draftText : '';
  const draftChars = draftRaw.length;
  const draftTrimmedChars = draftRaw.trim().length;
  const maxDraftChars = model.maxDraftChars;
  const draftPct = Math.min(100, Math.round((draftChars / maxDraftChars) * 100));
  const draftOverLimit = draftChars > maxDraftChars;
  const draftTokens = estimateTextTokens(draftRaw);

  const sysText =
    typeof input.systemInstruction === 'string'
      ? input.systemInstruction.trim().slice(0, MAX_CHAT_SYSTEM_CHARS)
      : '';
  const systemChars = sysText.length;
  const systemTokens = estimateTextTokens(sysText);

  const validHistory = Array.isArray(input.historyMessages)
    ? input.historyMessages
        .filter((m) => m && !m.error && (m.role === 'user' || m.role === 'model') && typeof m.content === 'string' && m.content.trim())
        .slice(-MAX_CHAT_HISTORY_TURNS)
    : [];

  let historyChars = 0;
  let historyTokens = 0;
  for (const turn of validHistory) {
    const capped = turn.content.trim().slice(0, MAX_CHAT_TURN_CHARS);
    historyChars += capped.length;
    historyTokens += estimateTextTokens(capped);
  }

  let contextChars = 0;
  let contextTokens = 0;
  if (input.includeVideoContext && input.videoContext) {
    const ctxTitle = typeof input.videoContext.title === 'string' ? input.videoContext.title.trim().slice(0, 300) : '';
    const ctxChannel = typeof input.videoContext.channel === 'string' ? input.videoContext.channel.trim().slice(0, 200) : '';
    const ctxSummary =
      typeof input.videoContext.summary === 'string'
        ? input.videoContext.summary.trim().slice(0, MAX_CHAT_CONTEXT_SUMMARY_CHARS)
        : '';
    const combinedContext = [ctxTitle, ctxChannel, ctxSummary].filter(Boolean).join('\n');
    contextChars = combinedContext.length;
    contextTokens = estimateTextTokens(combinedContext);
  }

  const totalPromptChars = draftChars + systemChars + historyChars + contextChars;
  const totalPromptTokens = draftTokens + systemTokens + historyTokens + contextTokens;
  const budgetTokens = model.requestBudgetTokens;
  const budgetPct = Math.min(100, Math.round((totalPromptTokens / budgetTokens) * 100));

  const level: ChatUsageLevel =
    draftOverLimit || budgetPct >= 90
      ? 'critical'
      : draftPct >= 80 || budgetPct >= 65
      ? 'elevated'
      : 'normal';

  const statusLabel = draftOverLimit
    ? 'Over limit'
    : level === 'critical'
    ? 'Near limit'
    : level === 'elevated'
    ? 'High'
    : 'Ready';

  return {
    model,
    draftChars,
    draftTrimmedChars,
    maxDraftChars,
    draftPct,
    draftOverLimit,
    draftTokens,
    systemChars,
    systemTokens,
    historyTurnsIncluded: validHistory.length,
    historyChars,
    historyTokens,
    contextChars,
    contextTokens,
    totalPromptChars,
    totalPromptTokens,
    budgetTokens,
    budgetPct,
    level,
    statusLabel
  };
}
