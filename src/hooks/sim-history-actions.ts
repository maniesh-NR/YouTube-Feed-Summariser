import { batch } from 'solid-js';
import {
  hasPodcastUserInteractions,
  type PodcastEpisode
} from '../utils/userscript-helpers';
import type { ChatTurn, HistoryItem } from '../components/SimulatorTypes';
import {
  clearSimHistoryCache,
  deleteSimCachedVideo,
  getBrowserLocalStorage
} from '../utils/simulator-storage';
import type { SimConfirmDialogSpec } from './useSimWindowLifecycle';

export interface SimHistoryActionsParams {
  openWindowsRef: {
    current: Record<
      string,
      { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
    >;
  };
  closedSummaries: () => HistoryItem[];
  setClosedSummaries: (
    updater: HistoryItem[] | ((prev: HistoryItem[]) => HistoryItem[])
  ) => void;
  setPinnedHistoryIds?: (updater: string[] | ((prev: string[]) => string[])) => void;
  setPodcastEpisodes: (
    updater:
      | Record<string, PodcastEpisode | null>
      | ((prev: Record<string, PodcastEpisode | null>) => Record<string, PodcastEpisode | null>)
  ) => void;
  setConversationTurns: (
    updater:
      | { [id: string]: ChatTurn[] }
      | ((prev: { [id: string]: ChatTurn[] }) => { [id: string]: ChatTurn[] })
  ) => void;
  setComposerText: (
    updater:
      | { [id: string]: string }
      | ((prev: { [id: string]: string }) => { [id: string]: string })
  ) => void;
  confirmDialog: () => SimConfirmDialogSpec | null;
  setConfirmDialog: (val: SimConfirmDialogSpec | null) => void;
  confirmTriggerElRef: { current: HTMLElement | null };
  announceLive: (msg: string) => void;
}

export function createSimHistoryActions(params: SimHistoryActionsParams) {
  const deleteFromHistory = (id: string) => {
    deleteSimCachedVideo(getBrowserLocalStorage(), id);
    params.setClosedSummaries((prev) => prev.filter((item) => item.id !== id));
    params.setPinnedHistoryIds?.((prev) => prev.filter((x) => x !== id));
    if (!params.openWindowsRef.current[id]) {
      params.setPodcastEpisodes((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      params.setConversationTurns((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      params.setComposerText((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const bulkDeleteFromHistory = (
    ids: string[],
    triggerEl?: HTMLElement | null,
    onDeleted?: (deletedIds: string[]) => void
  ) => {
    const cleanIds = Array.from(
      new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean))
    );
    if (params.confirmDialog() || cleanIds.length === 0) return;
    const existingSet = new Set(params.closedSummaries().map((item) => item.id));
    const targets = cleanIds.filter((id) => existingSet.has(id));
    if (targets.length === 0) return;
    params.confirmTriggerElRef.current =
      triggerEl || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    params.setConfirmDialog({
      title: `Delete ${targets.length} Selected Summar${targets.length === 1 ? 'y' : 'ies'}?`,
      message: `Remove ${targets.length} selected cached summar${targets.length === 1 ? 'y' : 'ies'} from history? Open windows will remain.`,
      confirmLabel: `Delete (${targets.length})`,
      cancelLabel: 'Cancel',
      danger: true,
      onConfirm: () => {
        const storage = getBrowserLocalStorage();
        const targetSet = new Set(targets);
        batch(() => {
          for (const id of targets) {
            deleteSimCachedVideo(storage, id);
          }
          params.setClosedSummaries((prev) => prev.filter((item) => !targetSet.has(item.id)));
          params.setPinnedHistoryIds?.((prev) => prev.filter((id) => !targetSet.has(id)));
          params.setPodcastEpisodes((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const id of targets) {
              if (!params.openWindowsRef.current[id] && next[id]) {
                delete next[id];
                changed = true;
              }
            }
            return changed ? next : prev;
          });
          params.setConversationTurns((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const id of targets) {
              if (!params.openWindowsRef.current[id] && next[id]) {
                delete next[id];
                changed = true;
              }
            }
            return changed ? next : prev;
          });
          params.setComposerText((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const id of targets) {
              if (!params.openWindowsRef.current[id] && next[id]) {
                delete next[id];
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        });
        onDeleted?.(targets);
        params.announceLive(
          `Deleted ${targets.length} selected summar${targets.length === 1 ? 'y' : 'ies'} from history`
        );
      }
    });
  };

  const clearAllHistory = (triggerEl?: HTMLElement | null) => {
    if (params.confirmDialog() || params.closedSummaries().length === 0) return;
    params.confirmTriggerElRef.current =
      triggerEl || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    params.setConfirmDialog({
      title: 'Clear All History?',
      message: 'Clear all cached summaries? Open windows will remain.',
      confirmLabel: 'Clear All History',
      cancelLabel: 'Cancel',
      danger: true,
      onConfirm: () => {
        const openIds = Object.keys(params.openWindowsRef.current);
        const clearRes = clearSimHistoryCache(getBrowserLocalStorage(), openIds);
        params.setClosedSummaries([]);
        params.setPinnedHistoryIds?.([]);
        params.setPodcastEpisodes((prev) => {
          const next: Record<string, PodcastEpisode | null> = {};
          for (const [vid, ep] of Object.entries(prev)) {
            if (!ep) continue;
            if (params.openWindowsRef.current[vid] || hasPodcastUserInteractions(ep)) {
              next[vid] = ep;
            }
          }
          return next;
        });
        if (clearRes.preservedProtectedPodCount > 0 || clearRes.preservedOpenCount > 0) {
          params.announceLive(
            `Cleared closed cached summaries (kept ${clearRes.preservedOpenCount} open window item(s) and ${clearRes.preservedProtectedPodCount} Q&A podcast(s))`
          );
        } else {
          params.announceLive('Cleared all cached summaries');
        }
      }
    });
  };

  return {
    deleteFromHistory,
    bulkDeleteFromHistory,
    clearAllHistory
  };
}
