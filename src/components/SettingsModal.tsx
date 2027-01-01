import { Show, createEffect, createMemo, createSignal, on, onCleanup, type Component } from 'solid-js';
import {
  X,
  Search,
  SlidersHorizontal,
  GripVertical
} from 'lucide-solid';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  computeTieredOverlayZIndex,
  resolveOverlayAriaAttrs,
  formatSettingsSearchSummary,
  tokenizeSettingsSearch
} from '../utils/userscript-helpers';
import { SettingsSectionsList } from './settings/SettingsSectionsList';
import { applySettingsRowDomFilter } from './settings/settings-row-filter';
import {
  SETTINGS_RESIZE_HANDLES,
  type SettingsModalProps
} from './settings/settings-modal-types';
import {
  AI_VOICE_OPTIONS,
  SETTINGS_CATEGORIES,
  type SettingsCategory,
  type StoredApiKeyEntry,
  type SummaryDefaultOpts
} from './settings/types';

export type { SummaryDefaultOpts, StoredApiKeyEntry, SettingsCategory, SettingsModalProps };
export { AI_VOICE_OPTIONS, SETTINGS_CATEGORIES };

export const SettingsModal: Component<SettingsModalProps> = (props) => {
  const [activeCategory, setActiveCategory] = createSignal<SettingsCategory>('all');
  const [searchQuery, setSearchQuery] = createSignal('');
  const [matchedSectionCount, setMatchedSectionCount] = createSignal<number>(SETTINGS_CATEGORIES.length - 1);
  const [matchedRowCount, setMatchedRowCount] = createSignal<number>(0);
  const scrollBodyRef = ({ current: null } as { current: HTMLDivElement | null });
  const searchInputRef = ({ current: null } as { current: HTMLInputElement | null });
  const tabsBarRef = ({ current: null } as { current: HTMLDivElement | null });
  const transferCardRef = ({ current: null } as { current: HTMLDivElement | null });
  const modalBoxRef = ({ current: null } as { current: HTMLDivElement | null });

  useFocusTrap({
    isOpen: () => props.open,
    getContainer: () => modalBoxRef.current,
    shouldYield: () =>
      Boolean(document.querySelector('[data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim')),
    skipRestoreOnClose: () =>
      Boolean(document.querySelector('[data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim')),
    restoreFallback: () =>
      document.querySelector(
        '.yt-window-focused, .yt-floating-window, .yt-history-dialog-box, [data-ytais-launcher="true"]'
      ) as HTMLElement | null
  });



  const hasSearchQuery = createMemo(() => tokenizeSettingsSearch(searchQuery()).length > 0);
  const showSection = (cat: SettingsCategory) =>
    activeCategory() === 'all' || hasSearchQuery() || activeCategory() === cat;

  createEffect(on(() => props.open, (isOpen) => {
    if (isOpen) {
      setSearchQuery('');
    }
  }));

  const applySettingsRowFilter = (rawQ: string) => {
    const res = applySettingsRowDomFilter(scrollBodyRef.current, rawQ);
    if (!res) return;
    setMatchedSectionCount(res.matchedSectionCount);
    setMatchedRowCount(res.matchedRowCount);
  };

  createEffect(() => {
    const isOpen = props.open;
    const rawQ = searchQuery();
    const activeCat = activeCategory();
    if (!isOpen) return;
    queueMicrotask(() => {
      void activeCat;
      applySettingsRowFilter(rawQ);
    });
    const container = scrollBodyRef.current;
    if (!container || typeof MutationObserver === 'undefined' || !tokenizeSettingsSearch(rawQ).length) return;
    let pending = false;
    const observer = new MutationObserver(() => {
      if (pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        if (props.open && searchQuery() === rawQ) {
          applySettingsRowFilter(rawQ);
        }
      });
    });
    observer.observe(container, { childList: true, subtree: true });
    onCleanup(() => observer.disconnect());
  });

  const handleClearSearch = () => {
    setSearchQuery('');
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
    searchInputRef.current?.focus();
  };

  const handleTabKeyDown = (e: KeyboardEvent, idx: number) => {
    const total = SETTINGS_CATEGORIES.length;
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % total;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + total) % total;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = total - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    const nextCat = SETTINGS_CATEGORIES[nextIdx].id;
    setActiveCategory(nextCat);
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
    const btn = tabsBarRef.current?.querySelector(`[data-settings-tab="${nextCat}"]`) as HTMLButtonElement | null;
    btn?.focus();
  };


  const tieredSettingsZ = createMemo(() => (computeTieredOverlayZIndex('settings_modal', Math.max(0, props.zIndex - 100), 'simulator')));
  const settingsAria = resolveOverlayAriaAttrs('settings_modal', 'simulator');

  return (
    <Show when={props.open}>
    <div
      class="fixed inset-0 bg-black/45 backdrop-blur-[1px] yt-key-dialog-scrim yt-settings-dialog-scrim"
      style={{ 'z-index': tieredSettingsZ() }}
      onClick={props.onClose}
      role={settingsAria.role}
      aria-modal={settingsAria.ariaModal}
      aria-label="Settings & Control Center"
    >
      <div
        ref={(el) => { modalBoxRef.current = el; }}
        tabindex={-1}
        onMouseDown={props.onFocus}
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${props.bounds.left}px`,
          top: `${props.bounds.top}px`,
          width: `${props.bounds.width}px`,
          height: `${props.bounds.height}px`,
          'z-index': tieredSettingsZ(),
          'font-family': 'var(--yt-ui-font, var(--font-sans))',
          'font-size': 'var(--yt-ui-font-size, 14px)'
        }}
        class="fixed bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-primary)]/40 rounded-[24px] shadow-2xl flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)] yt-key-dialog-box yt-floating-window yt-settings-dialog-box"
      >
        {/* 8-Direction Resize Handles */}
        {SETTINGS_RESIZE_HANDLES.map((h) => (
          <div
            role="separator"
            tabindex={0}
            data-resize-dir={h.dir}
            aria-orientation={h.orientation}
            aria-label={h.label}
            onMouseDown={props.onStartResize(h.dir)}
            onKeyDown={props.onResizeKeyDown(h.dir)}
            class={`absolute focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary)]/25 transition-colors yt-resize-handle ${h.cls}`}
          />
        ))}

        {/* Draggable Titlebar */}
        <div
          onMouseDown={props.onStartDrag}
          class="px-5 py-3.5 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] cursor-move select-none yt-win-header"
          title="Drag header or use arrow keys on grip to move Settings window"
        >
          <div class="flex items-center gap-2 min-w-0">
            <button
              type="button"
              tabindex={0}
              onKeyDown={props.onGripKeyDown}
              onClick={(e) => e.stopPropagation()}
              class="p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-grab active:cursor-grabbing yt-win-drag-grip"
              aria-label="Move Settings window with arrow keys"
            >
              <GripVertical class="w-4 h-4" />
            </button>
            <div class="min-w-0">
              <h2 class="font-display font-semibold text-base text-[var(--md-sys-color-on-surface)] flex items-center gap-2 truncate">
                <SlidersHorizontal class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
                <span class="truncate">Settings &amp; Control Center</span>
              </h2>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5 truncate">
                Theme ({props.effectiveTheme}), summaries, AI titles, podcast, TTS &amp; history dock
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              data-setting="jump-export-import-btn"
              onClick={() => {
                setActiveCategory('keys');
                requestAnimationFrame(() => {
                  transferCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
              }}
              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer yt-jump-export-import-btn"
              title="Jump to Export & Import Settings"
            >
              Export / Import
            </button>
            <button
              type="button"
              onClick={props.onResetAllSettings}
              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer yt-reset-all-settings-btn"
              title="Reset all settings to defaults"
            >
              Reset All
            </button>
            <button
              type="button"
              onClick={props.onClose}
              class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors yt-win-btn yt-win-close-btn cursor-pointer"
              title="Close settings"
              aria-label="Close settings"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Search Bar */}
        <div class="px-5 py-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex items-center gap-2 yt-settings-search-row">
          <Search class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] shrink-0" aria-hidden="true" />
          <input
            ref={(el) => { searchInputRef.current = el; }}
            type="text"
            value={searchQuery()}
            onInput={(e) => {
              setSearchQuery(e.currentTarget.value);
              if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery()) {
                e.preventDefault();
                e.stopPropagation();
                handleClearSearch();
              }
            }}
            placeholder="Search settings (e.g. theme, template, dearrow, voice, api key)…"
            aria-label="Search settings"
            data-testid="settings-search-input"
            class="flex-1 min-w-0 bg-transparent text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none yt-settings-search-input"
          />
          <Show when={searchQuery()}>
            <button
              type="button"
              onClick={handleClearSearch}
              title="Clear search (Esc)"
              aria-keyshortcuts="Escape"
              aria-label="Clear settings search"
              data-testid="settings-search-clear-btn"
              class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] shrink-0 yt-settings-search-clear-btn"
            >
              <X class="w-3.5 h-3.5" aria-hidden="true" />
              <kbd class="hidden sm:inline font-mono text-[9px] opacity-80">Esc</kbd>
            </button>
          </Show>
          <span
            aria-live="polite"
            data-testid="settings-search-count"
            class={`px-2 py-0.5 rounded-full border text-[10px] font-mono tabular-nums shrink-0 transition-colors yt-settings-search-count ${
              hasSearchQuery()
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 font-semibold active'
                : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
            }`}
          >
            {formatSettingsSearchSummary({
              isSearching: hasSearchQuery(),
              sectionCount: hasSearchQuery() ? matchedSectionCount() : SETTINGS_CATEGORIES.length - 1,
              matchedRowCount: matchedRowCount()
            })}
          </span>
        </div>

        {/* Category Filter Tabs */}
        <div
          ref={(el) => { tabsBarRef.current = el; }}
          class="px-5 py-2.5 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex items-center gap-1.5 flex-wrap yt-settings-tabs"
          role="tablist"
          aria-label="Settings categories"
        >
          {SETTINGS_CATEGORIES.map((cat, idx) => {
            const isActive = () => activeCategory() === cat.id;
            return (
              <button
                type="button"
                role="tab"
                data-settings-tab={cat.id}
                aria-selected={isActive()}
                tabindex={isActive() ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => {
                  setActiveCategory(cat.id);
                  if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
                }}
                class={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap yt-settings-tab ${
                  isActive()
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold active'
                    : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div ref={(el) => { scrollBodyRef.current = el; }} class="p-5 overflow-y-auto space-y-5 flex-1 yt-settings-scroll-body">
          <Show when={hasSearchQuery() && matchedSectionCount() === 0}>
            <div
              role="status"
              data-testid="settings-search-empty"
              class="py-10 px-4 text-center space-y-3 rounded-2xl border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] yt-settings-search-empty"
            >
              <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                No settings sections match &ldquo;{searchQuery()}&rdquo;.
              </p>
              <button
                type="button"
                onClick={handleClearSearch}
                data-testid="settings-search-empty-clear-btn"
                class="px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
              >
                Clear search
              </button>
            </div>
          </Show>
          <SettingsSectionsList
            modalProps={props}
            showSection={showSection}
            transferCardRef={transferCardRef}
          />
        </div>

        {/* Footer */}
        <div class="px-5 py-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-wrap items-center justify-between gap-3">
          <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            Changes save automatically to browser storage
          </span>
          <button
            type="button"
            onClick={props.onClose}
            class="px-4 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] text-xs font-semibold transition-opacity cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
    </Show>
  );
};
