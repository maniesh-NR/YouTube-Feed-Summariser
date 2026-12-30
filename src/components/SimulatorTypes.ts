import {
  formatMathSymbolsInText,
  parseTimestampToSeconds,
  type FollowUpTurnVersion,
  type HeatmapMarker,
  type SummaryPersona
} from '../utils/userscript-helpers';

export interface FactCheckClaim {
  timestamp: string;
  claim: string;
  verdict: 'supported' | 'partly_true' | 'contradicted' | 'unverifiable';
  evidence: string;
}

export interface FactCheckData {
  summary: string;
  model: string;
  fallbackFrom?: string;
  claims: FactCheckClaim[];
  sources: Array<{ uri: string; title: string }>;
}

export interface MockVideo {
  id: string;
  title: string;
  originalTitle?: string;
  dearrowTitle?: string;
  aiTitle?: string;
  channel: string;
  views: string;
  duration: string;
  durationSeconds?: number;
  badge: string;
  summary: string;
  transcript: string;
  factCheck?: FactCheckData;
  isMusic?: boolean;
  isAiGenerated?: boolean;
  renderAiBadge?: boolean;
  heatmapMarkers?: HeatmapMarker[];
  noBestStandoutFrame?: boolean;
}

export interface HistoryItem {
  id: string;
  title: string;
  channel: string;
  views: string;
  duration: string;
  mode: 'summary' | 'transcript' | 'podcast';
  model: string;
  persona?: SummaryPersona;
  summary: string;
  transcript: string;
  timestamp: number;
  turns?: ChatTurn[];
  hasFactCheck?: boolean;
  hasVisuals?: boolean;
  pinned?: boolean;
}

export interface ChatTurn {
  q: string;
  a: string;
  model: string;
  mode?: 'standard' | 'live';
  fallbackFrom?: string;
  versions?: FollowUpTurnVersion[];
  activeVersionIndex?: number;
  starred?: boolean;
  isVoice?: boolean;
  sources?: Array<{ uri: string; title: string }>;
  imageUri?: string;
}

export interface TranslationCacheEntry {
  text: string;
  targetLanguage: string;
  model: string;
  showTranslated: boolean;
}

export type FollowUpSimulatedErrorKind =
  | 'none'
  | 'unavailable'
  | 'rate_limit'
  | 'tool_limit'
  | 'quota_exhausted';

export interface ActiveSeekState {
  seconds: number;
  tsStr: string;
  cueIndex: number;
  updatedAt: number;
}

export interface EditorialBlock {
  type: 'heading' | 'subheading' | 'bullet' | 'p' | 'tx' | 'frame' | 'img';
  text: string;
  ts?: string;
  seconds?: number;
  terms?: string;
}

export { MOCK_VIDEOS } from '../data/mock-videos';

export function stripMarkdown(text: string): string {
  if (!text) return '';
  return formatMathSymbolsInText(text)
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/^[-*•]\s+/gm, '• ')
    .trim();
}

export function parseEditorialBlocks(text: string): EditorialBlock[] {
  return parseEditorialBlocksWithVisuals(text, false);
}

export function parseEditorialBlocksWithVisuals(text: string, includeVisuals = true): EditorialBlock[] {
  if (!text) return [];
  const formatted = formatMathSymbolsInText(text).replace(/^[-*_]{3,}\s*$/gm, '');
  const lines = formatted.split('\n');
  const blocks: EditorialBlock[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const frameMatch = /^\[\[FRAME\s+\[?((?:(\d{1,2}):)?(\d{1,2}):(\d{2}))\]?(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(trimmed);
    if (frameMatch) {
      if (includeVisuals) {
        const tsStr = frameMatch[1].trim();
        blocks.push({
          type: 'frame',
          ts: tsStr,
          seconds: parseTimestampToSeconds(tsStr),
          text: (frameMatch[5] || `Video frame at ${tsStr}`).trim()
        });
      }
      continue;
    }

    const imgMatch = /^\[\[IMG\s+([^|\]]+)(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(trimmed);
    if (imgMatch) {
      if (includeVisuals) {
        blocks.push({
          type: 'img',
          terms: imgMatch[1].trim(),
          text: (imgMatch[2] || imgMatch[1]).trim()
        });
      }
      continue;
    }

    if (/^\[\[(?:GEN|IMAGE)\s+[^\]]+\]\]$/i.test(trimmed)) {
      continue;
    }

    if (trimmed.startsWith('#')) {
      const level = (trimmed.match(/^#+/) || [''])[0].length;
      blocks.push({
        type: level <= 2 ? 'heading' : 'subheading',
        text: stripMarkdown(trimmed.slice(level))
      });
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      blocks.push({
        type: 'bullet',
        text: stripMarkdown(bulletMatch[1])
      });
      continue;
    }

    const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
    if (tsMatch) {
      const tsStr = trimmed.slice(0, trimmed.indexOf(']') + 1);
      const rest = trimmed.slice(tsStr.length).trim();
      blocks.push({
        type: 'tx',
        ts: tsStr,
        text: stripMarkdown(rest)
      });
      continue;
    }

    const cleanLine = stripMarkdown(trimmed);
    if (cleanLine) {
      blocks.push({
        type: 'p',
        text: cleanLine
      });
    }
  }
  return blocks;
}

export function parseTimestampStringToSeconds(tsStr: string): number | null {
  const clean = String(tsStr || '').replace(/[\[\]]/g, '').trim();
  if (!clean) return null;
  const sec = parseTimestampToSeconds(clean);
  return Number.isFinite(sec) ? sec : null;
}

export function getLocalThumbnailDataUri(label: string, accent = '#38bdf8'): string {
  const safeLabel = (label || 'Summary').slice(0, 18).replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="135" viewBox="0 0 240 135">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <rect width="240" height="135" fill="url(#bg)"/>
    <path d="M0 95 Q60 70 120 92 T240 80 L240 135 L0 135 Z" fill="${accent}" fill-opacity="0.16"/>
    <circle cx="120" cy="60" r="18" fill="#020617" fill-opacity="0.7" stroke="${accent}" stroke-opacity="0.6" stroke-width="1.5"/>
    <polygon points="116,52 128,60 116,68" fill="${accent}"/>
    <text x="12" y="120" fill="#cbd5e1" font-family="ui-sans-serif,system-ui,sans-serif" font-size="11" font-weight="600">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getLocalOriginalThumbnailDataUri(
  title: string,
  badge: string,
  channel: string,
  variant: 'clickbait' | 'dearrow' | 'creator' = 'creator'
): string {
  const safeBadge = (badge || 'VIDEO').slice(0, 22).replace(/[<>&"']/g, '');
  const safeChannel = (channel || 'Channel').slice(0, 28).replace(/[<>&"']/g, '');
  const headline = (title || 'YouTube Video').slice(0, 40).replace(/[<>&"']/g, '');
  const palette =
    variant === 'clickbait'
      ? { bgA: '#2a0f18', bgB: '#4c1d24', glow: '#f43f5e', tag: '#fb7185', accent: '#f59e0b' }
      : variant === 'dearrow'
      ? { bgA: '#13182e', bgB: '#1e1b4b', glow: '#6366f1', tag: '#a5b4fc', accent: '#818cf8' }
      : { bgA: '#111827', bgB: '#1f2937', glow: '#64748b', tag: '#cbd5e1', accent: '#94a3b8' };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270">
    <defs>
      <linearGradient id="obg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${palette.bgA}"/>
        <stop offset="100%" stop-color="${palette.bgB}"/>
      </linearGradient>
      <radialGradient id="oglow" cx="0.72" cy="0.32" r="0.55">
        <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="${palette.glow}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="480" height="270" fill="url(#obg)"/>
    <rect width="480" height="270" fill="url(#oglow)"/>
    <circle cx="386" cy="94" r="56" fill="none" stroke="${palette.accent}" stroke-opacity="0.28" stroke-width="2" stroke-dasharray="6 5"/>
    <circle cx="386" cy="94" r="32" fill="${palette.glow}" fill-opacity="0.22"/>
    <text x="24" y="68" fill="${palette.tag}" font-family="ui-monospace,monospace" font-size="11" font-weight="700" letter-spacing="0.8">${safeBadge.toUpperCase()}</text>
    <text x="24" y="94" fill="#f8fafc" font-family="ui-sans-serif,system-ui,sans-serif" font-size="16" font-weight="800">${headline}</text>
    <text x="24" y="198" fill="#cbd5e1" fill-opacity="0.88" font-family="ui-sans-serif,system-ui,sans-serif" font-size="12.5" font-weight="500">${safeChannel} · Original thumbnail</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getLocalFramePreviewDataUri(
  tsStr: string,
  caption: string,
  accent = '#38bdf8',
  options?: { isMostReplayed?: boolean; progressFraction?: number }
): string {
  const safeTs = (tsStr || '00:15').replace(/[<>&"']/g, '');
  const safeCaption = (caption || 'Video frame snapshot').slice(0, 50).replace(/[<>&"']/g, '');
  const isMostReplayed = Boolean(options?.isMostReplayed);
  const progress = Math.max(0.08, Math.min(0.92, Number(options?.progressFraction ?? 0.42)));
  const fillWidth = Math.round(448 * progress);
  const peakX = 16 + fillWidth;
  const tagText = isMostReplayed ? `MOST REPLAYED @ ${safeTs}` : `FRAME @ ${safeTs}`;
  const heatmapCurve = isMostReplayed
    ? `<path d="M 16 254 L 90 248 L 155 244 L ${peakX} 222 L ${Math.min(464, peakX + 55)} 245 L 464 252 L 464 256 L 16 256 Z" fill="${accent}" fill-opacity="0.38"/>
       <path d="M 16 254 L 90 248 L 155 244 L ${peakX} 222 L ${Math.min(464, peakX + 55)} 245 L 464 252" fill="none" stroke="${accent}" stroke-width="2"/>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270">
    <defs>
      <linearGradient id="fbg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#090f1d"/>
        <stop offset="55%" stop-color="#132238"/>
        <stop offset="100%" stop-color="#0c1524"/>
      </linearGradient>
    </defs>
    <rect width="480" height="270" fill="url(#fbg)"/>
    <g stroke="#1e293b" stroke-width="1" opacity="0.65">
      <line x1="0" y1="68" x2="480" y2="68"/>
      <line x1="0" y1="135" x2="480" y2="135"/>
      <line x1="0" y1="202" x2="480" y2="202"/>
      <line x1="120" y1="0" x2="120" y2="270"/>
      <line x1="240" y1="0" x2="240" y2="270"/>
      <line x1="360" y1="0" x2="360" y2="270"/>
    </g>
    <rect x="24" y="56" width="180" height="120" rx="10" fill="#0f172a" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5"/>
    <path d="M38 148 L76 122 L114 134 L152 88 L190 104" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="152" cy="88" r="4.5" fill="#34d399"/>
    <rect x="276" y="56" width="180" height="54" rx="8" fill="#172554" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5"/>
    <text x="366" y="87" text-anchor="middle" fill="#dbeafe" font-family="ui-monospace,monospace" font-size="11" font-weight="700">${tagText}</text>
    <rect x="276" y="120" width="180" height="56" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
    <rect x="292" y="138" width="96" height="8" rx="4" fill="${accent}" fill-opacity="0.75"/>
    <rect x="292" y="154" width="136" height="6" rx="3" fill="#64748b" fill-opacity="0.6"/>
    <rect x="24" y="186" width="432" height="28" rx="6" fill="#020617" fill-opacity="0.76" stroke="#1e293b" stroke-width="1"/>
    <text x="240" y="204" text-anchor="middle" fill="#e2e8f0" font-family="ui-sans-serif,system-ui,sans-serif" font-size="11.5" font-weight="600">${safeCaption}</text>
    ${heatmapCurve}
    <rect x="16" y="256" width="448" height="3" rx="1.5" fill="#334155"/>
    <rect x="16" y="256" width="${fillWidth}" height="3" rx="1.5" fill="${isMostReplayed ? accent : '#ef4444'}"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getLocalDiagramDataUri(topic: string): string {
  const safeTopic = (topic || 'System Architecture').slice(0, 34).replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="220" viewBox="0 0 600 220">
    <rect width="600" height="220" fill="#090d16"/>
    <g stroke="#1e293b" stroke-width="1">
      <line x1="0" y1="55" x2="600" y2="55"/>
      <line x1="0" y1="110" x2="600" y2="110"/>
      <line x1="0" y1="165" x2="600" y2="165"/>
      <line x1="150" y1="0" x2="150" y2="220"/>
      <line x1="300" y1="0" x2="300" y2="220"/>
      <line x1="450" y1="0" x2="450" y2="220"/>
    </g>
    <rect x="44" y="68" width="132" height="64" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
    <text x="110" y="104" text-anchor="middle" fill="#e2e8f0" font-family="ui-monospace,monospace" font-size="12">INPUT STREAM</text>
    <line x1="176" y1="100" x2="234" y2="100" stroke="#38bdf8" stroke-width="2"/>
    <rect x="234" y="56" width="142" height="88" rx="10" fill="#172554" stroke="#60a5fa" stroke-width="1.5"/>
    <text x="305" y="96" text-anchor="middle" fill="#f8fafc" font-family="ui-monospace,monospace" font-size="12" font-weight="700">VECTOR CORE</text>
    <text x="305" y="116" text-anchor="middle" fill="#93c5fd" font-family="ui-monospace,monospace" font-size="10">3nm / FP8</text>
    <line x1="376" y1="100" x2="432" y2="100" stroke="#34d399" stroke-width="2"/>
    <rect x="432" y="68" width="126" height="64" rx="10" fill="#064e3b" stroke="#34d399" stroke-width="1.5"/>
    <text x="495" y="104" text-anchor="middle" fill="#ecfdf5" font-family="ui-monospace,monospace" font-size="12">2.1x EFF.</text>
    <text x="20" y="28" fill="#94a3b8" font-family="ui-monospace,monospace" font-size="11">SCHEMA // ${safeTopic}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
