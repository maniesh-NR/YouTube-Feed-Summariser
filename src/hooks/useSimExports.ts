import { type Accessor, type Setter } from 'solid-js';
import { copyTextWithFallback } from '../utils/clipboard';
import {
  buildSimulatorBatchJsonExport,
  buildSimulatorBatchMarkdownExport,
  buildSimulatorJsonExport,
  buildSimulatorMarkdownExport,
  buildSimulatorPrintableDocument,
  buildSimulatorTxtExport,
  historyItemsToBatchInputs,
  sanitizeExportFilenameBase,
  triggerTextFileDownload
} from '../utils/simulator-exports';
import {
  formatMathSymbolsInText,
  getActiveFollowUpVersion,
  safeWatchUrl,
  type ResponseRatingRecord,
  type SummaryPersona
} from '../utils/userscript-helpers';
import type { ChatTurn, HistoryItem, MockVideo } from '../components/SimulatorTypes';

export interface SimOpenWindowExportRef {
  minimized: boolean;
  mode: 'summary' | 'transcript' | 'podcast';
  source: 'video' | 'text';
}

export interface UseSimExportsOptions {
  openWindows: Accessor<Record<string, SimOpenWindowExportRef>>;
  effectiveVideos: Accessor<MockVideo[]>;
  focusedVideoId: Accessor<string | null>;
  summaryPersona: Accessor<SummaryPersona>;
  windowPersonas: Accessor<Record<string, SummaryPersona>>;
  transcriptModes: Accessor<Record<string, 'fast' | 'deep'>>;
  windowModels: Accessor<Record<string, string>>;
  composerModel: Accessor<Record<string, string>>;
  conversationTurns: Accessor<Record<string, ChatTurn[]>>;
  responseRatings: Accessor<Record<string, ResponseRatingRecord>>;
  ttsState: Accessor<Record<string, { status: string; rate: number }>>;
  ttsVolume: Accessor<Record<string, number>>;
  ttsPitch: Accessor<Record<string, number>>;
  selectedVoice: Accessor<Record<string, string>>;
  setExportMenuOpen: Setter<Record<string, boolean>>;
  showTtsToast: (msg: string, videoId?: string) => void;
  announceLive: (msg: string) => void;
}

export function useSimExports(opts: UseSimExportsOptions) {
  const handleExportTxt = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const out = buildSimulatorTxtExport(
      video,
      mode,
      opts.windowPersonas()[video.id] || opts.summaryPersona()
    );
    triggerTextFileDownload(
      out,
      `${sanitizeExportFilenameBase(video.title)}-${mode}.txt`,
      'text/plain;charset=utf-8'
    );
  };

  const handleExportJson = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const jsonStr = buildSimulatorJsonExport({
      video,
      mode,
      persona: opts.windowPersonas()[video.id] || opts.summaryPersona(),
      processingMode: (opts.transcriptModes()[video.id] || 'fast') === 'deep' ? 'deep' : 'fast',
      model: opts.windowModels()[video.id] || opts.composerModel()[video.id] || 'gemini-3.8-flash',
      turns: opts.conversationTurns()[video.id] || [],
      responseRatings: opts.responseRatings(),
      ttsRate: opts.ttsState()[video.id]?.rate ?? 1.0,
      ttsVolume: opts.ttsVolume()[video.id] ?? 1.0,
      ttsPitch: opts.ttsPitch()[video.id] ?? 1.0,
      ttsVoice: opts.selectedVoice()[video.id] || 'ai:Kore'
    });
    triggerTextFileDownload(
      jsonStr,
      `${sanitizeExportFilenameBase(video.title)}-${mode}.json`,
      'application/json;charset=utf-8'
    );
  };

  const buildVideoMarkdownBundle = (
    video: MockVideo,
    mode: 'summary' | 'transcript' | 'podcast'
  ): string =>
    buildSimulatorMarkdownExport({
      video,
      mode,
      source: opts.openWindows()[video.id]?.source || 'video',
      persona: opts.windowPersonas()[video.id] || opts.summaryPersona(),
      processingMode: (opts.transcriptModes()[video.id] || 'fast') === 'deep' ? 'deep' : 'fast',
      model: opts.windowModels()[video.id] || opts.composerModel()[video.id] || 'gemini-3.8-flash',
      turns: opts.conversationTurns()[video.id] || [],
      responseRatings: opts.responseRatings()
    });

  const handleExportMarkdown = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const mdStr = buildVideoMarkdownBundle(video, mode);
    triggerTextFileDownload(
      mdStr,
      `${sanitizeExportFilenameBase(video.title)}-${mode}.md`,
      'text/markdown;charset=utf-8'
    );
    opts.showTtsToast('Exported Obsidian Markdown (.md)', video.id);
    opts.announceLive('Exported Obsidian Markdown bundle');
  };

  const handleCopyMarkdown = async (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const mdStr = buildVideoMarkdownBundle(video, mode);
    const res = await copyTextWithFallback(mdStr);
    if (res.ok) {
      opts.showTtsToast('Copied Markdown bundle to clipboard', video.id);
      opts.announceLive('Copied Obsidian Markdown bundle to clipboard');
    } else {
      opts.showTtsToast('Clipboard blocked; use Export Markdown (.md)', video.id);
      opts.announceLive('Clipboard write permission denied by browser');
    }
  };

  const handleBatchExportHistory = async (
    format: 'md' | 'json' | 'copy_md',
    items: HistoryItem[],
    filterQuery = ''
  ) => {
    if (!items || items.length === 0) return;
    const inputs = historyItemsToBatchInputs(items, opts.conversationTurns());
    const batchOpts = {
      filterQuery: filterQuery.trim() || undefined,
      scopeLabel: filterQuery.trim()
        ? `Filtered History (${items.length})`
        : `Saved History (${items.length})`
    };
    if (format === 'json') {
      const jsonStr = buildSimulatorBatchJsonExport(inputs, batchOpts);
      triggerTextFileDownload(
        jsonStr,
        `youtube-summaries-batch-${items.length}.json`,
        'application/json;charset=utf-8'
      );
      opts.announceLive(`Exported ${items.length} summaries as JSON`);
      return;
    }
    const mdStr = buildSimulatorBatchMarkdownExport(inputs, batchOpts);
    if (format === 'md') {
      triggerTextFileDownload(
        mdStr,
        `youtube-summaries-batch-${items.length}.md`,
        'text/markdown;charset=utf-8'
      );
      opts.announceLive(`Exported ${items.length} summaries as Markdown`);
      return;
    }
    const res = await copyTextWithFallback(mdStr);
    opts.announceLive(
      res.ok
        ? `Copied ${items.length} summaries Markdown bundle to clipboard`
        : 'Clipboard write permission denied by browser'
    );
  };

  const handleBatchExportOpenWindows = async (format: 'md' | 'json' | 'copy_md') => {
    const windows = opts.openWindows();
    const openIds = Object.keys(windows);
    if (openIds.length === 0) return;
    const videos = opts.effectiveVideos();
    const turns = opts.conversationTurns();
    const personas = opts.windowPersonas();
    const defaultPersona = opts.summaryPersona();
    const txModes = opts.transcriptModes();
    const winModels = opts.windowModels();
    const compModels = opts.composerModel();

    const items = openIds
      .map((vid) => {
        const video = videos.find((v) => v.id === vid);
        const win = windows[vid];
        if (!video || !win) return null;
        return {
          videoId: video.id,
          title: video.title,
          channel: video.channel,
          duration: video.duration,
          mode: win.mode === 'podcast' ? 'summary' : win.mode,
          source: win.source,
          processingMode: (txModes[vid] || 'fast') === 'deep' ? 'deep' : 'fast',
          persona: personas[vid] || defaultPersona,
          model: winModels[vid] || compModels[vid] || 'gemini-3.8-flash',
          summary: video.summary,
          transcript: video.transcript,
          citations: [
            {
              uri: safeWatchUrl(video.id) || 'https://www.youtube.com/',
              title: `${video.title} [YouTube]`
            }
          ],
          followUpQuestions: (turns[vid] || []).map((t) => {
            const activeVer = getActiveFollowUpVersion(t);
            return {
              question: formatMathSymbolsInText(activeVer.question),
              answer: formatMathSymbolsInText(activeVer.answer),
              model: activeVer.model,
              sources: t.sources
            };
          })
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (items.length === 0) return;
    const primaryId = opts.focusedVideoId() || items[0].videoId;
    const batchOpts = { scopeLabel: `Open Windows (${items.length})` };
    opts.setExportMenuOpen({});

    if (format === 'json') {
      triggerTextFileDownload(
        buildSimulatorBatchJsonExport(items, batchOpts),
        `youtube-open-windows-${items.length}.json`,
        'application/json;charset=utf-8'
      );
      opts.showTtsToast(`Exported ${items.length} open windows (.json)`, primaryId);
      opts.announceLive(`Exported ${items.length} open windows as JSON`);
      return;
    }

    const mdStr = buildSimulatorBatchMarkdownExport(items, batchOpts);
    if (format === 'md') {
      triggerTextFileDownload(
        mdStr,
        `youtube-open-windows-${items.length}.md`,
        'text/markdown;charset=utf-8'
      );
      opts.showTtsToast(`Exported ${items.length} open windows (.md)`, primaryId);
      opts.announceLive(`Exported ${items.length} open windows as Markdown`);
      return;
    }

    const res = await copyTextWithFallback(mdStr);
    if (res.ok) {
      opts.showTtsToast(`Copied ${items.length} open windows (.md)`, primaryId);
      opts.announceLive(`Copied ${items.length} open windows Markdown bundle`);
    } else {
      opts.showTtsToast('Clipboard blocked; use Export (.md)', primaryId);
      opts.announceLive('Clipboard write permission denied by browser');
    }
  };

  const handleExportPdf = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const isTx = mode === 'transcript';
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    let printTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackCleanupTimer: ReturnType<typeof setTimeout> | null = null;
    let cleanedUp = false;
    let contentWin: Window | null = null;

    const cleanupIframe = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (printTimer !== null) {
        clearTimeout(printTimer);
        printTimer = null;
      }
      if (fallbackCleanupTimer !== null) {
        clearTimeout(fallbackCleanupTimer);
        fallbackCleanupTimer = null;
      }
      try {
        contentWin?.removeEventListener('afterprint', cleanupIframe);
      } catch {}
      try {
        iframe.remove();
      } catch {
        iframe.parentNode?.removeChild(iframe);
      }
    };

    try {
      contentWin = iframe.contentWindow || null;
      const doc = iframe.contentDocument || contentWin?.document || null;
      if (!doc || !contentWin || typeof contentWin.print !== 'function') {
        cleanupIframe();
        return;
      }

      if (!buildSimulatorPrintableDocument(doc, video, isTx)) {
        cleanupIframe();
        return;
      }

      try {
        contentWin.addEventListener('afterprint', cleanupIframe, { once: true });
      } catch {}
      try {
        contentWin.focus();
      } catch {}

      printTimer = setTimeout(() => {
        printTimer = null;
        if (cleanedUp) return;
        let printSucceeded = false;
        try {
          const activeWin = iframe.contentWindow || contentWin;
          activeWin?.print();
          printSucceeded = true;
        } catch {
          cleanupIframe();
          return;
        }
        if (printSucceeded && !cleanedUp) {
          fallbackCleanupTimer = setTimeout(cleanupIframe, 60000);
        }
      }, 250);
    } catch {
      cleanupIframe();
    }
  };

  return {
    handleExportTxt,
    handleExportJson,
    handleExportMarkdown,
    handleCopyMarkdown,
    handleBatchExportHistory,
    handleBatchExportOpenWindows,
    handleExportPdf
  };
}
