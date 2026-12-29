import { formatSecondsToTimestamp, parseTimestampToSeconds } from './primitives';
import {
  SUMMARY_PERSONA_PRESETS,
  normalizeSummaryPersona,
  resolveSummaryPersonaPromptSuffix,
  type SummaryPersona
} from './summary-personas';

export interface VideoChapter {
  index: number;
  title: string;
  startSec: number;
  endSec: number | null;
  tsStr: string;
}

export type SummaryChapter = VideoChapter;

export interface TranscriptChunk {
  index: number;
  title: string;
  startSec: number;
  endSec: number;
  tsStr: string;
  text: string;
  estimatedChars: number;
  lineCount: number;
}

export interface LongVideoChunkPlan {
  isLongVideoChunked: boolean;
  totalDurationSec: number;
  thresholdSec: number;
  chapters: VideoChapter[];
  chunks: TranscriptChunk[];
}

export function parseVideoChaptersFromDescription(
  descriptionText: string,
  totalDurationSec = 0
): VideoChapter[] {
  if (!descriptionText || typeof descriptionText !== 'string') return [];
  const rawList: Array<{ startSec: number; title: string }> = [];
  const seenSec = new Set<number>();
  const lines = descriptionText.split('\n');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const m =
      /^(?:#{1,4}\s*)?(?:[-*•]\s*)?\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s*(?:[-–—:|]\s*|\s+)(.+)$/.exec(
        trimmed
      );
    if (!m) continue;
    const rawTs = m[1];
    const startSec = parseTimestampToSeconds(rawTs);
    if (!Number.isFinite(startSec) || startSec < 0) continue;
    const cleanTitle = m[2]
      .replace(/^#{1,6}\s*/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanTitle || cleanTitle.length > 140) continue;
    if (seenSec.has(startSec)) continue;
    seenSec.add(startSec);
    rawList.push({ startSec, title: cleanTitle });
  }

  rawList.sort((a, b) => a.startSec - b.startSec);
  return rawList.map((item, idx) => {
    const next = rawList[idx + 1];
    const endSec = next
      ? next.startSec
      : totalDurationSec > item.startSec
      ? Math.floor(totalDurationSec)
      : null;
    return {
      index: idx,
      title: item.title,
      startSec: item.startSec,
      endSec,
      tsStr: `[${formatSecondsToTimestamp(item.startSec)}]`
    };
  });
}

export function extractSummaryChapters(
  summaryText: string,
  descriptionChapters: VideoChapter[] = [],
  totalDurationSec = 0
): VideoChapter[] {
  if (Array.isArray(descriptionChapters) && descriptionChapters.length >= 2) {
    return descriptionChapters.map((ch, idx) => ({ ...ch, index: idx }));
  }
  if (!summaryText || typeof summaryText !== 'string') return [];
  const headingLines = summaryText
    .split('\n')
    .filter((line) => /^\s*#{2,4}\s*\[?(?:(?:\d{1,2}:)?\d{1,2}:\d{2})\]?/.test(line));
  if (headingLines.length >= 2) {
    return parseVideoChaptersFromDescription(headingLines.join('\n'), totalDurationSec);
  }
  return Array.isArray(descriptionChapters) ? descriptionChapters.slice() : [];
}

export function buildLongVideoTranscriptChunks(
  transcriptText: string,
  options: {
    thresholdSec?: number;
    maxChunkSec?: number;
    chapters?: VideoChapter[];
    totalDurationSec?: number;
  } = {}
): LongVideoChunkPlan {
  const thresholdSec = Math.max(60, Math.floor(options.thresholdSec ?? 2700)); // Default 45 minutes
  const maxChunkSec = Math.max(120, Math.floor(options.maxChunkSec ?? 1200)); // Default 20-min windows
  const text = String(transcriptText || '');
  const lines = text.split('\n').filter((l) => l.trim().length > 0);

  let maxLineSec = 0;
  const parsedLines: Array<{ sec: number; line: string }> = [];
  let lastSec = 0;

  for (const rawLine of lines) {
    const m = /^\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(rawLine.trim());
    if (m) {
      const sec = parseTimestampToSeconds(m[1]);
      if (Number.isFinite(sec) && sec >= 0) {
        lastSec = sec;
        if (sec > maxLineSec) maxLineSec = sec;
      }
    }
    parsedLines.push({ sec: lastSec, line: rawLine });
  }

  const totalDurationSec = Math.max(
    Math.floor(options.totalDurationSec || 0),
    maxLineSec
  );

  const providedChapters = Array.isArray(options.chapters)
    ? [...options.chapters].sort((a, b) => a.startSec - b.startSec).map((ch, idx, arr) => ({
        index: idx,
        title: ch.title,
        startSec: ch.startSec,
        endSec: arr[idx + 1]
          ? arr[idx + 1].startSec
          : totalDurationSec > ch.startSec
          ? totalDurationSec
          : ch.endSec,
        tsStr: ch.tsStr || `[${formatSecondsToTimestamp(ch.startSec)}]`
      }))
    : [];

  if (totalDurationSec <= thresholdSec) {
    const singleChapter: VideoChapter[] =
      providedChapters.length > 0
        ? providedChapters
        : [];
    return {
      isLongVideoChunked: false,
      totalDurationSec,
      thresholdSec,
      chapters: singleChapter,
      chunks: [
        {
          index: 0,
          title: providedChapters[0]?.title || 'Full Transcript',
          startSec: 0,
          endSec: totalDurationSec,
          tsStr: providedChapters[0]?.tsStr || '[00:00]',
          text,
          estimatedChars: text.length,
          lineCount: lines.length
        }
      ]
    };
  }

  let effectiveChapters: VideoChapter[] = providedChapters;
  if (effectiveChapters.length < 2) {
    effectiveChapters = [];
    const windowCount = Math.max(2, Math.ceil((totalDurationSec + 1) / maxChunkSec));
    for (let i = 0; i < windowCount; i++) {
      const startSec = i * maxChunkSec;
      const endSec = Math.min(totalDurationSec, (i + 1) * maxChunkSec);
      if (startSec > totalDurationSec && i > 0) break;
      effectiveChapters.push({
        index: i,
        title: `Segment ${i + 1} (${formatSecondsToTimestamp(startSec)}–${formatSecondsToTimestamp(endSec)})`,
        startSec,
        endSec,
        tsStr: `[${formatSecondsToTimestamp(startSec)}]`
      });
    }
  }

  const buckets: string[][] = effectiveChapters.map(() => []);
  for (const item of parsedLines) {
    let targetIdx = 0;
    for (let i = 0; i < effectiveChapters.length; i++) {
      if (item.sec >= effectiveChapters[i].startSec) {
        targetIdx = i;
      } else {
        break;
      }
    }
    buckets[targetIdx].push(item.line);
  }

  const chunks: TranscriptChunk[] = [];
  for (let i = 0; i < effectiveChapters.length; i++) {
    const ch = effectiveChapters[i];
    const bucketLines = buckets[i];
    if (bucketLines.length === 0 && parsedLines.length > 0) continue;
    const chunkText = bucketLines.join('\n');
    chunks.push({
      index: chunks.length,
      title: ch.title,
      startSec: ch.startSec,
      endSec: ch.endSec ?? totalDurationSec,
      tsStr: ch.tsStr,
      text: chunkText,
      estimatedChars: chunkText.length,
      lineCount: bucketLines.length
    });
  }

  if (chunks.length === 0) {
    chunks.push({
      index: 0,
      title: effectiveChapters[0]?.title || 'Segment 1',
      startSec: 0,
      endSec: totalDurationSec,
      tsStr: '[00:00]',
      text,
      estimatedChars: text.length,
      lineCount: lines.length
    });
  }

  return {
    isLongVideoChunked: true,
    totalDurationSec,
    thresholdSec,
    chapters: effectiveChapters,
    chunks
  };
}

export function buildChunkMapPrompt(
  videoTitle: string,
  chunk: TranscriptChunk,
  totalChunks: number,
  persona: SummaryPersona | string = 'executive'
): string {
  const safePersona = normalizeSummaryPersona(persona);
  const preset = SUMMARY_PERSONA_PRESETS[safePersona];
  return [
    `Analyze chapter ${chunk.index + 1} of ${totalChunks} for "${videoTitle}": "${chunk.title}" starting at ${chunk.tsStr}.`,
    `Persona focus: ${preset.label} — ${preset.description}`,
    `Extract the exact claims, arguments, equations, metrics, and concrete takeaways from this segment with accurate [MM:SS] or [H:MM:SS] timestamps.`,
    `Do not invent timestamps or omit technical specifics. Keep output under 350 words.`,
    `\nCHAPTER TRANSCRIPT (${chunk.tsStr}):\n${chunk.text}`
  ].join('\n');
}

export function buildChunkReducePrompt(
  videoTitle: string,
  chunkSummaries: Array<{ title: string; tsStr: string; summary: string }>,
  persona: SummaryPersona | string = 'executive',
  transcriptMode: 'fast' | 'deep' = 'fast',
  includeVisuals = true
): string {
  const safePersona = normalizeSummaryPersona(persona);
  const sectionsText = chunkSummaries
    .map((cs, idx) => `### Chapter ${idx + 1}: ${cs.tsStr} ${cs.title}\n${cs.summary}`)
    .join('\n\n');
  const suffix = resolveSummaryPersonaPromptSuffix(safePersona);
  const detailLabel = transcriptMode === 'deep' ? 'thorough, exhaustive synthesis' : 'crisp executive synthesis';

  return [
    `Synthesize these ${chunkSummaries.length} chapter analyses of the long video "${videoTitle}" into a single coherent ${detailLabel}.`,
    `Preserve exact chapter timestamps using "### [MM:SS] Chapter Title" headings under "## Detailed summary", plus "## TL;DR", "## Key takeaways", "## Notable details", and "## Worth your time?".`,
    includeVisuals
      ? `Visuals: include up to 4 marker lines placed directly after key paragraphs using "[[FRAME mm:ss | Short caption]]" for key video timestamps and "[[IMG generic search terms | Short caption]]" for technical diagrams.`
      : '',
    suffix ? suffix.trim() : '',
    `\nCHAPTER ANALYSES:\n${sectionsText}`
  ]
    .filter(Boolean)
    .join('\n');
}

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

