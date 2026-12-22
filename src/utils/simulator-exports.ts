import {
  buildResponseRatingKey,
  extractSummaryChapters,
  formatMathSymbolsInText,
  formatSummaryExportJson,
  formatSummaryExportMarkdown,
  getActiveFollowUpVersion,
  parseTimestampToSeconds,
  safeWatchUrl,
  type ResponseRatingRecord
} from './userscript-helpers';
import type { ChatTurn, MockVideo } from '../components/SimulatorTypes';

export function sanitizeExportFilenameBase(title: string): string {
  return String(title || 'export')
    .slice(0, 50)
    .replace(/[/\\?%*:|"<>]/g, '-');
}

export function triggerTextFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  let a: HTMLAnchorElement | null = null;
  try {
    a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
  } finally {
    setTimeout(() => {
      try {
        if (a && a.parentNode) a.parentNode.removeChild(a);
      } catch {}
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 400);
  }
}

export function buildSimulatorTxtExport(
  video: MockVideo,
  mode: 'summary' | 'transcript' | 'podcast',
  persona: string
): string {
  const isTx = mode === 'transcript';
  const divider = '='.repeat(76);
  const subDivider = '-'.repeat(76);
  const content = formatMathSymbolsInText(isTx ? video.transcript : video.summary);

  let out = `${divider}\n`;
  out += `YOUTUBE FEED SUMMARISER - ${isTx ? 'TRANSCRIPT' : 'SUMMARY'} EXPORT\n`;
  out += `${divider}\n\n`;
  out += `Title:       ${video.title}\n`;
  out += `Channel:     ${video.channel}\n`;
  out += `Video ID:    ${video.id}\n`;
  out += `Video URL:   ${safeWatchUrl(video.id) || ''}\n`;
  out += `Persona:     ${persona}\n`;
  out += `Export Type: ${isTx ? 'Full Transcript' : 'Video Summary'}\n`;
  out += `Exported:    ${new Date().toLocaleString()}\n\n`;
  out += `${subDivider}\nCONTENT\n${subDivider}\n\n`;
  out += content.trim() + '\n\n';
  out += `${divider}\nExported from YouTube Feed Summariser (Gemini)\n${divider}\n`;
  return out;
}

export function buildSimulatorJsonExport(params: {
  video: MockVideo;
  mode: 'summary' | 'transcript' | 'podcast';
  persona: string;
  processingMode: 'fast' | 'deep';
  model: string;
  turns: ChatTurn[];
  responseRatings: Record<string, ResponseRatingRecord>;
  ttsRate: number;
  ttsVolume: number;
  ttsPitch: number;
  ttsVoice: string;
}): string {
  const { video, mode, persona, processingMode, model, turns, responseRatings } = params;
  const isTx = mode === 'transcript';
  const content = formatMathSymbolsInText(isTx ? video.transcript : video.summary);
  const mainKey = buildResponseRatingKey(video.id, isTx ? 'transcript' : 'summary', 'main');
  const followUpRatings: Record<string, ResponseRatingRecord> = {};
  turns.forEach((_t, idx) => {
    const fKey = buildResponseRatingKey(video.id, 'followup', `turn_${idx}`);
    if (responseRatings[fKey]) followUpRatings[`turn_${idx}`] = responseRatings[fKey];
  });

  return formatSummaryExportJson({
    videoId: video.id,
    videoTitle: video.title,
    channel: video.channel,
    mode: mode === 'podcast' ? 'summary' : mode,
    processingMode,
    persona,
    model,
    text: content,
    formattedText: content,
    citations: [{ uri: safeWatchUrl(video.id) || 'https://www.youtube.com/', title: `${video.title} [YouTube]` }],
    followUpQuestions: turns.map((t) => {
      const activeVer = getActiveFollowUpVersion(t);
      return {
        question: formatMathSymbolsInText(activeVer.question),
        answer: formatMathSymbolsInText(activeVer.answer),
        sources: t.sources
      };
    }),
    ttsRate: params.ttsRate,
    ttsVolume: params.ttsVolume,
    ttsPitch: params.ttsPitch,
    ttsVoice: params.ttsVoice,
    ratings: {
      main: responseRatings[mainKey] || null,
      followUps: followUpRatings
    }
  });
}

export function buildSimulatorMarkdownExport(params: {
  video: MockVideo;
  mode: 'summary' | 'transcript' | 'podcast';
  source: string;
  persona: string;
  processingMode: 'fast' | 'deep';
  model: string;
  turns: ChatTurn[];
  responseRatings: Record<string, ResponseRatingRecord>;
}): string {
  const { video, mode, source, persona, processingMode, model, turns, responseRatings } = params;
  const isTx = mode === 'transcript';
  const content = formatMathSymbolsInText(isTx ? video.transcript : video.summary);
  const mainKey = buildResponseRatingKey(video.id, isTx ? 'transcript' : 'summary', 'main');
  const followUpRatings: Record<string, ResponseRatingRecord> = {};
  turns.forEach((_t, idx) => {
    const fKey = buildResponseRatingKey(video.id, 'followup', `turn_${idx}`);
    if (responseRatings[fKey]) followUpRatings[`turn_${idx}`] = responseRatings[fKey];
  });
  const totalDur = parseTimestampToSeconds(video.duration || '0:00');
  const chapters = extractSummaryChapters(video.summary, [], totalDur);

  return formatSummaryExportMarkdown({
    videoId: video.id,
    videoTitle: video.title,
    channel: video.channel,
    duration: video.duration,
    mode: mode === 'podcast' ? 'summary' : mode,
    source: source as 'video' | 'transcript',
    processingMode,
    persona,
    model,
    text: content,
    chapters,
    factCheck: isTx ? null : 'Verified against peer-reviewed specifications and primary references.',
    citations: [{ uri: safeWatchUrl(video.id) || 'https://www.youtube.com/', title: `${video.title} [YouTube]` }],
    followUpQuestions: turns.map((t) => {
      const activeVer = getActiveFollowUpVersion(t);
      return {
        question: formatMathSymbolsInText(activeVer.question),
        answer: formatMathSymbolsInText(activeVer.answer),
        model: activeVer.model,
        sources: t.sources,
        imageUri: t.imageUri
      };
    }),
    ratings: {
      main: responseRatings[mainKey] || null,
      followUps: followUpRatings
    }
  });
}
