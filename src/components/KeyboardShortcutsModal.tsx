import { For, Show, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import { Check, Copy, Keyboard, Search, X } from 'lucide-solid';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  filterKeyboardShortcutGroups,
  groupKeyboardShortcutsByScope
} from '../utils/userscript-helpers';
import {
  formatAllShortcutGroupsCopyText,
  formatShortcutCopyText,
  splitTextByHighlightTokens
} from '../utils/helpers/command-palette';
import { copyTextWithFallback } from '../utils/clipboard';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenCommandPalette?: () => void;
}

export const KeyboardShortcutsModal: Component<KeyboardShortcutsModalProps> = (props) => {
  let searchInputRef: HTMLInputElement | undefined;
  let dialogRef: HTMLDivElement | undefined;
  let copyTimer: number | undefined;
  const [query, setQuery] = createSignal('');
  const [copiedRowKey, setCopiedRowKey] = createSignal<string | null>(null);

  const allGroups = createMemo(() =>
    groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'simulator')
  );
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

  createEffect(() => {
    if (!props.open) {
      setQuery('');
      setCopiedRowKey(null);
      if (copyTimer !== undefined) {
        window.clearTimeout(copyTimer);
        copyTimer = undefined;
      }
    }
  });

  const focusTrap = useFocusTrap({
    isOpen: () => props.open,
    getContainer: () => dialogRef,
    initialFocus: () => searchInputRef
  });

  return (
    <Show when={props.open}>
      <div
        class="fixed inset-0 z-[136] flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-xs yt-shortcuts-modal-scrim"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        data-testid="keyboard-shortcuts-modal"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (query().trim().length > 0) {
              setQuery('');
              searchInputRef?.focus();
              return;
            }
            props.onClose();
          }
        }}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          class="w-full max-w-2xl rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[82vh] focus:outline-none"
        >
          <div class="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--md-sys-color-outline-variant)]">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                <Keyboard class="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 class="text-sm font-bold">Keyboard Shortcuts</h2>
                <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  Single-key playback bindings are active when a summary window is focused outside text inputs.
                </p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Show when={filteredGroups().length > 0}>
                <button
                  type="button"
                  data-testid="shortcuts-copy-all-btn"
                  data-copied={copiedRowKey() === '__ALL__' ? 'true' : 'false'}
                  onClick={() => void handleCopyAllShortcuts()}
                  aria-label={copiedRowKey() === '__ALL__' ? 'Copied all visible shortcuts' : 'Copy all visible shortcuts'}
                  title="Copy all visible shortcuts"
                  class={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                    copiedRowKey() === '__ALL__'
                      ? 'border-[var(--md-sys-color-primary)]/50 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                  }`}
                >
                  <Show when={copiedRowKey() === '__ALL__'} fallback={<Copy class="w-3.5 h-3.5" aria-hidden="true" />}>
                    <Check class="w-3.5 h-3.5" aria-hidden="true" />
                  </Show>
                  <span>{copiedRowKey() === '__ALL__' ? 'Copied' : 'Copy all'}</span>
                </button>
              </Show>
              <button
                type="button"
                onClick={() => props.onClose()}
                aria-label="Close keyboard shortcuts"
                class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
              >
                <X class="w-4 h-4" />
              </button>
            </div>
          </div>

          <div class="px-5 pt-3.5 pb-2 border-b border-[var(--md-sys-color-outline-variant)]/60 flex items-center gap-3">
            <div class="relative flex-1">
              <Search
                class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={(el) => { searchInputRef = el; }}
                type="search"
                data-testid="shortcuts-modal-search"
                aria-label="Filter keyboard shortcuts"
                value={query()}
                onInput={(e) => setQuery(e.currentTarget.value)}
                placeholder="Filter shortcuts, actions, or keys..."
                class="w-full pl-9 pr-8 py-2 rounded-full text-xs bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
              />
              <Show when={query().length > 0}>
                <button
                  type="button"
                  data-testid="shortcuts-modal-search-clear"
                  title="Clear search (Esc)"
                  aria-keyshortcuts="Escape"
                  aria-label="Clear shortcut filter"
                  onClick={() => {
                    setQuery('');
                    searchInputRef?.focus();
                  }}
                  class="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer"
                >
                  <X class="w-3.5 h-3.5" />
                </button>
              </Show>
            </div>
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums whitespace-nowrap">
              {matchCount()} {matchCount() === 1 ? 'shortcut' : 'shortcuts'}
            </span>
          </div>

          <div class="flex-1 overflow-y-auto p-5">
            <Show
              when={filteredGroups().length > 0}
              fallback={
                <p
                  data-testid="shortcuts-modal-empty"
                  class="text-sm text-center py-8 text-[var(--md-sys-color-on-surface-variant)]"
                >
                  No keyboard shortcuts match "{query().trim()}".
                </p>
              }
            >
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <For each={filteredGroups()}>
                  {(group) => (
                    <section
                      aria-label={group.scope}
                      class="rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-3.5 space-y-2.5"
                    >
                      <h3 class="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                        {renderHighlighted(group.scope)}
                      </h3>
                      <ul class="space-y-2">
                        <For each={group.items}>
                          {(entry) => {
                            const rowKey = () => `${group.scope}::${entry.action}`;
                            const isCopied = () => copiedRowKey() === rowKey();
                            return (
                              <li class="flex items-start justify-between gap-2 text-xs">
                                <span class="text-[var(--md-sys-color-on-surface)] leading-snug pt-0.5">
                                  {renderHighlighted(entry.action)}
                                </span>
                                <span class="inline-flex items-center justify-end gap-1 shrink-0">
                                  <span class="inline-flex flex-wrap items-center justify-end gap-1">
                                    <For each={entry.keys}>
                                      {(k) => (
                                        <kbd class="px-1.5 py-0.5 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-highest)] text-[10px] font-mono font-semibold text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                                          {renderHighlighted(k)}
                                        </kbd>
                                      )}
                                    </For>
                                  </span>
                                  <button
                                    type="button"
                                    data-testid="shortcut-copy-btn"
                                    data-copied={isCopied() ? 'true' : 'false'}
                                    aria-label={isCopied() ? `Copied shortcut: ${entry.action}` : `Copy shortcut: ${entry.action}`}
                                    title={isCopied() ? 'Copied' : 'Copy shortcut'}
                                    onClick={() => void handleCopyShortcut(rowKey(), entry)}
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

          <div class="px-5 py-2.5 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            <span>Press <kbd class="px-1 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] font-mono text-[10px]">Esc</kbd> to clear filter or dismiss</span>
            <Show when={props.onOpenCommandPalette}>
              <button
                type="button"
                onClick={() => {
                  focusTrap.suppressNextRestore();
                  props.onClose();
                  props.onOpenCommandPalette?.();
                }}
                class="font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] rounded"
              >
                Open Command Palette (Ctrl/⌘+K)
              </button>
            </Show>
          </div>
        </div>
      </div>
    </Show>
  );
};
