import { createSignal } from 'solid-js';
import {
  DEFAULT_CHAT_DRAWER_WIDTH,
  MAX_CHAT_DRAWER_WIDTH,
  MIN_CHAT_DRAWER_WIDTH,
  clampChatDrawerWidth
} from '../../utils/chat-drawer';

export interface UseChatDrawerResizeOptions {
  drawerWidth: () => number;
  onResizeDrawerWidth: (nextWidth: number) => void;
}

export function useChatDrawerResize(options: UseChatDrawerResizeOptions) {
  const [isResizing, setIsResizing] = createSignal(false);
  let dragStartX = 0;
  let dragStartWidth = DEFAULT_CHAT_DRAWER_WIDTH;

  const getMaxAllowedWidth = () =>
    typeof window !== 'undefined'
      ? Math.max(MIN_CHAT_DRAWER_WIDTH, Math.min(MAX_CHAT_DRAWER_WIDTH, Math.floor(window.innerWidth - 32)))
      : MAX_CHAT_DRAWER_WIDTH;

  const effectiveDrawerWidth = () =>
    clampChatDrawerWidth(
      options.drawerWidth(),
      typeof window !== 'undefined' ? window.innerWidth : undefined
    );

  const handleResizePointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragStartX = e.clientX;
    dragStartWidth = effectiveDrawerWidth();
    setIsResizing(true);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors in synthetic test environments
    }
  };

  const handleResizePointerMove = (e: PointerEvent) => {
    if (!isResizing()) return;
    const delta = dragStartX - e.clientX;
    options.onResizeDrawerWidth(dragStartWidth + delta);
  };

  const handleResizePointerEnd = (e: PointerEvent) => {
    if (!isResizing()) return;
    setIsResizing(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
  };

  const handleResizeKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 64 : 24;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      options.onResizeDrawerWidth(effectiveDrawerWidth() + step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      options.onResizeDrawerWidth(effectiveDrawerWidth() - step);
    } else if (e.key === 'Home' || e.key === 'Enter' || e.key === '0') {
      e.preventDefault();
      e.stopPropagation();
      options.onResizeDrawerWidth(DEFAULT_CHAT_DRAWER_WIDTH);
    }
  };

  const resetDrawerWidth = () => {
    options.onResizeDrawerWidth(DEFAULT_CHAT_DRAWER_WIDTH);
  };

  return {
    isResizing,
    getMaxAllowedWidth,
    effectiveDrawerWidth,
    handleResizePointerDown,
    handleResizePointerMove,
    handleResizePointerEnd,
    handleResizeKeyDown,
    resetDrawerWidth
  };
}
