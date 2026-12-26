import {
  decodeBasicEntities,
  isSponsorOrPromoLine,
  sampleTranscriptForOverview,
  stripSponsorAndPromoFromText
} from './transcript';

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

const DIALOGUE_OPENER_RE =
  /^(?:(?:hey|hi|hello|yo|what'?s\s+up)(?:\s+(?:everyone|everybody|guys|folks|there|y'?all|all))?|welcome\s+back(?:\s+to\s+[^.!?,:;]+)?|welcome\s+(?:everyone|everybody|guys|folks)(?:\s+to\s+[^.!?,:;]+)?|good\s+(?:morning|afternoon|evening)(?:\s+(?:everyone|guys))?|alright(?:\s+(?:guys|everyone|folks|so))?|okay\s+so|so\s+yeah|you\s+know\s+what|before\s+we\s+(?:begin|start|get\s+started|jump\s+in|dive\s+in)[^.!?]*|don'?t\s+forget\s+to\s+(?:like|subscribe|hit\s+the\s+bell)[^.!?]*|if\s+you\s+(?:enjoy(?:ed)?|like(?:d)?)\s+(?:this|the)\s+video[^.!?]*|let'?s\s+(?:jump|dive|get)\s+(?:right\s+|straight\s+)?in(?:to\s+it)?)[,!.\s—–-]*/i;

const PURE_BANTER_LINE_RE =
  /^(?:(?:thanks?|thank\s+you)\s+(?:so\s+much\s+)?for\s+watching|see\s+(?:you|ya)\s+(?:all\s+)?(?:in\s+the\s+next|next\s+time)|let\s+me\s+know\s+what\s+you\s+(?:guys\s+)?think|leave\s+a\s+comment|subscribe\s+to|hit\s+that\s+(?:like|subscribe)|yeah\s+(?:totally|right|exactly|i\s+(?:know|think\s+so))|oh\s+(?:my\s+god|man|wow)|haha+|wait\s+(?:a\s+second|what|hold\s+on)|no\s+way\s+dude|bro\s+what)/i;

function cleanTranscriptSentenceForTitle(rawLine: string): string {
  let s = String(rawLine || '')
    .replace(/^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*/, '')
    .replace(/^>>+\s*/, '')
    .replace(/^(?:\[[A-Za-z0-9 _.-]{1,24}\]|[A-Z][A-Za-z0-9 ._-]{0,24})\s*:\s+/, '')
    .replace(/\[(?:music|applause|laughter|cheering|inaudible|silence)\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip outer quote marks if a whole line is a quote snippet
  s = s.replace(/^["'“”]+|["'“”]+$/g, '').trim();
  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(DIALOGUE_OPENER_RE, '').trim();
    if (next === s) break;
    if (next.length < 15) return '';
    s = next;
  }
  if (PURE_BANTER_LINE_RE.test(s)) return '';
  if (s.length > 0 && /^[a-z]/.test(s)) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

const TITLE_STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'they', 'have', 'been', 'were',
  'was', 'are', 'will', 'would', 'could', 'should', 'about', 'into', 'over', 'after',
  'before', 'between', 'under', 'above', 'just', 'like', 'really', 'actually', 'going',
  'gonna', 'wanna', 'what', 'when', 'where', 'which', 'while', 'here', 'there', 'their',
  'them', 'then', 'than', 'some', 'more', 'most', 'very', 'also', 'even', 'only', 'such',
  'your', 'you', 'guys', 'everyone', 'everybody', 'today', 'video', 'look', 'wait',
  'right', 'well', 'know', 'think', 'make', 'made', 'much', 'many', 'does', 'done'
]);

function tokenizeTitleKeywords(text: string): string[] {
  const matches = String(text || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  const out: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const tok = matches[i];
    if (!TITLE_STOPWORDS.has(tok) && !/^\d+$/.test(tok)) {
      out.push(tok);
    }
  }
  return out;
}

export function extractDescriptiveTitleFromTranscript(
  transcriptText: string,
  options?: { maxChars?: number; variantIndex?: number }
): string {
  const raw = String(transcriptText || '');
  if (!raw.trim()) return '';
  const maxCap = Math.max(60, Math.min(150, Math.round(Number(options?.maxChars) || 145)));
  const variantIdx = Math.max(0, Math.floor(Number(options?.variantIndex) || 0));

  // 1. Structured summary path: prioritize TL;DR / Key takeaways overview instead of raw dialogue
  const rawLines = raw.split(/\r?\n/);
  const hasStructuredSummary = rawLines.some((l) =>
    /^##\s*(?:tl;dr|key\s+takeaways|detailed\s+summary|overview)\b/i.test(l.trim())
  );
  if (hasStructuredSummary) {
    const tldrLines: string[] = [];
    const takeawayLines: string[] = [];
    const detailLines: string[] = [];
    let activeSection = '';
    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^##\s+/i.test(trimmed)) {
        const heading = trimmed.replace(/^##\s+/, '').toLowerCase();
        if (heading.includes('tl;dr') || heading.includes('overview')) activeSection = 'tldr';
        else if (heading.includes('takeaway')) activeSection = 'takeaway';
        else if (heading.includes('detailed')) activeSection = 'detail';
        else activeSection = 'other';
        continue;
      }
      if (trimmed.startsWith('###') || /^\[\[(?:FRAME|IMG|GEN|IMAGE)\b/i.test(trimmed)) continue;
      const cleaned = trimmed
        .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, ' ')
        .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, ' ')
        .replace(/^[-*•]\s+/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length <= 15 || isSponsorOrPromoLine(cleaned)) continue;
      if (activeSection === 'tldr') tldrLines.push(cleaned);
      else if (activeSection === 'takeaway') takeawayLines.push(cleaned);
      else if (activeSection === 'detail') detailLines.push(cleaned);
    }
    const preferred = tldrLines.length > 0 ? tldrLines : takeawayLines;
    if (preferred.length > 0) {
      if (variantIdx > 0) {
        const allFacets = Array.from(new Set([...tldrLines, ...takeawayLines, ...detailLines]));
        if (allFacets.length > 1) {
          const facetStart = variantIdx % allFacets.length;
          const ordered = [
            allFacets[facetStart],
            ...allFacets.filter((_, i) => i !== facetStart)
          ];
          const altPair = ordered.slice(0, 2).join('; ').replace(/\s+/g, ' ').trim();
          return altPair.length > maxCap ? altPair.slice(0, maxCap - 3).trim() + '...' : altPair;
        }
      }
      const combined = preferred.slice(0, 2).join('; ').replace(/\s+/g, ' ').trim();
      return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
    }
  }

  // 2. Large-window transcript path: sample across the whole video (up to 16,000 chars) rather than just first few cues
  const windowedSource =
    raw.length > 16000 && !/\[(?:OPENING|EARLY-MID|LATE-MID|CONCLUSION)\]/.test(raw)
      ? sampleTranscriptForOverview(raw, 16000)
      : raw;
  const lines = windowedSource.split(/\r?\n/);

  const rawFiltered: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^\[(?:OPENING|EARLY-MID|LATE-MID|CONCLUSION)\]$/i.test(trimmed)) continue;
    const noTs = trimmed.replace(/^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*/, '').trim();
    if (!noTs || noTs.length <= 15) continue;
    if (noTs.startsWith('##') || noTs.startsWith('[') || noTs.includes('...truncated...')) continue;
    if (isSponsorOrPromoLine(noTs)) continue;
    if (PURE_BANTER_LINE_RE.test(noTs)) continue;
    const cleaned = cleanTranscriptSentenceForTitle(trimmed);
    if (!cleaned || cleaned.length <= 15 || isSponsorOrPromoLine(cleaned) || PURE_BANTER_LINE_RE.test(cleaned)) {
      continue;
    }
    rawFiltered.push(cleaned);
  }
  if (!rawFiltered.length) return '';

  // For short 1-3 substantive-line transcripts, preserve all substantive clauses in order (or rotate when regenerating)
  if (rawFiltered.length <= 3) {
    const seqLines =
      variantIdx > 0 && rawFiltered.length > 1
        ? [
            rawFiltered[variantIdx % rawFiltered.length],
            ...rawFiltered.filter((_, i) => i !== variantIdx % rawFiltered.length)
          ]
        : rawFiltered;
    const combined = seqLines.join('; ').replace(/\s+/g, ' ').trim();
    return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
  }

  // 3. Multi-factor representative segment selection across corpus TF-salience, technical/metric density & discourse role
  const nonDialogue = rawFiltered.filter((l) => !/\?\s*$/.test(l) || l.length >= 45);
  const pool = nonDialogue.length >= 3 ? nonDialogue : rawFiltered;

  const lineTokenSets = pool.map((line) => new Set(tokenizeTitleKeywords(line)));
  const termFreq = new Map<string, number>();
  for (let i = 0; i < lineTokenSets.length; i++) {
    lineTokenSets[i].forEach((tok) => {
      termFreq.set(tok, (termFreq.get(tok) || 0) + 1);
    });
  }

  const scoreLine = (line: string, idx: number): number => {
    let score = 0;
    if (line.length >= 35 && line.length <= 125) score += 4;
    else if (line.length > 125) score += 2;
    else score += 1;

    // Bounded TF-IDF salience: rewards recurring domain topics (df >= 2) while dampening ubiquitous boilerplate (>35% of cues)
    const tokens = Array.from(lineTokenSets[idx] || []);
    const ubiquitousCutoff = Math.max(4, Math.floor(pool.length * 0.35));
    let tfSum = 0;
    for (let t = 0; t < tokens.length; t++) {
      const freq = termFreq.get(tokens[t]) || 0;
      if (freq > ubiquitousCutoff) {
        tfSum += 0.1;
      } else if (freq >= 2) {
        tfSum += Math.min(freq, 4) * 1.6;
      } else {
        tfSum += 0.15;
      }
    }
    score += tfSum / Math.max(1, Math.sqrt(tokens.length + 1));

    if (/\d/.test(line)) score += 3;
    if (
      /\b(?:benchmarks?|architectures?|systems?|models?|protocols?|experiments?|analys[ei]s|methods?|results?|summary|conclusions?|efficiency|latency|batter(?:y|ies)|chips?|quantum|algorithms?|diffusion|simulations?|shaders?|solvers?|consensus|procedural|throughput|thermal|aerogel|silica|percent|%|°C|ms|GHz|FPS|GPU|WebGPU|Wh\/kg)\b/i.test(
        line
      )
    ) {
      score += 4;
    }
    if (
      /\b(?:overall|in\s+summary|in\s+conclusion|confirm(?:s|ed|ing)?|demonstrat(?:e|es|ed|ing)|outperform(?:s|ed|ing)?|synthesiz(?:e|es|ed|ing)|comput(?:e|es|ing)|achiev(?:e|es|ed|ing)|reduc(?:e|es|ed|ing)|combin(?:e|es|ed|ing)|compar(?:e|es|ed|ing))\b/i.test(
        line
      )
    ) {
      score += 3;
    }
    if (idx === 0 && pool.length >= 6) {
      score -= 1.5;
    }
    if (
      /\b(?:I'm|I was|you guys|gonna|wanna|kinda|literally|basically|honestly|yeah|haha|dude|bro|wow|look at|crazy|insane)\b/i.test(
        line
      )
    ) {
      score -= 5;
    }
    if (/[?!]$/.test(line)) score -= 3;
    return score;
  };

  const scores = pool.map((line, i) => scoreLine(line, i));
  const regionCount = 3;
  const candidatePool: number[] = [];

  let anchorIdx = 0;
  for (let i = 1; i < scores.length; i++) {
    if (scores[i] > scores[anchorIdx]) anchorIdx = i;
  }
  candidatePool.push(anchorIdx);

  for (let r = 0; r < regionCount; r++) {
    const start = Math.floor((r * pool.length) / regionCount);
    const end = Math.max(start + 1, Math.floor(((r + 1) * pool.length) / regionCount));
    let bestIdx = start;
    for (let i = start; i < end; i++) {
      if (scores[i] > scores[bestIdx]) bestIdx = i;
    }
    if (!candidatePool.includes(bestIdx)) candidatePool.push(bestIdx);
  }

  // Prioritize by descending representative score, filter near-duplicate segments (Jaccard >= 0.55), then pack up to budget
  candidatePool.sort((a, b) => scores[b] - scores[a] || a - b);

  // When regenerating (variantIdx > 0), expand ranked candidate ordering across all scored segments
  let orderedCandidates = candidatePool;
  if (variantIdx > 0 && pool.length > 1) {
    const fullRanked = pool
      .map((_, i) => i)
      .sort((a, b) => scores[b] - scores[a] || a - b);
    const merged = [...candidatePool];
    for (const idx of fullRanked) {
      if (!merged.includes(idx)) merged.push(idx);
    }
    const anchorOffset = variantIdx % merged.length;
    orderedCandidates = [
      merged[anchorOffset],
      ...merged.filter((_, i) => i !== anchorOffset)
    ];
  }

  const jaccardSimilarity = (aIdx: number, bIdx: number): number => {
    const aSet = lineTokenSets[aIdx];
    const bSet = lineTokenSets[bIdx];
    if (!aSet || !bSet || (aSet.size === 0 && bSet.size === 0)) return 0;
    let inter = 0;
    aSet.forEach((tok) => {
      if (bSet.has(tok)) inter++;
    });
    const union = aSet.size + bSet.size - inter;
    return union > 0 ? inter / union : 0;
  };

  const acceptedIndices: number[] = [];
  let packedLength = 0;
  for (const idx of orderedCandidates) {
    const candidate = pool[idx];
    const isRedundant = acceptedIndices.some(
      (prevIdx) =>
        pool[prevIdx].toLowerCase() === candidate.toLowerCase() || jaccardSimilarity(prevIdx, idx) >= 0.55
    );
    if (isRedundant) continue;
    const projectedLen = packedLength === 0 ? candidate.length : packedLength + 2 + candidate.length;
    if (acceptedIndices.length === 0 || projectedLen <= maxCap) {
      acceptedIndices.push(idx);
      packedLength = projectedLen;
      if (acceptedIndices.length >= 3) break;
    }
  }

  // Present selected representative segments in chronological video flow order (or anchor-first when regenerating variant)
  if (variantIdx === 0) {
    acceptedIndices.sort((a, b) => a - b);
  }

  let combined = '';
  for (const idx of acceptedIndices) {
    const clause = pool[idx];
    const next = combined ? `${combined}; ${clause}` : clause;
    if (next.length <= maxCap) {
      combined = next;
    } else if (!combined) {
      combined = clause.slice(0, maxCap - 3).trim() + '...';
      break;
    } else {
      break;
    }
  }
  return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
}

export function dedupeAdjacentTitleDuplicate(titleText: string): string {
  const clean = String(titleText || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 13) return clean;
  const isSubstantial = (s: string) => s.length >= 8 || (s.length >= 6 && /\s/.test(s));
  // Check exact half-split ("Title Title" or "TitleTitle")
  const midExact = Math.floor(clean.length / 2);
  if (clean.length % 2 === 0 && midExact >= 6) {
    const first = clean.slice(0, midExact).trim();
    const second = clean.slice(midExact).trim();
    if (isSubstantial(first) && first === second) return first;
  }
  const spaceMid = clean.indexOf(' ', Math.floor(clean.length / 2) - 2);
  if (spaceMid >= 6 && spaceMid <= Math.floor(clean.length / 2) + 2) {
    const first = clean.slice(0, spaceMid).trim();
    const second = clean.slice(spaceMid + 1).trim();
    if (isSubstantial(first) && first === second) return first;
  }
  return clean;
}

export function shouldTriggerFeedCardMenuPoll(options: {
  hitOwnControl?: boolean;
  inGuideSidebar?: boolean;
  isMenuButton?: boolean;
  hasVideoId?: boolean;
}): boolean {
  if (!options || options.hitOwnControl || options.inGuideSidebar) return false;
  return Boolean(options.isMenuButton && options.hasVideoId);
}

export function buildAltTitleModelCandidates(options: {
  factPreferred?: string[];
  fallbackLadder?: string[];
  textModels?: string[];
  availableModels?: string[] | null;
}): string[] {
  const opts = options || {};
  const isTitleTextModel = (m: string) => {
    const lower = String(m || '').trim().toLowerCase();
    if (!lower) return false;
    return !/(?:ask|transcribe|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm)/.test(
      lower
    );
  };

  const orderedBase: string[] = [];
  const pushUnique = (list: string[], model: string) => {
    const clean = String(model || '').trim();
    if (clean && isTitleTextModel(clean) && !list.includes(clean)) {
      list.push(clean);
    }
  };

  const ladder = Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : [];
  const factPref = Array.isArray(opts.factPreferred) ? opts.factPreferred : [];
  const textModels = Array.isArray(opts.textModels) ? opts.textModels : [];

  // 1. Walk non-pro rungs down fallbackLadder first (preserving descending Flash ladder order)
  for (const m of ladder) {
    if (!String(m).toLowerCase().includes('pro')) pushUnique(orderedBase, m);
  }
  // 2. Any remaining factPreferred models
  for (const m of factPref) pushUnique(orderedBase, m);
  // 3. Remaining fallbackLadder rungs (including Pro fallbacks)
  for (const m of ladder) pushUnique(orderedBase, m);
  // 4. Remaining general text models
  for (const m of textModels) pushUnique(orderedBase, m);

  const avail = Array.isArray(opts.availableModels)
    ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
    : [];
  if (avail.length === 0) {
    return orderedBase;
  }

  const availSet = new Set(avail);
  const filtered: string[] = [];
  for (const m of orderedBase) {
    if (availSet.has(m)) {
      pushUnique(filtered, m);
    } else if (availSet.has(m + '-preview')) {
      pushUnique(filtered, m + '-preview');
    }
  }

  // Discover any live Gemini generateContent text/flash models exposed by the API key
  const discovered = avail
    .filter((m) => /^gemini-/i.test(m) && isTitleTextModel(m) && !filtered.includes(m))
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
    pushUnique(filtered, m);
  }

  return filtered.length > 0 ? filtered : orderedBase;
}

export interface WatchMetadataInfo {
  title: string;
  shortDescription: string;
  author: string;
  lengthSeconds: number;
  keywords: string[];
  visitorData: string;
  innertubeApiKey: string;
  clientVersion: string;
  isAiGenerated: boolean;
}

export function isMeaningfulDescriptionForTitle(desc: string): boolean {
  const nonPromo = stripSponsorAndPromoFromText(String(desc || ''));
  const cleaned = nonPromo
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(^|\s)#[\w-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 35;
}

export function isWatchHtmlTaggedAiGenerated(html: string): boolean {
  const src = String(html || '');
  if (!src) return false;
  if (/"containsSyntheticMedia"\s*:\s*true/i.test(src)) return true;
  if (/"isAiGenerated"\s*:\s*true/i.test(src)) return true;
  if (/AI:\s*Content was made with AI/i.test(src)) return true;
  if (/Altered or synthetic content/i.test(src)) return true;
  if (/Sound or visuals were significantly edited or digitally generated/i.test(src)) return true;
  return false;
}

export function hasAiMadeBadgeInRoot(rootEl: ParentNode | null | undefined): boolean {
  if (!rootEl || typeof (rootEl as any).querySelectorAll !== 'function') return false;
  const selector = [
    'badge-shape',
    'yt-metadata-badge-renderer',
    'yt-badge-supported-renderer',
    'ytd-badge-supported-renderer',
    'yt-badge-view-model',
    '.ytBadgeShapeHost',
    '.ytBadgeSupportedRendererHost',
    '.ytMetadataBadgeRendererHost',
    '.badge-shape-wiz',
    '[aria-label*="made with AI" i]',
    '[aria-label*="synthetic content" i]'
  ].join(', ');
  const nodes = (rootEl as ParentNode).querySelectorAll(selector);
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i] as any;
    if (!el) continue;
    if (
      typeof el.closest === 'function' &&
      el.closest(
        '#yt-ai-summary-host, [data-ytais-item], .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-music-exempt-icon, .yt-win-title-switch-btn, .yt-win-title-regen-btn, .yt-ai-synthetic-thumb-label, .cbShowOriginal, .cbTitleButton'
      )
    ) {
      continue;
    }
    const aria = String(el.getAttribute?.('aria-label') || '').trim();
    if (
      /^AI\s*:\s*Content was made with AI/i.test(aria) ||
      /\bContent was made with AI\b/i.test(aria) ||
      /\bAltered or synthetic content\b/i.test(aria) ||
      /\b(?:made|generated|created)\s+with\s+AI\b/i.test(aria)
    ) {
      return true;
    }
    const tag = String(el.tagName || '').toLowerCase();
    const isBadgeEl =
      tag === 'badge-shape' ||
      tag === 'yt-metadata-badge-renderer' ||
      el.classList?.contains?.('ytBadgeShapeHost') ||
      el.classList?.contains?.('ytMetadataBadgeRendererHost');
    if (isBadgeEl) {
      const badgeTxtEl = el.querySelector?.('.ytBadgeShapeText, .badge-shape-wiz__text, .badge-shape__text');
      const badgeTxt = String(badgeTxtEl ? badgeTxtEl.textContent : el.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (/^AI$/i.test(badgeTxt)) {
        if (
          /\bAI\b/i.test(aria) ||
          tag === 'yt-metadata-badge-renderer' ||
          Boolean(
            el.closest?.(
              'yt-metadata-badge-renderer, ytd-badge-supported-renderer, yt-badge-supported-renderer, .ytMetadataBadgeRendererHost, .ytBadgeSupportedRendererHost, .ytBadgeSupportedRendererBadgeShape'
            )
          )
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export function extractWatchMetadataFromPlayerData(playerData: any): {
  title: string;
  shortDescription: string;
  author: string;
  lengthSeconds: number;
  keywords: string[];
  isAiGenerated: boolean;
} {
  const vd = playerData?.videoDetails || {};
  const mf = playerData?.microformat?.playerMicroformatRenderer || {};
  const title = decodeBasicEntities(String(vd.title || mf.title?.simpleText || '').trim());
  const shortDescription = decodeBasicEntities(String(vd.shortDescription || mf.description?.simpleText || '').trim());
  const author = decodeBasicEntities(String(vd.author || mf.ownerChannelName || '').trim());
  const lengthSeconds = Math.max(0, Number(vd.lengthSeconds ?? mf.lengthSeconds) || 0);
  const keywords = Array.isArray(vd.keywords)
    ? vd.keywords.map((k: unknown) => String(k || '').trim()).filter(Boolean).slice(0, 15)
    : [];
  const isAiGenerated = Boolean(
    vd.containsSyntheticMedia === true ||
      mf.containsSyntheticMedia === true ||
      vd.isAiGenerated === true ||
      mf.isAiGenerated === true
  );
  return { title, shortDescription, author, lengthSeconds, keywords, isAiGenerated };
}

export function extractWatchMetadataFromHtml(html: string): WatchMetadataInfo {
  const src = String(html || '');
  const empty: WatchMetadataInfo = {
    title: '',
    shortDescription: '',
    author: '',
    lengthSeconds: 0,
    keywords: [],
    visitorData: '',
    innertubeApiKey: '',
    clientVersion: '',
    isAiGenerated: false
  };
  if (!src) return empty;

  const visitorData = /"VISITOR_DATA"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
  const innertubeApiKey = /"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
  const clientVersion = /"INNERTUBE_CONTEXT_CLIENT_VERSION"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
  let isAiGenerated = isWatchHtmlTaggedAiGenerated(src);

  let title = '';
  let shortDescription = '';
  let author = '';
  let lengthSeconds = 0;
  let keywords: string[] = [];

  const vdMarker = /"videoDetails"\s*:\s*\{/g;
  let vdMatch: RegExpExecArray | null;
  while ((vdMatch = vdMarker.exec(src)) !== null) {
    const startBrace = vdMatch.index + vdMatch[0].length - 1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let endBrace = -1;
    for (let i = startBrace; i < src.length && i < startBrace + 150000; i++) {
      const ch = src[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          endBrace = i;
          break;
        }
      }
    }
    if (endBrace !== -1) {
      try {
        const parsed = JSON.parse(src.slice(startBrace, endBrace + 1));
        if (parsed && typeof parsed === 'object') {
          title = decodeBasicEntities(String(parsed.title || '').trim());
          shortDescription = decodeBasicEntities(String(parsed.shortDescription || '').trim());
          author = decodeBasicEntities(String(parsed.author || '').trim());
          lengthSeconds = Math.max(0, Number(parsed.lengthSeconds) || 0);
          keywords = Array.isArray(parsed.keywords)
            ? parsed.keywords.map((k: unknown) => String(k || '').trim()).filter(Boolean).slice(0, 15)
            : [];
          if (parsed.containsSyntheticMedia === true || parsed.isAiGenerated === true) {
            isAiGenerated = true;
          }
          if (title || shortDescription || author) break;
        }
      } catch {
        continue;
      }
    }
  }

  if (!shortDescription) {
    const metaDesc =
      /<meta[^>]+(?:name|property)=["'](?:og:description|description)["'][^>]+content=["']([^"']*)["']/i.exec(src)?.[1] ||
      /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:og:description|description)["']/i.exec(src)?.[1] ||
      '';
    shortDescription = decodeBasicEntities(metaDesc.trim());
  }

  if (!title) {
    const metaTitle =
      /<meta[^>]+(?:name|property)=["'](?:og:title|title)["'][^>]+content=["']([^"']*)["']/i.exec(src)?.[1] ||
      /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:og:title|title)["']/i.exec(src)?.[1] ||
      '';
    title = decodeBasicEntities(metaTitle.trim());
  }

  return {
    title,
    shortDescription,
    author,
    lengthSeconds,
    keywords,
    visitorData,
    innertubeApiKey,
    clientVersion,
    isAiGenerated
  };
}
