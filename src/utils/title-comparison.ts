import {
  applyAiMadePrefix,
  formatDeArrowTitle,
  isDeArrowTitleSameAsOriginal,
  resolveAutoTitleDecision,
  type AltTitleGenerationMode,
  type ChannelTitleRule
} from './userscript-helpers';

export interface TitleComparableVideo {
  id: string;
  title: string;
  originalTitle?: string;
  dearrowTitle?: string;
  aiTitle?: string;
  channel: string;
  isMusic?: boolean;
  isAiGenerated?: boolean;
}

export interface ClickbaitSignals {
  allCapsWords: string[];
  exclamationCount: number;
  emojiCount: number;
  score: number; // 0-100
  label: 'Clean' | 'Mild' | 'Clickbait';
}

export interface TitleComparisonMetrics {
  videoId: string;
  channel: string;
  originalTitle: string;
  dearrowRaw: string;
  dearrowFormatted: string;
  hasDeArrow: boolean;
  dearrowSameAsOriginal: boolean;
  aiTitleRaw: string;
  aiTitleDisplay: string;
  hasAiTitle: boolean;
  aiWithinLimit: boolean;
  originalSignals: ClickbaitSignals;
  dearrowSignals: ClickbaitSignals | null;
  aiSignals: ClickbaitSignals | null;
  origVsDearrowSimilarity: number | null; // 0-1
  origVsAiSimilarity: number | null; // 0-1
  dearrowVsAiSimilarity: number | null; // 0-1
  decisionMode: 'original' | 'dearrow' | 'ai' | 'music';
  effectiveDisplayMode: 'original' | 'dearrow' | 'ai';
  channelRule: ChannelTitleRule;
  decisionReason: string;
  dearrowVerdict: 'missing' | 'format_copy' | 'substantive_rewrite';
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'of', 'to', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'and', 'or', 'is', 'are', 'was', 'were'
]);

export function tokenizeComparisonWords(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

export function computeWordJaccardSimilarity(a: string, b: string): number {
  const setA = new Set(tokenizeComparisonWords(a));
  const setB = new Set(tokenizeComparisonWords(b));
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 100) / 100;
}

export function analyzeClickbaitSignals(title: string): ClickbaitSignals {
  const text = String(title || '');
  const rawCaps = text.match(/\b[A-Z]{4,}\b/g) || [];
  // Ignore common tech/agency acronyms when judging clickbait shouting
  const acronyms = new Set(['NASA', 'JWST', 'RISC', 'SPEC', 'VEVO', 'HTML', 'JSON', 'HTTP', 'HTTPS', 'CUDA', 'FPGA', 'ASIC', 'RAFT', 'BIOS', 'NVME', 'DRAM', 'DDR5']);
  const allCapsWords = rawCaps.filter((w) => !acronyms.has(w));
  const exclamationCount = (text.match(/!/g) || []).length;
  const emojiMatches = text.match(/[\u{1F300}-\u{1FAFF}]/gu) || [];
  const emojiCount = emojiMatches.length;

  let score = 0;
  score += Math.min(45, allCapsWords.length * 18);
  score += Math.min(35, exclamationCount * 14);
  score += Math.min(20, emojiCount * 12);
  score = Math.min(100, score);

  const label: ClickbaitSignals['label'] = score >= 40 ? 'Clickbait' : score >= 15 ? 'Mild' : 'Clean';
  return {
    allCapsWords,
    exclamationCount,
    emojiCount,
    score,
    label
  };
}

export function computeTitleComparisonMetrics(
  video: TitleComparableVideo,
  options: {
    dearrowSimulated: boolean;
    altTitlesEnabled: boolean;
    altTitleMode: AltTitleGenerationMode;
    channelRules: Record<string, 'exempt' | 'force_ai'>;
    manualOverride?: 'original' | 'dearrow' | 'ai' | null;
    dearrowToggledOriginal?: boolean;
  }
): TitleComparisonMetrics {
  const originalTitle = video.originalTitle || video.title || '';
  const dearrowRaw = (video.dearrowTitle || '').trim();
  const dearrowFormatted = dearrowRaw
    ? formatDeArrowTitle(dearrowRaw, { formatMode: 'clean' }) || dearrowRaw
    : '';
  const hasDeArrow = Boolean(options.dearrowSimulated && dearrowFormatted);
  const dearrowSameAsOriginal = Boolean(
    hasDeArrow && isDeArrowTitleSameAsOriginal(originalTitle, dearrowFormatted)
  );
  const aiTitleRaw = (video.aiTitle || '').trim();
  const hasAiTitle = aiTitleRaw.length > 0;
  const aiTitleDisplay = hasAiTitle
    ? applyAiMadePrefix(aiTitleRaw, Boolean(video.isAiGenerated))
    : '';

  const decision = resolveAutoTitleDecision({
    altTitlesEnabled: options.altTitlesEnabled,
    altTitleMode: options.altTitleMode,
    isMusic: video.isMusic,
    hasDeArrowTitle: hasDeArrow,
    dearrowSameAsOriginal,
    channelName: video.channel,
    channelRules: options.channelRules,
    manualOverride: options.manualOverride || null
  });

  let effectiveDisplayMode: 'original' | 'dearrow' | 'ai' = 'original';
  if (video.isMusic && options.manualOverride === 'ai') {
    effectiveDisplayMode = 'ai';
  } else if (decision.mode === 'ai') {
    effectiveDisplayMode = 'ai';
  } else if (decision.mode === 'dearrow' && !options.dearrowToggledOriginal) {
    effectiveDisplayMode = 'dearrow';
  }

  let dearrowVerdict: TitleComparisonMetrics['dearrowVerdict'] = 'missing';
  if (hasDeArrow) {
    dearrowVerdict = dearrowSameAsOriginal ? 'format_copy' : 'substantive_rewrite';
  }

  return {
    videoId: video.id,
    channel: video.channel,
    originalTitle,
    dearrowRaw,
    dearrowFormatted,
    hasDeArrow,
    dearrowSameAsOriginal,
    aiTitleRaw,
    aiTitleDisplay,
    hasAiTitle,
    aiWithinLimit: aiTitleRaw.length <= 150,
    originalSignals: analyzeClickbaitSignals(originalTitle),
    dearrowSignals: hasDeArrow ? analyzeClickbaitSignals(dearrowFormatted) : null,
    aiSignals: hasAiTitle ? analyzeClickbaitSignals(aiTitleDisplay) : null,
    origVsDearrowSimilarity: hasDeArrow ? computeWordJaccardSimilarity(originalTitle, dearrowFormatted) : null,
    origVsAiSimilarity: hasAiTitle ? computeWordJaccardSimilarity(originalTitle, aiTitleDisplay) : null,
    dearrowVsAiSimilarity: hasDeArrow && hasAiTitle ? computeWordJaccardSimilarity(dearrowFormatted, aiTitleDisplay) : null,
    decisionMode: decision.mode,
    effectiveDisplayMode,
    channelRule: decision.rule,
    decisionReason: describeDecisionReason({
      isMusic: Boolean(video.isMusic),
      manualOverride: options.manualOverride || null,
      decisionMode: decision.mode,
      rule: decision.rule,
      hasDeArrow,
      dearrowSameAsOriginal,
      dearrowToggledOriginal: Boolean(options.dearrowToggledOriginal),
      altTitleMode: options.altTitleMode
    }),
    dearrowVerdict
  };
}

function describeDecisionReason(ctx: {
  isMusic: boolean;
  manualOverride: 'original' | 'dearrow' | 'ai' | null;
  decisionMode: 'original' | 'dearrow' | 'ai' | 'music';
  rule: ChannelTitleRule;
  hasDeArrow: boolean;
  dearrowSameAsOriginal: boolean;
  dearrowToggledOriginal: boolean;
  altTitleMode: AltTitleGenerationMode;
}): string {
  if (ctx.isMusic && ctx.manualOverride === 'ai') {
    return 'Music video is normally exempt, manually switched to AI title.';
  }
  if (ctx.isMusic && ctx.rule === 'force_ai' && ctx.decisionMode === 'ai') {
    return 'Channel rule "Always AI" overrides default music exemption.';
  }
  if (ctx.isMusic) {
    return 'Music video is exempt from automatic title replacement.';
  }
  if (ctx.manualOverride) {
    return `Manual per-card override selected (${ctx.manualOverride}).`;
  }
  if (ctx.rule === 'force_ai') {
    return 'Channel rule "Always AI" overrides default DeArrow preference.';
  }
  if (ctx.rule === 'exempt') {
    return ctx.hasDeArrow
      ? 'Channel rule "Exempt" keeps DeArrow/original instead of AI title.'
      : 'Channel rule "Exempt" preserves the creator original title.';
  }
  if (ctx.altTitleMode === 'off') {
    return ctx.hasDeArrow
      ? 'Global AI titles are Off; showing DeArrow title.'
      : 'Global AI titles are Off; showing original title.';
  }
  if (ctx.altTitleMode === 'manual') {
    return ctx.hasDeArrow
      ? 'Global AI titles are Manual; showing DeArrow title until toggled.'
      : 'Global AI titles are Manual; showing original title until toggled.';
  }
  if (ctx.hasDeArrow && ctx.dearrowSameAsOriginal) {
    return 'DeArrow matches original (format-only copy), so Auto-AI stepped in.';
  }
  if (ctx.hasDeArrow && ctx.dearrowToggledOriginal) {
    return 'DeArrow is active, toggled to Show Original Details.';
  }
  if (ctx.hasDeArrow) {
    return 'Substantive DeArrow rewrite detected; AI title yields to DeArrow.';
  }
  return 'No DeArrow title available; Auto-AI generated a concise factual title.';
}

export interface TitleDiffToken {
  text: string;
  kind: 'same' | 'removed' | 'added';
}

export interface TitleWordDiffResult {
  tokens: TitleDiffToken[];
  stats: {
    same: number;
    removed: number;
    added: number;
  };
}

/**
 * Computes an exact word-level LCS diff between two title strings while
 * preserving original casing and punctuation so format-only rewrites
 * (e.g. ALL CAPS / "!!" removal) remain clearly visible.
 */
export function computeTitleWordDiff(beforeText: string, afterText: string): TitleWordDiffResult {
  const beforeWords = String(beforeText || '').trim().split(/\s+/).filter(Boolean);
  const afterWords = String(afterText || '').trim().split(/\s+/).filter(Boolean);
  const n = beforeWords.length;
  const m = afterWords.length;

  if (n === 0 && m === 0) {
    return { tokens: [], stats: { same: 0, removed: 0, added: 0 } };
  }
  if (n === 0) {
    return {
      tokens: afterWords.map((text) => ({ text, kind: 'added' as const })),
      stats: { same: 0, removed: 0, added: m }
    };
  }
  if (m === 0) {
    return {
      tokens: beforeWords.map((text) => ({ text, kind: 'removed' as const })),
      stats: { same: 0, removed: n, added: 0 }
    };
  }

  const dp: number[][] = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (beforeWords[i - 1] === afterWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const reversed: TitleDiffToken[] = [];
  let i = n;
  let j = m;
  let same = 0;
  let removed = 0;
  let added = 0;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && beforeWords[i - 1] === afterWords[j - 1]) {
      reversed.push({ text: afterWords[j - 1], kind: 'same' });
      same++;
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      reversed.push({ text: afterWords[j - 1], kind: 'added' });
      added++;
      j--;
    } else {
      reversed.push({ text: beforeWords[i - 1], kind: 'removed' });
      removed++;
      i--;
    }
  }

  return {
    tokens: reversed.reverse(),
    stats: { same, removed, added }
  };
}

/**
 * Returns true when the video's active displayed title (DeArrow or AI) actually
 * differs from the creator original title. Exempt music videos, "Use Original"
 * overrides, and exact-copy DeArrow titles count as unchanged.
 */
export function hasTitleComparisonChange(metrics: TitleComparisonMetrics): boolean {
  const orig = metrics.originalTitle.trim();
  const activeTitle =
    metrics.effectiveDisplayMode === 'ai'
      ? metrics.aiTitleDisplay.trim()
      : metrics.effectiveDisplayMode === 'dearrow'
      ? metrics.dearrowFormatted.trim()
      : orig;
  return Boolean(activeTitle && activeTitle !== orig);
}

/**
 * Formats a concise, copy-paste-ready Markdown summary of a single video's
 * title comparison, decision trace, clickbait scores, similarities, and
 * word-level diff stats.
 */
export function formatTitleComparisonSummary(
  metrics: TitleComparisonMetrics,
  diffs?: {
    origToDearrow: TitleWordDiffResult | null;
    origToAi: TitleWordDiffResult | null;
    dearrowToAi: TitleWordDiffResult | null;
  } | null
): string {
  const fmtPct = (v: number | null) => (v === null ? 'N/A' : `${Math.round(v * 100)}%`);
  const fmtDiff = (d: TitleWordDiffResult | null | undefined, sim: number | null) => {
    if (!d) return 'N/A';
    return `+${d.stats.added} -${d.stats.removed} ${d.stats.same} kept (${fmtPct(sim)})`;
  };

  const verdictLabel =
    metrics.dearrowVerdict === 'format_copy'
      ? 'Format-only copy'
      : metrics.dearrowVerdict === 'substantive_rewrite'
      ? 'Substantive rewrite'
      : 'Unavailable';

  const ruleLabel =
    metrics.channelRule === 'force_ai'
      ? 'Always AI'
      : metrics.channelRule === 'exempt'
      ? 'Exempt'
      : 'Default';

  const lines: string[] = [
    `## Title Comparison: ${metrics.channel} (${metrics.videoId})`,
    `- Active winner: ${metrics.effectiveDisplayMode.toUpperCase()}`,
    `- DeArrow verdict: ${verdictLabel}`,
    `- Channel rule: ${ruleLabel}`,
    `- Reason: ${metrics.decisionReason}`,
    '',
    `- Creator Original [${metrics.originalSignals.label}, ${metrics.originalTitle.length} chars]: ${metrics.originalTitle}`,
    metrics.hasDeArrow && metrics.dearrowSignals
      ? `- DeArrow Crowd [${metrics.dearrowSignals.label}, ${metrics.dearrowFormatted.length} chars]: ${metrics.dearrowFormatted}`
      : '- DeArrow Crowd: Unavailable',
    metrics.hasAiTitle && metrics.aiSignals
      ? `- AI Summary Title [${metrics.aiSignals.label}, ${metrics.aiTitleRaw.length}/150 chars]: ${metrics.aiTitleDisplay}`
      : '- AI Summary Title: Unavailable',
    '',
    `- Original → DeArrow: ${fmtDiff(diffs?.origToDearrow, metrics.origVsDearrowSimilarity)}`,
    `- Original → AI Title: ${fmtDiff(diffs?.origToAi, metrics.origVsAiSimilarity)}`,
    `- DeArrow → AI Title: ${fmtDiff(diffs?.dearrowToAi, metrics.dearrowVsAiSimilarity)}`
  ];

  return lines.join('\n');
}

export interface TitleSandboxInput {
  channel: string;
  originalTitle: string;
  dearrowTitle: string;
  aiTitle: string;
  dearrowSimulated: boolean;
  isMusic: boolean;
  isAiGenerated: boolean;
  altTitleMode: AltTitleGenerationMode;
  channelRule: ChannelTitleRule;
}

export interface TitleSandboxPreset {
  id: string;
  label: string;
  input: TitleSandboxInput;
}

export const TITLE_SANDBOX_PRESETS: TitleSandboxPreset[] = [
  {
    id: 'substantive',
    label: 'Clickbait + DeArrow Rewrite',
    input: {
      channel: 'Chip Lab',
      originalTitle: 'THIS GPU CHANGES EVERYTHING!! 🤯',
      dearrowTitle: 'RTX benchmark tests show 22% faster ray tracing',
      aiTitle: 'Benchmarks show 22% ray-tracing speedup and lower power draw at 4K',
      dearrowSimulated: true,
      isMusic: false,
      isAiGenerated: false,
      altTitleMode: 'on',
      channelRule: 'default'
    }
  },
  {
    id: 'format_copy',
    label: 'Format-Only DeArrow Copy',
    input: {
      channel: 'Space Daily',
      originalTitle: 'MARS ROVER FINDS ICE WATER!!',
      dearrowTitle: 'Mars rover finds ice water',
      aiTitle: 'Perseverance spectrometer detects subsurface ice deposits in Jezero Crater',
      dearrowSimulated: true,
      isMusic: false,
      isAiGenerated: false,
      altTitleMode: 'on',
      channelRule: 'default'
    }
  },
  {
    id: 'music_exempt',
    label: 'Music Exemption',
    input: {
      channel: 'Artist VEVO',
      originalTitle: 'Midnight Drive (Official Music Video)',
      dearrowTitle: '',
      aiTitle: 'Synth-pop single featuring neon night driving footage',
      dearrowSimulated: true,
      isMusic: true,
      isAiGenerated: false,
      altTitleMode: 'on',
      channelRule: 'default'
    }
  }
];

export function evaluateTitleSandbox(input: TitleSandboxInput) {
  const channel = input.channel.trim() || 'Sandbox Channel';
  const channelRules: Record<string, 'exempt' | 'force_ai'> = {};
  if (input.channelRule === 'exempt' || input.channelRule === 'force_ai') {
    channelRules[channel.toLowerCase()] = input.channelRule;
  }

  const video: TitleComparableVideo = {
    id: 'sandbox_custom',
    title: input.originalTitle,
    originalTitle: input.originalTitle,
    dearrowTitle: input.dearrowTitle,
    aiTitle: input.aiTitle,
    channel,
    isMusic: input.isMusic,
    isAiGenerated: input.isAiGenerated
  };

  const metrics = computeTitleComparisonMetrics(video, {
    dearrowSimulated: input.dearrowSimulated,
    altTitlesEnabled: input.altTitleMode !== 'off',
    altTitleMode: input.altTitleMode,
    channelRules,
    manualOverride: null,
    dearrowToggledOriginal: false
  });

  const diffs = {
    origToDearrow: metrics.hasDeArrow
      ? computeTitleWordDiff(metrics.originalTitle, metrics.dearrowFormatted)
      : null,
    origToAi: metrics.hasAiTitle
      ? computeTitleWordDiff(metrics.originalTitle, metrics.aiTitleDisplay)
      : null,
    dearrowToAi:
      metrics.hasDeArrow && metrics.hasAiTitle
        ? computeTitleWordDiff(metrics.dearrowFormatted, metrics.aiTitleDisplay)
        : null
  };

  const activeTitle =
    metrics.effectiveDisplayMode === 'ai'
      ? metrics.aiTitleDisplay
      : metrics.effectiveDisplayMode === 'dearrow'
      ? metrics.dearrowFormatted
      : metrics.originalTitle;

  return { metrics, diffs, activeTitle };
}

export const SANDBOX_PRESETS_STORAGE_KEY = 'yt_sim_title_sandbox_presets_v1';
export const MAX_SAVED_SANDBOX_PRESETS = 20;

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeSandboxInput(raw: unknown): TitleSandboxInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const altTitleMode: AltTitleGenerationMode =
    obj.altTitleMode === 'manual' || obj.altTitleMode === 'off' ? obj.altTitleMode : 'on';
  const channelRule: ChannelTitleRule =
    obj.channelRule === 'exempt' || obj.channelRule === 'force_ai' ? obj.channelRule : 'default';
  return {
    channel: typeof obj.channel === 'string' ? obj.channel : 'Sandbox Channel',
    originalTitle: typeof obj.originalTitle === 'string' ? obj.originalTitle : '',
    dearrowTitle: typeof obj.dearrowTitle === 'string' ? obj.dearrowTitle : '',
    aiTitle: typeof obj.aiTitle === 'string' ? obj.aiTitle : '',
    dearrowSimulated: typeof obj.dearrowSimulated === 'boolean' ? obj.dearrowSimulated : true,
    isMusic: Boolean(obj.isMusic),
    isAiGenerated: Boolean(obj.isAiGenerated),
    altTitleMode,
    channelRule
  };
}

export function loadSavedSandboxPresets(storage?: StorageLike | null): TitleSandboxPreset[] {
  const store = storage ?? getDefaultStorage();
  if (!store) return [];
  try {
    const raw = store.getItem(SANDBOX_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: TitleSandboxPreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const label = typeof obj.label === 'string' ? obj.label.trim() : '';
      const input = normalizeSandboxInput(obj.input);
      if (!id || !label || !input) continue;
      out.push({ id, label: label.slice(0, 60), input });
      if (out.length >= MAX_SAVED_SANDBOX_PRESETS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function persistSavedSandboxPresets(
  presets: TitleSandboxPreset[],
  storage?: StorageLike | null
): boolean {
  const store = storage ?? getDefaultStorage();
  if (!store) return false;
  try {
    store.setItem(
      SANDBOX_PRESETS_STORAGE_KEY,
      JSON.stringify(presets.slice(0, MAX_SAVED_SANDBOX_PRESETS))
    );
    return true;
  } catch {
    return false;
  }
}

export function saveSandboxPreset(
  existing: TitleSandboxPreset[],
  rawLabel: string,
  input: TitleSandboxInput,
  nowMs: number = Date.now()
): TitleSandboxPreset[] {
  const label = rawLabel.trim().slice(0, 60);
  if (!label) return existing;
  const normalized = normalizeSandboxInput(input);
  if (!normalized) return existing;
  const matchIdx = existing.findIndex((p) => p.label.toLowerCase() === label.toLowerCase());
  if (matchIdx >= 0) {
    const next = [...existing];
    next[matchIdx] = { ...next[matchIdx], label, input: normalized };
    return next;
  }
  const suffix = Math.random().toString(36).slice(2, 6);
  const created: TitleSandboxPreset = {
    id: `custom_${nowMs}_${suffix}`,
    label,
    input: normalized
  };
  return [created, ...existing].slice(0, MAX_SAVED_SANDBOX_PRESETS);
}

export function deleteSandboxPreset(
  existing: TitleSandboxPreset[],
  presetId: string
): TitleSandboxPreset[] {
  return existing.filter((p) => p.id !== presetId);
}

