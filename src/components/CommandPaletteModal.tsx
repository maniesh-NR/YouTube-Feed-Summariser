import { For, Show, createEffect, createMemo, createSignal, on, type Component } from 'solid-js';
import { Clock, Command, Keyboard, Search, Star, X } from 'lucide-solid';
import {
  COMMAND_PALETTE_CATEGORY_LABELS,
  DEFAULT_COMMAND_PALETTE_ITEMS,
  buildCommandPaletteSections,
  type CommandPaletteItem,
  type CommandPalettePrefs
} from '../utils/userscript-helpers';
import { splitTextByHighlightTokens } from '../utils/helpers/command-palette';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onExecute: (commandId: string) => void;
  onOpenShortcuts: () => void;
  items?: ReadonlyArray<CommandPaletteItem>;
  prefs?: CommandPalettePrefs;
  onTogglePin?: (commandId: string) => void;
  onClearRecent?: () => void;
}

export const CommandPaletteModal: Component<CommandPaletteModalProps> = (props) => {
  const [query, setQuery] = createSignal('');
  const [activeIndex, setActiveIndex] = createSignal(0);
  let inputRef: HTMLInputElement | undefined;
  let dialogRef: HTMLDivElement | undefined;

  const renderHighlighted = (text: string) => (
    <For each={splitTextByHighlightTokens(text, query())}>
      {(seg) => (
        <Show when={seg.match} fallback={seg.text}>
          <mark
            data-testid="cmd-palette-highlight"
            class="rounded-sm bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] px-0.5 font-semibold"
          >
            {seg.text}
          </mark>
        </Show>
      )}
    </For>
  );

  const focusTrap = useFocusTrap({
    isOpen: () => props.open,
    getContainer: () => dialogRef,
    initialFocus: () => inputRef
  });

  const pinnedSet = createMemo(() => new Set(props.prefs?.pinnedIds ?? []));

  const sectioned = createMemo(() =>
    buildCommandPaletteSections(
      props.items ?? DEFAULT_COMMAND_PALETTE_ITEMS,
      query(),
      props.prefs,
      { platform: 'simulator' }
    )
  );

  const flatItems = createMemo(() => sectioned().flatItems);

  let wasOpen = false;
  createEffect(on(() => props.open, (isOpen) => {
    if (isOpen && !wasOpen) {
      setQuery('');
      setActiveIndex(0);
    }
    wasOpen = isOpen;
  }));

  createEffect(() => {
    const len = flatItems().length;
    if (len === 0) {
      setActiveIndex(-1);
    } else if (activeIndex() >= len || activeIndex() < 0) {
      setActiveIndex(0);
    }
  });

  const runSelected = (item: CommandPaletteItem | undefined) => {
    if (!item) return;
    focusTrap.suppressNextRestore();
    props.onClose();
    props.onExecute(item.id);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const items = flatItems();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % items.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length === 0) return;
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
      return;
    }
    if (e.key === 'Home' && e.target === inputRef) {
      if (items.length > 0) {
        e.preventDefault();
        setActiveIndex(0);
      }
      return;
    }
    if (e.key === 'End' && e.target === inputRef) {
      if (items.length > 0) {
        e.preventDefault();
        setActiveIndex(items.length - 1);
      }
      return;
    }
    if (e.key === 'Enter' && (e.target === inputRef || (e.target as HTMLElement)?.getAttribute?.('role') === 'option')) {
      const idx = activeIndex();
      if (idx >= 0 && idx < items.length) {
        e.preventDefault();
        runSelected(items[idx]);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (query().length > 0) {
        setQuery('');
        setActiveIndex(0);
        inputRef?.focus();
        return;
      }
      props.onClose();
    }
  };

  const sectionOffsets = createMemo(() => {
    const offsets: Record<string, number> = {};
    let cursor = 0;
    for (const sec of sectioned().sections) {
      offsets[sec.id] = cursor;
      cursor += sec.items.length;
    }
    return offsets;
  });

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-[135] flex items-start justify-center pt-[10vh] px-3 sm:px-4 bg-black/55 backdrop-blur-xs yt-command-palette-scrim"
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        data-testid="command-palette-modal"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          class="w-full max-w-xl rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[76vh] yt-command-palette-dialog focus:outline-none"
          onKeyDown={handleKeyDown}
        >
          <div class="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--md-sys-color-outline-variant)]">
            <Search class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query()}
              onInput={(e) => {
                setQuery(e.currentTarget.value);
                setActiveIndex(0);
              }}
              placeholder="Type a command or search actions…"
              aria-label="Search commands"
              aria-controls="yt-command-palette-listbox"
              aria-activedescendant={
                activeIndex() >= 0 && flatItems()[activeIndex()]
                  ? `yt-cmd-opt-${flatItems()[activeIndex()].id}`
                  : undefined
              }
              class="flex-1 min-w-0 bg-transparent text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none yt-command-palette-input"
            />
            <Show when={query()}>
              <button
                type="button"
                data-testid="command-palette-search-clear-btn"
                title="Clear search (Esc)"
                aria-keyshortcuts="Escape"
                onClick={() => {
                  setQuery('');
                  setActiveIndex(0);
                  inputRef?.focus();
                }}
                aria-label="Clear command search"
                class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] shrink-0 yt-cmd-palette-search-clear-btn"
              >
                <X class="w-3.5 h-3.5" aria-hidden="true" />
                <kbd class="hidden sm:inline font-mono text-[9px] opacity-80">Esc</kbd>
              </button>
            </Show>
            <span class="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] shrink-0" aria-live="polite">
              {flatItems().length} {flatItems().length === 1 ? 'action' : 'actions'}
            </span>
            <button
              type="button"
              onClick={() => props.onClose()}
              aria-label="Close command palette"
              class="p-1 rounded-lg text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <div
            id="yt-command-palette-listbox"
            role="listbox"
            aria-label="Available commands"
            class="flex-1 overflow-y-auto p-2 space-y-2 yt-command-palette-list"
          >
            <Show
              when={flatItems().length > 0}
              fallback={
                <div class="py-8 px-4 text-center space-y-2.5 yt-command-palette-empty" role="status">
                  <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    No commands match &ldquo;{query()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setActiveIndex(0);
                      inputRef?.focus();
                    }}
                    class="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer"
                  >
                    Clear search
                  </button>
                </div>
              }
            >
              <For each={sectioned().sections}>
                {(section) => (
                  <div class="space-y-1" data-palette-section={section.id}>
                    <div class="flex items-center justify-between gap-2 px-2.5 pt-1 pb-0.5">
                      <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                        <Show when={section.id === 'pinned'}>
                          <Star class="w-3 h-3 fill-current" aria-hidden="true" />
                        </Show>
                        <Show when={section.id === 'recent'}>
                          <Clock class="w-3 h-3" aria-hidden="true" />
                        </Show>
                        <span>{section.label}</span>
                      </span>
                      <Show when={section.id === 'recent' && props.onClearRecent}>
                        <button
                          type="button"
                          onClick={() => props.onClearRecent?.()}
                          data-testid="command-palette-clear-recent"
                          class="text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:underline cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
                        >
                          Clear recent
                        </button>
                      </Show>
                    </div>
                    <For each={section.items}>
                      {(item, localIdx) => {
                        const globalIdx = () => (sectionOffsets()[section.id] || 0) + localIdx();
                        const isSelected = () => globalIdx() === activeIndex();
                        const isPinned = () => pinnedSet().has(item.id);
                        return (
                          <div
                            class={`flex items-center gap-1.5 rounded-xl border transition-colors ${
                              isSelected()
                                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/40'
                                : 'border-transparent hover:bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)]'
                            }`}
                            onMouseEnter={() => setActiveIndex(globalIdx())}
                          >
                            <button
                              id={`yt-cmd-opt-${item.id}`}
                              type="button"
                              role="option"
                              aria-selected={isSelected()}
                              data-command-id={item.id}
                              onClick={() => runSelected(item)}
                              class="flex-1 min-w-0 text-left flex items-center justify-between gap-3 px-3 py-2 rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-command-palette-item"
                            >
                              <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-2 min-w-0">
                                  <span class="text-xs font-semibold truncate">{renderHighlighted(item.title)}</span>
                                  <span class="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-highest)]/80 text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                                    {COMMAND_PALETTE_CATEGORY_LABELS[item.category]}
                                  </span>
                                </div>
                                <div class="text-[11px] opacity-80 truncate mt-0.5">{renderHighlighted(item.description)}</div>
                              </div>
                              <Show when={item.shortcut}>
                                <kbd class="px-1.5 py-0.5 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[10px] font-mono text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                                  {renderHighlighted(item.shortcut!)}
                                </kbd>
                              </Show>
                            </button>
                            <Show when={props.onTogglePin}>
                              <button
                                type="button"
                                data-pin-command-id={item.id}
                                aria-label={isPinned() ? `Unpin ${item.title}` : `Pin ${item.title} to favorites`}
                                aria-pressed={isPinned()}
                                title={isPinned() ? 'Remove from pinned favorites' : 'Pin to favorites'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  props.onTogglePin?.(item.id);
                                }}
                                class={`mr-1.5 p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] ${
                                  isPinned()
                                    ? 'text-amber-500 hover:bg-amber-500/15'
                                    : 'text-[var(--md-sys-color-on-surface-variant)]/70 hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                                }`}
                              >
                                <Star class={`w-3.5 h-3.5 ${isPinned() ? 'fill-current' : ''}`} aria-hidden="true" />
                              </button>
                            </Show>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                )}
              </For>
            </Show>
          </div>

          <div class="px-4 py-2 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            <div class="flex items-center gap-2">
              <Command class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Use ↑/↓ to navigate, Enter to run, Esc to clear or close</span>
            </div>
            <button
              type="button"
              onClick={() => {
                focusTrap.suppressNextRestore();
                props.onClose();
                props.onOpenShortcuts();
              }}
              class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] rounded"
            >
              <Keyboard class="w-3.5 h-3.5" aria-hidden="true" />
              <span>All Shortcuts (?)</span>
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
};
