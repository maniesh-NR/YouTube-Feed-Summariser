// --- H-01: External URL Validation, Watch ID Sanitization & Safe Image Preview Helpers ---

export interface SafeExternalUrlOptions {
  allowRelativeWatchPath?: boolean;
  allowEmbeddedCredentials?: boolean;
}

export function sanitizeYouTubeVideoId(rawId: unknown): string | null {
  if (typeof rawId !== 'string') return null;
  const trimmed = rawId.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return null;
  return trimmed;
}

export function safeWatchUrl(
  rawId: unknown,
  options: { tSec?: number | null } = {}
): string | null {
  const validId = sanitizeYouTubeVideoId(rawId);
  if (!validId) return null;
  const base = `https://www.youtube.com/watch?v=${encodeURIComponent(validId)}`;
  if (typeof options?.tSec === 'number' && Number.isFinite(options.tSec) && options.tSec > 0) {
    return `${base}&t=${Math.floor(options.tSec)}s`;
  }
  return base;
}

export function safeExternalUrl(
  rawUrl: unknown,
  options: SafeExternalUrlOptions = {}
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('\\')) return null;

  if (options?.allowRelativeWatchPath === true && trimmed.startsWith('/watch?')) {
    try {
      const rel = new URL(trimmed, 'https://www.youtube.com');
      if (rel.pathname !== '/watch') return null;
      const vid = rel.searchParams.get('v');
      if (vid !== null && !sanitizeYouTubeVideoId(vid)) return null;
      return `/watch${rel.search}${rel.hash}`;
    } catch {
      return null;
    }
  }

  if (!/^https?:\/\//i.test(trimmed)) return null;

  if (!options?.allowEmbeddedCredentials) {
    const afterScheme = trimmed.replace(/^https?:\/\//i, '');
    const authority = afterScheme.split(/[/?#\\]/)[0] || '';
    if (!authority || authority.includes('@')) return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!options?.allowEmbeddedCredentials && (parsed.username || parsed.password)) return null;
    if (!parsed.hostname) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(
  rawUrl: unknown,
  options: SafeExternalUrlOptions = {}
): boolean {
  return safeExternalUrl(rawUrl, options) !== null;
}

export function isSafeLocalSchematicDataUri(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (!/^data:image\/svg\+xml;charset=utf-8,/i.test(trimmed)) return false;
  const payloadRaw = trimmed.slice('data:image/svg+xml;charset=utf-8,'.length);
  if (!payloadRaw) return false;
  try {
    const decoded = decodeURIComponent(payloadRaw).trim();
    if (!decoded.startsWith('<svg') || !decoded.endsWith('</svg>')) return false;
    if (/<\s*(?:script|foreignObject|iframe|object|embed)\b/i.test(decoded)) return false;
    if (/\bon[a-z]+\s*=/i.test(decoded)) return false;
    if (/(?:javascript:|vbscript:|data:text\/html)/i.test(decoded)) return false;
    if (/\b(?:xlink:)?href\s*=/i.test(decoded)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isSafeGeneratedImageUrl(
  rawUrl: unknown,
  options: { allowSafeSvgDiagram?: boolean } = {}
): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (/^data:/i.test(trimmed)) {
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmed)) {
      return true;
    }
    if (options?.allowSafeSvgDiagram === true && isSafeLocalSchematicDataUri(trimmed)) {
      return true;
    }
    return false;
  }
  return safeExternalUrl(trimmed) !== null;
}

export function buildCommonsSearchUrl(terms: unknown): string {
  const clean = typeof terms === 'string' && terms.trim() ? terms.trim() : 'diagram';
  return `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(clean)}&title=Special:MediaSearch&type=image`;
}

export interface ResolvedCommonsVisualAsset {
  ok: boolean;
  useFallback: boolean;
  thumbUrl: string | null;
  fileUrl: string;
  searchPageUrl: string;
  artist: string;
  license: string;
}

export function resolveCommonsVisualAsset(
  rawAsset: { thumbUrl?: unknown; fileUrl?: unknown; artist?: unknown; license?: unknown } | null | undefined,
  terms?: unknown
): ResolvedCommonsVisualAsset {
  const searchPageUrl = buildCommonsSearchUrl(terms);
  const safeThumb = safeExternalUrl(rawAsset?.thumbUrl);
  if (!safeThumb) {
    return {
      ok: false,
      useFallback: true,
      thumbUrl: null,
      fileUrl: searchPageUrl,
      searchPageUrl,
      artist: '',
      license: ''
    };
  }
  const safeFile = safeExternalUrl(rawAsset?.fileUrl) || searchPageUrl;
  const artist =
    typeof rawAsset?.artist === 'string' && rawAsset.artist.trim()
      ? rawAsset.artist.trim()
      : 'Wikimedia Commons';
  const license =
    typeof rawAsset?.license === 'string' && rawAsset.license.trim()
      ? rawAsset.license.trim()
      : 'CC';
  return {
    ok: true,
    useFallback: false,
    thumbUrl: safeThumb,
    fileUrl: safeFile,
    searchPageUrl,
    artist,
    license
  };
}

export interface ImagePreviewState {
  valid: boolean;
  src: string | null;
  canOpenLightbox: boolean;
  isDataUri: boolean;
  reason: 'ok' | 'empty' | 'unsafe-url';
  caption: string;
}

export function resolveImagePreviewState(
  rawUrl: unknown,
  options: { caption?: unknown; allowSafeSvgDiagram?: boolean } = {}
): ImagePreviewState {
  const caption =
    typeof options?.caption === 'string' && options.caption.trim()
      ? options.caption.trim()
      : 'Generated illustration';
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      valid: false,
      src: null,
      canOpenLightbox: false,
      isDataUri: false,
      reason: 'empty',
      caption
    };
  }
  const trimmed = rawUrl.trim();
  if (!isSafeGeneratedImageUrl(trimmed, { allowSafeSvgDiagram: Boolean(options?.allowSafeSvgDiagram) })) {
    return {
      valid: false,
      src: null,
      canOpenLightbox: false,
      isDataUri: false,
      reason: 'unsafe-url',
      caption
    };
  }
  return {
    valid: true,
    src: trimmed,
    canOpenLightbox: true,
    isDataUri: /^data:/i.test(trimmed),
    reason: 'ok',
    caption
  };
}

export function openSafeExternalWindow(
  winObj: { open?: (url: string, target?: string, features?: string) => any } | null | undefined,
  rawUrl: unknown,
  options: SafeExternalUrlOptions = {}
): { opened: boolean; url: string | null; popup: any; reason: 'ok' | 'invalid-url' | 'no-opener' } {
  const safeUrl = safeExternalUrl(rawUrl, options);
  if (!safeUrl) {
    return { opened: false, url: null, popup: null, reason: 'invalid-url' };
  }
  if (!winObj || typeof winObj.open !== 'function') {
    return { opened: false, url: safeUrl, popup: null, reason: 'no-opener' };
  }
  const popup = winObj.open(safeUrl, '_blank', 'noopener,noreferrer');
  if (popup && typeof popup === 'object') {
    try {
      popup.opener = null;
    } catch {
      // Cross-origin popup proxies may block opener assignment
    }
  }
  return { opened: true, url: safeUrl, popup: popup || null, reason: 'ok' };
}

// --- H-02: Log Redaction, Production Debug Hygiene & Safe Diagnostic Helpers ---

const SENSITIVE_OBJECT_KEYS = new Set([
  'outerhtml',
  'innerhtml',
  'htmlsnippet',
  'key',
  'apikey',
  'api_key',
  'token',
  'access_token',
  'authorization',
  'x-goog-api-key',
  'secret'
]);

export function redactSensitiveLogText(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = '';
  if (value instanceof Error) {
    text = value.message || value.name || 'Error';
  } else if (typeof value === 'string') {
    text = value;
  } else {
    try {
      text = String(value);
    } catch {
      return '[Unserializable]';
    }
  }
  if (!text) return '';
  return text
    .replace(/([?&](?:key|api_key|apikey|token|access_token|secret)=)([^&\s"'`<>)\]]+)/gi, '$1[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(
      /((?:Authorization|x-goog-api-key)\s*[:=]\s*)(?:Bearer\s+)?([^\s"',;}\]]+)/gi,
      '$1[REDACTED]'
    );
}

export function sanitizeLogArg(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSensitiveLogText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    const name = value.name || 'Error';
    const msg = redactSensitiveLogText(value.message || '');
    return msg ? `${name}: ${msg}` : name;
  }
  if (depth >= 3) return '[Object]';
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogArg(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const lowerKey = k.toLowerCase();
      if (SENSITIVE_OBJECT_KEYS.has(lowerKey)) {
        out[k] = lowerKey.includes('html') ? '[OMITTED_HTML]' : '[REDACTED]';
        continue;
      }
      out[k] = sanitizeLogArg(v, depth + 1);
    }
    return out;
  }
  return redactSensitiveLogText(value);
}

export function buildSafeAskSendTimeoutDiagnostic(options: {
  tried?: unknown;
  textareaChars?: unknown;
  sendDisabled?: unknown;
  sendAriaDisabled?: unknown;
  formFound?: unknown;
} = {}): {
  tried: string;
  textareaChars: number;
  send: { disabled: boolean | null; ariaDisabled: string | null };
  formFound: boolean;
  domDumpSuppressed: true;
} {
  const charsNum =
    typeof options?.textareaChars === 'number' && Number.isFinite(options.textareaChars)
      ? Math.max(0, Math.floor(options.textareaChars))
      : 0;
  return {
    tried: typeof options?.tried === 'string' && options.tried ? options.tried : 'none',
    textareaChars: charsNum,
    send: {
      disabled: typeof options?.sendDisabled === 'boolean' ? options.sendDisabled : null,
      ariaDisabled:
        options?.sendAriaDisabled !== undefined && options?.sendAriaDisabled !== null
          ? redactSensitiveLogText(options.sendAriaDisabled)
          : null
    },
    formFound: Boolean(options?.formFound),
    domDumpSuppressed: true
  };
}

export interface AsyncContextExpectation {
  opSeq?: number;
  genToken?: number;
  videoId?: unknown;
  mode?: unknown;
  source?: unknown;
  sourceText?: unknown;
  targetLang?: unknown;
  persona?: unknown;
  episodeId?: unknown;
}

export interface AsyncContextSnapshot extends AsyncContextExpectation {
  closed?: boolean;
  aborted?: boolean;
}

export function createPodcastEpisodeId(genToken: unknown = 0, nowMs: number = Date.now()): string {
  const seq =
    typeof genToken === 'number' && Number.isFinite(genToken)
      ? Math.max(0, Math.floor(genToken))
      : 0;
  const ts =
    typeof nowMs === 'number' && Number.isFinite(nowMs)
      ? Math.max(0, Math.floor(nowMs))
      : Date.now();
  return `pod_ep_${seq}_${ts.toString(36)}`;
}

export function isAsyncContextMatch(
  expected: AsyncContextExpectation | null | undefined,
  current: AsyncContextSnapshot | null | undefined
): boolean {
  if (!expected || !current) return false;
  if (current.closed || current.aborted) return false;
  if (expected.opSeq !== undefined && current.opSeq !== expected.opSeq) return false;
  if (expected.genToken !== undefined && current.genToken !== expected.genToken) return false;
  if (expected.videoId !== undefined && current.videoId !== expected.videoId) return false;
  if (expected.mode !== undefined && current.mode !== expected.mode) return false;
  if (expected.source !== undefined && current.source !== expected.source) return false;
  if (expected.sourceText !== undefined && current.sourceText !== expected.sourceText) return false;
  if (expected.targetLang !== undefined && current.targetLang !== expected.targetLang) return false;
  if (expected.persona !== undefined && current.persona !== expected.persona) return false;
  if (expected.episodeId !== undefined && (!current.episodeId || current.episodeId !== expected.episodeId)) {
    return false;
  }
  return true;
}

export function shouldSuppressAsyncWorkflowError(err: unknown, isOwnerCurrent: boolean): boolean {
  if (!isOwnerCurrent) return true;
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  const msg = String(e.message || '').trim();
  return (
    e.name === 'AbortError' ||
    e.code === 'ABORTED' ||
    e.code === 'ERR_CANCELED' ||
    /^(Aborted|Ask job was cancelled|Operation aborted)$/i.test(msg)
  );
}

export function canPodcastInteractionPlayOnCompletion(state: {
  closed?: boolean;
  mode?: unknown;
  isOpen?: boolean;
  continueAudioOnMinimize?: boolean;
} | null | undefined): boolean {
  if (!state || state.closed) return false;
  if (state.mode !== 'podcast') return false;
  return Boolean(state.isOpen) || Boolean(state.continueAudioOnMinimize);
}
