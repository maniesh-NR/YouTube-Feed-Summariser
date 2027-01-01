import { For, Show, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import { Check, Copy, Keyboard, Search, X } from 'lucide-solid';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  filterKeyboardShortcutGroups,
  formatAllShortcutGroupsCopyText,
  formatShortcutCopyText,
  groupKeyboardShortcutsByScope,
  splitTextByHighlightTokens
} from '../../utils/helpers/command-palette';
import { copyTextWithFallback } from '../../utils/clipboard';

const EXTRA_TRANSCRIPT_SHORTCUTS: ReadonlyArray<{ action: string; keys: string[] }> = [
  { action: 'Resize transcript font', keys: ['-', '+', '0'] },
  { action: 'Scrub transcript progress bar', keys: ['←', '→', 'Home', 'End'] }
];

export const SummaryHeaderShortcutsPopover: Component = () => {
  const [open, setOpen] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const [copiedRowKey, setCopiedRowKey] = createSignal<string | null>(null);
  let copyTimer: number | undefined;
  let containerEl: HTMLDivElement | undefined;
  let buttonEl: HTMLButtonElement | undefined;
  let searchEl: HTMLInputElement | undefined;

  const allGroups = createMemo(() => [
    { scope: 'Transcript View', items: EXTRA_TRANSCRIPT_SHORTCUTS },
    ...groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'simulator')
  ]);

  const filteredGroups = createMemo(() => filterKeyboardShortcutGroups(allGroups(), query()));
  const matchCount = createMemo(() =>
    filteredGroups().reduce((sum, g) => sum + g.items.length, 0)
  );
  const renderHighlighted = (text: string) => (
    <For each={splitTextByHighlightTokens(text, query())}>
      {(seg) => (
        <Show when={seg.match} fallback={seg.text}>
          <mark
            data-testid="shortcut-highlight"
            class="rounded-sm bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] px-0.5 font-semibold"
          >
            {seg.text}
          </mark>
        </Show>
      )}
    </For>
  );

  const handleCopyShortcut = async (rowKey: string, entry: { action: string; keys: ReadonlyArray<string> }) => {
    const text = formatShortcutCopyText(entry);
    if (!text) return;
    const res = await copyTextWithFallback(text);
    if (!res.ok) return;
    setCopiedRowKey(rowKey);
    if (copyTimer !== undefined) window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      setCopiedRowKey((cur) => (cur === rowKey ? null : cur));
      copyTimer = undefined;
    }, 1600);
  };

  const handleCopyAllShortcuts = async () => {
    const text = formatAllShortcutGroupsCopyText(filteredGroups());
    if (!text) return;
    const res = await copyTextWithFallback(text);
    if (!res.ok) return;
    setCopiedRowKey('__ALL__');
    if (copyTimer !== undefined) window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      setCopiedRowKey((cur) => (cur === '__ALL__' ? null : cur));
      copyTimer = undefined;
    }, 1600);
  };

  onCleanup(() => {
    if (copyTimer !== undefined) window.clearTimeout(copyTimer);
  });

  const closeAndRestore = (restoreFocus = false) => {
    if (copyTimer !== undefined) {
      window.clearTimeout(copyTimer);
      copyTimer = undefined;
    }
    setCopiedRowKey(null);
    setOpen(false);
    setQuery('');
    if (restoreFocus) buttonEl?.focus();
  };

  createEffect(() => {
    if (!open()) return;
    queueMicrotask(() => searchEl?.focus());
    const onDocPointerDown = (e: MouseEvent) => {
      if (containerEl && !containerEl.contains(e.target as Node)) closeAndRestore(false);
    };
    const onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (query().trim().length > 0) {
          setQuery('');
          searchEl?.focus();
          return;
        }
        closeAndRestore(true);
      }
    };
    document.addEventListener('mousedown', onDocPointerDown);
    document.addEventListener('keydown', onDocKeyDown, true);
    onCleanup(() => {
      document.removeEventListener('mousedown', onDocPointerDown);
      document.removeEventListener('keydown', onDocKeyDown, true);
    });
  });

  return (
    <div
      ref={(el) => { containerEl = el; }}
      class="relative inline-flex"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        ref={(el) => { buttonEl = el; }}
        type="button"
        data-testid="win-shortcuts-btn"
        aria-haspopup="dialog"
        aria-expanded={open()}
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        onClick={(e) => {
          e.stopPropagation();
          if (open()) closeAndRestore(false);
          else setOpen(true);
        }}
        class={`p-1.5 rounded-full transition-colors cursor-pointer yt-win-shortcuts-btn ${
          open()
            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
            : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
      >
        <Keyboard class="w-4 h-4" />
      </button>

      <Show when={open()}>
        <div
          role="dialog"
          aria-label="Summary window keyboard shortcuts"
          data-testid="win-shortcuts-popover"
          class="absolute right-0 top-full mt-2 w-80 max-w-[90vw] max-h-[65vh] overflow-y-auto rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-2xl p-3 z-50 cursor-default select-text yt-win-shortcuts-popover"
        >
          <div class="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--md-sys-color-outline-variant)]">
            <div>
              <h3 class="text-xs font-bold tracking-wide uppercase text-[var(--md-sys-color-primary)]">
                Keyboard Shortcuts
              </h3>
              <p class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Outside text inputs · Press Esc to close
              </p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <Show when={filteredGroups().length > 0}>
                <button
                  type="button"
                  data-testid="shortcuts-copy-all-btn"
                  data-copied={copiedRowKey() === '__ALL__' ? 'true' : 'false'}
                  onClick={() => void handleCopyAllShortcuts()}
                  aria-label={copiedRowKey() === '__ALL__' ? 'Copied all visible shortcuts' : 'Copy all visible shortcuts'}
                  title="Copy all visible shortcuts"
                  class={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium border transition-colors cursor-pointer ${
                    copiedRowKey() === '__ALL__'
                      ? 'border-[var(--md-sys-color-primary)]/50 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                  }`}
                >
                  <Show when={copiedRowKey() === '__ALL__'} fallback={<Copy class="w-3 h-3" aria-hidden="true" />}>
                    <Check class="w-3 h-3" aria-hidden="true" />
                  </Show>
                  <span>{copiedRowKey() === '__ALL__' ? 'Copied' : 'Copy all'}</span>
                </button>
              </Show>
              <button
                type="button"
                onClick={() => closeAndRestore(true)}
                aria-label="Close shortcuts popover"
                class="p-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
              >
                <X class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div class="relative mb-2.5">
            <Search
              class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={(el) => { searchEl = el; }}
              type="search"
              data-testid="win-shortcuts-search"
              aria-label="Filter keyboard shortcuts"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              placeholder="Filter shortcuts or keys..."
              class="w-full pl-8 pr-7 py-1.5 rounded-full text-xs bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
            <Show when={query().length > 0}>
              <button
                type="button"
                data-testid="win-shortcuts-search-clear"
                title="Clear search (Esc)"
                aria-keyshortcuts="Escape"
                aria-label="Clear shortcut filter"
                onClick={() => {
                  setQuery('');
                  searchEl?.focus();
                }}
                class="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer"
              >
                <X class="w-3 h-3" />
              </button>
            </Show>
          </div>

          <Show
            when={filteredGroups().length > 0}
            fallback={
              <p
                data-testid="win-shortcuts-empty"
                class="text-xs text-center py-4 text-[var(--md-sys-color-on-surface-variant)]"
              >
                No shortcuts match "{query().trim()}".
              </p>
            }
          >
            <Show when={query().trim().length > 0}>
              <p class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-2 tabular-nums">
                {matchCount()} {matchCount() === 1 ? 'shortcut' : 'shortcuts'} found
              </p>
            </Show>
            <div class="space-y-3">
              <For each={filteredGroups()}>
                {(group) => (
                  <section aria-label={group.scope}>
                    <h4 class="text-[10px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-1">
                      {renderHighlighted(group.scope)}
                    </h4>
                    <ul class="space-y-1">
                      <For each={group.items}>
                        {(entry) => {
                          const rowKey = () => `${group.scope}::${entry.action}`;
                          const isCopied = () => copiedRowKey() === rowKey();
                          return (
                            <li class="flex items-center justify-between gap-2 text-xs py-0.5">
                              <span class="truncate">{renderHighlighted(entry.action)}</span>
                              <span class="flex items-center gap-1 flex-shrink-0">
                                <For each={entry.keys}>
                                  {(k) => (
                                    <kbd class="px-1.5 py-0.5 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] font-mono text-[10px] font-semibold">
                                      {renderHighlighted(k)}
                                    </kbd>
                                  )}
                                </For>
                                <button
                                  type="button"
                                  data-testid="shortcut-copy-btn"
                                  data-copied={isCopied() ? 'true' : 'false'}
                                  aria-label={isCopied() ? `Copied shortcut: ${entry.action}` : `Copy shortcut: ${entry.action}`}
                                  title={isCopied() ? 'Copied' : 'Copy shortcut'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleCopyShortcut(rowKey(), entry);
                                  }}
                                  class={`p-1 rounded-md transition-colors cursor-pointer ${
                                    isCopied()
                                      ? 'text-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]'
                                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                                  }`}
                                >
                                  <Show when={isCopied()} fallback={<Copy class="w-3 h-3" aria-hidden="true" />}>
                                    <Check class="w-3 h-3" aria-hidden="true" />
                                  </Show>
                                </button>
                              </span>
                            </li>
                          );
                        }}
                      </For>
                    </ul>
                  </section>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
};
