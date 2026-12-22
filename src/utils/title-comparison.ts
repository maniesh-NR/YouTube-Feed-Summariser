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

