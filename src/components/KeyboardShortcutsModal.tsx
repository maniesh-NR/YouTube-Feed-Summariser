import { For, Show, createMemo, type Component } from 'solid-js';
import { Keyboard, X } from 'lucide-solid';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  groupKeyboardShortcutsByScope
} from '../utils/userscript-helpers';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenCommandPalette?: () => void;
}

export const KeyboardShortcutsModal: Component<KeyboardShortcutsModalProps> = (props) => {
  let closeBtnRef: HTMLButtonElement | undefined;
  let dialogRef: HTMLDivElement | undefined;
  const groups = createMemo(() =>
    groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'simulator')
  );

  const focusTrap = useFocusTrap({
    isOpen: () => props.open,
    getContainer: () => dialogRef,
    initialFocus: () => closeBtnRef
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
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => props.onClose()}
              aria-label="Close keyboard shortcuts"
              class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <For each={groups()}>
              {(group) => (
                <section
                  aria-label={group.scope}
                  class="rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-3.5 space-y-2.5"
                >
                  <h3 class="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                    {group.scope}
                  </h3>
                  <ul class="space-y-2">
                    <For each={group.items}>
                      {(entry) => (
                        <li class="flex items-start justify-between gap-3 text-xs">
                          <span class="text-[var(--md-sys-color-on-surface)] leading-snug">
                            {entry.action}
                          </span>
                          <span class="inline-flex flex-wrap items-center justify-end gap-1 shrink-0">
                            <For each={entry.keys}>
                              {(k) => (
                                <kbd class="px-1.5 py-0.5 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-highest)] text-[10px] font-mono font-semibold text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                                  {k}
                                </kbd>
                              )}
                            </For>
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                </section>
              )}
            </For>
          </div>

          <div class="px-5 py-2.5 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            <span>Press <kbd class="px-1 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] font-mono text-[10px]">Esc</kbd> to dismiss</span>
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
