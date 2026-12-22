// --- DEARROW TITLE FORMATTING & DOM DETECTION (ADAPTED FROM ajayyy/DeArrow) ---

const DEARROW_TITLE_LOWER_WORDS = new Set([
  'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'yet', 'so',
  'as', 'at', 'by', 'in', 'of', 'on', 'per', 'to', 'via', 'vs', 'v'
]);

const DEARROW_ACRONYM_ALLOW_SINGLE = new Set(['A', 'I']);

export function cleanDeArrowEmojis(title: string): string {
  const raw = String(title || '');
  if (!raw.trim()) return '';
  try {
    const cleaned = raw
      .replace(/\s+(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)+(?=\s|$)/gu, ' ')
      .replace(/(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)*/gu, '')
      .replace(/[\uFE0E\uFE0F\u200D]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.length > 0 ? cleaned : raw.trim();
  } catch {
    return raw.replace(/\s+/g, ' ').trim();
  }
}

export function cleanDeArrowUnformattedTitle(title: string): string {
  return String(title || '')
    .replace(/(^|\s)>(\S)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDeArrowStrictAcronym(word: string): boolean {
  return /^[^\p{L}]*(\S\.)+(\S)?$/u.test(word);
}

function isDeArrowCompoundAcronym(word: string): boolean {
  const core = word.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
  if (!core) return false;
  if (isDeArrowStrictAcronym(core)) return true;
  if (/^[A-Z]{2,5}(?:[-/][A-Z0-9]{1,5})+$/.test(core)) return true;
  if (/^[A-Z0-9]{2,5}[-/]\d+[A-Za-z]?$/.test(core)) return true;
  if (/^(?:JWST|NASA|RISC|ARM|CPU|GPU|API|SDK|LLM|RAG|TTS|FPS|DNA|RNA|CLI|HTML|CSS|JSON|SQL|USB|LED|OLED|HDMI|NVME|PCIe|GPT|HTTP|HTTPS|WiFi)$/i.test(core)) {
    return core === core.toUpperCase() || /^(?:PCIe|WiFi)$/.test(core);
  }
  return core.length >= 2 && core.length <= 4 && /^[A-Z0-9]+$/.test(core) && /[A-Z]/.test(core);
}

export function cleanDeArrowPunctuation(title: string): string {
  let trimmed = String(title || '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  const words = trimmed.split(' ');
  const lastWord = words[words.length - 1] || '';
  const keepLast =
    isDeArrowStrictAcronym(lastWord) && lastWord.endsWith('.');
  if (!keepLast) {
    let qCount = 0;
    let cutIdx = trimmed.length - 1;
    while (cutIdx >= 0) {
      const ch = trimmed[cutIdx];
      if (ch === '?') {
        qCount++;
        cutIdx--;
      } else if (ch === '!' || ch === '.' || ch === ' ') {
        cutIdx--;
      } else {
        break;
      }
    }
    trimmed = trimmed.slice(0, cutIdx + 1).trim();
    if (qCount > 0 && trimmed) {
      trimmed += '?';
    }
  }
  // Clean mid-title exclamation runs (`Word! Next` -> `Word. Next` or strip excess `!!`)
  const outWords = trimmed
    .split(' ')
    .map((w, idx, arr) => {
      if (idx === arr.length - 1) return w;
      if (/!{2,}$/.test(w) || (idx < arr.length - 1 && /!$/.test(w) && !/^[-:;~—–|]$/.test(arr[idx + 1]))) {
        return w.replace(/!+$/, '.');
      }
      return w;
    })
    .filter(Boolean);
  return outWords.join(' ').replace(/\s+/g, ' ').trim();
}

export function formatDeArrowTitle(
  title: string,
  options: {
    cleanEmojis?: boolean;
    formatMode?: 'original' | 'clean' | 'sentence' | 'title';
  } = {}
): string {
  let out = String(title || '');
  if (!out.trim()) return '';
  if (options.cleanEmojis !== false) {
    out = cleanDeArrowEmojis(out);
  }
  out = cleanDeArrowUnformattedTitle(out);
  out = cleanDeArrowPunctuation(out);
  if (!out) return '';

  const mode = options.formatMode || 'clean';
  const words = out.split(' ');
  const multiAlphaWords = words.filter((w) => {
    const letters = w.replace(/[^A-Za-z]/g, '');
    return letters.length >= 3;
  });
  const allCapsWords = multiAlphaWords.filter((w) => {
    const core = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
    return core === core.toUpperCase() && !isDeArrowCompoundAcronym(w);
  });
  const isMostlyShouting =
    multiAlphaWords.length >= 2 && allCapsWords.length / multiAlphaWords.length >= 0.5;

  if (mode === 'original' || (mode === 'clean' && !isMostlyShouting)) {
    return out;
  }

  const effectiveMode = mode === 'clean' ? 'sentence' : mode;
  const formatted = words.map((word, idx) => {
    if (DEARROW_ACRONYM_ALLOW_SINGLE.has(word)) return word;
    if (isDeArrowCompoundAcronym(word)) return word;
    const isStart = idx === 0 || /^[-:;~—–|]$/.test(words[idx - 1]) || /[:?.!]$/.test(words[idx - 1]);
    const isEnd = idx === words.length - 1;
    const lowerCore = word.toLowerCase();
    if (effectiveMode === 'title') {
      if (!isStart && !isEnd && DEARROW_TITLE_LOWER_WORDS.has(lowerCore)) {
        return lowerCore;
      }
      return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
    }
    // sentence mode
    if (isStart) {
      return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
    }
    // Preserve intentional mixed/capitalized single words unless shouting
    if (!isMostlyShouting && /^[A-Z][a-z]/.test(word)) {
      return word;
    }
    return lowerCore;
  });

  return formatted.join(' ').replace(/\s+/g, ' ').trim();
}

export interface DeArrowDomSnapshot {
  hasCbCustomTitle: boolean;
  cbCustomTitleText: string;
  cbCustomTitleHidden: boolean;
  originalTitleText: string;
  originalTitleHidden: boolean;
  hasTitleButtonContainer: boolean;
  hasShowOriginalButton: boolean;
  hasOriginalShownClass: boolean;
  hasAutoFormatClass?: boolean;
  hasCasualClass?: boolean;
  showOriginalTitleAttr?: string;
  explicitDeArrowTitleAttr?: string;
  hasExplicitDeArrowAttr?: boolean;
  ytaisDearrowDataset?: boolean;
}

export interface DeArrowDomClassification {
  hasDeArrowTitle: boolean;
  reason:
    | 'custom_title_active'
    | 'custom_title_toggled_original'
    | 'explicit_attr'
    | 'legacy_button_marker'
    | 'thumbnail_only_empty_custom'
    | 'thumbnail_only_formatted_marker'
    | 'none';
  isShowingOriginalOverlay: boolean;
  detectedDeArrowTitle: string;
  detectedOriginalTitle: string;
}

export function classifyDeArrowDomState(snapshot: DeArrowDomSnapshot): DeArrowDomClassification {
  const norm = (s: unknown) => String(s || '').replace(/\s+/g, ' ').trim();
  const customTxt = norm(snapshot?.cbCustomTitleText);
  const origTxt = norm(snapshot?.originalTitleText);
  const explicitAttr = norm(snapshot?.explicitDeArrowTitleAttr);
  const showOrigTitleLower = norm(snapshot?.showOriginalTitleAttr).toLowerCase();
  const isShowFormattedAttr = showOrigTitleLower.includes('show formatted');

  if (explicitAttr && explicitAttr.toLowerCase() !== 'true') {
    return {
      hasDeArrowTitle: true,
      reason: 'explicit_attr',
      isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
      detectedDeArrowTitle: explicitAttr,
      detectedOriginalTitle: origTxt
    };
  }

  if (snapshot?.hasCbCustomTitle) {
    if (!snapshot.cbCustomTitleHidden && customTxt.length > 0) {
      return {
        hasDeArrowTitle: true,
        reason: 'custom_title_active',
        isShowingOriginalOverlay: false,
        detectedDeArrowTitle: customTxt,
        detectedOriginalTitle: origTxt
      };
    }

    // Real DeArrow sets `.cbCustomTitle { display: none }` in TWO distinct cases:
    // 1. User clicked "Show Original Details": `.cbCustomTitle` keeps non-empty custom text differing from original
    // 2. Thumbnail-only video (`showOriginalTitle()` in DeArrow): `.cbCustomTitle` is an EMPTY shallow clone
    if (
      customTxt.length > 0 &&
      (!origTxt || customTxt.toLowerCase() !== origTxt.toLowerCase()) &&
      !isShowFormattedAttr
    ) {
      return {
        hasDeArrowTitle: true,
        reason: 'custom_title_toggled_original',
        isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass || !snapshot.originalTitleHidden),
        detectedDeArrowTitle: customTxt,
        detectedOriginalTitle: origTxt
      };
    }

    return {
      hasDeArrowTitle: false,
      reason: 'thumbnail_only_empty_custom',
      isShowingOriginalOverlay: false,
      detectedDeArrowTitle: '',
      detectedOriginalTitle: origTxt
    };
  }

  if (snapshot?.hasTitleButtonContainer || snapshot?.hasShowOriginalButton) {
    // When no `.cbCustomTitle` is present and DeArrow left `Show Formatted` + `.cbOriginalShown`,
    // only thumbnail / auto-format placeholder was injected rather than a custom DeArrow title
    if (snapshot.hasOriginalShownClass && isShowFormattedAttr && !snapshot.hasExplicitDeArrowAttr && !snapshot.ytaisDearrowDataset) {
      return {
        hasDeArrowTitle: false,
        reason: 'thumbnail_only_formatted_marker',
        isShowingOriginalOverlay: false,
        detectedDeArrowTitle: '',
        detectedOriginalTitle: origTxt
      };
    }

    return {
      hasDeArrowTitle: true,
      reason: 'legacy_button_marker',
      isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass),
      detectedDeArrowTitle: origTxt,
      detectedOriginalTitle: origTxt
    };
  }

  if (snapshot?.hasExplicitDeArrowAttr || snapshot?.ytaisDearrowDataset) {
    return {
      hasDeArrowTitle: true,
      reason: 'explicit_attr',
      isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
      detectedDeArrowTitle: explicitAttr || origTxt,
      detectedOriginalTitle: origTxt
    };
  }

  return {
    hasDeArrowTitle: false,
    reason: 'none',
    isShowingOriginalOverlay: false,
    detectedDeArrowTitle: '',
    detectedOriginalTitle: origTxt
  };
}
