import { For, Show, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import {
  Clock,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  Grid2x2,
  GripVertical,
  Layers,
  LayoutGrid,
  Maximize2,
  PanelLeft,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Square,
  X
} from 'lucide-solid';
import {
  shouldShowHistoryTab,
  safeWatchUrl,
  computeTieredOverlayZIndex,
  resolveOverlayAriaAttrs,
  HISTORY_FILTER_TAGS,
  SUMMARY_PERSONA_PRESETS,
  computeHistoryFacetCounts,
  filterHistoryItems,
  hasActiveHistoryFilters,
  type HistoryModeFilter,
  type HistoryPageScope,
  type HistoryTabVisibility,
  type HistoryTagId,
  type ResizeDirection,
  type WindowBounds,
  type WindowTilingLayout
} from '../utils/userscript-helpers';
import {
  getLocalThumbnailDataUri,
  type ChatTurn,
  type HistoryItem,
  type MockVideo
} from './SimulatorTypes';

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
  onReopenSummary: (item: HistoryItem) => void;
  onDeleteFromHistory: (id: string) => void;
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
    filterQuery: string
  ) => void;
}

const HISTORY_RESIZE_HANDLES: Array<{
  dir: ResizeDirection;
  orientation: 'horizontal' | 'vertical';
  label: string;
  cls: string;
}> = [
  {
    dir: 'n',
    orientation: 'horizontal',
    label: 'Resize history top',
    cls: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize z-30 yt-resize-n'
  },
  {
    dir: 's',
    orientation: 'horizontal',
    label: 'Resize history bottom',
    cls: 'left-3 right-3 bottom-0 h-1.5 cursor-ns-resize z-30 yt-resize-s'
  },
  {
    dir: 'e',
    orientation: 'vertical',
    label: 'Resize history right',
    cls: 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 yt-resize-e'
  },
  {
    dir: 'w',
    orientation: 'vertical',
    label: 'Resize history left',
    cls: 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 yt-resize-w'
  },
  {
    dir: 'nw',
    orientation: 'horizontal',
    label: 'Resize history top-left corner',
    cls: 'left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-nw'
  },
  {
    dir: 'ne',
    orientation: 'horizontal',
    label: 'Resize history top-right corner',
    cls: 'right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-ne'
  },
  {
    dir: 'sw',
    orientation: 'horizontal',
    label: 'Resize history bottom-left corner',
    cls: 'left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-sw'
  },
  {
    dir: 'se',
    orientation: 'horizontal',
    label: 'Resize history bottom-right corner',
    cls: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-se'
  }
];

export const HistoryDock: Component<HistoryDockProps> = (props) => {
  const isFullscreen = () => props.isFullscreen ?? false;
  const q = createMemo(() => props.historySearch.toLowerCase().trim());

  const [modeFilter, setModeFilter] = createSignal<HistoryModeFilter>('all');
  const [personaFilter, setPersonaFilter] = createSignal<string>('all');
  const [selectedTags, setSelectedTags] = createSignal<HistoryTagId[]>([]);

  const enrichedSummaries = createMemo(() => {
    const vids = props.videos || [];
    const turnsMap = props.conversationTurns || {};
    const fcMap = props.factCheckResults || {};
    return props.closedSummaries.map((item) => {
      const matchedVid = vids.find((v) => v.id === item.id);
      const itemTurns = Array.isArray(item.turns) && item.turns.length > 0 ? item.turns : turnsMap[item.id];
      const hasFc = Boolean(item.hasFactCheck || fcMap[item.id] || matchedVid?.factCheck);
      const hasVis = Boolean(
        item.hasVisuals ||
          (matchedVid && !matchedVid.noBestStandoutFrame) ||
          /\[\[(?:FRAME|IMG|GEN|IMAGE)\s+/i.test(item.summary || '')
      );
      return {
        ...item,
        ...(itemTurns && itemTurns.length > 0 ? { turns: itemTurns } : {}),
        ...(hasFc ? { hasFactCheck: true } : {}),
        ...(hasVis ? { hasVisuals: true } : {})
      };
    });
  });

  const facetCounts = createMemo(() => computeHistoryFacetCounts(enrichedSummaries()));
  const filteredEntries = createMemo(() =>
    filterHistoryItems(enrichedSummaries(), {
      query: props.historySearch,
      mode: modeFilter(),
      persona: personaFilter(),
      tags: selectedTags()
    })
  );
  const filtered = createMemo(() => filteredEntries().map((entry) => entry.item as HistoryItem));
  const anyFilterActive = createMemo(() =>
    hasActiveHistoryFilters({
      query: props.historySearch,
      mode: modeFilter(),
      persona: personaFilter(),
      tags: selectedTags()
    })
  );

  const toggleTag = (tagId: HistoryTagId) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const resetAllFilters = () => {
    props.setHistorySearch('');
    setModeFilter('all');
    setPersonaFilter('all');
    setSelectedTags([]);
  };

  let searchInputEl: HTMLInputElement | undefined;
  let dockTileWrapEl: HTMLDivElement | undefined;
  let batchStatusTimer: ReturnType<typeof setTimeout> | null = null;
  let wasOpen = false;
  let openerEl: HTMLElement | null = null;

  const [dockTileOpen, setDockTileOpen] = createSignal(false);
  const [batchStatus, setBatchStatus] = createSignal<string | null>(null);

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

  onCleanup(() => {
    if (batchStatusTimer) clearTimeout(batchStatusTimer);
  });

  const triggerHistoryBatch = (format: 'md' | 'json' | 'copy_md') => {
    const items = filtered();
    if (!items.length || !props.onBatchExportHistory) return;
    props.onBatchExportHistory(format, items, q());
    const label =
      format === 'md'
        ? `Exported ${items.length} as .md`
        : format === 'json'
        ? `Exported ${items.length} as .json`
        : `Copied ${items.length} (.md)`;
    setBatchStatus(label);
    if (batchStatusTimer) clearTimeout(batchStatusTimer);
    batchStatusTimer = setTimeout(() => setBatchStatus(null), 2600);
  };

  createEffect(() => {
    const open = props.historyOpen;
    if (open && !wasOpen) {
      wasOpen = true;
      openerEl =
        typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const raf = requestAnimationFrame(() => {
        try {
          searchInputEl?.focus();
        } catch {}
      });
      onCleanup(() => cancelAnimationFrame(raf));
    } else if (!open && wasOpen) {
      wasOpen = false;
      const opener = openerEl;
      openerEl = null;
      requestAnimationFrame(() => {
        if (
          document.querySelector(
            '.yt-settings-dialog-scrim, [data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim'
          )
        ) {
          return;
        }
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && activeEl !== document.body && activeEl.closest('.yt-floating-window')) {
          return;
        }
        if (opener && opener.isConnected && typeof opener.focus === 'function') {
          try {
            opener.focus();
            return;
          } catch {}
        }
        const fallback = document.querySelector(
          '.yt-window-focused, .yt-floating-window, .yt-dock-history-tab, [data-ytais-launcher="true"]'
        ) as HTMLElement | null;
        if (fallback && fallback.isConnected && typeof fallback.focus === 'function') {
          try {
            fallback.focus();
          } catch {}
        }
      });
    }
  });

  const tieredHistoryZ = () =>
    computeTieredOverlayZIndex('history', Math.max(0, props.historyZIndex - 80), 'simulator');
  const historyAria = resolveOverlayAriaAttrs('history', 'simulator');
  const dockEntries = createMemo(() => Object.entries(props.openWindows));

  return (
    <>
      <Show when={props.historyOpen}>
        <div
          tabindex={-1}
          style={{
            left: `${props.historyBounds.left}px`,
            top: `${props.historyBounds.top}px`,
            width: `${props.historyBounds.width}px`,
            height: `${props.historyBounds.height}px`,
            'z-index': tieredHistoryZ(),
            'font-family': 'var(--yt-ui-font, var(--font-sans))',
            'font-size': 'var(--yt-ui-font-size, 14px)'
          }}
          onMouseDown={() => props.onFocusHistory()}
          role={historyAria.role}
          aria-modal={historyAria.ariaModal}
          aria-label="Previous Summaries"
          class="fixed bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-primary)]/40 rounded-[24px] shadow-2xl flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)] yt-history-dialog-box yt-floating-window"
        >
          {/* 8-Direction Resize Handles */}
          <For each={HISTORY_RESIZE_HANDLES}>
            {(h) => (
              <div
                role="separator"
                tabindex={0}
                data-resize-dir={h.dir}
                aria-orientation={h.orientation}
                aria-label={h.label}
                onMouseDown={props.onStartHistoryResize(h.dir)}
                onKeyDown={props.onHistoryResizeKeyDown(h.dir)}
                class={`absolute focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary)]/25 transition-colors yt-resize-handle ${h.cls}`}
              />
            )}
          </For>

          {/* Draggable Header */}
          <div
            onMouseDown={(e) => props.onStartHistoryDrag(e)}
            class="px-5 py-3.5 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] cursor-move select-none yt-win-header"
            title="Drag header to move Previous Summaries window"
          >
            <div class="flex items-center gap-2 min-w-0">
              <button
                type="button"
                tabindex={0}
                onKeyDown={(e) => props.onHistoryGripKeyDown(e)}
                onClick={(e) => e.stopPropagation()}
                class="p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-grab active:cursor-grabbing yt-win-drag-grip"
                aria-label="Move previous summaries window with arrow keys"
              >
                <GripVertical class="w-4 h-4" />
              </button>
              <div class="min-w-0">
                <h2 class="font-semibold text-base text-[var(--md-sys-color-on-surface)] flex items-center gap-2 truncate">
                  <Clock class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
                  <span class="truncate">Previous Summaries</span>
                </h2>
                <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5 tabular-nums truncate">
                  {anyFilterActive()
                    ? `${filtered().length} of ${props.closedSummaries.length} saved summar${
                        props.closedSummaries.length === 1 ? 'y' : 'ies'
                      } match`
                    : `${props.closedSummaries.length} saved summar${
                        props.closedSummaries.length === 1 ? 'y' : 'ies'
                      } from your browsing sessions`}
                </p>
              </div>
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => props.onOpenSettings()}
                class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors yt-history-settings-btn cursor-pointer"
                title="Settings & Appearance"
                aria-label="Open Settings"
              >
                <SlidersHorizontal class="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => props.setHistoryOpen(false)}
                class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors yt-win-close-btn cursor-pointer"
                title="Close"
                aria-label="Close history dialog"
              >
                <X class="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div class="px-5 py-3 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] space-y-2.5">
            <div class="relative flex items-center">
              <Search class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] absolute left-3.5 pointer-events-none" />
              <input
                ref={(el) => {
                  searchInputEl = el;
                }}
                type="text"
                value={props.historySearch}
                onInput={(e) => props.setHistorySearch(e.currentTarget.value)}
                placeholder="Search titles, channels, summaries, or Q&A..."
                class="w-full bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-full pl-9 pr-8 py-2 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-history-search-input"
              />
              <Show when={props.historySearch}>
                <button
                  type="button"
                  onClick={() => props.setHistorySearch('')}
                  class="absolute right-3 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
                  title="Clear search"
                  aria-label="Clear history search"
                >
                  <X class="w-3.5 h-3.5" />
                </button>
              </Show>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] yt-history-filter-bar">
              <div class="flex items-center gap-1 flex-wrap" role="group" aria-label="Filter history by mode">
                {(
                  [
                    { id: 'all', label: 'All', count: facetCounts().modes.all },
                    { id: 'summary', label: 'Summary', count: facetCounts().modes.summary },
                    { id: 'transcript', label: 'Transcript', count: facetCounts().modes.transcript },
                    { id: 'podcast', label: 'Podcast', count: facetCounts().modes.podcast }
                  ] as const
                ).map((m) => (
                  <button
                    type="button"
                    data-history-mode={m.id}
                    aria-pressed={modeFilter() === m.id}
                    onClick={() => setModeFilter(m.id)}
                    class={`px-2 py-1 rounded-lg border font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums yt-history-mode-btn ${
                      modeFilter() === m.id
                        ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/60'
                        : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                    }`}
                  >
                    {m.label} ({m.count})
                  </button>
                ))}
              </div>

              <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter history by tags and persona">
                <For each={HISTORY_FILTER_TAGS}>
                  {(tagDef) => {
                    const active = () => selectedTags().includes(tagDef.id);
                    const count = () => facetCounts().tags[tagDef.id] || 0;
                    return (
                      <button
                        type="button"
                        data-history-tag={tagDef.id}
                        aria-pressed={active()}
                        onClick={() => toggleTag(tagDef.id)}
                        class={`px-2 py-1 rounded-lg border font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums yt-history-tag-btn ${
                          active()
                            ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/60'
                            : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        {tagDef.label}
                        <Show when={count() > 0}>
                          <span class="ml-1 opacity-80">({count()})</span>
                        </Show>
                      </button>
                    );
                  }}
                </For>

                <select
                  value={personaFilter()}
                  onChange={(e) => setPersonaFilter(e.currentTarget.value)}
                  aria-label="Filter history by persona"
                  class="bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-history-persona-select cursor-pointer"
                >
                  <option value="all">All Personas</option>
                  <For each={Object.values(SUMMARY_PERSONA_PRESETS)}>
                    {(preset) => (
                      <option value={preset.id}>
                        {preset.shortLabel}
                        {facetCounts().personas[preset.id]
                          ? ` (${facetCounts().personas[preset.id]})`
                          : ''}
                      </option>
                    )}
                  </For>
                </select>

                <Show when={anyFilterActive()}>
                  <button
                    type="button"
                    data-testid="history-reset-filters-btn"
                    onClick={resetAllFilters}
                    class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-highest)] font-medium cursor-pointer whitespace-nowrap yt-history-reset-filters-btn"
                    title="Reset search and tag filters"
                  >
                    Reset
                  </button>
                </Show>
              </div>
            </div>
          </div>

          {/* History List */}
          <div class="p-5 overflow-y-auto space-y-3 flex-1 yt-history-list">
            <Show
              when={filteredEntries().length > 0}
              fallback={
                <div class="text-center py-12 text-[var(--md-sys-color-on-surface-variant)] text-xs space-y-2 yt-history-empty">
                  <div>
                    {anyFilterActive()
                      ? q()
                        ? `No previous summaries match "${props.historySearch}".`
                        : 'No previous summaries match the active filters.'
                      : 'No previous summaries yet. Summaries you create will be saved here so you can access them after closing.'}
                  </div>
                  <Show when={anyFilterActive()}>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      class="px-3 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-highest)] font-medium cursor-pointer"
                    >
                      Clear active filters
                    </button>
                  </Show>
                </div>
              }
            >
              <For each={filteredEntries()}>
                {(entry) => {
                  const item = entry.item as HistoryItem;
                  const watchHref = safeWatchUrl(item.id);
                  const personaLabel = item.persona
                    ? SUMMARY_PERSONA_PRESETS[item.persona]?.shortLabel || item.persona
                    : '';
                  return (
                    <div class="bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 transition-colors yt-history-card">
                      <div
                        onClick={() => props.onReopenSummary(item)}
                        class="w-24 h-14 bg-[var(--md-sys-color-surface-container-highest)] rounded-xl overflow-hidden flex-shrink-0 cursor-pointer relative group yt-history-thumb-wrap"
                        title="Click to re-open summary"
                      >
                        <img
                          src={getLocalThumbnailDataUri(item.channel)}
                          referrerpolicy="no-referrer"
                          alt={item.title}
                          class="w-full h-full object-cover group-hover:scale-105 transition-transform yt-history-thumb"
                        />
                        <span class="absolute bottom-1 right-1 bg-black/80 text-[10px] px-1.5 rounded-full text-white font-mono tabular-nums">
                          {item.duration}
                        </span>
                      </div>

                      <div class="flex-1 min-w-0 yt-history-info">
                        <Show
                          when={watchHref}
                          fallback={
                            <span
                              class="font-medium text-xs text-[var(--md-sys-color-on-surface)] truncate block yt-history-item-title"
                              title={item.title}
                            >
                              {item.title}
                            </span>
                          }
                        >
                          {(href) => (
                            <a
                              href={href()}
                              target="_blank"
                              rel="noopener noreferrer"
                              class="font-medium text-xs text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)] truncate block transition-colors yt-history-item-title"
                              title={`${item.title} (Open video in new tab)`}
                            >
                              {item.title}
                            </a>
                          )}
                        </Show>
                        <div class="flex items-center gap-2 mt-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)] yt-history-item-meta flex-wrap">
                          <span class="text-[var(--md-sys-color-primary)] font-semibold uppercase text-[10px] yt-history-badge mode">
                            {item.mode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span class="text-[var(--md-sys-color-tertiary)] font-medium text-[10px] yt-history-badge model">
                            {item.model}
                          </span>
                          <Show when={personaLabel}>
                            <span aria-hidden="true">·</span>
                            <span class="text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] yt-history-badge persona">
                              {personaLabel}
                            </span>
                          </Show>
                          <span aria-hidden="true">·</span>
                          <span>{item.channel}</span>
                          <span aria-hidden="true">·</span>
                          <span class="text-[var(--md-sys-color-on-surface-variant)] yt-history-date tabular-nums">
                            {new Date(item.timestamp).toLocaleDateString()}
                          </span>
                          <For each={entry.tags}>
                            {(tagId) => {
                              const tagDef = HISTORY_FILTER_TAGS.find((t) => t.id === tagId);
                              return (
                                <span
                                  data-history-card-tag={tagId}
                                  class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[10px] font-medium text-[var(--md-sys-color-on-surface)] yt-history-trait-badge"
                                >
                                  {tagDef?.shortLabel || tagId}
                                </span>
                              );
                            }}
                          </For>
                        </div>
                        <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] line-clamp-1 mt-1 yt-history-snippet">
                          {item.summary.replace(/[#*`]/g, '').slice(0, 140)}...
                        </p>
                        <Show when={entry.qaSnippet}>
                          <p class="text-[11px] text-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/40 border border-[var(--md-sys-color-primary)]/25 rounded-md px-2 py-0.5 mt-1 line-clamp-1 yt-history-qa-match">
                            Matched in Q&amp;A: {entry.qaSnippet}
                          </p>
                        </Show>
                      </div>

                      <div class="flex items-center justify-end sm:justify-start gap-2 flex-shrink-0 flex-wrap yt-history-actions">
                        <button
                          type="button"
                          onClick={() => props.onReopenSummary(item)}
                          class="px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] font-semibold text-xs transition-opacity yt-history-reopen-btn cursor-pointer"
                          title="Re-open summary window"
                        >
                          Open Summary
                        </button>
                        <Show when={watchHref}>
                          {(href) => (
                            <a
                              href={href()}
                              target="_blank"
                              rel="noopener noreferrer"
                              class="px-2.5 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] transition-colors flex items-center gap-1 text-xs yt-history-video-btn"
                              title="Open original video in new tab"
                            >
                              <ExternalLink class="w-3.5 h-3.5" />
                              <span class="hidden sm:inline">Watch</span>
                            </a>
                          )}
                        </Show>
                        <button
                          type="button"
                          onClick={() => props.onDeleteFromHistory(item.id)}
                          class="p-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-error-container)] transition-colors yt-history-del-btn cursor-pointer"
                          title="Remove from history"
                          aria-label={`Remove ${item.title} from history`}
                        >
                          <X class="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                }}
              </For>
            </Show>
          </div>

          {/* Batch Export Bar */}
          <Show when={props.onBatchExportHistory}>
            <div class="px-5 py-2.5 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex items-center justify-between gap-2 flex-wrap text-xs yt-history-batch-bar">
              <div class="flex items-center gap-2 text-[var(--md-sys-color-on-surface-variant)]">
                <span class="font-medium tabular-nums">
                  {anyFilterActive() ? `${filtered().length} matched` : `${filtered().length} saved`}
                </span>
                <Show when={batchStatus()}>
                  {(msg) => (
                    <span
                      data-testid="history-batch-status"
                      class="text-[11px] font-medium text-[var(--md-sys-color-primary)]"
                    >
                      {msg()}
                    </span>
                  )}
                </Show>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  data-testid="history-batch-export-md"
                  disabled={filtered().length === 0}
                  onClick={() => triggerHistoryBatch('md')}
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
                  title="Download matching summaries as a single Obsidian Markdown bundle (.md)"
                >
                  <Download class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                  <span>{anyFilterActive() ? 'Export Filtered (.md)' : 'Export (.md)'}</span>
                </button>
                <button
                  type="button"
                  data-testid="history-batch-export-json"
                  disabled={filtered().length === 0}
                  onClick={() => triggerHistoryBatch('json')}
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
                  title="Download matching summaries as structured JSON (.json)"
                >
                  <FileCode class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)]" />
                  <span>Export (.json)</span>
                </button>
                <button
                  type="button"
                  data-testid="history-batch-copy-md"
                  disabled={filtered().length === 0}
                  onClick={() => triggerHistoryBatch('copy_md')}
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
                  title="Copy matching summaries Markdown bundle to clipboard"
                >
                  <Copy class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
                  <span>Copy (.md)</span>
                </button>
              </div>
            </div>
          </Show>

          {/* Footer */}
          <div class="px-6 py-3 border-t border-[var(--md-sys-color-outline-variant)] flex items-center justify-between bg-[var(--md-sys-color-surface-container)] text-xs yt-history-footer">
            <button
              type="button"
              onClick={(e) => props.onClearAllHistory(e.currentTarget)}
              disabled={props.closedSummaries.length === 0}
              class="text-[var(--md-sys-color-error)] hover:underline disabled:opacity-35 disabled:no-underline cursor-pointer font-medium yt-history-clear-all-btn"
            >
              Clear All History
            </button>
            <button
              type="button"
              onClick={() => props.setHistoryOpen(false)}
              class="px-4 py-1.5 bg-[var(--md-sys-color-secondary-container)] hover:opacity-90 rounded-full text-[var(--md-sys-color-on-secondary-container)] font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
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
