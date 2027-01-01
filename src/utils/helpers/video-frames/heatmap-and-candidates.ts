import { formatSecondsToTimestamp } from '../primitives';
import { type StoryboardFrameInfo } from '../storyboard';
import {
  isSponsorOrPromoLine,
  parseTranscriptCues,
  stripSponsorAndPromoFromText
} from '../transcript';
import { extractSummaryChapters } from '../long-video-chapters';
import { parseVisualMarkerFromLine } from '../visual-markers';

// --- REPRESENTATIVE VIDEO FRAME & YOUTUBE HEATMAP ("MOST REPLAYED") HELPERS ---

export interface HeatmapMarker {
  startMs: number;
  durationMs: number;
  intensityScore: number;
}

export interface MostReplayedPoint {
  seconds: number;
  tsStr: string;
  score: number;
  durationMs: number;
  source: 'most_replayed';
}

export interface CandidateVideoFrame {
  id: string;
  seconds: number;
  tsStr: string;
  label: string;
  kind: 'summary_frame' | 'chapter' | 'transcript_cue' | 'storyboard_sample';
}

export interface ParsedFrameDecision {
  choice: string;
  isNoBestFrame: boolean;
  candidate: CandidateVideoFrame | null;
}

export interface ResolvedVideoFrameSelection {
  seconds: number;
  tsStr: string;
  source: 'decision_model' | 'most_replayed' | 'candidate_fallback' | 'storyboard_fallback';
  reason: string;
  label: string;
  heatmapScore?: number;
  storyboardFrame: StoryboardFrameInfo | null;
  fallbackUrl: string;
}

export const NO_BEST_FRAME_CHOICE = 'NO_BEST_FRAME';

function extractBalancedJsonObjectFromIndex(src: string, startBrace: number, maxLen = 180000): string | null {
  if (!src || startBrace < 0 || src[startBrace] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  const limit = Math.min(src.length, startBrace + maxLen);
  for (let i = startBrace; i < limit; i++) {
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
        return src.slice(startBrace, i + 1);
      }
    }
  }
  return null;
}

function collectHeatmapMarkersFromValue(node: unknown, out: HeatmapMarker[], depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 14) return;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      collectHeatmapMarkersFromValue(node[i], out, depth + 1);
    }
    return;
  }
  const obj = node as Record<string, any>;
  const hm = obj.heatMarkerRenderer && typeof obj.heatMarkerRenderer === 'object' ? obj.heatMarkerRenderer : obj;
  const rawStart =
    hm.timeRangeStartMillis !== undefined
      ? hm.timeRangeStartMillis
      : hm.startMillis !== undefined
        ? hm.startMillis
        : hm.startMs;
  const rawScore =
    hm.heatMarkerIntensityScoreNormalized !== undefined
      ? hm.heatMarkerIntensityScoreNormalized
      : hm.intensityScoreNormalized !== undefined
        ? hm.intensityScoreNormalized
        : hm.intensityScore;
  const rawDur =
    hm.markerDurationMillis !== undefined
      ? hm.markerDurationMillis
      : hm.durationMillis !== undefined
        ? hm.durationMillis
        : hm.durationMs;

  if (rawStart !== undefined && rawScore !== undefined) {
    const startMs = Number(rawStart);
    const score = Number(rawScore);
    const durationMs = Number(rawDur || 0);
    if (Number.isFinite(startMs) && startMs >= 0 && Number.isFinite(score) && score >= 0) {
      out.push({
        startMs,
        durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0,
        intensityScore: Math.max(0, Math.min(1, score))
      });
    }
  }

  const markerType = String(obj.markerType || '');
  if (markerType && markerType !== 'MARKER_TYPE_HEATMAP' && Array.isArray(obj.markers)) {
    return;
  }
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const val = obj[keys[i]];
    if (val && typeof val === 'object') {
      collectHeatmapMarkersFromValue(val, out, depth + 1);
    }
  }
}

export function parseYouTubeHeatmapFromHtmlOrData(htmlOrData: unknown): HeatmapMarker[] {
  const rawList: HeatmapMarker[] = [];
  if (!htmlOrData) return rawList;

  if (typeof htmlOrData === 'object') {
    collectHeatmapMarkersFromValue(htmlOrData, rawList, 0);
  } else {
    const src = String(htmlOrData || '');
    if (
      src &&
      (src.includes('MARKER_TYPE_HEATMAP') ||
        src.includes('heatMarkerRenderer') ||
        src.includes('intensityScoreNormalized') ||
        src.includes('heatMarkerIntensityScoreNormalized'))
    ) {
      const markerRegex = /"(?:macroMarkersListEntity|markersList|heatMarkersRenderer|frameworkUpdates)"\s*:\s*/g;
      let match: RegExpExecArray | null;
      while ((match = markerRegex.exec(src)) !== null) {
        let pos = match.index + match[0].length;
        while (pos < src.length && /\s/.test(src[pos])) pos++;
        if (src[pos] === '{') {
          const jsonStr = extractBalancedJsonObjectFromIndex(src, pos, 220000);
          if (jsonStr) {
            try {
              const parsed = JSON.parse(jsonStr);
              collectHeatmapMarkersFromValue(parsed, rawList, 0);
              if (rawList.length > 0) break;
            } catch (_) {}
          }
        }
      }

      if (rawList.length === 0) {
        const itemRegex = /\{"(?:heatMarkerRenderer|startMillis|timeRangeStartMillis)"[^}]*(?:intensityScoreNormalized|heatMarkerIntensityScoreNormalized)[^}]*\}/g;
        let m: RegExpExecArray | null;
        while ((m = itemRegex.exec(src)) !== null) {
          try {
            const parsedItem = JSON.parse(m[0]);
            collectHeatmapMarkersFromValue(parsedItem, rawList, 0);
          } catch (_) {}
        }
      }
    }
  }

  if (rawList.length === 0) return [];
  const byStart = new Map<number, HeatmapMarker>();
  for (const item of rawList) {
    const key = Math.round(item.startMs);
    const prev = byStart.get(key);
    if (!prev || item.intensityScore > prev.intensityScore) {
      byStart.set(key, item);
    }
  }
  return Array.from(byStart.values()).sort((a, b) => a.startMs - b.startMs);
}

export function findMostReplayedHeatmapTimestamp(
  markersInput: unknown,
  durationSeconds = 0
): MostReplayedPoint | null {
  const markers: HeatmapMarker[] = Array.isArray(markersInput)
    ? (markersInput as any[])
        .map((m) => {
          const startMs = Number(m?.startMs ?? m?.startMillis ?? m?.timeRangeStartMillis);
          const durationMs = Number(m?.durationMs ?? m?.durationMillis ?? m?.markerDurationMillis ?? 0);
          const intensityScore = Number(
            m?.intensityScore ?? m?.intensityScoreNormalized ?? m?.heatMarkerIntensityScoreNormalized
          );
          if (!Number.isFinite(startMs) || startMs < 0 || !Number.isFinite(intensityScore) || intensityScore < 0) {
            return null;
          }
          return {
            startMs,
            durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0,
            intensityScore: Math.max(0, Math.min(1, intensityScore))
          };
        })
        .filter((x): x is HeatmapMarker => Boolean(x))
        .sort((a, b) => a.startMs - b.startMs)
    : parseYouTubeHeatmapFromHtmlOrData(markersInput);

  if (!markers.length) return null;

  let best: HeatmapMarker | null = null;
  for (let i = 0; i < markers.length; i++) {
    const cur = markers[i];
    if (!best) {
      best = cur;
      continue;
    }
    if (cur.intensityScore > best.intensityScore) {
      best = cur;
    } else if (cur.intensityScore === best.intensityScore && best.startMs === 0 && cur.startMs > 0) {
      best = cur;
    }
  }
  if (!best) return null;

  let seconds = Math.max(0, Math.round(best.startMs / 1000));
  if (durationSeconds > 5 && seconds >= durationSeconds) {
    seconds = Math.max(0, Math.floor(durationSeconds - 2));
  }
  return {
    seconds,
    tsStr: formatSecondsToTimestamp(seconds),
    score: Math.round(best.intensityScore * 1000) / 1000,
    durationMs: best.durationMs,
    source: 'most_replayed'
  };
}

export function extractCandidateVideoFrames(options: {
  transcript?: string;
  summary?: string;
  chapters?: Array<{ startSec: number; title?: string; tsStr?: string }>;
  durationSeconds?: number;
  maxCandidates?: number;
}): CandidateVideoFrame[] {
  const opts = options || {};
  const maxCandidates = Math.max(1, Math.min(10, Math.floor(Number(opts.maxCandidates) || 6)));
  const durationSeconds = Math.max(0, Number(opts.durationSeconds) || 0);
  const minGapSec = durationSeconds > 0 && durationSeconds < 90 ? 6 : 14;

  const rawCandidates: Array<{ seconds: number; label: string; kind: CandidateVideoFrame['kind'] }> = [];
  const pushCandidate = (seconds: number, label: string, kind: CandidateVideoFrame['kind']) => {
    const sec = Math.max(0, Math.round(seconds));
    if (durationSeconds > 6 && sec >= durationSeconds) return;
    if (rawCandidates.some((c) => Math.abs(c.seconds - sec) < minGapSec)) return;
    const cleanLabel = String(label || '')
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    rawCandidates.push({
      seconds: sec,
      label: cleanLabel || `Video moment at ${formatSecondsToTimestamp(sec)}`,
      kind
    });
  };

  const summaryLines = String(opts.summary || '').split('\n');
  for (let i = 0; i < summaryLines.length; i++) {
    const vm = parseVisualMarkerFromLine(summaryLines[i]);
    if (vm && vm.kind === 'frame') {
      pushCandidate(vm.seconds, vm.caption, 'summary_frame');
    }
  }

  const chaptersList =
    Array.isArray(opts.chapters) && opts.chapters.length > 0
      ? opts.chapters
      : opts.summary
        ? extractSummaryChapters(opts.summary, [], durationSeconds)
        : [];
  for (let i = 0; i < chaptersList.length; i++) {
    const ch = chaptersList[i];
    if (ch && Number.isFinite(ch.startSec) && (ch.startSec > 0 || chaptersList.length === 1)) {
      if (!isSponsorOrPromoLine(ch.title || '')) {
        pushCandidate(ch.startSec, ch.title || '', 'chapter');
      }
    }
  }

  const cleanTx = stripSponsorAndPromoFromText(String(opts.transcript || '')) || String(opts.transcript || '');
  const parsedTx = parseTranscriptCues(cleanTx, { skipSilence: true });
  const cues = (parsedTx?.cues || []).filter(
    (c) => c && c.text && c.text.length >= 16 && !isSponsorOrPromoLine(c.text)
  );
  if (cues.length > 0) {
    const step = Math.max(1, Math.floor(cues.length / Math.max(1, maxCandidates)));
    for (let i = 0; i < cues.length && rawCandidates.length < maxCandidates; i += step) {
      if (cues[i].startSec === 0 && cues.length > 1) continue;
      pushCandidate(cues[i].startSec, cues[i].text, 'transcript_cue');
    }
    for (let i = 0; i < cues.length && rawCandidates.length < maxCandidates; i++) {
      pushCandidate(cues[i].startSec, cues[i].text, 'transcript_cue');
    }
  }

  if (rawCandidates.length === 0 && durationSeconds > 10) {
    for (const frac of [0.22, 0.5, 0.78]) {
      pushCandidate(Math.round(durationSeconds * frac), `Scene at ${Math.round(frac * 100)}%`, 'storyboard_sample');
    }
  }

  const sliced = rawCandidates.slice(0, maxCandidates).sort((a, b) => a.seconds - b.seconds);
  return sliced.map((c, idx) => ({
    id: `frame_${idx}`,
    seconds: c.seconds,
    tsStr: formatSecondsToTimestamp(c.seconds),
    label: c.label,
    kind: c.kind
  }));
}
