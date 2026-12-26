import { clampPitch, parseTimestampToSeconds } from './primitives';
import { formatMathSymbolsInText } from './math-formatting';
import { resolveImagePreviewState, safeExternalUrl, safeWatchUrl } from './security-urls';
import { SUMMARY_PERSONA_PRESETS, normalizeSummaryPersona, type SummaryPersona } from './summary-personas';
import type { ResponseRatingRecord } from './response-ratings';
import { extractSummaryChapters, type VideoChapter } from './long-video-chapters';

export interface SummaryExportPayload {
  generator: string;
  version: string;
  exportedAt: string;
  metadata: {
    videoId: string;
    videoTitle: string;
    channel: string;
    videoUrl: string;
    mode: 'summary' | 'transcript' | string;
    source: 'video' | 'text' | string;
    processingMode: 'fast' | 'deep' | string;
    persona?: SummaryPersona | string;
    model: string;
    ttsSettings?: {
      rate: number;
      volume: number;
      pitch: number;
      voice: string;
    };
  };
  content: {
    rawText: string;
    formattedText?: string;
    factCheck?: string | null;
    citations?: Array<{ uri: string; title: string }>;
    followUpQuestions?: Array<{ question: string; answer: string; sources?: Array<{ uri: string; title: string }> }>;
    ratings?: {
      main: ResponseRatingRecord | null;
      followUps: Record<string, ResponseRatingRecord>;
    };
  };
}

/**
 * Formats a transcript summary and rich metadata into an indented JSON file string.
 */
export function formatSummaryExportJson(data: {
  videoId: string;
  videoTitle?: string;
  channel?: string;
  mode?: string;
  source?: string;
  processingMode?: string;
  persona?: SummaryPersona | string;
  model?: string;
  text?: string;
  formattedText?: string;
  factCheck?: string | null;
  citations?: Array<{ uri: string; title: string }>;
  followUpQuestions?: Array<{ question: string; answer: string; sources?: Array<{ uri: string; title: string }> }>;
  ttsRate?: number;
  ttsVolume?: number;
  ttsPitch?: number;
  ttsVoice?: string;
  ratings?: {
    main: ResponseRatingRecord | null;
    followUps: Record<string, ResponseRatingRecord>;
  };
}): string {
  const payload: SummaryExportPayload = {
    generator: 'YouTube Feed Summariser (Gemini)',
    version: '2.13.0',
    exportedAt: new Date().toISOString(),
    metadata: {
      videoId: data.videoId,
      videoTitle: data.videoTitle || data.videoId || 'Untitled Video',
      channel: data.channel || 'YouTube Creator',
      videoUrl: safeWatchUrl(data.videoId) || '',
      mode: data.mode || 'summary',
      source: data.source || 'video',
      processingMode: data.processingMode || 'fast',
      persona: normalizeSummaryPersona(data.persona),
      model: data.model || 'gemini-3.8-flash',
      ttsSettings: {
        rate: typeof data.ttsRate === 'number' ? data.ttsRate : 1.0,
        volume: typeof data.ttsVolume === 'number' ? data.ttsVolume : 1.0,
        pitch: clampPitch(data.ttsPitch),
        voice: data.ttsVoice || 'ai:Kore'
      }
    },
    content: {
      rawText: data.text || '',
      formattedText: data.formattedText,
      factCheck: data.factCheck || null,
      citations: data.citations || [],
      followUpQuestions: data.followUpQuestions || [],
      ...(data.ratings ? { ratings: data.ratings } : {})
    }
  };

  return JSON.stringify(payload, null, 2);
}

function linkifyTimestampsForObsidian(text: string, videoId: string): string {
  if (!text) return '';
  const baseUrl = safeWatchUrl(videoId);
  if (!baseUrl) return text;
  return text.replace(/\[((?:\d{1,2}:)?\d{1,2}:\d{2})\](?!\()/g, (_m, ts) => {
    const sec = parseTimestampToSeconds(ts);
    return `[${ts}](${baseUrl}&t=${sec}s)`;
  });
}

export function formatSummaryExportMarkdown(data: {
  videoId: string;
  videoTitle?: string;
  channel?: string;
  duration?: string;
  mode?: string;
  source?: string;
  processingMode?: string;
  persona?: SummaryPersona | string;
  model?: string;
  text?: string;
  chapters?: VideoChapter[];
  factCheck?: string | null;
  citations?: Array<{ uri: string; title: string }>;
  followUpQuestions?: Array<{
    question: string;
    answer: string;
    model?: string;
    sources?: Array<{ uri: string; title: string }>;
    imageUri?: string;
  }>;
  ratings?: {
    main: ResponseRatingRecord | null;
    followUps: Record<string, ResponseRatingRecord>;
  };
  exportedAt?: string;
}): string {
  const videoId = data.videoId || 'unknown';
  const title = data.videoTitle || videoId || 'Untitled Video';
  const channel = data.channel || 'YouTube Creator';
  const videoUrl = safeWatchUrl(videoId) || '';
  const mode = data.mode || 'summary';
  const source = data.source || 'video';
  const processingMode = data.processingMode || 'fast';
  const persona = normalizeSummaryPersona(data.persona);
  const model = data.model || 'gemini-3.8-flash';
  const exportedAt = data.exportedAt || new Date().toISOString();

  const lines: string[] = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `channel: ${JSON.stringify(channel)}`,
    `video_id: ${JSON.stringify(videoId)}`,
    `url: ${JSON.stringify(videoUrl)}`,
    ...(data.duration ? [`duration: ${JSON.stringify(data.duration)}`] : []),
    `mode: ${JSON.stringify(mode)}`,
    `source: ${JSON.stringify(source)}`,
    `processing_mode: ${JSON.stringify(processingMode)}`,
    `persona: ${JSON.stringify(persona)}`,
    `model: ${JSON.stringify(model)}`,
    `exported_at: ${JSON.stringify(exportedAt)}`,
    'tags:',
    '  - youtube-summary',
    `  - persona-${persona}`,
    `  - mode-${mode}`,
    '---',
    '',
    `# ${title}`,
    '',
    `> **Channel:** ${channel} | **Source:** ${videoUrl ? `[Watch on YouTube](${videoUrl})` : 'YouTube'} | **Persona:** ${SUMMARY_PERSONA_PRESETS[persona].label} | **Model:** \`${model}\``,
    ''
  ];

  const cleanBody = linkifyTimestampsForObsidian(
    formatMathSymbolsInText(String(data.text || ''))
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .trim(),
    videoId
  );

  const chapters =
    Array.isArray(data.chapters) && data.chapters.length > 0
      ? data.chapters
      : extractSummaryChapters(String(data.text || ''));

  if (chapters.length > 0) {
    lines.push('## Chapters', '');
    for (const ch of chapters) {
      const cleanTs = ch.tsStr.replace(/[\[\]]/g, '');
      lines.push(
        videoUrl
          ? `- [${cleanTs}](${videoUrl}&t=${ch.startSec}s) — ${formatMathSymbolsInText(ch.title)}`
          : `- ${cleanTs} — ${formatMathSymbolsInText(ch.title)}`
      );
    }
    lines.push('');
  }

  if (cleanBody) {
    lines.push(cleanBody, '');
  }

  if (data.factCheck && data.factCheck.trim()) {
    lines.push('## Fact-Check & Verification', '');
    lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(data.factCheck.trim()), videoId), '');
  }

  if (data.citations && data.citations.length > 0) {
    lines.push('## Sources & Citations', '');
    for (const c of data.citations) {
      const label = (c.title || c.uri).replace(/[\[\]]/g, '');
      const safeHref = safeExternalUrl(c.uri);
      lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
    }
    lines.push('');
  }

  if (data.followUpQuestions && data.followUpQuestions.length > 0) {
    lines.push('## Follow-Up Q&A', '');
    data.followUpQuestions.forEach((turn, idx) => {
      lines.push(`### Q${idx + 1}: ${formatMathSymbolsInText(turn.question)}`, '');
      if (turn.model) {
        lines.push(`*Model:* \`${turn.model}\``, '');
      }
      lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(turn.answer), videoId), '');
      if (turn.imageUri) {
        const preview = resolveImagePreviewState(turn.imageUri, { allowSafeSvgDiagram: true });
        if (preview.valid && preview.src) {
          lines.push(`![Generated Diagram](${preview.src})`, '');
        } else if (/^data:image\/svg\+xml;charset=utf-8,[A-Za-z0-9_.~%-]+$/i.test(String(turn.imageUri).trim())) {
          lines.push(`![Generated Diagram](${String(turn.imageUri).trim()})`, '');
        }
      }
      if (turn.sources && turn.sources.length > 0) {
        lines.push('**Grounded Sources:**');
        for (const s of turn.sources) {
          const label = (s.title || s.uri).replace(/[\[\]]/g, '');
          const safeHref = safeExternalUrl(s.uri);
          lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
        }
        lines.push('');
      }
    });
  }

  const mainRating = data.ratings?.main || null;
  const followUpEntries = Object.entries(data.ratings?.followUps || {});
  if (mainRating || followUpEntries.length > 0) {
    lines.push('## Quality Ratings & Notes', '');
    if (mainRating) {
      const badge = mainRating.rating === 'up' ? '👍 Helpful' : '👎 Needs improvement';
      lines.push(`- **Main ${mode}:** ${badge}${mainRating.note ? ` — "${formatMathSymbolsInText(mainRating.note)}"` : ''}`);
    }
    for (const [turnKey, r] of followUpEntries) {
      const badge = r.rating === 'up' ? '👍 Helpful' : '👎 Needs improvement';
      lines.push(`- **Follow-up (${turnKey}):** ${badge}${r.note ? ` — "${formatMathSymbolsInText(r.note)}"` : ''}`);
    }
    lines.push('');
  }

  lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
  return lines.join('\n');
}
