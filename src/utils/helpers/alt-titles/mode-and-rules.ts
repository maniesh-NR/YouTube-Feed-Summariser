export type FeedCardTitleMode = 'ai' | 'dearrow' | 'original' | 'music';

export function normalizeAltTitlesEnabled(val: unknown): boolean {
  if (val === false || val === 'false' || val === 0) return false;
  return true;
}

export function resolveFeedCardTitleMode(options: {
  isMusic?: boolean;
  hasDeArrowTitle?: boolean;
  altTitlesEnabled?: boolean;
  manualOverride?: 'ai' | 'dearrow' | 'original' | null;
}): FeedCardTitleMode {
  if (options.isMusic) return 'music';
  if (options.manualOverride === 'ai') return 'ai';
  if (options.manualOverride === 'dearrow') {
    return options.hasDeArrowTitle ? 'dearrow' : 'original';
  }
  if (options.manualOverride === 'original') {
    return 'original';
  }
  if (options.hasDeArrowTitle) return 'dearrow';
  return options.altTitlesEnabled !== false ? 'ai' : 'original';
}

export function resolveNextFeedCardTitleModeOnToggle(options: {
  currentMode: FeedCardTitleMode;
  hasDeArrowTitle?: boolean;
}): 'ai' | 'dearrow' | 'original' {
  if (options.currentMode === 'ai') {
    return options.hasDeArrowTitle ? 'dearrow' : 'original';
  }
  return 'ai';
}

export function resolveDeArrowButtonClickResult(options: {
  currentMode: FeedCardTitleMode;
  dearrowToggledOriginal?: boolean;
  hasDeArrowTitle?: boolean;
}): {
  nextMode: 'dearrow' | 'original';
  nextDearrowToggledOriginal: boolean;
} {
  if (!options.hasDeArrowTitle) {
    return { nextMode: 'original', nextDearrowToggledOriginal: false };
  }
  if (options.currentMode === 'ai') {
    return { nextMode: 'dearrow', nextDearrowToggledOriginal: false };
  }
  const nextOrig = options.currentMode === 'original' ? false : !Boolean(options.dearrowToggledOriginal);
  return {
    nextMode: nextOrig ? 'original' : 'dearrow',
    nextDearrowToggledOriginal: nextOrig
  };
}

export function applyAiMadePrefix(titleText: string, _isAiGenerated: boolean): string {
  const clean = String(titleText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const stripped = clean.replace(/^(?:\[AI\s*made\]\s*:?\s*)+/i, '').trim();
  if (!stripped) return '';
  return stripped.length > 150 ? stripped.slice(0, 147).trim() + '...' : stripped;
}

export function sanitizeGeneratedAltTitle(
  rawTitle: string,
  fallbackTitle = '',
  options?: { isAiGenerated?: boolean }
): string {
  let cleaned = String(rawTitle || '')
    .replace(/^(?:(?:Alternative\s+)?Title|Headline|Overview)\s*:\s*/i, '')
    .replace(/^["'“”#*`]+|["'“”#*`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip outer quotes a second time if nested inside markdown
  cleaned = cleaned.replace(/^["'“”#*`]+|["'“”#*`]+$/g, '').trim();
  const candidate = cleaned || String(fallbackTitle || '').replace(/\s+/g, ' ').trim();
  if (!candidate) return '';
  return applyAiMadePrefix(candidate, Boolean(options?.isAiGenerated));
}

export function shouldCacheGeneratedAltTitle(
  generated: string,
  originalTitle: string,
  generatedFromContent: boolean
): boolean {
  if (!generatedFromContent) return false;
  const cleanGen = String(generated || '').replace(/\s+/g, ' ').trim();
  const cleanOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
  if (!cleanGen || cleanGen.length < 5) return false;
  if (cleanOrig && cleanGen.toLowerCase() === cleanOrig.toLowerCase()) return false;
  return true;
}

// --- FEAT-02: Per-Channel Auto-Title Rules ---
export type ChannelTitleRule = 'default' | 'exempt' | 'force_ai';

export function normalizeChannelRuleKey(channelName: string): string {
  const cleaned = String(channelName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!cleaned || cleaned === '__proto__' || cleaned === 'constructor' || cleaned === 'prototype') {
    return '';
  }
  return cleaned;
}

export function normalizeChannelTitleRules(raw: unknown): Record<string, 'exempt' | 'force_ai'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, 'exempt' | 'force_ai'> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeChannelRuleKey(k);
    if (!key) continue;
    if (v === 'exempt' || v === 'force_ai') {
      out[key] = v;
    }
  }
  return out;
}

export function setChannelTitleRuleInMap(
  rules: Record<string, 'exempt' | 'force_ai'>,
  channelName: string,
  rule: ChannelTitleRule
): Record<string, 'exempt' | 'force_ai'> {
  const next = normalizeChannelTitleRules(rules);
  const key = normalizeChannelRuleKey(channelName);
  if (!key) return next;
  if (rule === 'exempt' || rule === 'force_ai') {
    next[key] = rule;
  } else {
    delete next[key];
  }
  return next;
}

export type AltTitleGenerationMode = 'on' | 'off' | 'manual';

export function normalizeAltTitleMode(val: unknown): AltTitleGenerationMode {
  if (val === false) return 'off';
  if (val === true) return 'on';
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'off' || s === 'false' || s === 'disabled') return 'off';
  if (s === 'manual' || s === 'click' || s === 'on_demand') return 'manual';
  return 'on';
}

export function resolveAutoTitleDecision(options: {
  altTitlesEnabled?: boolean;
  altTitleMode?: AltTitleGenerationMode | string;
  isMusic?: boolean;
  hasDeArrowTitle?: boolean;
  dearrowSameAsOriginal?: boolean;
  channelName?: string;
  channelRules?: Record<string, 'exempt' | 'force_ai'>;
  manualOverride?: 'ai' | 'dearrow' | 'original' | null;
}): {
  mode: FeedCardTitleMode;
  rule: ChannelTitleRule;
  shouldAutoFetchAi: boolean;
} {
  const key = normalizeChannelRuleKey(options.channelName || '');
  const rule: ChannelTitleRule = (key && options.channelRules?.[key]) || 'default';
  const globalMode: AltTitleGenerationMode =
    options.altTitleMode !== undefined
      ? normalizeAltTitleMode(options.altTitleMode)
      : options.altTitlesEnabled === false
      ? 'off'
      : 'on';
  const effectiveHasDeArrow = Boolean(options.hasDeArrowTitle && !options.dearrowSameAsOriginal);

  if (options.manualOverride === 'ai') {
    return { mode: 'ai', rule, shouldAutoFetchAi: true };
  }
  if (options.manualOverride === 'dearrow') {
    return { mode: options.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
  }
  if (options.manualOverride === 'original') {
    return { mode: 'original', rule, shouldAutoFetchAi: false };
  }

  if (rule === 'exempt') {
    if (options.isMusic) return { mode: 'music', rule, shouldAutoFetchAi: false };
    return { mode: options.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
  }

  if (rule === 'force_ai' && globalMode === 'on') {
    return { mode: 'ai', rule, shouldAutoFetchAi: true };
  }

  if (options.isMusic) {
    return { mode: 'music', rule, shouldAutoFetchAi: false };
  }
  if (effectiveHasDeArrow) {
    return { mode: 'dearrow', rule, shouldAutoFetchAi: false };
  }
  if (globalMode !== 'on') {
    return { mode: options.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
  }
  return { mode: 'ai', rule, shouldAutoFetchAi: true };
}

export function shouldDeferBackgroundAltTitleFetch(options: {
  isExplicitCall?: boolean;
  hasCachedAltTitle?: boolean;
  hasTranscriptInMemoryOrMock?: boolean;
  pageLoadSettled?: boolean;
  isIntersectingViewport?: boolean;
}): {
  action: 'fetch_now' | 'defer_until_load' | 'observe_visibility';
  reason: string;
} {
  if (options.hasCachedAltTitle || options.hasTranscriptInMemoryOrMock || options.isExplicitCall) {
    return { action: 'fetch_now', reason: options.isExplicitCall ? 'explicit' : 'zero_network_cache' };
  }
  if (!options.pageLoadSettled) {
    return { action: 'defer_until_load', reason: 'page_loading' };
  }
  if (options.isIntersectingViewport === false) {
    return { action: 'observe_visibility', reason: 'offscreen' };
  }
  return { action: 'fetch_now', reason: 'visible_after_load' };
}

