import {
  buildResponseRatingKey,
  extractSummaryChapters,
  formatBatchSummaryExportJson,
  formatBatchSummaryExportMarkdown,
  formatMathSymbolsInText,
  formatSummaryExportJson,
  formatSummaryExportMarkdown,
  getActiveFollowUpVersion,
  parseTimestampToSeconds,
  safeWatchUrl,
  type BatchExportItemInput,
  type ResponseRatingRecord
} from './userscript-helpers';
import { parseEditorialBlocks, type ChatTurn, type HistoryItem, type MockVideo } from '../components/SimulatorTypes';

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

const PRINTABLE_EXPORT_CSS = `
  @page { margin: 16mm 14mm; size: auto; }
  body { font-family: Georgia, Charter, serif; font-size: 11pt; line-height: 1.65; color: #111; max-width: 780px; margin: 0 auto; padding: 10px; }
  .header { border-bottom: 2px solid #222; padding-bottom: 12px; margin-bottom: 20px; }
  .badge { display: inline-block; font-family: sans-serif; font-size: 8pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; background: #eee; padding: 2px 8px; border-radius: 4px; margin-bottom: 6px; }
  h1 { font-size: 18pt; margin: 0 0 6px 0; font-family: sans-serif; }
  .meta { font-size: 9pt; color: #555; font-family: sans-serif; margin-bottom: 4px; }
  h2 { font-size: 13pt; margin-top: 22px; margin-bottom: 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; font-family: sans-serif; }
  h3 { font-size: 11.5pt; margin-top: 16px; margin-bottom: 6px; font-family: sans-serif; }
  p { margin: 0 0 10px 0; }
  ul { margin: 0 0 12px 0; padding-left: 24px; }
  li { margin-bottom: 4px; }
  .footer { margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; font-size: 8pt; color: #888; text-align: center; font-family: sans-serif; }
`;

export function buildSimulatorPrintableDocument(
  doc: Document,
  video: MockVideo,
  isTx: boolean
): boolean {
  let head = doc.head || doc.querySelector('head');
  if (!head && doc.documentElement) {
    head = doc.createElement('head');
    doc.documentElement.appendChild(head);
  }
  let body = doc.body || doc.querySelector('body');
  if (!body && doc.documentElement) {
    body = doc.createElement('body');
    doc.documentElement.appendChild(body);
  }
  if (!head || !body) return false;

  while (head.firstChild) head.removeChild(head.firstChild);
  while (body.firstChild) body.removeChild(body.firstChild);

  const safeTitle = String(video.title || 'Export');
  const titleEl = doc.createElement('title');
  titleEl.textContent = safeTitle;
  head.appendChild(titleEl);
  try {
    doc.title = safeTitle;
  } catch {}

  const style = doc.createElement('style');
  style.textContent = PRINTABLE_EXPORT_CSS;
  head.appendChild(style);

  const headerDiv = doc.createElement('div');
  headerDiv.className = 'header';
  const badge = doc.createElement('div');
  badge.className = 'badge';
  badge.textContent = isTx ? 'YouTube Transcript' : 'YouTube Video Summary';
  headerDiv.appendChild(badge);

  const h1 = doc.createElement('h1');
  h1.textContent = safeTitle;
  headerDiv.appendChild(h1);

  const meta = doc.createElement('div');
  meta.className = 'meta';
  meta.textContent = `Channel: ${video.channel} · Video ID: ${video.id} · Exported: ${new Date().toLocaleDateString()}`;
  headerDiv.appendChild(meta);
  body.appendChild(headerDiv);

  const blocks = parseEditorialBlocks(isTx ? video.transcript : video.summary);
  let curList: HTMLUListElement | null = null;
  for (const b of blocks) {
    if (b.type === 'heading') {
      if (curList) { body.appendChild(curList); curList = null; }
      const h2 = doc.createElement('h2');
      h2.textContent = b.text;
      body.appendChild(h2);
    } else if (b.type === 'subheading') {
      if (curList) { body.appendChild(curList); curList = null; }
      const h3 = doc.createElement('h3');
      h3.textContent = b.text;
      body.appendChild(h3);
    } else if (b.type === 'bullet') {
      if (!curList) curList = doc.createElement('ul');
      const li = doc.createElement('li');
      li.textContent = b.text;
      curList.appendChild(li);
    } else {
      if (curList) { body.appendChild(curList); curList = null; }
      const p = doc.createElement('p');
      p.textContent = b.text;
      body.appendChild(p);
    }
  }
  if (curList) body.appendChild(curList);

  const footer = doc.createElement('div');
  footer.className = 'footer';
  footer.textContent = 'Exported from YouTube Feed Summariser (Gemini)';
  body.appendChild(footer);
  return true;
}

export function historyItemsToBatchInputs(
  items: HistoryItem[],
  turnsByVideoId?: Record<string, ChatTurn[]>
): BatchExportItemInput[] {
  return (items || []).map((item) => {
    const turns = turnsByVideoId?.[item.id] || [];
    return {
      videoId: item.id,
      title: item.title,
      channel: item.channel,
      duration: item.duration,
      mode: item.mode,
      persona: item.persona || 'executive',
      model: item.model || 'gemini-3.8-flash',
      summary: item.summary,
      transcript: item.transcript,
      timestamp: item.timestamp,
      citations: [
        {
          uri: safeWatchUrl(item.id) || 'https://www.youtube.com/',
          title: `${item.title} [YouTube]`
        }
      ],
      followUpQuestions: turns.map((t) => {
        const activeVer = getActiveFollowUpVersion(t);
        return {
          question: formatMathSymbolsInText(activeVer.question),
          answer: formatMathSymbolsInText(activeVer.answer),
          model: activeVer.model,
          sources: t.sources
        };
      })
    };
  });
}

export function buildSimulatorBatchMarkdownExport(
  items: BatchExportItemInput[],
  options?: { filterQuery?: string; scopeLabel?: string; exportedAt?: string }
): string {
  return formatBatchSummaryExportMarkdown(items, options);
}

export function buildSimulatorBatchJsonExport(
  items: BatchExportItemInput[],
  options?: { filterQuery?: string; scopeLabel?: string; exportedAt?: string }
): string {
  return formatBatchSummaryExportJson(items, options);
}
