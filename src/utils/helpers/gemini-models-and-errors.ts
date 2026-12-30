export function resolveNextModelDown(
  currentModel: string,
  fallbackLadder: string[],
  availableModels: string[]
): string | null {
  const isAsk = String(currentModel || '').toLowerCase().includes('ask');
  let startIdx = 0;
  if (!isAsk) {
    let idx = fallbackLadder.indexOf(currentModel);
    if (idx === -1) {
      idx = fallbackLadder.findIndex((m) => !m.includes('pro'));
      if (idx === -1) idx = 0;
    }
    startIdx = idx + 1;
  }
  for (let i = startIdx; i < fallbackLadder.length; i++) {
    const candidate = fallbackLadder[i];
    if (
      availableModels.length === 0 ||
      availableModels.includes(candidate) ||
      availableModels.includes(candidate + '-preview')
    ) {
      return candidate;
    }
  }
  return null;
}

export interface AskFallbackDecision {
  shouldFallback: boolean;
  nextModel: string | null;
  reason: 'cancelled' | 'no_key' | 'no_eligible_model' | 'ladder_fallback';
  note?: string;
}

export function resolveAskFallbackPlan(options: {
  currentModel: string;
  fallbackLadder: string[];
  availableModels: string[];
  hasApiKey: boolean;
  cancelled?: boolean;
  errorMessage?: string;
}): AskFallbackDecision {
  if (options.cancelled) {
    return { shouldFallback: false, nextModel: null, reason: 'cancelled' };
  }
  if (!options.hasApiKey) {
    return { shouldFallback: false, nextModel: null, reason: 'no_key' };
  }
  const nextModel = resolveNextModelDown(
    options.currentModel,
    options.fallbackLadder,
    options.availableModels
  );
  if (!nextModel) {
    return { shouldFallback: false, nextModel: null, reason: 'no_eligible_model' };
  }
  const firstLine = (options.errorMessage || 'YouTube Ask failed').split('\n')[0];
  return {
    shouldFallback: true,
    nextModel,
    reason: 'ladder_fallback',
    note: `⚠ YouTube Ask failed (${firstLine}). Automatically proceeding with ${nextModel}.`
  };
}

export function extractGeminiNonThoughtText(
  parts: Array<{ text?: string; thought?: boolean } | null | undefined>
): string {
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => p && !p.thought && typeof p.text === 'string')
    .map((p) => p!.text!)
    .join('')
    .trim();
}

export function buildFollowUpModelCandidates(options: {
  selectedModel?: string;
  fallbackLadder?: string[];
  availableModels?: string[] | null;
}): string[] {
  const opts = options || {};
  const isTextEligible = (m: string) => {
    const lower = String(m || '').trim().toLowerCase();
    if (!lower) return false;
    return !/(?:transcribe|translate|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm|decision-)/.test(
      lower
    );
  };

  const ladder = Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : [];
  const selected = String(opts.selectedModel || '').trim();
  const isAskSelected = selected.toLowerCase().includes('ask');

  const ordered: string[] = [];
  const pushUnique = (model: string) => {
    const clean = String(model || '').trim();
    if (clean && !ordered.includes(clean)) {
      ordered.push(clean);
    }
  };

  if (selected && (isAskSelected || isTextEligible(selected))) {
    pushUnique(selected);
  }

  let startIdx = 0;
  if (selected && !isAskSelected) {
    const idx = ladder.indexOf(selected);
    if (idx !== -1) {
      startIdx = idx + 1;
    } else {
      startIdx = 0;
    }
  }

  for (let i = startIdx; i < ladder.length; i++) {
    const candidate = String(ladder[i] || '').trim();
    if (candidate && isTextEligible(candidate)) {
      pushUnique(candidate);
    }
  }

  if (ordered.length <= 1 && ladder.length > 0) {
    for (let i = 0; i < ladder.length; i++) {
      const candidate = String(ladder[i] || '').trim();
      if (candidate && isTextEligible(candidate)) {
        pushUnique(candidate);
      }
    }
  }

  const avail = Array.isArray(opts.availableModels)
    ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
    : [];
  if (avail.length === 0) {
    return ordered;
  }

  const availSet = new Set(avail);
  const filtered: string[] = [];
  for (const candidate of ordered) {
    if (candidate.toLowerCase().includes('ask')) {
      filtered.push(candidate);
      continue;
    }
    if (availSet.has(candidate)) {
      if (!filtered.includes(candidate)) filtered.push(candidate);
    } else if (availSet.has(candidate + '-preview')) {
      if (!filtered.includes(candidate + '-preview')) filtered.push(candidate + '-preview');
    } else if (candidate === selected && !filtered.includes(candidate)) {
      filtered.push(candidate);
    }
  }
  if (filtered.length <= 1 && ladder.length > 0) {
    for (const candidate of ladder) {
      if (!candidate || !isTextEligible(candidate)) continue;
      if (availSet.has(candidate) && !filtered.includes(candidate)) {
        filtered.push(candidate);
      } else if (availSet.has(candidate + '-preview') && !filtered.includes(candidate + '-preview')) {
        filtered.push(candidate + '-preview');
      }
    }
  }
  return filtered.length > 0 ? filtered : ordered;
}

export function buildFactCheckModelCandidates(options: {
  explicitModel?: string;
  factModel?: string;
  primaryModel?: string;
  defaultModel?: string;
  factPreferred?: string[];
  fallbackLadder?: string[];
  textModels?: string[];
  availableModels?: string[] | null;
}): string[] {
  const opts = options || {};
  const isFactEligible = (m: string) => {
    const lower = String(m || '').trim().toLowerCase();
    if (!lower) return false;
    return !/(?:ask|transcribe|translate|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm|decision-)/.test(
      lower
    );
  };

  const orderedBase: string[] = [];
  const pushUnique = (list: string[], model: string) => {
    const clean = String(model || '').trim();
    if (clean && isFactEligible(clean) && !list.includes(clean)) {
      list.push(clean);
    }
  };

  if (opts.explicitModel) pushUnique(orderedBase, opts.explicitModel);
  if (opts.factModel) pushUnique(orderedBase, opts.factModel);
  for (const m of Array.isArray(opts.factPreferred) ? opts.factPreferred : []) pushUnique(orderedBase, m);
  if (opts.primaryModel) pushUnique(orderedBase, opts.primaryModel);
  if (opts.defaultModel) pushUnique(orderedBase, opts.defaultModel);
  for (const m of Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : []) pushUnique(orderedBase, m);
  for (const m of Array.isArray(opts.textModels) ? opts.textModels : []) pushUnique(orderedBase, m);

  const avail = Array.isArray(opts.availableModels)
    ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
    : [];
  if (avail.length === 0) {
    return orderedBase;
  }

  const availSet = new Set(avail);
  const resolved: string[] = [];
  for (const m of orderedBase) {
    if (availSet.has(m)) {
      pushUnique(resolved, m);
    } else if (availSet.has(m + '-preview')) {
      pushUnique(resolved, m + '-preview');
    }
  }

  const discovered = avail
    .filter((m) => /^(?:gemini|gemma)-/i.test(m) && isFactEligible(m) && !resolved.includes(m))
    .sort((a, b) => {
      const rank = (name: string) => {
        const lower = name.toLowerCase();
        if (lower.includes('flash') && !lower.includes('lite')) return 0;
        if (lower.includes('flash')) return 1;
        if (lower.includes('pro')) return 2;
        return 3;
      };
      return rank(a) - rank(b);
    });
  for (const m of discovered) {
    pushUnique(resolved, m);
  }

  return resolved.length > 0 ? resolved : orderedBase;
}

export type SummaryWindowTitleMode = 'ai' | 'original';

export function resolveSummaryWindowDisplayTitle(options: {
  mode?: SummaryWindowTitleMode | string | null;
  aiTitle?: string | null;
  originalTitle?: string | null;
  fallbackTitle?: string | null;
}): {
  mode: SummaryWindowTitleMode;
  displayTitle: string;
  hasAiTitle: boolean;
  hasOriginalTitle: boolean;
} {
  const aiTitle = String(options?.aiTitle || '').trim();
  const originalTitle = String(options?.originalTitle || '').trim();
  const fallbackTitle = String(options?.fallbackTitle || '').trim() || 'Video summary';
  const requested: SummaryWindowTitleMode = options?.mode === 'original' ? 'original' : 'ai';
  if (requested === 'original') {
    return {
      mode: 'original',
      displayTitle: originalTitle || aiTitle || fallbackTitle,
      hasAiTitle: Boolean(aiTitle),
      hasOriginalTitle: Boolean(originalTitle)
    };
  }
  const resolvedMode: SummaryWindowTitleMode = aiTitle ? 'ai' : 'original';
  return {
    mode: resolvedMode,
    displayTitle: aiTitle || originalTitle || fallbackTitle,
    hasAiTitle: Boolean(aiTitle),
    hasOriginalTitle: Boolean(originalTitle)
  };
}

export function normalizeAutoFactCheckSetting(val: unknown): boolean {
  return val !== false;
}

export type GeminiErrorKind =
  | 'RATE_LIMIT'
  | 'TOOL_LIMIT'
  | 'VIDEO_LIMIT'
  | 'UNSUPPORTED_FEATURE'
  | 'QUOTA_EXHAUSTED'
  | 'MODEL_UNAVAILABLE'
  | 'AUTH'
  | 'NETWORK'
  | 'UNKNOWN';

export interface GeminiErrorClassification {
  kind: GeminiErrorKind;
  shouldDropFileData: boolean;
  shouldDropTools: boolean;
  shouldCooldownModel: boolean;
  userFriendlyMessage: string;
}

export function classifyGeminiApiError(
  statusOrErr: unknown,
  rawText = ''
): GeminiErrorClassification {
  const errObj = statusOrErr && typeof statusOrErr === 'object' ? (statusOrErr as Record<string, any>) : null;
  const status = typeof statusOrErr === 'number' ? statusOrErr : Number(errObj?.status || 0);
  const msg = String(errObj?.message || '');
  const violations = Array.isArray(errObj?.violations) ? errObj.violations.join(' ') : '';
  const combined = `${msg} ${String(errObj?.raw || '')} ${rawText} ${violations}`.toLowerCase();
  const retryMs = typeof errObj?.retryMs === 'number' ? errObj.retryMs : 0;

  if (status === 401 || /api key not valid|invalid api key|permission_denied.*api key|unauthenticated/.test(combined)) {
    return {
      kind: 'AUTH',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Invalid or missing Gemini API key. Check your API key in Settings.'
    };
  }

  if (
    /youtubevideoinput|8\s*hour|video\s*input\s*(limit|hour|quota)|file_data.*(?:unsupported|invalid|not supported)|gemma.*file_data/.test(
      combined
    )
  ) {
    return {
      kind: 'VIDEO_LIMIT',
      shouldDropFileData: true,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Direct video stream limit or format unsupported on this model — retrying with transcript context.'
    };
  }

  if (
    /searchgrounding|grounding.*quota|google_search.*(?:unsupported|quota|not enabled)|google_maps.*unsupported|tool.*(?:unsupported|not supported|quota)/.test(
      combined
    )
  ) {
    return {
      kind: 'TOOL_LIMIT',
      shouldDropFileData: false,
      shouldDropTools: true,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Search or grounding tool unavailable for this request — retrying directly.'
    };
  }

  if (
    status === 400 &&
    /developer instruction|systeminstruction|speechmetadata|thinking|resolution|multimodal|unsupported|invalid argument/.test(combined)
  ) {
    return {
      kind: 'UNSUPPORTED_FEATURE',
      shouldDropFileData: /file_data|multimodal|video|media/.test(combined),
      shouldDropTools: /tool|search|map|function|code/.test(combined),
      shouldCooldownModel: false,
      userFriendlyMessage: 'Model parameter adjusted automatically for compatibility.'
    };
  }

  if (status === 404 || status === 503 || /not found|overloaded|model.*unavailable|does not support generatecontent/.test(combined)) {
    return {
      kind: 'MODEL_UNAVAILABLE',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: true,
      userFriendlyMessage: 'This model is currently unavailable — switching to next free model.'
    };
  }

  if (status === 429) {
    const isDailyOrTierHard =
      /perday|daily.*quota|daily.*limit|billing|protier|plan.*exhausted|insufficient.*quota|resource has been exhausted.*day/.test(
        combined
      ) || retryMs > 120000;
    if (isDailyOrTierHard) {
      return {
        kind: 'QUOTA_EXHAUSTED',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: true,
        userFriendlyMessage: 'Model quota limit reached — automatically trying next free model.'
      };
    }
    return {
      kind: 'RATE_LIMIT',
      shouldDropFileData: false,
      shouldDropTools: /tool|search|ground/.test(combined),
      shouldCooldownModel: true,
      userFriendlyMessage: 'Rate limit reached briefly on this model — try another free model or retry in a few seconds.'
    };
  }

  if (/timed out|network error|failed to fetch|offline/.test(combined)) {
    return {
      kind: 'NETWORK',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Temporary network error contacting Gemini — please retry or switch models.'
    };
  }

  return {
    kind: 'UNKNOWN',
    shouldDropFileData: false,
    shouldDropTools: false,
    shouldCooldownModel: false,
    userFriendlyMessage: msg || rawText || `Request failed (${status || 'error'}).`
  };
}
