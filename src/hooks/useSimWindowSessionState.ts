import { createEffect, createSignal, on, onCleanup, onMount } from 'solid-js';
import {
  buildDefaultPodcastHosts,
  normalizeCompactOptionsMap,
  normalizePodcastHostCount,
  normalizeSummaryPersona,
  type PodcastEpisode,
  type PodcastHost,
  type SummaryPersona,
  type SummaryWindowTitleMode,
  type WindowBounds
} from '../utils/userscript-helpers';
import type { ActiveSeekState, FactCheckData, MockVideo } from '../components/SimulatorTypes';
import {
  getBrowserLocalStorage,
  loadAllSimPodcasts,
  safeSimSetString
} from '../utils/simulator-storage';

export function useSimWindowSessionState(announceLive: (msg: string) => void) {
  const [activeTab, setActiveTab] = createSignal<'simulator' | 'code' | 'tests' | 'docs'>('simulator');
  const [openWindows, setOpenWindows] = createSignal<{
    [id: string]: { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' };
  }>({});
  const openWindowsRef: {
    current: Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>;
  } = { current: openWindows() };
  createEffect(() => {
    openWindowsRef.current = openWindows();
  });

  const isMountedRef = { current: true };
  const factCheckSeqRef = { current: {} } as { current: Record<string, number> };
  const factCheckTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const translateSeqRef = { current: {} } as { current: Record<string, number> };
  const translateTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const followUpSeqRef = { current: {} } as { current: Record<string, number> };
  const followUpTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const podcastGenSeqRef = { current: {} } as { current: Record<string, number> };
  const podcastGenTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const podcastInteractSeqRef = { current: {} } as { current: Record<string, number> };
  const podcastInteractTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const miscTimersRef = { current: new Set() } as { current: Set<ReturnType<typeof setTimeout>> };

  const [windowBounds, setWindowBounds] = createSignal<Record<string, WindowBounds>>({});
  const [windowZIndices, setWindowZIndices] = createSignal<Record<string, number>>({});
  const [focusedVideoId, setFocusedVideoId] = createSignal<string | null>(null);
  const [focusAnimatingVideoId, setFocusAnimatingVideoId] = createSignal<string | null>(null);
  const simPlaybackTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setInterval>> };
  const focusAnimTimerRef = { current: null } as { current: number | null };
  onMount(() => {
    onCleanup(() => {
      if (focusAnimTimerRef.current !== null) {
        window.clearTimeout(focusAnimTimerRef.current);
      }
      for (const timer of Object.values(simPlaybackTimersRef.current)) {
        clearInterval(timer);
      }
      simPlaybackTimersRef.current = {};
    });
  });

  const [windowSizeMap, setWindowSizeMap] = createSignal<Record<string, { width: number; height: number }>>({});
  const [headerOverflowOpen, setHeaderOverflowOpen] = createSignal<Record<string, boolean>>({});
  const [compactOptionsExpanded, setCompactOptionsExpanded] = createSignal<Record<string, boolean>>(
    (() => {
      try {
        const raw = localStorage.getItem('yt_compact_options_expanded');
        return raw ? normalizeCompactOptionsMap(JSON.parse(raw)) : {};
      } catch {
        return {};
      }
    })()
  );
  createEffect(
    on(
      () => [compactOptionsExpanded()],
      () => {
        safeSimSetString(
          getBrowserLocalStorage(),
          'yt_compact_options_expanded',
          JSON.stringify(compactOptionsExpanded())
        );
      }
    )
  );

  const simulatorContainerRef = { current: null } as { current: HTMLDivElement | null };
  const windowContainerRefs = { current: {} } as { current: Record<string, HTMLDivElement | null> };
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  const [quickMenuOpen, setQuickMenuOpen] = createSignal(false);

  const [transcriptModes, setTranscriptModes] = createSignal<{ [id: string]: 'fast' | 'deep' }>({});
  const [summaryPersona, setSummaryPersona] = createSignal<SummaryPersona>(
    (() => {
      try {
        return normalizeSummaryPersona(localStorage.getItem('yt_summary_persona'));
      } catch {
        return 'executive';
      }
    })()
  );
  const [windowPersonas, setWindowPersonas] = createSignal<Record<string, SummaryPersona>>({});
  const [followAlong, setFollowAlong] = createSignal<boolean>(
    (() => {
      try {
        return localStorage.getItem('yt_follow_along') !== 'false';
      } catch {
        return true;
      }
    })()
  );
  const [activeSeek, setActiveSeek] = createSignal<Record<string, ActiveSeekState | null>>({});
  const [simPlaybackPlaying, setSimPlaybackPlaying] = createSignal<Record<string, boolean>>({});

  const [windowModels, setWindowModels] = createSignal<{ [id: string]: string }>({});
  const [windowFallbackNote, setWindowFallbackNote] = createSignal<{ [id: string]: string | null }>({});
  const [simAskFailure, setSimAskFailure] = createSignal<{ [id: string]: boolean }>({});
  const [activeMenuId, setActiveMenuId] = createSignal<string | null>(null);
  const [copied, setCopied] = createSignal(false);
  const [testRunning, setTestRunning] = createSignal(false);
  const [testOutput, setTestOutput] = createSignal<string | null>(null);

  const [headerTitleModes, setHeaderTitleModes] = createSignal<Record<string, SummaryWindowTitleMode>>({});
  const [factCheckResults, setFactCheckResults] = createSignal<Record<string, FactCheckData | null>>({});
  const [simFactCheckUnavailable, setSimFactCheckUnavailable] = createSignal<Record<string, boolean>>({});
  const [factCheckingMap, setFactCheckingMap] = createSignal<Record<string, boolean>>({});

  const [transcriptSearch, setTranscriptSearch] = createSignal<{ [id: string]: string }>({});
  const [transcriptFilterOnly, setTranscriptFilterOnly] = createSignal<{ [id: string]: boolean }>({});
  const [activeMatchIndex, setActiveMatchIndex] = createSignal<{ [id: string]: number }>({});

  const [readabilityMode, setReadabilityMode] = createSignal<{ [id: string]: boolean }>({});
  const [readabilityFont, setReadabilityFont] = createSignal<{ [id: string]: 'serif' | 'sans' }>({});
  const [readabilityTheme, setReadabilityTheme] = createSignal<{ [id: string]: 'system' | 'light' | 'sepia' | 'dark' }>({});
  const [readabilitySize, setReadabilitySize] = createSignal<{ [id: string]: number }>({});
  const [exportMenuOpen, setExportMenuOpen] = createSignal<{ [id: string]: boolean }>({});
  const [simulatedYouTubeTheme, setSimulatedYouTubeTheme] = createSignal<'dark' | 'light'>('dark');
  const [syncYouTubeTheme, setSyncYouTubeTheme] = createSignal<{ [id: string]: boolean }>({});

  const [podcastHostCount, setPodcastHostCount] = createSignal<Record<string, number>>({});
  const [podcastHostsMap, setPodcastHostsMap] = createSignal<Record<string, PodcastHost[]>>({});
  const [podcastEpisodes, setPodcastEpisodes] = createSignal<Record<string, PodcastEpisode | null>>(
    loadAllSimPodcasts(getBrowserLocalStorage()).episodes
  );
  const [podcastGenerating, setPodcastGenerating] = createSignal<Record<string, boolean>>({});
  const [podcastInteracting, setPodcastInteracting] = createSignal<Record<string, boolean>>({});
  const [podcastListeningVoice, setPodcastListeningVoice] = createSignal<Record<string, boolean>>({});
  const [podcastPlaybackStatus, setPodcastPlaybackStatus] = createSignal<Record<string, 'idle' | 'playing' | 'paused'>>({});
  const [podcastActiveTurnIdx, setPodcastActiveTurnIdx] = createSignal<Record<string, number>>({});
  const [podcastRate, setPodcastRate] = createSignal<Record<string, number>>({});
  const [podcastQaDraft, setPodcastQaDraft] = createSignal<Record<string, string>>({});
  const podcastEpisodesRef = { current: {} } as { current: Record<string, PodcastEpisode | null> };
  const podcastRateRef = { current: {} } as { current: Record<string, number> };
  createEffect(() => {
    podcastEpisodesRef.current = podcastEpisodes();
  });

  const handleSetDefaultSummaryPersona = (nextPersona: SummaryPersona) => {
    const normalized = normalizeSummaryPersona(nextPersona);
    setSummaryPersona(normalized);
    safeSimSetString(getBrowserLocalStorage(), 'yt_summary_persona', normalized);
  };

  const handleSelectWindowPersona = (videoId: string, nextPersona: SummaryPersona) => {
    const normalized = normalizeSummaryPersona(nextPersona);
    setWindowPersonas((prev) => ({ ...prev, [videoId]: normalized }));
    handleSetDefaultSummaryPersona(normalized);
    announceLive(`Summary persona switched to ${normalized}`);
  };

  const handleToggleFollowAlong = () => {
    setFollowAlong((prev) => {
      const next = !prev;
      safeSimSetString(getBrowserLocalStorage(), 'yt_follow_along', String(next));
      announceLive(next ? 'Transcript follow-along lock enabled' : 'Transcript follow-along lock paused');
      return next;
    });
  };

  const stopSimPlayback = (videoId: string) => {
    if (simPlaybackTimersRef.current[videoId]) {
      clearInterval(simPlaybackTimersRef.current[videoId]);
      delete simPlaybackTimersRef.current[videoId];
    }
    setSimPlaybackPlaying((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const handleToggleSimPlayback = (
    video: MockVideo,
    resolveCueAtSec: (sec: number) => { tsStr: string; cueIndex: number }
  ) => {
    const videoId = video.id;
    if (simPlaybackPlaying()[videoId]) {
      stopSimPlayback(videoId);
      announceLive('Simulated video playback paused');
      return;
    }
    const maxSec = Math.max(1, Number(video.durationSeconds) || 600);
    const curSec = activeSeek()[videoId]?.seconds ?? 0;
    const startSec = curSec >= maxSec ? 0 : Math.max(0, Math.floor(curSec));
    const initCue = resolveCueAtSec(startSec);
    setActiveSeek((prev) => ({
      ...prev,
      [videoId]: {
        seconds: startSec,
        tsStr: initCue.tsStr,
        cueIndex: initCue.cueIndex,
        updatedAt: Date.now()
      }
    }));
    if (simPlaybackTimersRef.current[videoId]) {
      clearInterval(simPlaybackTimersRef.current[videoId]);
    }
    setSimPlaybackPlaying((prev) => ({ ...prev, [videoId]: true }));
    announceLive('Simulated video playback started');
    simPlaybackTimersRef.current[videoId] = setInterval(() => {
      if (!isMountedRef.current || !openWindowsRef.current[videoId]) {
        stopSimPlayback(videoId);
        return;
      }
      const prevSec = activeSeek()[videoId]?.seconds ?? 0;
      const nextSec = prevSec + 1;
      if (nextSec > maxSec) {
        stopSimPlayback(videoId);
        announceLive('Simulated video playback finished');
        return;
      }
      const nextCue = resolveCueAtSec(nextSec);
      setActiveSeek((prev) => ({
        ...prev,
        [videoId]: {
          seconds: nextSec,
          tsStr: nextCue.tsStr,
          cueIndex: nextCue.cueIndex,
          updatedAt: Date.now()
        }
      }));
    }, 1000);
  };

  const getPodcastHostsForVideo = (videoId: string): PodcastHost[] => {
    const count = normalizePodcastHostCount(podcastHostCount()[videoId] ?? 2);
    return buildDefaultPodcastHosts(count, podcastHostsMap()[videoId]);
  };

  return {
    activeTab,
    setActiveTab,
    openWindows,
    setOpenWindows,
    openWindowsRef,
    isMountedRef,
    factCheckSeqRef,
    factCheckTimersRef,
    translateSeqRef,
    translateTimersRef,
    followUpSeqRef,
    followUpTimersRef,
    podcastGenSeqRef,
    podcastGenTimersRef,
    podcastInteractSeqRef,
    podcastInteractTimersRef,
    miscTimersRef,
    windowBounds,
    setWindowBounds,
    windowZIndices,
    setWindowZIndices,
    focusedVideoId,
    setFocusedVideoId,
    focusAnimatingVideoId,
    setFocusAnimatingVideoId,
    focusAnimTimerRef,
    windowSizeMap,
    setWindowSizeMap,
    headerOverflowOpen,
    setHeaderOverflowOpen,
    compactOptionsExpanded,
    setCompactOptionsExpanded,
    simulatorContainerRef,
    windowContainerRefs,
    settingsOpen,
    setSettingsOpen,
    quickMenuOpen,
    setQuickMenuOpen,
    transcriptModes,
    setTranscriptModes,
    summaryPersona,
    setSummaryPersona,
    windowPersonas,
    setWindowPersonas,
    followAlong,
    setFollowAlong,
    activeSeek,
    setActiveSeek,
    simPlaybackPlaying,
    stopSimPlayback,
    handleToggleSimPlayback,
    windowModels,
    setWindowModels,
    windowFallbackNote,
    setWindowFallbackNote,
    simAskFailure,
    setSimAskFailure,
    activeMenuId,
    setActiveMenuId,
    copied,
    setCopied,
    testRunning,
    setTestRunning,
    testOutput,
    setTestOutput,
    headerTitleModes,
    setHeaderTitleModes,
    factCheckResults,
    setFactCheckResults,
    simFactCheckUnavailable,
    setSimFactCheckUnavailable,
    factCheckingMap,
    setFactCheckingMap,
    transcriptSearch,
    setTranscriptSearch,
    transcriptFilterOnly,
    setTranscriptFilterOnly,
    activeMatchIndex,
    setActiveMatchIndex,
    readabilityMode,
    setReadabilityMode,
    readabilityFont,
    setReadabilityFont,
    readabilityTheme,
    setReadabilityTheme,
    readabilitySize,
    setReadabilitySize,
    exportMenuOpen,
    setExportMenuOpen,
    simulatedYouTubeTheme,
    setSimulatedYouTubeTheme,
    syncYouTubeTheme,
    setSyncYouTubeTheme,
    podcastHostCount,
    setPodcastHostCount,
    podcastHostsMap,
    setPodcastHostsMap,
    podcastEpisodes,
    setPodcastEpisodes,
    podcastGenerating,
    setPodcastGenerating,
    podcastInteracting,
    setPodcastInteracting,
    podcastListeningVoice,
    setPodcastListeningVoice,
    podcastPlaybackStatus,
    setPodcastPlaybackStatus,
    podcastActiveTurnIdx,
    setPodcastActiveTurnIdx,
    podcastRate,
    setPodcastRate,
    podcastQaDraft,
    setPodcastQaDraft,
    podcastEpisodesRef,
    podcastRateRef,
    handleSetDefaultSummaryPersona,
    handleSelectWindowPersona,
    handleToggleFollowAlong,
    getPodcastHostsForVideo
  };
}
