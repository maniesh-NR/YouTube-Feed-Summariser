import { createEffect, createMemo, createSignal, onCleanup, type Accessor } from 'solid-js';
import {
  resolveHistoryKeyboardNavAction,
  stepHistorySelectionIndex
} from '../../utils/userscript-helpers';
import type { HistoryItem } from '../SimulatorTypes';

interface UseHistoryDialogFocusAndKeysOptions {
  historyOpen: Accessor<boolean>;
  filtered: Accessor<HistoryItem[]>;
  filterSignature: Accessor<string>;
  getSearchInputEl: () => HTMLInputElement | undefined;
  cardRefs: Map<string, HTMLDivElement>;
  onReopenSummary: (item: HistoryItem) => void;
}

export function useHistoryDialogFocusAndKeys(opts: UseHistoryDialogFocusAndKeysOptions) {
  const [activeKeyboardIdx, setActiveKeyboardIdx] = createSignal<number>(0);
  let lastFilterSig = '';
  let wasOpen = false;
  let openerEl: HTMLElement | null = null;

  createEffect(() => {
    const len = opts.filtered().length;
    const sig = opts.filterSignature();
    if (!opts.historyOpen()) return;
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

  createEffect(() => {
    const open = opts.historyOpen();
    if (open && !wasOpen) {
      wasOpen = true;
      lastFilterSig = opts.filterSignature();
      setActiveKeyboardIdx(opts.filtered().length > 0 ? 0 : -1);
      openerEl =
        typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const raf = requestAnimationFrame(() => {
        try {
          opts.getSearchInputEl()?.focus();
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

  const activeKeyboardItem = createMemo(() => {
    const list = opts.filtered();
    const idx = activeKeyboardIdx();
    return idx >= 0 && idx < list.length ? list[idx] : null;
  });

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
    const list = opts.filtered();
    if (action.action === 'move') {
      e.preventDefault();
      e.stopPropagation();
      if (list.length === 0) return;
      const nextIdx = stepHistorySelectionIndex(activeKeyboardIdx(), list.length, action.delta);
      setActiveKeyboardIdx(nextIdx);
      const nextItem = list[nextIdx];
      if (nextItem) {
        try {
          opts.cardRefs.get(nextItem.id)?.scrollIntoView?.({ block: 'nearest' });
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
      opts.onReopenSummary(targetItem);
    }
  };

  return { activeKeyboardIdx, activeKeyboardItem, handleHistoryKeyDown };
}
