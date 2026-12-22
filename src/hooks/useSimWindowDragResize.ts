import { onCleanup, onMount } from 'solid-js';
import {
  applyKeyboardWindowAdjustment,
  clampWindowBounds,
  type ResizeDirection,
  type WindowBounds
} from '../utils/userscript-helpers';

export type DragResizeTargetKind = 'video' | 'history' | 'quickMenu' | 'settings';

interface DragResizeState {
  targetKind: DragResizeTargetKind;
  type: 'drag' | 'resize';
  videoId?: string;
  dir?: ResizeDirection;
  startX: number;
  startY: number;
  startBounds: WindowBounds;
}

interface OverlayBoundsAccess {
  minWidth: number;
  minHeight: number;
  getBounds: () => WindowBounds;
  setBounds: (bounds: WindowBounds) => void;
  onFocus: () => void;
}

type Setter<T> = (val: T | ((prev: T) => T)) => void;

interface UseSimWindowDragResizeOptions {
  getViewportSize: () => { width: number; height: number };
  setHistoryBounds: (bounds: WindowBounds) => void;
  setQuickMenuBounds: (bounds: WindowBounds) => void;
  setSettingsBounds: (bounds: WindowBounds) => void;
  setWindowBounds: Setter<Record<string, WindowBounds>>;
  setWindowSizeMap: Setter<Record<string, { width: number; height: number }>>;
}

function computeNextBoundsFromPointer(state: DragResizeState, clientX: number, clientY: number): WindowBounds {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dx = clientX - state.startX;
  const dy = clientY - state.startY;
  const s = state.startBounds;
  const minW = state.targetKind === 'quickMenu' ? 240 : state.targetKind === 'settings' ? 360 : 340;
  const minH = state.targetKind === 'quickMenu' ? 200 : state.targetKind === 'settings' ? 340 : 300;

  if (state.type === 'drag') {
    return clampWindowBounds(
      { left: s.left + dx, top: s.top + dy, width: s.width, height: s.height },
      { width: vw, height: vh },
      minW,
      minH
    );
  }

  const dir = state.dir || 'se';
  let nextLeft = s.left;
  let nextTop = s.top;
  let nextWidth = s.width;
  let nextHeight = s.height;
  const marginX = vw < 400 ? 8 : 12;
  const effMinW = Math.min(minW, Math.max(220, vw - marginX * 2));
  const effMinH = Math.min(minH, Math.max(180, vh - 64));

  if (dir.includes('e')) {
    nextWidth = Math.max(effMinW, s.width + dx);
  }
  if (dir.includes('s')) {
    nextHeight = Math.max(effMinH, s.height + dy);
  }
  if (dir.includes('w')) {
    const maxWFromLeft = s.width + Math.max(0, s.left - marginX);
    const proposedW = Math.max(effMinW, Math.min(maxWFromLeft, s.width - dx));
    nextLeft = s.left + (s.width - proposedW);
    nextWidth = proposedW;
  }
  if (dir.includes('n')) {
    const maxHFromTop = s.height + Math.max(0, s.top - 12);
    const proposedH = Math.max(effMinH, Math.min(maxHFromTop, s.height - dy));
    nextTop = s.top + (s.height - proposedH);
    nextHeight = proposedH;
  }

  return clampWindowBounds(
    { left: nextLeft, top: nextTop, width: nextWidth, height: nextHeight },
    { width: vw, height: vh },
    minW,
    minH
  );
}

/**
 * Centralizes pointer drag/resize listeners and keyboard window-movement
 * handler builders for all floating simulator windows and overlay dialogs.
 */
export function useSimWindowDragResize(options: UseSimWindowDragResizeOptions) {
  let dragResizeState: DragResizeState | null = null;

  onMount(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const state = dragResizeState;
      if (!state) return;
      const nextBounds = computeNextBoundsFromPointer(state, e.clientX, e.clientY);

      if (state.targetKind === 'history') {
        options.setHistoryBounds(nextBounds);
      } else if (state.targetKind === 'quickMenu') {
        options.setQuickMenuBounds(nextBounds);
      } else if (state.targetKind === 'settings') {
        options.setSettingsBounds(nextBounds);
      } else if (state.videoId) {
        const vid = state.videoId;
        options.setWindowBounds((prev) => ({ ...prev, [vid]: nextBounds }));
        if (state.type === 'resize') {
          options.setWindowSizeMap((prev) => ({
            ...prev,
            [vid]: { width: nextBounds.width, height: nextBounds.height }
          }));
        }
      }
    };

    const handleMouseUp = () => {
      dragResizeState = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    onCleanup(() => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    });
  });

  const startVideoDrag = (videoId: string, bounds: WindowBounds, onFocus: () => void) => (e: MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select')) return;
    e.preventDefault();
    onFocus();
    dragResizeState = {
      targetKind: 'video',
      type: 'drag',
      videoId,
      startX: e.clientX,
      startY: e.clientY,
      startBounds: bounds
    };
  };

  const startVideoResize =
    (videoId: string, bounds: WindowBounds, onFocus: () => void) =>
    (dir: ResizeDirection) =>
    (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      onFocus();
      dragResizeState = {
        targetKind: 'video',
        type: 'resize',
        videoId,
        dir,
        startX: e.clientX,
        startY: e.clientY,
        startBounds: bounds
      };
    };

  const createVideoResizeKeyDown =
    (videoId: string, bounds: WindowBounds, onFocus: () => void) =>
    (dir: ResizeDirection) =>
    (e: KeyboardEvent) => {
      const adj = applyKeyboardWindowAdjustment(bounds, 'resize', dir, e.key, e.shiftKey, options.getViewportSize());
      if (!adj.handled) return;
      e.preventDefault();
      e.stopPropagation();
      onFocus();
      options.setWindowBounds((prev) => ({ ...prev, [videoId]: adj.bounds }));
      options.setWindowSizeMap((prev) => ({
        ...prev,
        [videoId]: { width: adj.bounds.width, height: adj.bounds.height }
      }));
    };

  const createVideoGripKeyDown =
    (videoId: string, bounds: WindowBounds, onFocus: () => void) => (e: KeyboardEvent) => {
      const adj = applyKeyboardWindowAdjustment(bounds, 'move', null, e.key, e.shiftKey, options.getViewportSize());
      if (!adj.handled) return;
      e.preventDefault();
      e.stopPropagation();
      onFocus();
      options.setWindowBounds((prev) => ({ ...prev, [videoId]: adj.bounds }));
    };

  const createOverlayHandlers = (
    targetKind: Exclude<DragResizeTargetKind, 'video'>,
    access: OverlayBoundsAccess
  ) => {
    const getClamped = () =>
      clampWindowBounds(access.getBounds(), options.getViewportSize(), access.minWidth, access.minHeight);

    return {
      onStartDrag: (e: MouseEvent) => {
        if (e.button !== 0) return;
        if ((e.target as HTMLElement).closest('button, a, input, select')) return;
        e.preventDefault();
        access.onFocus();
        dragResizeState = {
          targetKind,
          type: 'drag',
          startX: e.clientX,
          startY: e.clientY,
          startBounds: getClamped()
        };
      },
      onStartResize: (dir: ResizeDirection) => (e: MouseEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        access.onFocus();
        dragResizeState = {
          targetKind,
          type: 'resize',
          dir,
          startX: e.clientX,
          startY: e.clientY,
          startBounds: getClamped()
        };
      },
      onResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => {
        const adj = applyKeyboardWindowAdjustment(
          getClamped(),
          'resize',
          dir,
          e.key,
          e.shiftKey,
          options.getViewportSize(),
          access.minWidth,
          access.minHeight
        );
        if (!adj.handled) return;
        e.preventDefault();
        e.stopPropagation();
        access.setBounds(adj.bounds);
      },
      onGripKeyDown: (e: KeyboardEvent) => {
        const adj = applyKeyboardWindowAdjustment(
          getClamped(),
          'move',
          null,
          e.key,
          e.shiftKey,
          options.getViewportSize(),
          access.minWidth,
          access.minHeight
        );
        if (!adj.handled) return;
        e.preventDefault();
        e.stopPropagation();
        access.setBounds(adj.bounds);
      }
    };
  };

  return {
    startVideoDrag,
    startVideoResize,
    createVideoResizeKeyDown,
    createVideoGripKeyDown,
    createOverlayHandlers
  };
}
