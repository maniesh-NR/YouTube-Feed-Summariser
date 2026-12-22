import { formatMathSymbolsInText } from './math-formatting';
import { parseTimestampToSeconds } from './primitives';
import { safeExternalUrl, safeWatchUrl } from './security-urls';

export interface BatchExportFollowUpItem {
  question: string;
  answer: string;
  model?: string;
  sources?: Array<{ uri: string; title: string }>;
}

export interface BatchExportItemInput {
  videoId: string;
  title?: string;
  channel?: string;
  duration?: string;
  mode?: string;
  source?: string;
  processingMode?: string;
  persona?: string;
  model?: string;
  summary?: string;
  transcript?: string;
  text?: string;
  factCheck?: string | null;
  citations?: Array<{ uri: string; title: string }>;
  followUpQuestions?: BatchExportFollowUpItem[];
  timestamp?: number;
}

export interface BatchSummaryExportOptions {
  filterQuery?: string;
  scopeLabel?: string;
  exportedAt?: string;
}

function linkifyTimestampsSafe(text: string, videoId: string): string {
  if (!text) return '';
  const baseUrl = safeWatchUrl(videoId);
  if (!baseUrl) return text;
  return text.replace(/\[((?:\d{1,2}:)?\d{1,2}:\d{2})\](?!\()/g, (_m, ts) => {
    const sec = parseTimestampToSeconds(ts);
    return `[${ts}](${baseUrl}&t=${sec}s)`;
  });
}

function resolveBatchItemBody(item: BatchExportItemInput): string {
  const mode = item.mode === 'transcript' ? 'transcript' : 'summary';
  const raw =
    mode === 'transcript'
      ? item.transcript ?? item.text ?? item.summary ?? ''
      : item.summary ?? item.text ?? item.transcript ?? '';
  return formatMathSymbolsInText(String(raw || ''))
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .trim();
}

export function formatBatchSummaryExportMarkdown(
  items: BatchExportItemInput[],
  options: BatchSummaryExportOptions = {}
): string {
  const list = Array.isArray(items) ? items : [];
  const exportedAt = options.exportedAt || new Date().toISOString();
  const scopeLabel = options.scopeLabel || 'Saved Summaries';
  const filterQuery = typeof options.filterQuery === 'string' ? options.filterQuery.trim() : '';

  const lines: string[] = [
    '---',
    'batch_export: true',
    'generator: "YouTube Feed Summariser (Gemini)"',
    'version: "2.13.0"',
    `scope: ${JSON.stringify(scopeLabel)}`,
    `item_count: ${list.length}`,
    ...(filterQuery ? [`filter_query: ${JSON.stringify(filterQuery)}`] : []),
    `exported_at: ${JSON.stringify(exportedAt)}`,
    'tags:',
    '  - youtube-summary',
    '  - batch-export',
    '---',
    '',
    `# Batch Summary Export — ${scopeLabel} (${list.length})`,
    ''
  ];

  if (filterQuery) {
    lines.push(`> **Filter:** \`${filterQuery}\``, '');
  }

  if (list.length === 0) {
    lines.push('_No summaries matched this export._', '');
    lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
    return lines.join('\n');
  }

  lines.push('## Table of Contents', '');
  list.forEach((item, idx) => {
    const title = item.title || item.videoId || `Video ${idx + 1}`;
    const channel = item.channel || 'YouTube Creator';
    const mode = item.mode || 'summary';
    const model = item.model || 'gemini-3.8-flash';
    lines.push(`${idx + 1}. **${title}** — ${channel} · ${mode} · \`${model}\``);
  });
  lines.push('');

  list.forEach((item, idx) => {
    const videoId = item.videoId || `unknown_${idx + 1}`;
    const title = item.title || videoId;
    const channel = item.channel || 'YouTube Creator';
    const mode = item.mode || 'summary';
    const source = item.source || 'video';
    const processingMode = item.processingMode || 'fast';
    const persona = item.persona || 'executive';
    const model = item.model || 'gemini-3.8-flash';
    const watchHref = safeWatchUrl(videoId) || '';
    const savedAt =
      typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)
        ? new Date(item.timestamp).toISOString()
        : '';

    lines.push('---', '');
    lines.push(`## ${idx + 1}. ${title}`, '');
    const metaParts = [
      `**Channel:** ${channel}`,
      watchHref ? `**Source:** [Watch on YouTube](${watchHref})` : '**Source:** YouTube',
      `**Mode:** ${mode}`,
      `**Processing:** ${processingMode}`,
      `**Persona:** ${persona}`,
      `**Model:** \`${model}\``
    ];
    if (item.duration) metaParts.push(`**Duration:** ${item.duration}`);
    if (savedAt) metaParts.push(`**Saved:** ${savedAt}`);
    lines.push(`> ${metaParts.join(' | ')}`, '');

    const cleanBody = linkifyTimestampsSafe(resolveBatchItemBody(item), videoId);
    if (cleanBody) {
      lines.push(cleanBody, '');
    }

    if (item.factCheck && item.factCheck.trim()) {
      lines.push('### Fact-Check & Verification', '');
      lines.push(linkifyTimestampsSafe(formatMathSymbolsInText(item.factCheck.trim()), videoId), '');
    }

    if (Array.isArray(item.followUpQuestions) && item.followUpQuestions.length > 0) {
      lines.push('### Follow-Up Q&A', '');
      item.followUpQuestions.forEach((turn, tIdx) => {
        lines.push(`#### Q${tIdx + 1}: ${formatMathSymbolsInText(turn.question)}`, '');
        if (turn.model) {
          lines.push(`*Model:* \`${turn.model}\``, '');
        }
        lines.push(linkifyTimestampsSafe(formatMathSymbolsInText(turn.answer), videoId), '');
        if (Array.isArray(turn.sources) && turn.sources.length > 0) {
          for (const s of turn.sources) {
            const label = (s.title || s.uri || 'Source').replace(/[\[\]]/g, '');
            const safeHref = safeExternalUrl(s.uri);
            lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
          }
          lines.push('');
        }
      });
    }

    if (Array.isArray(item.citations) && item.citations.length > 0) {
      lines.push('### Sources & Citations', '');
      for (const c of item.citations) {
        const label = (c.title || c.uri || 'Citation').replace(/[\[\]]/g, '');
        const safeHref = safeExternalUrl(c.uri);
        lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
      }
      lines.push('');
    }
  });

  lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
  return lines.join('\n');
}

export function formatBatchSummaryExportJson(
  items: BatchExportItemInput[],
  options: BatchSummaryExportOptions = {}
): string {
  const list = Array.isArray(items) ? items : [];
  const exportedAt = options.exportedAt || new Date().toISOString();
  const scopeLabel = options.scopeLabel || 'Saved Summaries';
  const filterQuery = typeof options.filterQuery === 'string' ? options.filterQuery.trim() : '';

  const payload = {
    format: 'youtube-feed-summariser-batch',
    generator: 'YouTube Feed Summariser (Gemini)',
    version: '2.13.0',
    exportedAt,
    scope: scopeLabel,
    ...(filterQuery ? { filterQuery } : {}),
    count: list.length,
    items: list.map((item) => {
      const videoUrl = safeWatchUrl(item.videoId) || '';
      const cleanBody = resolveBatchItemBody(item);
      const safeCitations = Array.isArray(item.citations)
        ? item.citations
            .map((c) => {
              const safeUri = safeExternalUrl(c?.uri);
              return safeUri ? { uri: safeUri, title: c?.title || safeUri } : null;
            })
            .filter(Boolean)
        : [];
      const safeTurns = Array.isArray(item.followUpQuestions)
        ? item.followUpQuestions.map((t) => ({
            question: formatMathSymbolsInText(t.question || ''),
            answer: formatMathSymbolsInText(t.answer || ''),
            ...(t.model ? { model: t.model } : {}),
            sources: Array.isArray(t.sources)
              ? t.sources
                  .map((s) => {
                    const safeUri = safeExternalUrl(s?.uri);
                    return safeUri ? { uri: safeUri, title: s?.title || safeUri } : null;
                  })
                  .filter(Boolean)
              : []
          }))
        : [];

      return {
        videoId: item.videoId,
        videoUrl,
        title: item.title || item.videoId || 'Untitled Video',
        channel: item.channel || 'YouTube Creator',
        duration: item.duration || '',
        mode: item.mode || 'summary',
        source: item.source || 'video',
        processingMode: item.processingMode || 'fast',
        persona: item.persona || 'executive',
        model: item.model || 'gemini-3.8-flash',
        savedAt:
          typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)
            ? new Date(item.timestamp).toISOString()
            : null,
        text: cleanBody,
        factCheck: item.factCheck || null,
        citations: safeCitations,
        followUpQuestions: safeTurns
      };
    })
  };

  return JSON.stringify(payload, null, 2);
}
