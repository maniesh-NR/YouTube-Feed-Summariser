import { batch } from 'solid-js';
import {
  DIALOG_Z_INDEX_TIERS,
  buildDefaultPodcastHosts,
  clampPitch,
  computeDefaultWindowBounds,
  computeTieredOverlayZIndex,
  shouldStopPlaybackOnMinimize
} from '../utils/userscript-helpers';
import type { HistoryItem, MockVideo } from '../components/SimulatorTypes';
import {
  getBrowserLocalStorage,
  loadSimClosedSummaries,
  loadSimPodcastEpisode,
  saveSimClosedSummary
} from '../utils/simulator-storage';
import { createSimHistoryActions } from './sim-history-actions';
import { createSimWindowLayoutActions } from './sim-window-layout';
import type {
  SimConfirmDialogSpec,
  UseSimWindowLifecycleParams
} from './sim-window-lifecycle-types';

export type { SimConfirmDialogSpec, UseSimWindowLifecycleParams };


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

  const { deleteFromHistory, bulkDeleteFromHistory, clearAllHistory } =
    createSimHistoryActions(params);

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

  const { snapSingleWindow, tileOpenWindows } = createSimWindowLayoutActions({
    openWindows: params.openWindows,
    setOpenWindows: params.setOpenWindows,
    focusedVideoId: params.focusedVideoId,
    windowZIndices: params.windowZIndices,
    setWindowBounds: params.setWindowBounds,
    setWindowSizeMap: params.setWindowSizeMap,
    viewportSize: params.viewportSize,
    focusWindow,
    showTtsToast: params.showTtsToast,
    announceLive: params.announceLive
  });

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
