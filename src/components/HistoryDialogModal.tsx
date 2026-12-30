import { For, Show, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import { Clock, GripVertical, SlidersHorizontal, X } from 'lucide-solid';
import {
  computeTieredOverlayZIndex,
  resolveOverlayAriaAttrs,
  computeHistoryFacetCounts,
  filterHistoryItems,
  hasActiveHistoryFilters,
  resolveHistoryBulkTargets,
  resolveHistoryKeyboardNavAction,
  safeWatchUrl,
  sortHistoryEntriesWithPins,
  stepHistorySelectionIndex,
  type HistoryModeFilter,
  type HistorySortOrder,
  type HistoryTagId
} from '../utils/userscript-helpers';
import type { HistoryItem } from './SimulatorTypes';
import { HistoryDialogCard } from './HistoryDialogCard';
import { HistoryFilterToolbar } from './history-dialog/HistoryFilterToolbar';
import { HistoryBatchBar } from './history-dialog/HistoryBatchBar';
import { HISTORY_RESIZE_HANDLES, type HistoryDialogModalProps } from './history-dialog/types';

export type { HistoryDialogModalProps };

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
        <HistoryFilterToolbar
          historySearch={props.historySearch}
          setHistorySearch={props.setHistorySearch}
          setSearchInputRef={(el) => {
            searchInputEl = el;
          }}
          activeKeyboardItemId={activeKeyboardItem()?.id}
          modeFilter={modeFilter()}
          setModeFilter={setModeFilter}
          personaFilter={personaFilter()}
          setPersonaFilter={setPersonaFilter}
          selectedTags={selectedTags()}
          toggleTag={toggleTag}
          sortBy={sortBy()}
          setSortBy={setSortBy}
          facetCounts={facetCounts()}
          anyFilterActive={anyFilterActive()}
          resetAllFilters={resetAllFilters}
          filteredCount={filtered().length}
          allVisibleSelected={allVisibleSelected()}
          toggleSelectAllVisible={toggleSelectAllVisible}
          selectedCount={bulkTargets().selectedCount}
          bulkTargets={bulkTargets().targets}
          clearSelection={clearSelection}
          hasBulkDelete={Boolean(props.onBulkDeleteFromHistory)}
          onBulkDelete={(targetIds, triggerEl) => {
            props.onBulkDeleteFromHistory?.(targetIds, triggerEl, (deletedIds) => {
              const delSet = new Set(deletedIds);
              setSelectedIds((prev) => prev.filter((id) => !delSet.has(id)));
            });
          }}
        />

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
                return (
                  <HistoryDialogCard
                    entry={entry}
                    isSelected={validSelectedIdSet().has(item.id)}
                    isKeyboardActive={entryIdx() === activeKeyboardIdx()}
                    safeWatchUrl={safeWatchUrl}
                    onRegisterCardRef={(id, el) => {
                      if (el) {
                        cardRefs.set(id, el);
                      } else if (cardRefs.get(id)?.dataset?.historyCardId === id) {
                        cardRefs.delete(id);
                      }
                    }}
                    onToggleSelect={toggleSelectOne}
                    onReopenSummary={props.onReopenSummary}
                    onTogglePin={props.onTogglePinHistory}
                    onDelete={(id) => {
                      setSelectedIds((prev) => prev.filter((prevId) => prevId !== id));
                      props.onDeleteFromHistory(id);
                    }}
                  />
                );
              }}
            </For>
          </Show>
        </div>

        {/* Batch Export Bar */}
        <Show when={props.onBatchExportHistory}>
          <HistoryBatchBar
            selectedCount={bulkTargets().selectedCount}
            filteredCount={filtered().length}
            targetsCount={bulkTargets().targets.length}
            anyFilterActive={anyFilterActive()}
            batchStatus={batchStatus()}
            onTriggerBatch={triggerHistoryBatch}
          />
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
