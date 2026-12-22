import { Show, createEffect, createSignal, onCleanup, type Component } from 'solid-js';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  FileText,
  Grid2x2,
  GripVertical,
  Layers,
  LayoutGrid,
  Maximize2,
  Minus,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Printer,
  RefreshCw,
  SlidersHorizontal,
  X
} from 'lucide-solid';
import type {
  AdaptiveWindowFlags,
  SummaryWindowTitleMode,
  WindowSnapPreset,
  WindowTilingLayout
} from '../../utils/userscript-helpers';

interface HeaderTitleState {
  mode: SummaryWindowTitleMode;
  displayTitle: string;
}

interface TranslatedTtsProgressView {
  visible: boolean;
  ariaLabel: string;
  currentSegment: number;
  totalSegments: number;
  percent: number;
  isPlaying: boolean;
  isPaused: boolean;
  summaryText: string;
}

export interface SummaryWindowHeaderProps {
  channel: string;
  safeVideoWatchUrl: string | null;
  adaptive: AdaptiveWindowFlags;
  headerTitleState: HeaderTitleState;
  personaShortLabel: string;
  ttsStatus: 'idle' | 'playing' | 'paused';
  translatedTtsProgress: TranslatedTtsProgressView;
  readabilityMode: boolean;
  exportMenuOpen: boolean;
  headerOverflowOpen: boolean;
  copiedVideoUrl: boolean;
  openWindowsCount?: number;
  layoutMenuOpen?: boolean;
  onToggleLayoutMenu?: (e: MouseEvent) => void;
  onCloseLayoutMenu?: () => void;
  onSnapWindow?: (preset: WindowSnapPreset) => void;
  onTileWindows?: (layout: WindowTilingLayout) => void;
  onBatchExportOpen?: (format: 'md' | 'json' | 'copy_md') => void;
  onStartDrag: (e: MouseEvent) => void;
  onGripKeyDown: (e: KeyboardEvent) => void;
  onToggleHeaderTitleMode?: () => void;
  onRegenerateTitle?: () => void;
  onToggleReadabilityMode: () => void;
  onOpenSettings: () => void;
  onToggleExportMenu: () => void;
  onToggleHeaderOverflow: (e: MouseEvent) => void;
  onCloseHeaderOverflow: () => void;
  onOpenHistory: () => void;
  onCopyVideoUrl: () => void;
  onExportTxt: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onCopyMarkdown: () => void;
  onMinimize: () => void;
  onClose: () => void;
}

export const SummaryWindowHeader: Component<SummaryWindowHeaderProps> = (props) => {
  const [localLayoutOpen, setLocalLayoutOpen] = createSignal(false);
  let layoutContainerEl: HTMLDivElement | undefined;

  const isLayoutOpen = () =>
    props.layoutMenuOpen !== undefined ? props.layoutMenuOpen : localLayoutOpen();

  const closeLayoutPopover = () => {
    if (props.onCloseLayoutMenu) {
      props.onCloseLayoutMenu();
    } else {
      setLocalLayoutOpen(false);
    }
  };

  const toggleLayoutPopover = (e: MouseEvent) => {
    e.stopPropagation();
    if (props.onToggleLayoutMenu) {
      props.onToggleLayoutMenu(e);
    } else {
      setLocalLayoutOpen((prev) => !prev);
    }
  };

  createEffect(() => {
    if (!isLayoutOpen()) return;
    const onDocDown = (e: MouseEvent) => {
      if (layoutContainerEl && !layoutContainerEl.contains(e.target as Node)) {
        closeLayoutPopover();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLayoutPopover();
      }
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  const hasBatchOpen = () => (props.openWindowsCount ?? 1) > 1 && Boolean(props.onBatchExportOpen);
  const canTileMulti = () => (props.openWindowsCount ?? 1) >= 2 && Boolean(props.onTileWindows);

  const handleSnap = (preset: WindowSnapPreset) => {
    closeLayoutPopover();
    props.onSnapWindow?.(preset);
  };

  const handleTile = (layout: WindowTilingLayout) => {
    closeLayoutPopover();
    props.onTileWindows?.(layout);
  };

  return (
    <div
      onMouseDown={props.onStartDrag}
      class={`${
        props.adaptive.isCompact ? 'px-3.5 py-2.5' : 'px-6 py-4'
      } border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] cursor-move select-none yt-win-header`}
      title="Drag header to move window"
    >
      <button
        type="button"
        tabindex={0}
        onKeyDown={props.onGripKeyDown}
        onClick={(e) => e.stopPropagation()}
        class="flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] p-1 rounded-full flex-shrink-0 cursor-grab active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-win-drag-grip"
        title="Drag or press Arrow keys (Shift for larger steps) to move window"
        aria-label="Move summary window with arrow keys"
      >
        <GripVertical class="w-4 h-4" />
      </button>

      <div class="min-w-0 pr-2 flex-1">
        <div class="flex items-center gap-1.5 min-w-0 yt-win-title-row">
          {props.safeVideoWatchUrl ? (
            <a
              href={props.safeVideoWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              class={`font-semibold ${
                props.adaptive.isCompact ? 'text-sm' : 'text-base'
              } text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)] transition-colors truncate inline-block min-w-0 max-w-full yt-win-title-link`}
              title={`${props.headerTitleState.displayTitle} (Open video in new tab)`}
            >
              {props.headerTitleState.displayTitle}
            </a>
          ) : (
            <span
              class={`font-semibold ${
                props.adaptive.isCompact ? 'text-sm' : 'text-base'
              } text-[var(--md-sys-color-on-surface)] truncate inline-block min-w-0 max-w-full`}
              title={props.headerTitleState.displayTitle}
            >
              {props.headerTitleState.displayTitle}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              props.onToggleHeaderTitleMode?.();
            }}
            data-title-mode={props.headerTitleState.mode}
            aria-pressed={props.headerTitleState.mode === 'original'}
            aria-label={
              props.headerTitleState.mode === 'ai'
                ? 'Switch to original video title'
                : 'Switch to AI generated title'
            }
            title={
              props.headerTitleState.mode === 'ai'
                ? 'Showing AI title — click to switch to original video title'
                : 'Showing original title — click to switch to AI generated title'
            }
            class={`yt-win-title-switch-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium flex-shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
              props.headerTitleState.mode === 'original'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/40'
                : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
            }`}
          >
            <ArrowLeftRight class="w-2.5 h-2.5" />
            {!props.adaptive.isCompact && (
              <span>{props.headerTitleState.mode === 'ai' ? 'Original' : 'AI Title'}</span>
            )}
          </button>
          {props.onRegenerateTitle && (
            <button
              type="button"
              data-testid="win-regen-title-btn"
              onClick={(e) => {
                e.stopPropagation();
                props.onRegenerateTitle?.();
              }}
              aria-label="Regenerate AI video title"
              title="Regenerate AI video title"
              class="yt-win-title-regen-btn inline-flex items-center justify-center p-1 rounded-full border text-[10px] font-medium flex-shrink-0 transition-colors cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40 border-[var(--md-sys-color-outline-variant)]"
            >
              <RefreshCw class="w-2.5 h-2.5" />
            </button>
          )}
        </div>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5 flex items-center gap-2 truncate">
          {!props.adaptive.isCompact && (
            <>
              <span class="truncate">{props.channel}</span>
              <span aria-hidden="true">&middot;</span>
            </>
          )}
          <span class="text-[var(--md-sys-color-success)] flex items-center gap-1 font-medium">
            <CheckCircle2 class="w-3.5 h-3.5 flex-shrink-0" />
            <span>
              {props.adaptive.isCompact ? 'Completed' : `Completed (${props.personaShortLabel})`}
            </span>
          </span>
        </p>
        {props.translatedTtsProgress.visible && (
          <div
            data-testid="header-translated-tts-progress"
            data-tts-status={props.ttsStatus}
            data-current-segment={props.translatedTtsProgress.currentSegment}
            data-total-segments={props.translatedTtsProgress.totalSegments}
            data-progress-percent={props.translatedTtsProgress.percent}
            class="mt-1.5 flex items-center gap-2 min-w-0 max-w-full yt-header-tts-progress"
          >
            <div
              role="progressbar"
              aria-label={props.translatedTtsProgress.ariaLabel}
              aria-valuemin={0}
              aria-valuemax={props.translatedTtsProgress.totalSegments}
              aria-valuenow={props.translatedTtsProgress.currentSegment}
              aria-valuetext={`${props.translatedTtsProgress.currentSegment} of ${props.translatedTtsProgress.totalSegments} segments (${props.translatedTtsProgress.percent}%)`}
              class="flex-1 min-w-[52px] max-w-[144px] h-1.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden border border-[var(--md-sys-color-outline-variant)]/50 yt-header-tts-progress-track"
            >
              <div
                class={`h-full rounded-full transition-[width,background-color] duration-200 yt-header-tts-progress-fill ${
                  props.translatedTtsProgress.isPlaying
                    ? 'bg-[var(--md-sys-color-primary)]'
                    : props.translatedTtsProgress.isPaused
                    ? 'bg-[var(--md-sys-color-tertiary)]'
                    : 'bg-[var(--md-sys-color-outline)]/60'
                }`}
                style={{ width: `${props.translatedTtsProgress.percent}%` }}
              />
            </div>
            <span
              class={`text-[10px] font-mono tabular-nums truncate min-w-0 yt-header-tts-progress-label ${
                props.translatedTtsProgress.isPlaying
                  ? 'text-[var(--md-sys-color-primary)] font-semibold'
                  : props.translatedTtsProgress.isPaused
                  ? 'text-[var(--md-sys-color-tertiary)] font-medium'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              {props.adaptive.isCompact
                ? `${props.translatedTtsProgress.currentSegment}/${props.translatedTtsProgress.totalSegments}`
                : `${props.translatedTtsProgress.summaryText} · ${props.translatedTtsProgress.percent}%`}
            </span>
          </div>
        )}
      </div>

      <div class="flex items-center gap-1 relative flex-shrink-0">
        <button
          type="button"
          onClick={props.onToggleReadabilityMode}
          class={`p-1.5 rounded-full transition-colors flex items-center gap-1 text-xs yt-win-readability-btn cursor-pointer ${
            props.readabilityMode
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/40 active'
              : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
          title={
            props.readabilityMode
              ? 'Exit Readability Mode (Return to standard interactive view)'
              : 'Readability Mode (Clean, centered distraction-free reader)'
          }
          aria-label="Toggle Readability Mode"
        >
          <BookOpen class="w-4 h-4" />
        </button>

        {/* Must remain immediately nextElementSibling of .yt-win-readability-btn */}
        <button
          type="button"
          onClick={props.onOpenSettings}
          class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors flex items-center gap-1 text-xs yt-win-settings-btn cursor-pointer"
          title="Settings & Appearance (Theme, UI & Generated Text Formatting)"
          aria-label="Open Settings"
        >
          <SlidersHorizontal class="w-4 h-4" />
        </button>

        {!props.adaptive.useOverflowHeaderMenu ? (
          <>
            <div class="relative">
              <button
                type="button"
                onClick={props.onToggleExportMenu}
                class={`p-1.5 rounded-full transition-colors flex items-center gap-1 text-xs yt-win-export-btn cursor-pointer ${
                  props.exportMenuOpen
                    ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                    : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
                title="Export summary / transcript (.txt, .pdf, .json, or .md)"
                aria-label="Export summary"
              >
                <Download class="w-4 h-4" />
              </button>

              {props.exportMenuOpen && (
                <div class="absolute right-0 top-9 w-64 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-2 z-50 text-xs text-[var(--md-sys-color-on-surface)] yt-export-popover space-y-1">
                  <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 py-1">
                    Export Content
                  </div>
                  <button
                    type="button"
                    onClick={props.onExportTxt}
                    class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
                  >
                    <FileText class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
                    <div>
                      <div class="font-medium text-[var(--md-sys-color-on-surface)]">Export as Text (.txt)</div>
                      <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                        Formatted plain text with metadata
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={props.onExportPdf}
                    class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
                  >
                    <Printer class="w-4 h-4 text-[var(--md-sys-color-success)] flex-shrink-0" />
                    <div>
                      <div class="font-medium text-[var(--md-sys-color-on-surface)]">Export as PDF (.pdf)</div>
                      <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                        Printable serif document layout
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={props.onExportJson}
                    class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item yt-export-json-btn cursor-pointer"
                  >
                    <FileCode class="w-4 h-4 text-[var(--md-sys-color-tertiary)] flex-shrink-0" />
                    <div>
                      <div class="font-medium text-[var(--md-sys-color-on-surface)]">Export as JSON (.json)</div>
                      <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                        Structured data with persona &amp; metadata
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={props.onExportMarkdown}
                    class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item yt-export-md-btn cursor-pointer"
                  >
                    <Download class="w-4 h-4 text-[var(--md-sys-color-warning)] flex-shrink-0" />
                    <div>
                      <div class="font-medium text-[var(--md-sys-color-on-surface)]">
                        Export Markdown / Obsidian (.md)
                      </div>
                      <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                        Frontmatter, Q&amp;A, ratings &amp; chapters
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={props.onCopyMarkdown}
                    class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item yt-export-copy-md-btn cursor-pointer"
                  >
                    <Copy class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
                    <div>
                      <div class="font-medium text-[var(--md-sys-color-on-surface)]">
                        Copy Markdown Bundle
                      </div>
                      <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                        Copy full Obsidian bundle to clipboard
                      </div>
                    </div>
                  </button>

                  <Show when={hasBatchOpen()}>
                    <div class="pt-1.5 mt-1.5 border-t border-[var(--md-sys-color-outline-variant)] space-y-1">
                      <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 py-0.5 tabular-nums">
                        Batch ({props.openWindowsCount} Open)
                      </div>
                      <button
                        type="button"
                        data-testid="win-batch-export-md"
                        onClick={() => props.onBatchExportOpen?.('md')}
                        class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
                      >
                        <Download class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
                        <span class="font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                          Export All Open ({props.openWindowsCount}) (.md)
                        </span>
                      </button>
                      <button
                        type="button"
                        data-testid="win-batch-export-json"
                        onClick={() => props.onBatchExportOpen?.('json')}
                        class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
                      >
                        <FileCode class="w-4 h-4 text-[var(--md-sys-color-tertiary)] flex-shrink-0" />
                        <span class="font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                          Export All Open ({props.openWindowsCount}) (.json)
                        </span>
                      </button>
                      <button
                        type="button"
                        data-testid="win-batch-copy-md"
                        onClick={() => props.onBatchExportOpen?.('copy_md')}
                        class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
                      >
                        <Copy class="w-4 h-4 text-[var(--md-sys-color-success)] flex-shrink-0" />
                        <span class="font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                          Copy All Open (.md)
                        </span>
                      </button>
                    </div>
                  </Show>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={props.onOpenHistory}
              class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors yt-history-btn cursor-pointer"
              title="Browse previous summaries (History)"
              aria-label="Browse previous summaries"
            >
              <Clock class="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={props.onCopyVideoUrl}
              class={`p-1.5 rounded-full transition-colors flex items-center gap-1 text-xs yt-win-copy-btn cursor-pointer ${
                props.copiedVideoUrl
                  ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border border-[var(--md-sys-color-success)]/40'
                  : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
              title={props.copiedVideoUrl ? 'Copied video link!' : 'Copy original video URL'}
              aria-label="Copy video URL"
            >
              {props.copiedVideoUrl ? <Check class="w-4 h-4" /> : <Copy class="w-4 h-4" />}
            </button>
            {props.safeVideoWatchUrl && (
              <a
                href={props.safeVideoWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors yt-win-open-btn"
                title="Open video in new tab"
                aria-label="Open video in new tab"
              >
                <ExternalLink class="w-4 h-4" />
              </a>
            )}
          </>
        ) : (
          <div class="relative">
            <button
              type="button"
              onClick={props.onToggleHeaderOverflow}
              class={`p-1.5 rounded-full transition-colors yt-win-overflow-btn cursor-pointer ${
                props.headerOverflowOpen
                  ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                  : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
              title="More actions"
              aria-label="More window actions"
            >
              <MoreHorizontal class="w-4 h-4" />
            </button>

            {props.headerOverflowOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                class="absolute right-0 top-9 w-56 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-1.5 z-50 text-xs text-[var(--md-sys-color-on-surface)] yt-win-overflow-menu space-y-1 max-h-[75vh] overflow-y-auto"
              >
                <button
                  type="button"
                  onClick={() => {
                    props.onCloseHeaderOverflow();
                    props.onExportTxt();
                  }}
                  class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
                >
                  <FileText class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                  <span>Export as Text (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    props.onCloseHeaderOverflow();
                    props.onExportJson();
                  }}
                  class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
                >
                  <FileCode class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)]" />
                  <span>Export as JSON (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    props.onCloseHeaderOverflow();
                    props.onExportMarkdown();
                  }}
                  class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer yt-overflow-export-md-btn"
                >
                  <Download class="w-3.5 h-3.5 text-[var(--md-sys-color-warning)]" />
                  <span>Export Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    props.onCloseHeaderOverflow();
                    props.onCopyMarkdown();
                  }}
                  class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer yt-overflow-copy-md-btn"
                >
                  <Copy class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                  <span>Copy Markdown Bundle</span>
                </button>
                <Show when={hasBatchOpen()}>
                  <button
                    type="button"
                    onClick={() => {
                      props.onCloseHeaderOverflow();
                      props.onBatchExportOpen?.('md');
                    }}
                    class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
                  >
                    <Download class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                    <span>Export All Open ({props.openWindowsCount}) (.md)</span>
                  </button>
                </Show>
                <button
                  type="button"
                  onClick={() => {
                    props.onCloseHeaderOverflow();
                    props.onOpenHistory();
                  }}
                  class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
                >
                  <Clock class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
                  <span>History</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    props.onCloseHeaderOverflow();
                    props.onOpenSettings();
                  }}
                  class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
                >
                  <SlidersHorizontal class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
                  <span>Settings &amp; Formatting</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    props.onCloseHeaderOverflow();
                    props.onCopyVideoUrl();
                  }}
                  class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
                >
                  <Copy class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
                  <span>Copy video URL</span>
                </button>
                {props.safeVideoWatchUrl && (
                  <a
                    href={props.safeVideoWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={props.onCloseHeaderOverflow}
                    class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2"
                  >
                    <ExternalLink class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
                    <span>Open video in new tab</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Snap & Tiling Layout Button */}
        <Show when={props.onSnapWindow || props.onTileWindows}>
          <div
            ref={(el) => {
              layoutContainerEl = el;
            }}
            class="relative"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              data-testid="win-layout-btn"
              onClick={toggleLayoutPopover}
              aria-expanded={isLayoutOpen()}
              aria-label="Window snap and tiling layouts"
              title="Snap or tile summary windows"
              class={`p-1.5 rounded-full transition-colors flex items-center gap-1 text-xs yt-win-layout-btn cursor-pointer ${
                isLayoutOpen()
                  ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                  : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              <LayoutGrid class="w-4 h-4" />
            </button>

            <Show when={isLayoutOpen()}>
              <div
                data-testid="win-layout-popover"
                onClick={(e) => e.stopPropagation()}
                class="absolute right-0 top-9 w-56 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-2 z-50 text-xs text-[var(--md-sys-color-on-surface)] yt-win-layout-popover space-y-1.5"
              >
                <Show when={props.onSnapWindow}>
                  <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 pt-0.5">
                    Snap Window
                  </div>
                  <div class="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      data-snap-preset="left"
                      onClick={() => handleSnap('left')}
                      class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <PanelLeft class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
                      <span>Snap Left</span>
                    </button>
                    <button
                      type="button"
                      data-snap-preset="right"
                      onClick={() => handleSnap('right')}
                      class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <PanelRight class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
                      <span>Snap Right</span>
                    </button>
                    <button
                      type="button"
                      data-snap-preset="top"
                      onClick={() => handleSnap('top')}
                      class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Columns2 class="w-3.5 h-3.5 rotate-90 text-[var(--md-sys-color-tertiary)] shrink-0" />
                      <span>Snap Top</span>
                    </button>
                    <button
                      type="button"
                      data-snap-preset="bottom"
                      onClick={() => handleSnap('bottom')}
                      class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Columns2 class="w-3.5 h-3.5 rotate-90 text-[var(--md-sys-color-tertiary)] shrink-0" />
                      <span>Snap Bottom</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    data-snap-preset="full"
                    onClick={() => handleSnap('full')}
                    class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Maximize2 class="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
                    <span>Maximize Fit</span>
                  </button>
                </Show>

                <Show when={canTileMulti()}>
                  <div class="pt-1.5 border-t border-[var(--md-sys-color-outline-variant)] space-y-1">
                    <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 tabular-nums">
                      Tile {props.openWindowsCount} Windows
                    </div>
                    <button
                      type="button"
                      data-tile-layout="split_2"
                      onClick={() => handleTile('split_2')}
                      class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Columns2 class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
                      <span>Split Side-by-Side</span>
                    </button>
                    <button
                      type="button"
                      data-tile-layout="grid_2x2"
                      onClick={() => handleTile('grid_2x2')}
                      class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Grid2x2 class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)] shrink-0" />
                      <span>2×2 Grid</span>
                    </button>
                    <button
                      type="button"
                      data-tile-layout="focus_stack"
                      onClick={() => handleTile('focus_stack')}
                      class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <PanelLeft class="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
                      <span>Focus + Stack</span>
                    </button>
                    <button
                      type="button"
                      data-tile-layout="cascade"
                      onClick={() => handleTile('cascade')}
                      class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Layers class="w-3.5 h-3.5 text-[var(--md-sys-color-warning)] shrink-0" />
                      <span>Cascade Deck</span>
                    </button>
                  </div>
                </Show>
              </div>
            </Show>
          </div>
        </Show>

        <button
          type="button"
          onClick={props.onMinimize}
          class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer"
          title="Minimize to dock"
          aria-label="Minimize window"
        >
          <Minus class="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={props.onClose}
          class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer"
          title="Close"
          aria-label="Close window"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
