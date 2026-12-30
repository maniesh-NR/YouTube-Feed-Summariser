import { createEffect, createMemo, createSignal, on } from 'solid-js';
import {
  computeDefaultHistoryBounds,
  computeDefaultQuickMenuBounds
} from '../utils/simulator-title-synth';
import {
  computeTieredOverlayZIndex,
  normalizeHistoryPageScope,
  normalizeHistoryTabVisibility,
  normalizePinnedHistoryIds,
  togglePinnedHistoryId,
  type HistoryPageScope,
  type HistoryTabVisibility,
  type ResponseRatingRecord,
  type WindowBounds
} from '../utils/userscript-helpers';
import {
  MOCK_VIDEOS,
  type HistoryItem,
  type MockVideo
} from '../components/SimulatorTypes';
import {
  getBrowserLocalStorage,
  loadSimClosedSummaries,
  runSimStorageMigration,
  safeSimSetString
} from '../utils/simulator-storage';

export interface ChatVideoContextCandidate {
  videoId: string;
  title: string;
  channel?: string;
  summary: string;
  source: 'open' | 'cached';
}

export interface UseSimOverlayAndHistoryStateParams {
  openWindows: () => Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>;
  focusedVideoId: () => string | null;
  effectiveVideos: () => MockVideo[];
}

export function useSimOverlayAndHistoryState(params: UseSimOverlayAndHistoryStateParams) {
  const [historyBounds, setHistoryBounds] = createSignal<WindowBounds>((() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return computeDefaultHistoryBounds(vw, vh);
  })());

  const [quickMenuBounds, setQuickMenuBounds] = createSignal<WindowBounds>((() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return computeDefaultQuickMenuBounds(vw, vh);
  })());

  const [historyZIndex, setHistoryZIndex] = createSignal((() => computeTieredOverlayZIndex('history', 0, 'simulator'))());
  const [quickMenuZIndex, setQuickMenuZIndex] = createSignal((() => computeTieredOverlayZIndex('quick_menu', 0, 'simulator'))());
  const [settingsZIndex, setSettingsZIndex] = createSignal((() => computeTieredOverlayZIndex('settings_modal', 0, 'simulator'))());

  const windowZOffsetRef = { current: 0 };
  const overlayZOffsetRef = { current: 0 };

  const bumpQuickMenuZIndex = () => {
    overlayZOffsetRef.current = (overlayZOffsetRef.current + 1) % 10;
    setQuickMenuZIndex(computeTieredOverlayZIndex('quick_menu', overlayZOffsetRef.current, 'simulator'));
  };

  const bumpHistoryZIndex = () => {
    overlayZOffsetRef.current = (overlayZOffsetRef.current + 1) % 20;
    setHistoryZIndex(computeTieredOverlayZIndex('history', overlayZOffsetRef.current, 'simulator'));
  };

  const bumpSettingsZIndex = () => {
    overlayZOffsetRef.current = (overlayZOffsetRef.current + 1) % 20;
    setSettingsZIndex(computeTieredOverlayZIndex('settings_modal', overlayZOffsetRef.current, 'simulator'));
  };

  const [historyTabVisibility, setHistoryTabVisibility] = createSignal<HistoryTabVisibility>((() => {
    try {
      return normalizeHistoryTabVisibility(getBrowserLocalStorage()?.getItem('yt_history_tab_visibility') ?? null);
    } catch {
      return 'always';
    }
  })());
  createEffect(on(() => [historyTabVisibility()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_history_tab_visibility', historyTabVisibility());
  }));

  const [showHistoryBottomTab, setShowHistoryBottomTab] = createSignal<boolean>((() => {
    try {
      return getBrowserLocalStorage()?.getItem('yt_show_history_bottom_tab') !== 'false';
    } catch {
      return true;
    }
  })());
  createEffect(on(() => [showHistoryBottomTab()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_show_history_bottom_tab', String(showHistoryBottomTab()));
  }));

  const [historyPageScope, setHistoryPageScope] = createSignal<HistoryPageScope>((() => {
    try {
      return normalizeHistoryPageScope(getBrowserLocalStorage()?.getItem('yt_history_page_scope') ?? null);
    } catch {
      return 'all_pages';
    }
  })());
  createEffect(on(() => [historyPageScope()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_history_page_scope', historyPageScope());
  }));

  const [currentSimPage, setCurrentSimPage] = createSignal<string>((() => {
    try {
      return getBrowserLocalStorage()?.getItem('yt_sim_current_page') || '/';
    } catch {
      return '/';
    }
  })());
  createEffect(on(() => [currentSimPage()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_sim_current_page', currentSimPage());
  }));

  const [responseRatings, setResponseRatings] = createSignal<Record<string, ResponseRatingRecord>>((() => {
    try {
      const raw = getBrowserLocalStorage()?.getItem('yt_response_ratings');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })());
  const [openRatingNoteKey, setOpenRatingNoteKey] = createSignal<string | null>(null);
  createEffect(on(() => [responseRatings()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_response_ratings', JSON.stringify(responseRatings()));
  }));

  const [historyOpen, setHistoryOpen] = createSignal(false);
  createEffect(on(() => [historyOpen()], () => {
    if (historyOpen()) {
      bumpHistoryZIndex();
    }
  }));
  const [historySearch, setHistorySearch] = createSignal('');
  const [pinnedHistoryIds, setPinnedHistoryIds] = createSignal<string[]>((() => {
    try {
      const raw = getBrowserLocalStorage()?.getItem('yt_history_pinned_ids');
      return raw ? normalizePinnedHistoryIds(JSON.parse(raw)) : [];
    } catch {
      return [];
    }
  })());
  createEffect(on(() => [pinnedHistoryIds()], () => {
    safeSimSetString(
      getBrowserLocalStorage(),
      'yt_history_pinned_ids',
      JSON.stringify(normalizePinnedHistoryIds(pinnedHistoryIds()))
    );
  }));
  const togglePinHistoryId = (videoId: string): boolean => {
    let nextPinned = false;
    setPinnedHistoryIds((prev) => {
      const res = togglePinnedHistoryId(prev, videoId);
      nextPinned = res.pinned;
      return res.pinnedIds;
    });
    return nextPinned;
  };

  const storageBootResultRef = { current: null } as { current: ReturnType<typeof runSimStorageMigration> | null };
  if (storageBootResultRef.current === null) {
    const defaultSeedItem: HistoryItem = {
      id: 'D_fusion_breakthrough',
      title: 'Solid-State Sodium Batteries: Replacing Lithium at Scale',
      channel: 'Energy Frontiers',
      views: '890K views • 1 week ago',
      duration: '14:05',
      mode: 'summary',
      model: 'gemini-3.8-flash',
      persona: 'executive',
      summary: MOCK_VIDEOS[4].summary,
      transcript: MOCK_VIDEOS[4].transcript,
      timestamp: Date.now() - 3600000 * 4
    };
    storageBootResultRef.current = runSimStorageMigration(getBrowserLocalStorage(), [], defaultSeedItem);
  }

  const [closedSummaries, setClosedSummaries] = createSignal<HistoryItem[]>((() => {
    const storage = getBrowserLocalStorage();
    if (!storage) {
      return [
        {
          id: 'D_fusion_breakthrough',
          title: 'Solid-State Sodium Batteries: Replacing Lithium at Scale',
          channel: 'Energy Frontiers',
          views: '890K views • 1 week ago',
          duration: '14:05',
          mode: 'summary',
          model: 'gemini-3.8-flash',
          persona: 'executive',
          summary: MOCK_VIDEOS[4].summary,
          transcript: MOCK_VIDEOS[4].transcript,
          timestamp: Date.now() - 3600000 * 4
        }
      ];
    }
    return loadSimClosedSummaries(storage, [], { reconcile: false }).items;
  })());

  const activeChatWindowVideoId = createMemo(() => {
    const windows = params.openWindows();
    const focused = params.focusedVideoId();
    return focused && windows[focused] ? focused : Object.keys(windows)[0] || null;
  });

  const chatVideoContextCandidates = createMemo(() => {
    const windows = params.openWindows();
    const videos = params.effectiveVideos();
    const out: ChatVideoContextCandidate[] = [];
    const seen = new Set<string>();
    for (const vidId of Object.keys(windows)) {
      const vid = videos.find((v) => v.id === vidId);
      if (!vid || seen.has(vid.id)) continue;
      seen.add(vid.id);
      out.push({
        videoId: vid.id,
        title: vid.aiTitle || vid.originalTitle || vid.title,
        channel: vid.channel,
        summary: vid.summary,
        source: 'open'
      });
    }
    for (const item of closedSummaries()) {
      if (!item?.id || seen.has(item.id) || !item.summary) continue;
      seen.add(item.id);
      out.push({
        videoId: item.id,
        title: item.title,
        channel: item.channel,
        summary: item.summary,
        source: 'cached'
      });
    }
    return out;
  });

  return {
    historyBounds,
    setHistoryBounds,
    quickMenuBounds,
    setQuickMenuBounds,
    historyZIndex,
    quickMenuZIndex,
    settingsZIndex,
    windowZOffsetRef,
    bumpQuickMenuZIndex,
    bumpHistoryZIndex,
    bumpSettingsZIndex,
    historyTabVisibility,
    setHistoryTabVisibility,
    showHistoryBottomTab,
    setShowHistoryBottomTab,
    historyPageScope,
    setHistoryPageScope,
    currentSimPage,
    setCurrentSimPage,
    responseRatings,
    setResponseRatings,
    openRatingNoteKey,
    setOpenRatingNoteKey,
    historyOpen,
    setHistoryOpen,
    historySearch,
    setHistorySearch,
    pinnedHistoryIds,
    setPinnedHistoryIds,
    togglePinHistoryId,
    storageBootResultRef,
    closedSummaries,
    setClosedSummaries,
    activeChatWindowVideoId,
    chatVideoContextCandidates
  };
}
