import { batch } from 'solid-js';
import {
  computeSnapWindowBounds,
  computeTiledWindowLayouts,
  type WindowBounds,
  type WindowSnapPreset,
  type WindowTilingLayout
} from '../utils/userscript-helpers';

export interface SimWindowLayoutParams {
  openWindows: () => Record<
    string,
    { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
  >;
  setOpenWindows: (
    updater:
      | Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>
      | ((
          prev: Record<
            string,
            { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
          >
        ) => Record<
          string,
          { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
        >)
  ) => void;
  focusedVideoId: () => string | null;
  windowZIndices: () => Record<string, number>;
  setWindowBounds: (
    updater:
      | Record<string, WindowBounds>
      | ((prev: Record<string, WindowBounds>) => Record<string, WindowBounds>)
  ) => void;
  setWindowSizeMap: (
    updater:
      | Record<string, { width: number; height: number }>
      | ((prev: Record<string, { width: number; height: number }>) => Record<string, { width: number; height: number }>)
  ) => void;
  viewportSize: () => { width: number; height: number };
  focusWindow: (id: string) => void;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
}

export function createSimWindowLayoutActions(params: SimWindowLayoutParams) {
  const snapSingleWindow = (id: string, preset: WindowSnapPreset) => {
    batch(() => {
      const vp = params.viewportSize();
      const snapped = computeSnapWindowBounds(preset, vp);
      params.setOpenWindows((prev) =>
        prev[id] ? { ...prev, [id]: { ...prev[id], minimized: false } } : prev
      );
      params.setWindowBounds((prev) => ({ ...prev, [id]: snapped }));
      params.setWindowSizeMap((prev) => ({
        ...prev,
        [id]: { width: snapped.width, height: snapped.height }
      }));
      params.focusWindow(id);
      params.showTtsToast(`Snapped window (${preset})`, id);
      params.announceLive(`Snapped summary window ${preset}`);
    });
  };

  const tileOpenWindows = (layout: WindowTilingLayout) => {
    batch(() => {
      const entries = Object.entries(params.openWindows());
      if (entries.length === 0) return;
      const visibleIds = entries.filter(([, w]) => !w.minimized).map(([id]) => id);
      const targetIds = visibleIds.length >= 2 ? visibleIds : entries.map(([id]) => id);
      const zMap = params.windowZIndices();
      const focused = params.focusedVideoId();
      targetIds.sort((a, b) => {
        if (a === focused) return -1;
        if (b === focused) return 1;
        return (zMap[b] || 0) - (zMap[a] || 0);
      });

      const vp = params.viewportSize();
      const tiled = computeTiledWindowLayouts(targetIds, layout, vp);
      params.setOpenWindows((prev) => {
        const next = { ...prev };
        for (const id of targetIds) {
          if (next[id]) next[id] = { ...next[id], minimized: false };
        }
        return next;
      });
      params.setWindowBounds((prev) => ({ ...prev, ...tiled }));
      params.setWindowSizeMap((prev) => {
        const next = { ...prev };
        for (const [id, b] of Object.entries(tiled)) {
          next[id] = { width: b.width, height: b.height };
        }
        return next;
      });
      const primaryId = targetIds[0];
      if (primaryId) {
        params.focusWindow(primaryId);
        const labelMap: Record<WindowTilingLayout, string> = {
          split_2: 'Side-by-Side',
          grid_2x2: '2×2 Grid',
          focus_stack: 'Focus + Stack',
          cascade: 'Cascade Deck'
        };
        params.showTtsToast(`Tiled ${targetIds.length} windows (${labelMap[layout]})`, primaryId);
        params.announceLive(`Tiled ${targetIds.length} windows in ${labelMap[layout]} layout`);
      }
    });
  };

  return {
    snapSingleWindow,
    tileOpenWindows
  };
}
