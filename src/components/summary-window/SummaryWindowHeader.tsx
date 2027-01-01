import { Show, createEffect, createSignal, onCleanup, type Component } from 'solid-js';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  GripVertical,
  Minus,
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
import {
  SummaryHeaderExportMenu,
  SummaryHeaderLayoutPopover,
  SummaryHeaderOverflowMenu
} from './SummaryHeaderMenus';
import { SummaryHeaderShortcutsPopover } from './SummaryHeaderShortcutsPopover';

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
            <SummaryHeaderExportMenu
              exportMenuOpen={props.exportMenuOpen}
              openWindowsCount={props.openWindowsCount}
              hasBatchOpen={hasBatchOpen()}
              onToggleExportMenu={props.onToggleExportMenu}
              onExportTxt={props.onExportTxt}
              onExportPdf={props.onExportPdf}
              onExportJson={props.onExportJson}
              onExportMarkdown={props.onExportMarkdown}
              onCopyMarkdown={props.onCopyMarkdown}
              onBatchExportOpen={props.onBatchExportOpen}
            />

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
          <SummaryHeaderOverflowMenu
            headerOverflowOpen={props.headerOverflowOpen}
            openWindowsCount={props.openWindowsCount}
            hasBatchOpen={hasBatchOpen()}
            safeVideoWatchUrl={props.safeVideoWatchUrl}
            onToggleHeaderOverflow={props.onToggleHeaderOverflow}
            onCloseHeaderOverflow={props.onCloseHeaderOverflow}
            onExportTxt={props.onExportTxt}
            onExportJson={props.onExportJson}
            onExportMarkdown={props.onExportMarkdown}
            onCopyMarkdown={props.onCopyMarkdown}
            onBatchExportOpen={props.onBatchExportOpen}
            onOpenHistory={props.onOpenHistory}
            onOpenSettings={props.onOpenSettings}
            onCopyVideoUrl={props.onCopyVideoUrl}
          />
        )}

        <Show when={props.onSnapWindow || props.onTileWindows}>
          <SummaryHeaderLayoutPopover
            setContainerRef={(el) => {
              layoutContainerEl = el;
            }}
            isLayoutOpen={isLayoutOpen()}
            hasSnapWindow={Boolean(props.onSnapWindow)}
            canTileMulti={canTileMulti()}
            openWindowsCount={props.openWindowsCount}
            onToggleLayoutPopover={toggleLayoutPopover}
            onSnap={handleSnap}
            onTile={handleTile}
          />
        </Show>

        <SummaryHeaderShortcutsPopover />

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
