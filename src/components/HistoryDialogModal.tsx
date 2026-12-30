import { For, Show, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import {
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  GripVertical,
  Pin,
  Search,
  SlidersHorizontal,
  Trash2,
  X
} from 'lucide-solid';
import {
  computeTieredOverlayZIndex,
  resolveOverlayAriaAttrs,
  HISTORY_FILTER_TAGS,
  HISTORY_SORT_OPTIONS,
  SUMMARY_PERSONA_PRESETS,
  computeHistoryFacetCounts,
  filterHistoryItems,
  hasActiveHistoryFilters,
  normalizeHistorySortOrder,
  resolveHistoryBulkTargets,
  resolveHistoryKeyboardNavAction,
  safeWatchUrl,
  sortHistoryEntriesWithPins,
  stepHistorySelectionIndex,
  type HistoryModeFilter,
  type HistorySortOrder,
  type HistoryTagId,
  type ResizeDirection,
  type WindowBounds
} from '../utils/userscript-helpers';
import {
  getLocalThumbnailDataUri,
  type ChatTurn,
  type HistoryItem,
  type MockVideo
} from './SimulatorTypes';

export interface HistoryDialogModalProps {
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
  videos: MockVideo[];
  conversationTurns?: Record<string, ChatTurn[]>;
  factCheckResults?: Record<string, unknown>;
  onBatchExportHistory?: (
    format: 'md' | 'json' | 'copy_md',
    items: HistoryItem[],
    filterQuery: string,
    mode?: 'selected' | 'all_filtered'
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

const HISTORY_TAG_SHORT_LABEL_MAP = new Map<string, string>(
  HISTORY_FILTER_TAGS.map((t) => [t.id, t.shortLabel])
);

export const HistoryDialogModal: Component<HistoryDialogModalProps> = (props) => {
  const q = createMemo(() => props.historySearch.toLowerCase().trim());

  const [modeFilter, setModeFilter] = createSignal<HistoryModeFilter>('all');
  const [personaFilter, setPersonaFilter] = createSignal<string>('all');
  const [selectedTags, setSelectedTags] = createSignal<HistoryTagId[]>([]);
  const [sortBy, setSortBy] = createSignal<HistorySortOrder>('newest');
  const [selectedIds, setSelectedIds] = createSignal<string[]>([]);
  const [activeKeyboardIdx, setActiveKeyboardIdx] = createSignal<number>(0);
  const cardRefs = new Map<string, HTMLDivElement>();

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
  const filteredEntries = createMemo(() => {
    const filteredBase = filterHistoryItems(enrichedSummaries(), {
      query: props.historySearch,
      mode: modeFilter(),
      persona: personaFilter(),
      tags: selectedTags()
    });
    return sortHistoryEntriesWithPins(filteredBase, props.pinnedHistoryIds, {
      sortBy: sortBy(),
      hasQuery: q().length > 0
    });
  });
  const filtered = createMemo(() => filteredEntries().map((entry) => entry.item as HistoryItem));
  const anyFilterActive = createMemo(() =>
    hasActiveHistoryFilters({
      query: props.historySearch,
      mode: modeFilter(),
      persona: personaFilter(),
      tags: selectedTags(),
      sortBy: sortBy()
    })
  );

  const existingIdSet = createMemo(() => new Set(props.closedSummaries.map((i) => i.id)));
  const validSelectedIds = createMemo(() => selectedIds().filter((id) => existingIdSet().has(id)));
  const validSelectedIdSet = createMemo(() => new Set(validSelectedIds()));
  const bulkTargets = createMemo(() => resolveHistoryBulkTargets(filtered(), validSelectedIds()));
  const allVisibleSelected = createMemo(
    () => filtered().length > 0 && filtered().every((item) => validSelectedIdSet().has(item.id))
  );
  const filterSignature = createMemo(
    () => `${q()}|${modeFilter()}|${personaFilter()}|${selectedTags().join(',')}|${sortBy()}`
  );
  let lastFilterSig = '';
  createEffect(() => {
    const len = filtered().length;
    const sig = filterSignature();
    const isOpen = props.historyOpen;
    if (!isOpen) return;
    if (sig !== lastFilterSig) {
      lastFilterSig = sig;
      setActiveKeyboardIdx(len > 0 ? 0 : -1);
      return;
    }
    const cur = activeKeyboardIdx();
    if (len === 0) {
      if (cur !== -1) setActiveKeyboardIdx(-1);
    } else if (cur < 0) {
      setActiveKeyboardIdx(0);
    } else if (cur >= len) {
      setActiveKeyboardIdx(len - 1);
    }
  });
  const activeKeyboardItem = createMemo(() => {
    const list = filtered();
    const idx = activeKeyboardIdx();
    return idx >= 0 && idx < list.length ? list[idx] : null;
  });

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filtered().map((item) => item.id);
    if (visibleIds.length === 0) return;
    if (allVisibleSelected()) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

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
    setSortBy('newest');
  };

  let searchInputEl: HTMLInputElement | undefined;
  let batchStatusTimer: ReturnType<typeof setTimeout> | null = null;
  let wasOpen = false;
  let openerEl: HTMLElement | null = null;

  const [batchStatus, setBatchStatus] = createSignal<string | null>(null);

  onCleanup(() => {
    if (batchStatusTimer) clearTimeout(batchStatusTimer);
  });

  const triggerHistoryBatch = (format: 'md' | 'json' | 'copy_md') => {
    const { targets, mode } = bulkTargets();
    if (!targets.length || !props.onBatchExportHistory) return;
    props.onBatchExportHistory(format, targets, q(), mode);
    const label =
      format === 'md'
        ? `Exported ${targets.length} as .md`
        : format === 'json'
        ? `Exported ${targets.length} as .json`
        : `Copied ${targets.length} (.md)`;
    setBatchStatus(label);
    if (batchStatusTimer) clearTimeout(batchStatusTimer);
    batchStatusTimer = setTimeout(() => setBatchStatus(null), 2600);
  };

  createEffect(() => {
    const open = props.historyOpen;
    if (open && !wasOpen) {
      wasOpen = true;
      lastFilterSig = filterSignature();
      setActiveKeyboardIdx(filtered().length > 0 ? 0 : -1);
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

  const handleHistoryKeyDown = (e: KeyboardEvent) => {
    const targetEl = e.target as HTMLElement | null;
    const action = resolveHistoryKeyboardNavAction({
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      isComposing: e.isComposing,
      defaultPrevented: e.defaultPrevented,
      targetTagName: targetEl?.tagName || '',
      targetInputType: (targetEl as HTMLInputElement | null)?.type || '',
      isGripOrResizeTarget: Boolean(targetEl?.closest?.('.yt-win-drag-grip, .yt-resize-handle'))
    });
    const list = filtered();
    if (action.action === 'move') {
      e.preventDefault();
      e.stopPropagation();
      if (list.length === 0) return;
      const nextIdx = stepHistorySelectionIndex(activeKeyboardIdx(), list.length, action.delta);
      setActiveKeyboardIdx(nextIdx);
      const nextItem = list[nextIdx];
      if (nextItem) {
        try {
          cardRefs.get(nextItem.id)?.scrollIntoView?.({ block: 'nearest' });
        } catch {}
      }
      return;
    }
    if (action.action === 'activate') {
      const idx = activeKeyboardIdx();
      const targetItem = idx >= 0 && idx < list.length ? list[idx] : null;
      if (!targetItem) return;
      e.preventDefault();
      e.stopPropagation();
      props.onReopenSummary(targetItem);
    }
  };

  return (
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
        onKeyDown={handleHistoryKeyDown}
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
              aria-label="Search saved summary history"
              aria-controls="yt-sim-history-listbox"
              aria-activedescendant={
                activeKeyboardItem() ? `yt-history-card-${activeKeyboardItem()!.id}` : undefined
              }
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

              <select
                data-testid="history-sort-select"
                value={sortBy()}
                onChange={(e) => setSortBy(normalizeHistorySortOrder(e.currentTarget.value))}
                aria-label="Sort history entries"
                class="bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-history-sort-select cursor-pointer"
              >
                <For each={HISTORY_SORT_OPTIONS}>
                  {(opt) => <option value={opt.id}>{opt.label}</option>}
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

          <Show when={filtered().length > 0}>
            <div class="flex items-center justify-between gap-2 pt-1 flex-wrap text-[11px] yt-history-selection-bar">
              <div class="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  data-testid="history-select-all-btn"
                  onClick={toggleSelectAllVisible}
                  class="px-2.5 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] font-medium cursor-pointer whitespace-nowrap yt-history-select-all-btn"
                >
                  {allVisibleSelected() ? 'Deselect All' : `Select All (${filtered().length})`}
                </button>
                <Show when={bulkTargets().selectedCount > 0}>
                  <span
                    data-testid="history-selected-count"
                    class="text-[var(--md-sys-color-primary)] font-semibold tabular-nums"
                  >
                    {bulkTargets().selectedCount} selected
                  </span>
                  <button
                    type="button"
                    data-testid="history-clear-selection-btn"
                    onClick={clearSelection}
                    class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer whitespace-nowrap"
                  >
                    Clear Selection
                  </button>
                </Show>
              </div>
              <Show when={bulkTargets().selectedCount > 0 && props.onBulkDeleteFromHistory}>
                <button
                  type="button"
                  data-testid="history-bulk-delete-btn"
                  onClick={(e) => {
                    const targetIds = bulkTargets().targets.map((item) => item.id);
                    props.onBulkDeleteFromHistory?.(targetIds, e.currentTarget, (deletedIds) => {
                      const delSet = new Set(deletedIds);
                      setSelectedIds((prev) => prev.filter((id) => !delSet.has(id)));
                    });
                  }}
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 hover:opacity-90 font-semibold cursor-pointer whitespace-nowrap yt-history-bulk-delete-btn"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  <span>Delete Selected ({bulkTargets().selectedCount})</span>
                </button>
              </Show>
            </div>
          </Show>
        </div>

        {/* History List */}
        <div id="yt-sim-history-listbox" class="p-5 overflow-y-auto space-y-3 flex-1 yt-history-list">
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
              {(entry, entryIdx) => {
                const item = entry.item as HistoryItem;
                const watchHref = safeWatchUrl(item.id);
                const personaLabel = item.persona
                  ? SUMMARY_PERSONA_PRESETS[item.persona]?.shortLabel || item.persona
                  : '';
                const isSelected = () => validSelectedIdSet().has(item.id);
                const isKeyboardActive = () => entryIdx() === activeKeyboardIdx();
                onCleanup(() => {
                  if (cardRefs.get(item.id)?.dataset?.historyCardId === item.id) {
                    cardRefs.delete(item.id);
                  }
                });
                return (
                  <div
                    ref={(el) => {
                      cardRefs.set(item.id, el);
                    }}
                    id={`yt-history-card-${item.id}`}
                    data-history-card-id={item.id}
                    data-history-pinned={entry.pinned ? 'true' : 'false'}
                    data-history-keyboard-active={isKeyboardActive() ? 'true' : 'false'}
                    class={`border rounded-2xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-3.5 transition-colors yt-history-card ${
                      isKeyboardActive()
                        ? 'is-keyboard-active ring-2 ring-[var(--md-sys-color-primary)]/75 border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-secondary-container)]/35'
                        : entry.pinned
                        ? 'bg-[var(--md-sys-color-primary-container)]/15 border-[var(--md-sys-color-primary)]/45 is-pinned'
                        : 'bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }${isKeyboardActive() && entry.pinned ? ' is-pinned' : ''}`}
                  >
                    <div class="flex items-center gap-2.5 flex-shrink-0">
                      <input
                        type="checkbox"
                        checked={isSelected()}
                        onChange={() => toggleSelectOne(item.id)}
                        data-testid={`history-select-${item.id}`}
                        data-history-select={item.id}
                        aria-label={`Select ${item.title}`}
                        class="w-4 h-4 accent-[var(--md-sys-color-primary)] rounded cursor-pointer flex-shrink-0 yt-history-select-checkbox"
                      />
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
                        <Show when={entry.pinned}>
                          <span
                            data-history-pinned-badge={item.id}
                            class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[10px] font-semibold yt-history-pinned-badge"
                          >
                            <Pin class="w-2.5 h-2.5" />
                            <span>Pinned</span>
                          </span>
                        </Show>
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
                            return (
                              <span
                                data-history-card-tag={tagId}
                                class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[10px] font-medium text-[var(--md-sys-color-on-surface)] yt-history-trait-badge"
                              >
                                {HISTORY_TAG_SHORT_LABEL_MAP.get(tagId) || tagId}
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
                        data-testid={`history-pin-btn-${item.id}`}
                        data-history-pin-btn={item.id}
                        aria-pressed={entry.pinned}
                        onClick={() => props.onTogglePinHistory?.(item.id)}
                        class={`p-1.5 rounded-full border transition-colors cursor-pointer yt-history-pin-btn ${
                          entry.pinned
                            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/60'
                            : 'border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]'
                        }`}
                        title={entry.pinned ? 'Unpin from top' : 'Pin to top'}
                        aria-label={entry.pinned ? `Unpin ${item.title}` : `Pin ${item.title} to top`}
                      >
                        <Pin class="w-3.5 h-3.5" />
                      </button>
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
                        onClick={() => {
                          setSelectedIds((prev) => prev.filter((id) => id !== item.id));
                          props.onDeleteFromHistory(item.id);
                        }}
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
                {bulkTargets().selectedCount > 0
                  ? `${bulkTargets().selectedCount} selected (of ${filtered().length})`
                  : anyFilterActive()
                  ? `${filtered().length} matched`
                  : `${filtered().length} saved`}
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
                disabled={bulkTargets().targets.length === 0}
                onClick={() => triggerHistoryBatch('md')}
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
                title="Download selected or matching summaries as a single Obsidian Markdown bundle (.md)"
              >
                <Download class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                <span>
                  {bulkTargets().selectedCount > 0
                    ? `Export Selected (${bulkTargets().selectedCount}) (.md)`
                    : anyFilterActive()
                    ? 'Export Filtered (.md)'
                    : 'Export (.md)'}
                </span>
              </button>
              <button
                type="button"
                data-testid="history-batch-export-json"
                disabled={bulkTargets().targets.length === 0}
                onClick={() => triggerHistoryBatch('json')}
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
                title="Download selected or matching summaries as structured JSON (.json)"
              >
                <FileCode class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)]" />
                <span>Export (.json)</span>
              </button>
              <button
                type="button"
                data-testid="history-batch-copy-md"
                disabled={bulkTargets().targets.length === 0}
                onClick={() => triggerHistoryBatch('copy_md')}
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
                title="Copy selected or matching summaries Markdown bundle to clipboard"
              >
                <Copy class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
                <span>Copy (.md)</span>
              </button>
            </div>
          </div>
        </Show>

        {/* Footer */}
        <div class="px-6 py-3 border-t border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] text-xs yt-history-footer">
          <button
            type="button"
            onClick={(e) => props.onClearAllHistory(e.currentTarget)}
            disabled={props.closedSummaries.length === 0}
            class="text-[var(--md-sys-color-error)] hover:underline disabled:opacity-35 disabled:no-underline cursor-pointer font-medium yt-history-clear-all-btn"
          >
            Clear All History
          </button>
          <span class="hidden sm:inline text-[11px] text-[var(--md-sys-color-on-surface-variant)] yt-history-kbd-hint">
            ↑/↓ navigate · Enter open
          </span>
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
  );
};
