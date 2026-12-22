import { For, Show, createEffect, onCleanup } from 'solid-js';
import { Clock, GripVertical, SlidersHorizontal, Sparkles, X } from 'lucide-solid';
import {
  computeTieredOverlayZIndex,
  resolveOverlayAriaAttrs,
  type ResizeDirection,
  type WindowBounds
} from '../utils/userscript-helpers';

interface QuickMenuWindowProps {
  open: boolean;
  bounds: WindowBounds;
  zIndex: number;
  closedSummariesCount: number;
  onClose: () => void;
  onFocus: () => void;
  onStartDrag: (e: MouseEvent) => void;
  onStartResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
  onResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
  onGripKeyDown: (e: KeyboardEvent) => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

const QUICK_RESIZE_HANDLES: Array<{
  dir: ResizeDirection;
  orientation: 'horizontal' | 'vertical';
  label: string;
  cls: string;
}> = [
  { dir: 'n', orientation: 'horizontal', label: 'Resize quick menu top', cls: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize z-30 yt-resize-n' },
  { dir: 's', orientation: 'horizontal', label: 'Resize quick menu bottom', cls: 'left-3 right-3 bottom-0 h-1.5 cursor-ns-resize z-30 yt-resize-s' },
  { dir: 'e', orientation: 'vertical', label: 'Resize quick menu right', cls: 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 yt-resize-e' },
  { dir: 'w', orientation: 'vertical', label: 'Resize quick menu left', cls: 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 yt-resize-w' },
  { dir: 'nw', orientation: 'horizontal', label: 'Resize quick menu top-left corner', cls: 'left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-nw' },
  { dir: 'ne', orientation: 'horizontal', label: 'Resize quick menu top-right corner', cls: 'right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-ne' },
  { dir: 'sw', orientation: 'horizontal', label: 'Resize quick menu bottom-left corner', cls: 'left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-sw' },
  { dir: 'se', orientation: 'horizontal', label: 'Resize quick menu bottom-right corner', cls: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-se' }
];

export function QuickMenuWindow(props: QuickMenuWindowProps) {
  let firstActionEl: HTMLButtonElement | undefined;
  let wasOpen = false;
  let openerEl: HTMLElement | null = null;

  createEffect(() => {
    const open = props.open;
    if (open && !wasOpen) {
      wasOpen = true;
      openerEl =
        typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const raf = requestAnimationFrame(() => {
        try {
          firstActionEl?.focus();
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
            '.yt-settings-dialog-scrim, .yt-history-dialog-box, [data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim'
          )
        ) {
          return;
        }
        if (opener && opener.isConnected && typeof opener.focus === 'function') {
          try {
            opener.focus();
            return;
          } catch {}
        }
        const fallback = document.querySelector(
          '[data-ytais-launcher="true"], .yt-window-focused, .yt-floating-window'
        ) as HTMLElement | null;
        if (fallback && fallback.isConnected && typeof fallback.focus === 'function') {
          try {
            fallback.focus();
          } catch {}
        }
      });
    }
  });

  const tieredQuickMenuZ = () =>
    computeTieredOverlayZIndex('quick_menu', Math.max(0, props.zIndex - 70), 'simulator');
  const quickMenuAria = resolveOverlayAriaAttrs('quick_menu', 'simulator');

  return (
    <Show when={props.open}>
      <div
        tabindex={-1}
        style={{
          left: `${props.bounds.left}px`,
          top: `${props.bounds.top}px`,
          width: `${props.bounds.width}px`,
          height: `${props.bounds.height}px`,
          'z-index': tieredQuickMenuZ(),
          'font-family': 'var(--yt-ui-font, var(--font-sans))',
          'font-size': 'var(--yt-ui-font-size, 14px)'
        }}
        onMouseDown={() => props.onFocus()}
        role={quickMenuAria.role}
        aria-modal={quickMenuAria.ariaModal}
        aria-label="YouTube Summariser Quick Menu"
        class="fixed bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[22px] shadow-2xl flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)] yt-quick-menu-box yt-floating-window"
      >
        <For each={QUICK_RESIZE_HANDLES}>
          {(h) => (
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
          )}
        </For>

        <div
          onMouseDown={(e) => props.onStartDrag(e)}
          class="px-4 py-3 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-2 cursor-move select-none yt-win-header"
          title="Drag header to move quick menu"
        >
          <div class="flex items-center gap-2 min-w-0">
            <button
              type="button"
              tabindex={0}
              onKeyDown={(e) => props.onGripKeyDown(e)}
              onClick={(e) => e.stopPropagation()}
              class="p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-grab active:cursor-grabbing yt-win-drag-grip"
              aria-label="Move quick menu with arrow keys"
            >
              <GripVertical class="w-4 h-4" />
            </button>
            <Sparkles class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <span class="font-semibold text-sm truncate">Summariser Menu</span>
          </div>

          <button
            type="button"
            onClick={() => props.onClose()}
            class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors yt-win-btn yt-win-close-btn cursor-pointer"
            title="Close Quick Menu"
            aria-label="Close Quick Menu"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-3.5 overflow-y-auto space-y-2.5 flex-1">
          <button
            ref={(el) => {
              firstActionEl = el;
            }}
            type="button"
            onClick={() => {
              props.onClose();
              props.onOpenHistory();
            }}
            class="w-full text-left p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] transition-colors flex items-center justify-between gap-3 cursor-pointer yt-quick-open-history-btn"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-9 h-9 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0">
                <Clock class="w-4 h-4" />
              </span>
              <div class="min-w-0">
                <div class="font-semibold text-xs text-[var(--md-sys-color-on-surface)] truncate">
                  Previous Summaries
                </div>
                <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                  Browse, search &amp; reopen cached runs
                </div>
              </div>
            </div>
            <span class="text-xs font-mono tabular-nums font-semibold text-[var(--md-sys-color-primary)] flex-shrink-0">
              {props.closedSummariesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              props.onClose();
              props.onOpenSettings();
            }}
            class="w-full text-left p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] transition-colors flex items-center gap-3 cursor-pointer yt-quick-open-settings-btn"
          >
            <span class="w-9 h-9 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center flex-shrink-0">
              <SlidersHorizontal class="w-4 h-4" />
            </span>
            <div class="min-w-0">
              <div class="font-semibold text-xs text-[var(--md-sys-color-on-surface)] truncate">
                Settings &amp; Formatting
              </div>
              <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                Theme, UI fonts &amp; summary formatting
              </div>
            </div>
          </button>
        </div>
      </div>
    </Show>
  );
}
