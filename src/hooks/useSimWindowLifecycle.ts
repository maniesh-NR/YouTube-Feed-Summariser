import { batch } from 'solid-js';
import {
  DIALOG_Z_INDEX_TIERS,
  buildDefaultPodcastHosts,
  clampPitch,
  computeDefaultWindowBounds,
  computeSnapWindowBounds,
  computeTieredOverlayZIndex,
  computeTiledWindowLayouts,
  hasPodcastUserInteractions,
  shouldStopPlaybackOnMinimize,
  type PodcastEpisode,
  type PodcastHost,
  type SummaryPersona,
  type WindowBounds,
  type WindowSnapPreset,
  type WindowTilingLayout
} from '../utils/userscript-helpers';
import type { ChatTurn, HistoryItem, MockVideo } from '../components/SimulatorTypes';
import type { SummaryDefaultOpts } from '../components/SettingsModal';
import {
  clearSimHistoryCache,
  deleteSimCachedVideo,
  getBrowserLocalStorage,
  loadSimClosedSummaries,
  loadSimPodcastEpisode,
  saveSimClosedSummary
} from '../utils/simulator-storage';

export interface SimConfirmDialogSpec {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface UseSimWindowLifecycleParams {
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
  openWindowsRef: {
    current: Record<
      string,
      { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
    >;
  };
  focusedVideoId: () => string | null;
  setFocusedVideoId: (val: string | null) => void;
  setFocusAnimatingVideoId: (
    updater: string | null | ((cur: string | null) => string | null)
  ) => void;
  focusAnimTimerRef: { current: number | null };
  windowZIndices: () => Record<string, number>;
  setWindowZIndices: (
    updater:
      | Record<string, number>
      | ((prev: Record<string, number>) => Record<string, number>)
  ) => void;
  windowZOffsetRef: { current: number };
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
  effectiveVideos: () => MockVideo[];
  defaultSummaryModel: () => string;
  defaultSummarySource: () => 'video' | 'text';
  summaryDefaults: () => SummaryDefaultOpts;
  defaultTtsVoice: () => string;
  defaultTtsRate: () => number;
  defaultTtsVolume: () => number;
  defaultTtsPitch: () => number;
  defaultSkipSilence: () => boolean;
  defaultSyncYouTubeTheme: () => boolean;
  defaultReadabilityTheme: () => 'system' | 'light' | 'sepia' | 'dark';
  simulatedYouTubeTheme: () => 'dark' | 'light';
  defaultPodcastHostCount: () => number;
  defaultPodcastHosts: () => PodcastHost[];
  defaultPodcastRate: () => number;
  continueAudioOnMinimize: () => boolean;
  windowModels: () => { [id: string]: string };
  windowPersonas: () => Record<string, SummaryPersona>;
  summaryPersona: () => SummaryPersona;
  composerText: () => { [id: string]: string };
  conversationTurns?: () => Record<string, ChatTurn[]>;
  factCheckResults?: () => Record<string, unknown>;
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  ttsToastTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  setWindowModels: (updater: (prev: { [id: string]: string }) => { [id: string]: string }) => void;
  setComposerModel: (updater: (prev: { [id: string]: string }) => { [id: string]: string }) => void;
  setTranscriptModes: (updater: (prev: { [id: string]: 'fast' | 'deep' }) => { [id: string]: 'fast' | 'deep' }) => void;
  setSelectedVoice: (updater: (prev: { [id: string]: string }) => { [id: string]: string }) => void;
  setTtsState: (
    updater: (prev: { [id: string]: { status: 'idle' | 'playing' | 'paused'; rate: number } }) => {
      [id: string]: { status: 'idle' | 'playing' | 'paused'; rate: number };
    }
  ) => void;
  setTtsVolume: (updater: (prev: { [id: string]: number }) => { [id: string]: number }) => void;
  setTtsPitch: (updater: (prev: { [id: string]: number }) => { [id: string]: number }) => void;
  setSkipSilence: (updater: (prev: { [id: string]: boolean }) => { [id: string]: boolean }) => void;
  setSyncYouTubeTheme: (updater: (prev: { [id: string]: boolean }) => { [id: string]: boolean }) => void;
  setReadabilityTheme: (
    updater: (prev: { [id: string]: 'system' | 'light' | 'sepia' | 'dark' }) => {
      [id: string]: 'system' | 'light' | 'sepia' | 'dark';
    }
  ) => void;
  setPodcastHostCount: (updater: (prev: Record<string, number>) => Record<string, number>) => void;
  setPodcastHostsMap: (updater: (prev: Record<string, PodcastHost[]>) => Record<string, PodcastHost[]>) => void;
  setPodcastRate: (updater: (prev: Record<string, number>) => Record<string, number>) => void;
  setActiveMenuId: (val: string | null) => void;
  setComposerText: (
    updater:
      | { [id: string]: string }
      | ((prev: { [id: string]: string }) => { [id: string]: string })
  ) => void;
  setConversationTurns: (
    updater:
      | { [id: string]: ChatTurn[] }
      | ((prev: { [id: string]: ChatTurn[] }) => { [id: string]: ChatTurn[] })
  ) => void;
  setPodcastEpisodes: (
    updater:
      | Record<string, PodcastEpisode | null>
      | ((prev: Record<string, PodcastEpisode | null>) => Record<string, PodcastEpisode | null>)
  ) => void;
  setTtsToasts: (
    updater:
      | Record<string, { message: string; visible: boolean }>
      | ((prev: Record<string, { message: string; visible: boolean }>) => Record<string, { message: string; visible: boolean }>)
  ) => void;
  closedSummaries: () => HistoryItem[];
  setClosedSummaries: (
    updater: HistoryItem[] | ((prev: HistoryItem[]) => HistoryItem[])
  ) => void;
  setPinnedHistoryIds?: (updater: string[] | ((prev: string[]) => string[])) => void;
  setHistoryOpen: (val: boolean) => void;
  confirmDialog: () => SimConfirmDialogSpec | null;
  setConfirmDialog: (val: SimConfirmDialogSpec | null) => void;
  confirmTriggerElRef: { current: HTMLElement | null };
  stopTts: (id: string) => void;
  stopSimPlayback?: (id: string) => void;
  stopPodcastPlayback: (id: string) => void;
  stopVoiceRecognition: (id: string) => void;
  stopPodcastVoiceRecognition: (id: string) => void;
  cancelAllWindowAsyncWorkflows: (videoId: string, clearTranslationResults?: boolean) => void;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
}

export function useSimWindowLifecycle(params: UseSimWindowLifecycleParams) {
  const focusWindow = (id: string) => {
    batch(() => {
      const winBounds = DIALOG_Z_INDEX_TIERS.simulator.floating_window;
      const maxOffset = winBounds.max - winBounds.base;
      params.setWindowZIndices((prev) => {
        if (params.windowZOffsetRef.current < maxOffset) {
          params.windowZOffsetRef.current += 1;
          return {
            ...prev,
            [id]: computeTieredOverlayZIndex('floating_window', params.windowZOffsetRef.current, 'simulator')
          };
        }
        const openKeys = Object.keys(prev).filter((k) => k !== id && params.openWindowsRef.current[k]);
        openKeys.sort((a, b) => (prev[a] || 0) - (prev[b] || 0));
        const renormalized: Record<string, number> = {};
        openKeys.forEach((k, idx) => {
          renormalized[k] = computeTieredOverlayZIndex('floating_window', idx, 'simulator');
        });
        const nextOffset = Math.min(maxOffset, openKeys.length);
        params.windowZOffsetRef.current = nextOffset;
        renormalized[id] = computeTieredOverlayZIndex('floating_window', nextOffset, 'simulator');
        return renormalized;
      });
      params.setFocusedVideoId(id);
      params.setFocusAnimatingVideoId(id);
      if (params.focusAnimTimerRef.current !== null) {
        window.clearTimeout(params.focusAnimTimerRef.current);
      }
      params.focusAnimTimerRef.current = window.setTimeout(() => {
        params.focusAnimTimerRef.current = null;
        params.setFocusAnimatingVideoId((cur) => (cur === id ? null : cur));
      }, 450);
    });
  };

  const ensureWindowBounds = (id: string) => {
    params.setWindowBounds((prev) => {
      if (prev[id]) return prev;
      const existingOpenCount = Object.values(params.openWindows()).filter((w) => !w.minimized).length;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      const computed = computeDefaultWindowBounds({ width: vw, height: vh }, existingOpenCount);
      return { ...prev, [id]: computed };
    });
  };

  const openVideoWindow = (video: MockVideo) => {
    batch(() => {
      ensureWindowBounds(video.id);
      params.setOpenWindows((prev) => ({
        ...prev,
        [video.id]: {
          minimized: false,
          mode: prev[video.id]?.mode || 'summary',
          source: prev[video.id]?.source || params.defaultSummarySource()
        }
      }));
      params.setWindowModels((prev) =>
        prev[video.id] ? prev : { ...prev, [video.id]: params.defaultSummaryModel() }
      );
      params.setComposerModel((prev) =>
        prev[video.id] ? prev : { ...prev, [video.id]: params.defaultSummaryModel() }
      );
      params.setTranscriptModes((prev) =>
        prev[video.id] ? prev : { ...prev, [video.id]: params.summaryDefaults().transcriptMode }
      );
      params.setSelectedVoice((prev) =>
        prev[video.id] ? prev : { ...prev, [video.id]: params.defaultTtsVoice() }
      );
      params.setTtsState((prev) =>
        prev[video.id] ? prev : { ...prev, [video.id]: { status: 'idle', rate: params.defaultTtsRate() } }
      );
      params.setTtsVolume((prev) =>
        prev[video.id] !== undefined ? prev : { ...prev, [video.id]: params.defaultTtsVolume() }
      );
      params.setTtsPitch((prev) =>
        prev[video.id] !== undefined ? prev : { ...prev, [video.id]: clampPitch(params.defaultTtsPitch()) }
      );
      params.setSkipSilence((prev) =>
        prev[video.id] !== undefined ? prev : { ...prev, [video.id]: params.defaultSkipSilence() }
      );
      params.setSyncYouTubeTheme((prev) =>
        prev[video.id] !== undefined ? prev : { ...prev, [video.id]: params.defaultSyncYouTubeTheme() }
      );
      params.setReadabilityTheme((prev) =>
        prev[video.id]
          ? prev
          : {
              ...prev,
              [video.id]: params.defaultSyncYouTubeTheme()
                ? params.simulatedYouTubeTheme()
                : params.defaultReadabilityTheme()
            }
      );
      params.setPodcastHostCount((prev) =>
        prev[video.id] !== undefined ? prev : { ...prev, [video.id]: params.defaultPodcastHostCount() }
      );
      params.setPodcastHostsMap((prev) =>
        prev[video.id]
          ? prev
          : {
              ...prev,
              [video.id]: buildDefaultPodcastHosts(
                params.defaultPodcastHostCount(),
                params.defaultPodcastHosts()
              )
            }
      );
      params.setPodcastRate((prev) =>
        prev[video.id] !== undefined ? prev : { ...prev, [video.id]: params.defaultPodcastRate() }
      );
      focusWindow(video.id);
      params.setActiveMenuId(null);
      try {
        const saved = localStorage.getItem('yt_summariser_draft_' + video.id);
        if (saved && !params.composerText()[video.id]) {
          params.setComposerText((prev) => ({ ...prev, [video.id]: saved }));
        }
        const savedChat = localStorage.getItem('yt_summariser_chat_' + video.id);
        if (savedChat !== null) {
          const parsedChat = JSON.parse(savedChat);
          if (Array.isArray(parsedChat)) {
            params.setConversationTurns((prev) => ({ ...prev, [video.id]: parsedChat }));
          }
        }
        if (!params.podcastEpisodesRef.current[video.id]) {
          const savedPod = loadSimPodcastEpisode(getBrowserLocalStorage(), video.id);
          if (savedPod.episode) {
            params.setPodcastEpisodes((prev) => ({ ...prev, [video.id]: savedPod.episode }));
          }
        }
      } catch {}
    });
  };

  const closeWindow = (id: string) => {
    batch(() => {
      params.stopTts(id);
      params.stopSimPlayback?.(id);
      params.stopPodcastPlayback(id);
      params.stopVoiceRecognition(id);
      params.stopPodcastVoiceRecognition(id);
      params.cancelAllWindowAsyncWorkflows(id, true);
      if (params.ttsToastTimersRef.current[id]) {
        clearTimeout(params.ttsToastTimersRef.current[id]);
        delete params.ttsToastTimersRef.current[id];
      }
      params.setTtsToasts((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      const video = params.effectiveVideos().find((v) => v.id === id);
      const win = params.openWindows()[id];
      const remainingOpenIds = Object.keys(params.openWindowsRef.current).filter((k) => k !== id);
      if (video) {
        const savedTurns = params.conversationTurns?.()?.[id];
        const hasFact = Boolean(params.factCheckResults?.()?.[id] || video.factCheck);
        const hasVis = Boolean(
          !video.noBestStandoutFrame || /\[\[(?:FRAME|IMG|GEN|IMAGE)\s+/i.test(video.summary || '')
        );
        const nextHistoryItem: HistoryItem = {
          id: video.id,
          title: video.title,
          channel: video.channel,
          views: video.views,
          duration: video.duration,
          mode: win?.mode || 'summary',
          model: params.windowModels()[id] || 'gemini-3.8-flash',
          persona: params.windowPersonas()[id] || params.summaryPersona(),
          summary: video.summary,
          transcript: video.transcript,
          timestamp: Date.now(),
          ...(Array.isArray(savedTurns) && savedTurns.length > 0 ? { turns: savedTurns } : {}),
          ...(hasFact ? { hasFactCheck: true } : {}),
          ...(hasVis ? { hasVisuals: true } : {})
        };
        const storage = getBrowserLocalStorage();
        const saveRes = saveSimClosedSummary(storage, nextHistoryItem, remainingOpenIds);
        if (saveRes.ok && storage) {
          params.setClosedSummaries(
            loadSimClosedSummaries(storage, remainingOpenIds, { reconcile: false }).items
          );
        } else {
          params.setClosedSummaries((prev) => {
            const filtered = prev.filter((item) => item.id !== id);
            return [nextHistoryItem, ...filtered];
          });
          if (saveRes.reason === 'quota_exceeded' || saveRes.reason === 'oversized_entry') {
            params.announceLive(
              'History entry kept for current session (browser storage full or limit reached)'
            );
          }
        }
      }
      params.setOpenWindows((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (params.focusedVideoId() === id) {
        const remaining = Object.entries(params.openWindows())
          .filter(([k, w]) => k !== id && !w.minimized)
          .sort(([a], [b]) => (params.windowZIndices()[b] || 0) - (params.windowZIndices()[a] || 0));
        params.setFocusedVideoId(remaining[0]?.[0] || null);
      }
    });
  };

  const reopenSummary = (item: HistoryItem) => {
    batch(() => {
      ensureWindowBounds(item.id);
      params.setOpenWindows((prev) => ({
        ...prev,
        [item.id]: { minimized: false, mode: item.mode, source: 'video' }
      }));
      try {
        const savedChat = localStorage.getItem('yt_summariser_chat_' + item.id);
        if (savedChat !== null) {
          const parsedChat = JSON.parse(savedChat);
          if (Array.isArray(parsedChat)) {
            params.setConversationTurns((prev) => ({ ...prev, [item.id]: parsedChat }));
          }
        }
        const savedDraft = localStorage.getItem('yt_summariser_draft_' + item.id);
        if (savedDraft) {
          params.setComposerText((prev) => ({ ...prev, [item.id]: savedDraft }));
        }
        if (!params.podcastEpisodesRef.current[item.id]) {
          const savedPod = loadSimPodcastEpisode(getBrowserLocalStorage(), item.id);
          if (savedPod.episode) {
            params.setPodcastEpisodes((prev) => ({ ...prev, [item.id]: savedPod.episode }));
          }
        }
      } catch {}
      focusWindow(item.id);
      params.setHistoryOpen(false);
    });
  };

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

  const minimizeWindow = (id: string) => {
    batch(() => {
      if (shouldStopPlaybackOnMinimize(params.continueAudioOnMinimize(), false)) {
        params.stopTts(id);
        params.stopPodcastPlayback(id);
      }
      const video = params.effectiveVideos().find((v) => v.id === id);
      params.setOpenWindows((prev) => ({
        ...prev,
        [id]: { ...prev[id], minimized: true }
      }));
      params.announceLive(`Minimized summary window: ${video?.title || id}`);
      if (params.focusedVideoId() === id) {
        const remaining = Object.entries(params.openWindows())
          .filter(([k, w]) => k !== id && !w.minimized)
          .sort(([a], [b]) => (params.windowZIndices()[b] || 0) - (params.windowZIndices()[a] || 0));
        params.setFocusedVideoId(remaining[0]?.[0] || null);
      }
    });
  };

  const maximizeWindow = (id: string) => {
    batch(() => {
      const video = params.effectiveVideos().find((v) => v.id === id);
      ensureWindowBounds(id);
      params.setOpenWindows((prev) => ({
        ...prev,
        [id]: { ...prev[id], minimized: false }
      }));
      focusWindow(id);
      params.announceLive(`Restored summary window: ${video?.title || id}`);
    });
  };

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
      focusWindow(id);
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
        focusWindow(primaryId);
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
    focusWindow,
    ensureWindowBounds,
    openVideoWindow,
    closeWindow,
    reopenSummary,
    deleteFromHistory,
    bulkDeleteFromHistory,
    clearAllHistory,
    minimizeWindow,
    maximizeWindow,
    snapSingleWindow,
    tileOpenWindows
  };
}
