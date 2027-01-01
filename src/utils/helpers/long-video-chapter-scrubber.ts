import { formatSecondsToTimestamp } from './primitives';
import type { VideoChapter } from './long-video-chapters';

export interface ChapterScrubberSegment {
  index: number;
  title: string;
  tsStr: string;
  cleanTs: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  durationLabel: string;
  startPct: number;
  widthPct: number;
  isActive: boolean;
  isPast: boolean;
}

export interface ChapterScrubberState {
  totalDurationSec: number;
  activeIndex: number;
  progressPct: number;
  segments: ChapterScrubberSegment[];
}

export function resolveActiveChapterIndex(
  chapters: VideoChapter[],
  currentSec: number | null | undefined
): number {
  if (!Array.isArray(chapters) || chapters.length === 0) return -1;
  if (currentSec === null || currentSec === undefined) return -1;
  const numSec = Number(currentSec);
  if (!Number.isFinite(numSec) || numSec < 0) return -1;
  const sec = Math.floor(numSec);
  if (sec < chapters[0].startSec) return -1;

  let activeIdx = -1;
  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i];
    if (sec >= ch.startSec) {
      activeIdx = i;
      if (ch.endSec !== null && ch.endSec !== undefined && sec < ch.endSec) {
        return i;
      }
    } else {
      break;
    }
  }
  return activeIdx;
}

export function stepChapterIndex(
  chapters: VideoChapter[],
  currentIdx: number | null | undefined,
  delta: number
): number {
  if (!Array.isArray(chapters) || chapters.length === 0) return -1;
  const total = chapters.length;
  const step = Number.isFinite(Number(delta)) ? Math.trunc(Number(delta)) : 0;
  const hasValidCurrent =
    currentIdx !== null &&
    currentIdx !== undefined &&
    Number.isFinite(Number(currentIdx)) &&
    Math.trunc(Number(currentIdx)) >= 0 &&
    Math.trunc(Number(currentIdx)) < total;

  if (step === 0) {
    return hasValidCurrent ? Math.trunc(Number(currentIdx)) : 0;
  }
  if (!hasValidCurrent) {
    return step > 0 ? 0 : total - 1;
  }
  const base = Math.trunc(Number(currentIdx));
  return (((base + step) % total) + total) % total;
}

export function computeChapterScrubberSegments(
  chapters: VideoChapter[],
  totalDurationSec = 0,
  currentSec: number | null | undefined = null
): ChapterScrubberState {
  if (!Array.isArray(chapters) || chapters.length === 0) {
    return {
      totalDurationSec: 0,
      activeIndex: -1,
      progressPct: 0,
      segments: []
    };
  }

  const lastCh = chapters[chapters.length - 1];
  const fallbackEnd =
    lastCh.endSec !== null &&
    lastCh.endSec !== undefined &&
    Number.isFinite(lastCh.endSec) &&
    lastCh.endSec > lastCh.startSec
      ? lastCh.endSec
      : lastCh.startSec + 60;
  const effectiveTotal = Math.max(
    1,
    Math.floor(Math.max(Number(totalDurationSec) || 0, fallbackEnd))
  );

  const activeIndex = resolveActiveChapterIndex(chapters, currentSec);
  const numCur =
    currentSec !== null && currentSec !== undefined ? Number(currentSec) : NaN;
  const progressPct =
    Number.isFinite(numCur) && numCur >= 0
      ? Math.round((Math.min(effectiveTotal, Math.max(0, numCur)) / effectiveTotal) * 1000) / 10
      : 0;

  const segments: ChapterScrubberSegment[] = chapters.map((ch, idx) => {
    const nextStart =
      idx + 1 < chapters.length ? chapters[idx + 1].startSec : effectiveTotal;
    const segStart = Math.max(0, Math.min(effectiveTotal, Math.floor(ch.startSec)));
    const rawEnd =
      ch.endSec !== null && ch.endSec !== undefined && Number.isFinite(ch.endSec)
        ? Math.min(effectiveTotal, Math.floor(ch.endSec))
        : nextStart;
    const segEnd = Math.max(segStart + 1, Math.min(effectiveTotal, rawEnd));
    const durationSec = Math.max(0, segEnd - segStart);
    const tsStr = ch.tsStr || `[${formatSecondsToTimestamp(segStart)}]`;
    const cleanTs = tsStr.replace(/[\[\]]/g, '');
    return {
      index: idx,
      title: ch.title,
      tsStr,
      cleanTs,
      startSec: segStart,
      endSec: segEnd,
      durationSec,
      durationLabel: formatSecondsToTimestamp(durationSec),
      startPct: Math.round((segStart / effectiveTotal) * 1000) / 10,
      widthPct: Math.round(((segEnd - segStart) / effectiveTotal) * 1000) / 10,
      isActive: activeIndex === idx,
      isPast: activeIndex > idx
    };
  });

  return {
    totalDurationSec: effectiveTotal,
    activeIndex,
    progressPct,
    segments
  };
}

export function normalizeChapterJumpLabel(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]/g, ' ')
    .replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ')
    .trim();
}
