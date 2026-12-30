import { decodeBasicEntities, stripSponsorAndPromoFromText } from '../transcript';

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

