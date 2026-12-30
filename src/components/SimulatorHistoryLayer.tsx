import type { Accessor, Component, Setter } from 'solid-js';
import {
  clampWindowBounds,
  type HistoryPageScope,
  type HistoryTabVisibility,
  type PodcastEpisode,
  type ResizeDirection,
  type WindowBounds,
  type WindowTilingLayout
} from '../utils/userscript-helpers';
import type { ChatTurn, HistoryItem, MockVideo } from './SimulatorTypes';
import { HistoryDock } from './HistoryDock';

export interface SimulatorHistoryLayerProps {
  historyOpen: Accessor<boolean>;
  setHistoryOpen: Setter<boolean>;
  historyBounds: Accessor<WindowBounds>;
  setHistoryBounds: Setter<WindowBounds>;
  historyZIndex: Accessor<number>;
  bumpHistoryZIndex: () => void;
  bumpSettingsZIndex: () => void;
  setSettingsOpen: Setter<boolean>;
  viewportSize: Accessor<{ width: number; height: number }>;
  createOverlayHandlers: (
    key: 'history' | 'quickMenu' | 'settings',
    opts: {
      minWidth: number;
      minHeight: number;
      getBounds: () => WindowBounds;
      setBounds: (next: WindowBounds) => void;
      onFocus: () => void;
    }
  ) => {
    onStartDrag: (e: MouseEvent) => void;
    onStartResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
    onResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
    onGripKeyDown: (e: KeyboardEvent) => void;
  };
  historySearch: Accessor<string>;
  setHistorySearch: Setter<string>;
  closedSummaries: Accessor<HistoryItem[]>;
  pinnedHistoryIds?: Accessor<string[]>;
  togglePinHistoryId?: (id: string) => void;
  reopenSummary: (item: HistoryItem) => void;
  deleteFromHistory: (id: string) => void;
  bulkDeleteFromHistory?: (
    ids: string[],
    triggerEl?: HTMLElement | null,
    onDeleted?: (deletedIds: string[]) => void
  ) => void;
  clearAllHistory: () => void;
  historyTabVisibility: Accessor<HistoryTabVisibility>;
  showHistoryBottomTab: Accessor<boolean>;
  historyPageScope: Accessor<HistoryPageScope>;
  currentSimPage: Accessor<string>;
  isFullscreen: Accessor<boolean>;
  openWindows: Accessor<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  focusedVideoId: Accessor<string | null>;
  effectiveVideos: Accessor<MockVideo[]>;
  conversationTurns?: Accessor<Record<string, ChatTurn[]>>;
  factCheckResults?: Accessor<Record<string, unknown>>;
  ttsState: Accessor<Record<string, { status: 'idle' | 'playing' | 'paused'; rate: number }>>;
  podcastPlaybackStatus: Accessor<Record<string, 'idle' | 'playing' | 'paused'>>;
  podcastEpisodes: Accessor<Record<string, PodcastEpisode | null>>;
  podcastActiveTurnIdx: Accessor<Record<string, number>>;
  toggleTts: (videoId: string, text: string) => void;
  resolveSimulatorTtsText: (videoId: string, explicit?: string) => string;
  stopTts: (videoId: string) => void;
  pausePodcastPlayback: (videoId: string) => void;
  playPodcastTurns: (videoId: string, ep: PodcastEpisode, startIdx?: number) => void;
  stopPodcastPlayback: (videoId: string, showToast?: boolean) => void;
  maximizeWindow: (videoId: string) => void;
  closeWindow: (videoId: string) => void;
  tileOpenWindows: (layout: WindowTilingLayout) => void;
  handleBatchExportHistory: (
    fmt: 'md' | 'json' | 'copy_md',
    items: HistoryItem[],
    query: string,
    mode?: 'selected' | 'all_filtered'
  ) => Promise<void> | void;
}

export const SimulatorHistoryLayer: Component<SimulatorHistoryLayerProps> = (props) => {
  const overlayHandlers = () =>
    props.createOverlayHandlers('history', {
      minWidth: 340,
      minHeight: 300,
      getBounds: () => props.historyBounds(),
      setBounds: props.setHistoryBounds,
      onFocus: props.bumpHistoryZIndex
    });

  return (
    <HistoryDock
      historyOpen={props.historyOpen()}
      setHistoryOpen={props.setHistoryOpen}
      historyBounds={clampWindowBounds(props.historyBounds(), props.viewportSize())}
      historyZIndex={props.historyZIndex()}
      onFocusHistory={props.bumpHistoryZIndex}
      onStartHistoryDrag={overlayHandlers().onStartDrag}
      onStartHistoryResize={overlayHandlers().onStartResize}
      onHistoryResizeKeyDown={overlayHandlers().onResizeKeyDown}
      onHistoryGripKeyDown={overlayHandlers().onGripKeyDown}
      onOpenSettings={() => {
        props.bumpSettingsZIndex();
        props.setSettingsOpen(true);
      }}
      historySearch={props.historySearch()}
      setHistorySearch={props.setHistorySearch}
      closedSummaries={props.closedSummaries()}
      pinnedHistoryIds={props.pinnedHistoryIds?.()}
      onTogglePinHistory={props.togglePinHistoryId}
      onReopenSummary={props.reopenSummary}
      onDeleteFromHistory={props.deleteFromHistory}
      onBulkDeleteFromHistory={props.bulkDeleteFromHistory}
      onClearAllHistory={props.clearAllHistory}
      historyTabVisibility={props.historyTabVisibility()}
      showHistoryBottomTab={props.showHistoryBottomTab()}
      historyPageScope={props.historyPageScope()}
      currentSimPage={props.currentSimPage()}
      isFullscreen={props.isFullscreen()}
      openWindows={props.openWindows()}
      focusedVideoId={props.focusedVideoId()}
      videos={props.effectiveVideos()}
      conversationTurns={props.conversationTurns?.()}
      factCheckResults={props.factCheckResults?.()}
      ttsState={props.ttsState()}
      podcastPlaybackStatus={props.podcastPlaybackStatus()}
      onToggleTtsPlayback={(vid) => {
        props.toggleTts(vid, props.resolveSimulatorTtsText(vid));
      }}
      onStopTtsPlayback={(vid) => props.stopTts(vid)}
      onTogglePodcastPlayback={(vid) => {
        const ep = props.podcastEpisodes()[vid];
        if (!ep) return;
        const st = props.podcastPlaybackStatus()[vid] || 'idle';
        if (st === 'playing') props.pausePodcastPlayback(vid);
        else props.playPodcastTurns(vid, ep, props.podcastActiveTurnIdx()[vid] ?? 0);
      }}
      onStopPodcastPlayback={(vid) => props.stopPodcastPlayback(vid, true)}
      onMaximizeWindow={props.maximizeWindow}
      onCloseWindow={props.closeWindow}
      onTileWindows={props.tileOpenWindows}
      onBatchExportHistory={(fmt, items, query, mode) => {
        void props.handleBatchExportHistory(fmt, items, query, mode);
      }}
    />
  );
};
