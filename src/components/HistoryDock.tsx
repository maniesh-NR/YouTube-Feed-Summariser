import {
  For,
  Show,
  Suspense,
  createEffect,
  createMemo,
  createSignal,
  lazy,
  onCleanup,
  type Component
} from 'solid-js';
import {
  Clock,
  Columns2,
  ExternalLink,
  Grid2x2,
  Layers,
  LayoutGrid,
  Maximize2,
  PanelLeft,
  Pause,
  Play,
  Square,
  X
} from 'lucide-solid';
import {
  shouldShowHistoryTab,
  computeTieredOverlayZIndex,
  type HistoryPageScope,
  type HistoryTabVisibility,
  type ResizeDirection,
  type WindowBounds,
  type WindowTilingLayout
} from '../utils/userscript-helpers';
import type { ChatTurn, HistoryItem, MockVideo } from './SimulatorTypes';

const LazyHistoryDialogModal = lazy(() =>
  import('./HistoryDialogModal').then((mod) => ({ default: mod.HistoryDialogModal }))
);

interface HistoryDockProps {
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  historyBounds: WindowBounds;
  historyZIndex: number;
  onFocusHistory: () => void;
  onStartHistoryDrag: (e: MouseEvent) => void;
  onStartHistoryResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
  onHistoryResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
  onHistoryGripKeyDown: (e: KeyboardEvent) => void;
  onOpenSettings: () => void;
  historySearch: string;
  setHistorySearch: (search: string) => void;
  closedSummaries: HistoryItem[];
  pinnedHistoryIds?: string[];
  onTogglePinHistory?: (id: string) => void;
  onReopenSummary: (item: HistoryItem) => void;
  onDeleteFromHistory: (id: string) => void;
  onBulkDeleteFromHistory?: (
    ids: string[],
    triggerEl?: HTMLElement | null,
    onDeleted?: (deletedIds: string[]) => void
  ) => void;
  onClearAllHistory: (triggerEl?: HTMLElement | null) => void;
  historyTabVisibility: HistoryTabVisibility;
  showHistoryBottomTab: boolean;
  historyPageScope: HistoryPageScope;
  currentSimPage: string;
  isFullscreen?: boolean;
  openWindows: Record<
    string,
    { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
  >;
  focusedVideoId: string | null;
  videos: MockVideo[];
  conversationTurns?: Record<string, ChatTurn[]>;
  factCheckResults?: Record<string, unknown>;
  ttsState: Record<string, { status: 'idle' | 'playing' | 'paused'; rate: number }>;
  podcastPlaybackStatus: Record<string, 'idle' | 'playing' | 'paused'>;
  onToggleTtsPlayback: (id: string) => void;
  onStopTtsPlayback: (id: string) => void;
  onTogglePodcastPlayback: (id: string) => void;
  onStopPodcastPlayback: (id: string) => void;
  onMaximizeWindow: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onTileWindows?: (layout: WindowTilingLayout) => void;
  onBatchExportHistory?: (
    format: 'md' | 'json' | 'copy_md',
    items: HistoryItem[],
    filterQuery: string,
    mode?: 'selected' | 'all_filtered'
  ) => void;
}

export const HistoryDock: Component<HistoryDockProps> = (props) => {
  const isFullscreen = () => props.isFullscreen ?? false;
  const [historyEverOpened, setHistoryEverOpened] = createSignal(false);
  createEffect(() => {
    if (props.historyOpen) setHistoryEverOpened(true);
  });

  let dockTileWrapEl: HTMLDivElement | undefined;
  const [dockTileOpen, setDockTileOpen] = createSignal(false);

  createEffect(() => {
    if (!dockTileOpen()) return;
    const onDocDown = (e: MouseEvent) => {
      if (dockTileWrapEl && !dockTileWrapEl.contains(e.target as Node)) {
        setDockTileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDockTileOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  const dockEntries = createMemo(() => Object.entries(props.openWindows));

  return (
    <>
      <Show when={historyEverOpened() || props.historyOpen}>
        <Suspense fallback={null}>
          <LazyHistoryDialogModal
            historyOpen={props.historyOpen}
            setHistoryOpen={props.setHistoryOpen}
            historyBounds={props.historyBounds}
            historyZIndex={props.historyZIndex}
            onFocusHistory={props.onFocusHistory}
            onStartHistoryDrag={props.onStartHistoryDrag}
            onStartHistoryResize={props.onStartHistoryResize}
            onHistoryResizeKeyDown={props.onHistoryResizeKeyDown}
            onHistoryGripKeyDown={props.onHistoryGripKeyDown}
            onOpenSettings={props.onOpenSettings}
            historySearch={props.historySearch}
            setHistorySearch={props.setHistorySearch}
            closedSummaries={props.closedSummaries}
            pinnedHistoryIds={props.pinnedHistoryIds}
            onTogglePinHistory={props.onTogglePinHistory}
            onReopenSummary={props.onReopenSummary}
            onDeleteFromHistory={props.onDeleteFromHistory}
            onBulkDeleteFromHistory={props.onBulkDeleteFromHistory}
            onClearAllHistory={props.onClearAllHistory}
            videos={props.videos}
            conversationTurns={props.conversationTurns}
            factCheckResults={props.factCheckResults}
            onBatchExportHistory={props.onBatchExportHistory}
          />
        </Suspense>
      </Show>

      {/* Bottom Right Dock (hidden automatically in video/page fullscreen) */}
      <Show when={!isFullscreen()}>
        <div
          data-testid="sim-bottom-dock"
          style={{ 'z-index': computeTieredOverlayZIndex('dock', 0, 'simulator') }}
          class="fixed bottom-3 left-3 right-3 pb-[env(safe-area-inset-bottom)] sm:bottom-0 sm:left-auto sm:right-6 sm:pb-0 flex items-end justify-end gap-2 max-w-[calc(100vw-24px)] sm:max-w-[calc(100vw-48px)] pointer-events-none yt-dock"
        >
          <Show when={dockEntries().length >= 2 && props.onTileWindows}>
            <div
              ref={(el) => {
                dockTileWrapEl = el;
              }}
              class="relative shrink-0 pointer-events-auto yt-dock-tile-wrap"
            >
              <button
                type="button"
                data-testid="dock-tile-btn"
                aria-expanded={dockTileOpen()}
                onClick={(e) => {
                  e.stopPropagation();
                  setDockTileOpen((prev) => !prev);
                }}
                class="h-9 sm:h-10 px-3 rounded-full sm:rounded-t-2xl sm:rounded-b-none bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] sm:border-b-0 shadow-lg flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 yt-dock-tile-btn"
                title="Arrange open summary windows in a layout"
              >
                <LayoutGrid class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                <span>Tile</span>
              </button>

              <Show when={dockTileOpen()}>
                <div
                  data-testid="dock-tile-menu"
                  onClick={(e) => e.stopPropagation()}
                  class="absolute bottom-full mb-2 left-0 sm:left-auto sm:right-0 w-48 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-2xl p-1.5 z-50 text-xs text-[var(--md-sys-color-on-surface)] space-y-1 yt-dock-tile-menu"
                >
                  <button
                    type="button"
                    data-tile-layout="split_2"
                    onClick={() => {
                      setDockTileOpen(false);
                      props.onTileWindows?.('split_2');
                    }}
                    class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Columns2 class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
                    <span>Split Side-by-Side</span>
                  </button>
                  <button
                    type="button"
                    data-tile-layout="grid_2x2"
                    onClick={() => {
                      setDockTileOpen(false);
                      props.onTileWindows?.('grid_2x2');
                    }}
                    class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Grid2x2 class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)] shrink-0" />
                    <span>2×2 Grid</span>
                  </button>
                  <button
                    type="button"
                    data-tile-layout="focus_stack"
                    onClick={() => {
                      setDockTileOpen(false);
                      props.onTileWindows?.('focus_stack');
                    }}
                    class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <PanelLeft class="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
                    <span>Focus + Stack</span>
                  </button>
                  <button
                    type="button"
                    data-tile-layout="cascade"
                    onClick={() => {
                      setDockTileOpen(false);
                      props.onTileWindows?.('cascade');
                    }}
                    class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Layers class="w-3.5 h-3.5 text-[var(--md-sys-color-warning)] shrink-0" />
                    <span>Cascade Deck</span>
                  </button>
                </div>
              </Show>
            </div>
          </Show>

          <div class="flex items-end gap-2 min-w-0 overflow-x-auto pointer-events-none">
            <Show
              when={shouldShowHistoryTab({
                visibility: props.historyTabVisibility,
                cachedCount: props.closedSummaries.length,
                activeTabCount: dockEntries().length,
                showHistoryBottomTab: props.showHistoryBottomTab,
                pageScope: props.historyPageScope,
                currentPage: props.currentSimPage,
                isFullscreen: isFullscreen()
              })}
            >
              <div
                onClick={() => {
                  props.onFocusHistory();
                  props.setHistoryOpen(true);
                }}
                data-testid="sim-history-dock-tab"
                style={{
                  'background-color':
                    'color-mix(in srgb, var(--md-sys-color-primary-container) 80%, transparent)'
                }}
                class="h-9 sm:h-10 shrink-0 pointer-events-auto backdrop-blur-md hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] rounded-full sm:rounded-t-2xl sm:rounded-b-none px-3 sm:px-3.5 flex items-center justify-between gap-1.5 sm:gap-2 shadow-lg border border-[var(--md-sys-color-primary)]/45 sm:border-b-0 cursor-pointer transition-all yt-dock-tab yt-dock-history-tab"
                title="Browse previous summaries that were closed"
              >
                <div class="flex items-center gap-1.5 sm:gap-2">
                  <Clock class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                  <span class="text-xs font-semibold tabular-nums whitespace-nowrap">
                    History ({props.closedSummaries.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onFocusHistory();
                    props.setHistoryOpen(true);
                  }}
                  class="p-1 hover:bg-[var(--md-sys-color-primary)]/15 rounded-full yt-dock-btn yt-dock-open-history-btn cursor-pointer"
                  title="Browse previous summaries"
                  aria-label="Open summary history"
                >
                  <ExternalLink class="w-3.5 h-3.5" />
                </button>
              </div>
            </Show>

            <For each={dockEntries()}>
              {([videoId, winState]) => {
                const video = () => props.videos.find((v) => v.id === videoId);
                return (
                  <Show when={video()}>
                    {(vid) => {
                      const isOpenAndFocused = () =>
                        !winState.minimized && props.focusedVideoId === videoId;
                      const podSt = () => props.podcastPlaybackStatus[videoId] || 'idle';
                      const ttsSt = () => props.ttsState[videoId]?.status || 'idle';
                      const isPodActive = () => podSt() === 'playing' || podSt() === 'paused';
                      const isTtsActive = () => ttsSt() === 'playing' || ttsSt() === 'paused';
                      const isAudioActive = () => isPodActive() || isTtsActive();
                      const isPlayingNow = () => podSt() === 'playing' || ttsSt() === 'playing';
                      const audioLabel = () =>
                        isPodActive()
                          ? podSt() === 'playing'
                            ? 'Podcast Playing'
                            : 'Podcast Paused'
                          : ttsSt() === 'playing'
                          ? 'TTS Playing'
                          : 'TTS Paused';

                      return (
                        <div
                          data-dock-video-id={videoId}
                          data-dock-audio-state={
                            isAudioActive() ? (isPlayingNow() ? 'playing' : 'paused') : 'idle'
                          }
                          onClick={() => props.onMaximizeWindow(videoId)}
                          class={`${
                            isAudioActive()
                              ? 'min-w-[205px] flex-1 max-w-[340px] sm:flex-none sm:w-80'
                              : 'min-w-[145px] flex-1 max-w-[300px] sm:flex-none sm:w-72'
                          } h-9 sm:h-10 pointer-events-auto rounded-full sm:rounded-t-2xl sm:rounded-b-none px-3 flex items-center justify-between gap-1.5 sm:gap-2 shadow-lg border sm:border-b-0 cursor-pointer transition-colors yt-dock-tab ${
                            isAudioActive()
                              ? isPlayingNow()
                                ? 'audio-playing'
                                : 'audio-paused'
                              : ''
                          } ${
                            isAudioActive() && isPlayingNow()
                              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]'
                              : isOpenAndFocused()
                              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/60'
                              : 'bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
                          }`}
                        >
                          <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <span
                              class={`w-2 h-2 rounded-full flex-shrink-0 ${
                                isPlayingNow()
                                  ? 'bg-[var(--md-sys-color-primary)] animate-pulse'
                                  : winState.minimized
                                  ? 'bg-[var(--md-sys-color-success)]'
                                  : 'bg-[var(--md-sys-color-primary)]'
                              }`}
                            />
                            <span class="text-xs font-medium truncate">{vid().title}</span>
                          </div>

                          <div
                            class="flex items-center gap-0.5 sm:gap-1 flex-shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Show when={isAudioActive()}>
                              <div class="inline-flex items-center gap-0.5 sm:gap-1 yt-dock-audio-controls">
                                <span
                                  data-testid={`dock-audio-badge-${videoId}`}
                                  class={`text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap ${
                                    isPlayingNow()
                                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                                      : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                                  }`}
                                >
                                  {audioLabel()}
                                </span>
                                <button
                                  type="button"
                                  data-action="dock-audio-toggle"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (isPodActive()) props.onTogglePodcastPlayback(videoId);
                                    else props.onToggleTtsPlayback(videoId);
                                  }}
                                  class="p-0.5 sm:p-1 hover:bg-[var(--md-sys-color-surface-container)] rounded-full cursor-pointer"
                                  title={
                                    isPlayingNow()
                                      ? 'Pause background playback'
                                      : 'Resume background playback'
                                  }
                                  aria-label={
                                    isPlayingNow()
                                      ? `Pause ${vid().title} audio`
                                      : `Resume ${vid().title} audio`
                                  }
                                >
                                  <Show when={isPlayingNow()} fallback={<Play class="w-3 h-3" />}>
                                    <Pause class="w-3 h-3" />
                                  </Show>
                                </button>
                                <button
                                  type="button"
                                  data-action="dock-audio-stop"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (isPodActive()) props.onStopPodcastPlayback(videoId);
                                    else props.onStopTtsPlayback(videoId);
                                  }}
                                  class="p-0.5 sm:p-1 hover:bg-[var(--md-sys-color-surface-container)] rounded-full cursor-pointer"
                                  title="Stop background playback"
                                  aria-label={`Stop ${vid().title} audio`}
                                >
                                  <Square class="w-3 h-3" />
                                </button>
                              </div>
                            </Show>
                            <button
                              type="button"
                              onClick={() => props.onMaximizeWindow(videoId)}
                              class="p-1 hover:bg-[var(--md-sys-color-surface-container)] rounded-full cursor-pointer text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                              title={winState.minimized ? 'Restore window' : 'Focus window'}
                              aria-label={winState.minimized ? 'Restore window' : 'Focus window'}
                            >
                              <Maximize2 class="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => props.onCloseWindow(videoId)}
                              class="p-1 hover:bg-[var(--md-sys-color-surface-container)] rounded-full cursor-pointer text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                              title="Close"
                              aria-label="Close docked window"
                            >
                              <X class="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }}
                  </Show>
                );
              }}
            </For>
          </div>
        </div>
      </Show>
    </>
  );
};
