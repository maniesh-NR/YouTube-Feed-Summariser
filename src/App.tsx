import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Terminal,
  Play,
  FileCode,
  Info,
  Clock,
  SlidersHorizontal
} from 'lucide-react';
import {
  cleanTextForSpeech,
  parseTranscriptCues,
  findActiveCueByCharIndex,
  findTranscriptCueIndexForSeconds,
  formatSummaryExportJson,
  formatSummaryExportMarkdown,
  extractSummaryChapters,
  parseTimestampToSeconds,
  clampPitch,
  resolveAskFallbackPlan,
  normalizeHistoryTabVisibility,
  applyResponseRating,
  buildResponseRatingKey,
  formatMathSymbolsInText,
  computeDefaultWindowBounds,
  clampWindowBounds,
  getAdaptiveWindowFlags,
  normalizeAltTitlesEnabled,
  normalizeCompactOptionsMap,
  applyKeyboardWindowAdjustment,
  normalizeChannelTitleRules,
  setChannelTitleRuleInMap,
  resolveAutoTitleDecision,
  normalizeSummaryPersona,
  normalizePodcastHostCount,
  buildDefaultPodcastHosts,
  buildDeterministicPodcastEpisode,
  buildDeterministicPodcastInteractionResponse,
  splicePodcastInteractionTurns,
  normalizeAppThemeMode,
  resolveEffectiveAppTheme,
  DEFAULT_UI_FORMATTING_PREFS,
  DEFAULT_GENERATED_TEXT_PREFS,
  normalizeUiFormattingPrefs,
  normalizeGeneratedTextPrefs,
  resolveFormattingCssVars,
  buildFollowUpModelCandidates,
  buildFactCheckModelCandidates,
  normalizeAutoFactCheckSetting,
  getActiveFollowUpVersion,
  appendFollowUpTurnVersion,
  stepFollowUpTurnVersion,
  splitSummaryIntoPodcastSections,
  buildDeterministicPodcastEpisodePart,
  appendPodcastEpisodeTurns,
  sanitizeSpokenTurnText,
  normalizeAltTitleMode,
  normalizeHistoryPageScope,
  normalizePodcastSynthesisMode,
  normalizeVoiceInputEngine,
  normalizeOutputLanguage,
  ACCENT_CSS_VAR_KEYS,
  normalizeContinueAudioOnMinimize,
  shouldStopPlaybackOnMinimize,
  normalizeAccentColorHex,
  resolveAccentCssVars,
  isPageInFullscreen,
  sampleTranscriptForOverview,
  extractDescriptiveTitleFromTranscript,
  sanitizeGeneratedAltTitle,
  applyAiMadePrefix,
  stripSponsorAndPromoFromText,
  hasAiMadeBadgeInRoot,
  resolveNextFeedCardTitleModeOnToggle,
  resolveDeArrowButtonClickResult,
  formatDeArrowTitle,
  isDeArrowTitleSameAsOriginal,
  FREE_TEXT_MODELS,
  FREE_FACT_CHECK_MODELS,
  FREE_TRANSCRIBE_MODELS,
  FREE_TTS_MODELS,
  FREE_TRANSLATE_MODELS,
  FREE_LIVE_MODELS,
  IMAGE_MODEL_DISPLAY_NAMES,
  classifyGeminiApiError,
  rankBrowserSpeechVoices,
  normalizeCustomVoiceProfiles,
  deleteFollowUpTurnAtIndex,
  clearFollowUpTurns,
  buildSettingsExportPayload,
  parseSettingsImportPayload,
  mergeImportedApiKeys,
  extractCandidateVideoFrames,
  findMostReplayedHeatmapTimestamp,
  buildBestFrameDecisionBody,
  resolveRepresentativeVideoFrame,
  NO_BEST_FRAME_CHOICE,
  isTtsPlaybackSessionCurrent,
  classifySpeechSynthesisError,
  resolveVoiceInputCapability,
  classifyVoiceRecognitionError,
  validateSentencePlaybackInput,
  resolveExclusiveMediaStopTargets,
  splitTextIntoTtsSentences,
  computeSteppedTtsSentenceIndex,
  recalculateTtsProgressOnRateChange,
  resolveVoiceResultLifecycle,
  shouldPausePodcastForVoiceInput,
  resolveWindowKeyboardShortcut,
  computeTtsSentenceOffsets,
  findSentenceIndexForCharOffset,
  safeWatchUrl,
  createPodcastEpisodeId,
  isAsyncContextMatch,
  canPodcastInteractionPlayOnCompletion,
  DIALOG_Z_INDEX_TIERS,
  computeTieredOverlayZIndex,
  resolveEscapeDismissTarget,
  resolveFocusTrapStep,
  hasPodcastUserInteractions,
  type TranscriptCue,
  type HistoryTabVisibility,
  type HistoryPageScope,
  type AltTitleGenerationMode,
  type PodcastSynthesisMode,
  type VoiceInputEngine,
  type ResponseRatingRecord,
  type WindowBounds,
  type ResizeDirection,
  type ChannelTitleRule,
  type CustomVoiceProfile,
  type SummaryPersona,
  type SummaryWindowTitleMode,
  type PodcastHost,
  type PodcastEpisode,
  type PodcastTurn,
  type AppThemeMode,
  type EffectiveTheme,
  type UiFormattingPrefs,
  type GeneratedTextFormattingPrefs,
  type ResolvedVideoFrameSelection
} from './utils/userscript-helpers';
import {
  MOCK_VIDEOS,
  parseEditorialBlocks,
  getLocalDiagramDataUri,
  type MockVideo,
  type HistoryItem,
  type ChatTurn,
  type FactCheckData,
  type FollowUpSimulatedErrorKind,
  type ActiveSeekState,
  type TranslationCacheEntry
} from './components/SimulatorTypes';
import { FeedSimulatorGrid } from './components/FeedSimulatorGrid';
import { FloatingSummaryWindow } from './components/FloatingSummaryWindow';
import { HistoryDock } from './components/HistoryDock';
import { SettingsDocsTabs } from './components/SettingsDocsTabs';
import { SettingsModal, type SummaryDefaultOpts, type StoredApiKeyEntry } from './components/SettingsModal';
import { QuickMenuWindow } from './components/QuickMenuWindow';
import { copyTextWithFallback } from './utils/clipboard';
import {
  SIM_CACHE_DATA_KEY,
  SIM_CACHE_INDEX_KEY,
  SIM_POD_INDEX_KEY,
  SIM_POD_PREFIX,
  SIM_STORAGE_SCHEMA_KEY,
  captureSimCacheAsyncToken,
  clearSimHistoryCache,
  deleteSimCachedVideo,
  getBrowserLocalStorage,
  isSimCacheWriteSuppressed,
  loadAllSimPodcasts,
  loadSimClosedSummaries,
  loadSimPodcastEpisode,
  recordSimAiMadeVideo,
  runSimStorageMigration,
  saveSimChatTurns,
  saveSimClosedSummary,
  saveSimDraft,
  saveSimPodcastEpisode,
  safeSimRemove,
  safeSimSetString
} from './utils/simulator-storage';

export default function App() {
  const [activeTab, setActiveTab] = useState<'simulator' | 'code' | 'tests' | 'docs'>('simulator');
  const [openWindows, setOpenWindows] = useState<{
    [id: string]: { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' };
  }>({});
  const openWindowsRef = useRef(openWindows);
  openWindowsRef.current = openWindows;
  const isMountedRef = useRef(true);
  const factCheckSeqRef = useRef<Record<string, number>>({});
  const factCheckTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const translateSeqRef = useRef<Record<string, number>>({});
  const translateTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const followUpSeqRef = useRef<Record<string, number>>({});
  const followUpTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const podcastGenSeqRef = useRef<Record<string, number>>({});
  const podcastGenTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const podcastInteractSeqRef = useRef<Record<string, number>>({});
  const podcastInteractTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const miscTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const [windowBounds, setWindowBounds] = useState<Record<string, WindowBounds>>({});
  const [windowZIndices, setWindowZIndices] = useState<Record<string, number>>({});
  const [focusedVideoId, setFocusedVideoId] = useState<string | null>(null);
  const [focusAnimatingVideoId, setFocusAnimatingVideoId] = useState<string | null>(null);
  const focusAnimTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (focusAnimTimerRef.current !== null) {
        window.clearTimeout(focusAnimTimerRef.current);
      }
    };
  }, []);
  const [windowSizeMap, setWindowSizeMap] = useState<Record<string, { width: number; height: number }>>({});
  const [headerOverflowOpen, setHeaderOverflowOpen] = useState<Record<string, boolean>>({});
  const [compactOptionsExpanded, setCompactOptionsExpanded] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('yt_compact_options_expanded');
      return raw ? normalizeCompactOptionsMap(JSON.parse(raw)) : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_compact_options_expanded', JSON.stringify(compactOptionsExpanded));
  }, [compactOptionsExpanded]);

  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [liveAnnouncementSeq, setLiveAnnouncementSeq] = useState(0);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800
  }));

  useEffect(() => {
    const onResize = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? isPageInFullscreen(document) : false
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFs = () => setIsFullscreen(isPageInFullscreen(document));
    syncFs();
    const evs = ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'];
    for (const ev of evs) {
      document.addEventListener(ev, syncFs, true);
      window.addEventListener(ev, syncFs, true);
    }
    const obs =
      typeof MutationObserver === 'function'
        ? new MutationObserver(syncFs)
        : null;
    if (obs && document.documentElement) {
      obs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['fullscreen', 'data-sim-fullscreen', 'class']
      });
    }
    return () => {
      for (const ev of evs) {
        document.removeEventListener(ev, syncFs, true);
        window.removeEventListener(ev, syncFs, true);
      }
      obs?.disconnect();
    };
  }, []);

  const simulatorContainerRef = useRef<HTMLDivElement | null>(null);
  const [aiBadgeDetectedMap, setAiBadgeDetectedMap] = useState<Record<string, boolean>>({});
  const [regeneratedTitleSeqMap, setRegeneratedTitleSeqMap] = useState<Record<string, number>>({});

  useEffect(() => {
    if (activeTab !== 'simulator' || typeof document === 'undefined') return;
    const root = simulatorContainerRef.current;
    if (!root) return;

    const scanVideoElementsForAiBadges = () => {
      const cardNodes = root.querySelectorAll('[data-card-video-id]');
      const nextMap: Record<string, boolean> = {};
      cardNodes.forEach((cardEl) => {
        const vid = cardEl.getAttribute('data-card-video-id');
        if (!vid) return;
        const hasAi = hasAiMadeBadgeInRoot(cardEl);
        nextMap[vid] = hasAi;
        if (hasAi) {
          recordSimAiMadeVideo(getBrowserLocalStorage(), vid, true);
        }
      });
      setAiBadgeDetectedMap((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(nextMap);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => prev[k] === nextMap[k])
        ) {
          return prev;
        }
        return nextMap;
      });
    };

    scanVideoElementsForAiBadges();
    if (typeof MutationObserver !== 'function') return;
    const observer = new MutationObserver(() => {
      scanVideoElementsForAiBadges();
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-label', 'class']
    });
    return () => observer.disconnect();
  }, [activeTab]);

  const synthesizeVideoSummaryTitle = (
    video: MockVideo,
    isAiTagged: boolean,
    regenSeq = 0
  ): string => {
    const cleanTranscript = stripSponsorAndPromoFromText(video.transcript || '') || (video.transcript || '');
    const cueCount = parseTranscriptCues(cleanTranscript).cues.length;
    const shouldSynthesizeFromTranscript =
      regenSeq > 0 || cueCount >= 5 || !video.aiTitle;

    if (shouldSynthesizeFromTranscript) {
      // Query a large multi-window transcript overview (up to 16,000 chars) rather than just initial cues
      const largeWindow = sampleTranscriptForOverview(cleanTranscript, 16000);
      const maxTitleChars = 148;
      const baseTitle =
        cueCount >= 5 || !video.aiTitle
          ? sanitizeGeneratedAltTitle(
              extractDescriptiveTitleFromTranscript(largeWindow, { maxChars: maxTitleChars, variantIndex: 0 }) ||
                extractDescriptiveTitleFromTranscript(video.summary || '', { maxChars: maxTitleChars, variantIndex: 0 }) ||
                video.aiTitle ||
                video.title,
              video.originalTitle || video.title,
              { isAiGenerated: isAiTagged }
            )
          : applyAiMadePrefix(video.aiTitle || video.title, isAiTagged);

      const representative =
        extractDescriptiveTitleFromTranscript(largeWindow, { maxChars: maxTitleChars, variantIndex: regenSeq }) ||
        extractDescriptiveTitleFromTranscript(video.summary || '', { maxChars: maxTitleChars, variantIndex: regenSeq }) ||
        video.aiTitle ||
        video.title;
      let candidate = sanitizeGeneratedAltTitle(representative, video.originalTitle || video.title, {
        isAiGenerated: isAiTagged
      });
      if (regenSeq > 0 && candidate === baseTitle && video.summary) {
        const altSummary = extractDescriptiveTitleFromTranscript(video.summary, {
          maxChars: maxTitleChars,
          variantIndex: regenSeq
        });
        if (altSummary) {
          const summaryCandidate = sanitizeGeneratedAltTitle(altSummary, video.originalTitle || video.title, {
            isAiGenerated: isAiTagged
          });
          if (summaryCandidate && summaryCandidate !== candidate) {
            candidate = summaryCandidate;
          }
        }
      }
      if (regenSeq > 0 && candidate === baseTitle) {
        const shifted = extractDescriptiveTitleFromTranscript(largeWindow, {
          maxChars: maxTitleChars,
          variantIndex: regenSeq + 1
        });
        if (shifted) {
          candidate = sanitizeGeneratedAltTitle(shifted, video.originalTitle || video.title, {
            isAiGenerated: isAiTagged
          });
        }
      }
      return candidate;
    }

    return applyAiMadePrefix(video.aiTitle || video.title, isAiTagged);
  };

  const effectiveVideos = React.useMemo(
    () =>
      MOCK_VIDEOS.map((video) => {
        const hasDetectedBadge =
          Object.prototype.hasOwnProperty.call(aiBadgeDetectedMap, video.id)
            ? Boolean(aiBadgeDetectedMap[video.id])
            : Boolean(video.isAiGenerated);
        const regenSeq = regeneratedTitleSeqMap[video.id] || 0;
        const aiTitle = synthesizeVideoSummaryTitle(video, hasDetectedBadge, regenSeq);
        return {
          ...video,
          renderAiBadge: Boolean(video.isAiGenerated),
          isAiGenerated: hasDetectedBadge,
          aiTitle
        };
      }),
    [aiBadgeDetectedMap, regeneratedTitleSeqMap]
  );

  const announceLive = (msg: string) => {
    if (!msg) return;
    setLiveAnnouncement(msg);
    setLiveAnnouncementSeq((s) => s + 1);
  };

  // Material You UI Theme Mode (System / Light / Dark) persisted in localStorage
  const [appThemeMode, setAppThemeMode] = useState<AppThemeMode>(() => {
    try {
      return normalizeAppThemeMode(localStorage.getItem('yt_app_theme_mode'));
    } catch {
      return 'system';
    }
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effectiveTheme: EffectiveTheme = resolveEffectiveAppTheme(appThemeMode, systemPrefersDark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', effectiveTheme === 'dark');
    root.dataset.appThemeMode = appThemeMode;
    root.dataset.appTheme = effectiveTheme;
    root.style.colorScheme = effectiveTheme;
    safeSimSetString(getBrowserLocalStorage(), 'yt_app_theme_mode', appThemeMode);
  }, [appThemeMode, effectiveTheme]);

  const handleSetAppThemeMode = (nextMode: AppThemeMode) => {
    const normalized = normalizeAppThemeMode(nextMode);
    setAppThemeMode(normalized);
    announceLive(`Appearance switched to ${normalized} mode`);
  };

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const [uiFormatting, setUiFormatting] = useState<UiFormattingPrefs>(() => {
    try {
      const raw = localStorage.getItem('yt_ui_formatting');
      return normalizeUiFormattingPrefs(raw ? JSON.parse(raw) : DEFAULT_UI_FORMATTING_PREFS);
    } catch {
      return DEFAULT_UI_FORMATTING_PREFS;
    }
  });
  const [genFormatting, setGenFormatting] = useState<GeneratedTextFormattingPrefs>(() => {
    try {
      const raw = localStorage.getItem('yt_gen_formatting');
      return normalizeGeneratedTextPrefs(raw ? JSON.parse(raw) : DEFAULT_GENERATED_TEXT_PREFS);
    } catch {
      return DEFAULT_GENERATED_TEXT_PREFS;
    }
  });

  useEffect(() => {
    const resolved = resolveFormattingCssVars(uiFormatting, genFormatting);
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      for (const [k, v] of Object.entries(resolved.vars)) {
        root.style.setProperty(k, v);
      }
    }
    const simStorage = getBrowserLocalStorage();
    safeSimSetString(simStorage, 'yt_ui_formatting', JSON.stringify(uiFormatting));
    safeSimSetString(simStorage, 'yt_gen_formatting', JSON.stringify(genFormatting));
  }, [uiFormatting, genFormatting]);

  const [uiAccentColor, setUiAccentColor] = useState<string>(() => {
    try {
      return normalizeAccentColorHex(localStorage.getItem('yt_ui_accent_color'));
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      const vars = resolveAccentCssVars(uiAccentColor, effectiveTheme);
      for (const k of ACCENT_CSS_VAR_KEYS) {
        if (k in vars) {
          root.style.setProperty(k, vars[k]);
        } else {
          root.style.removeProperty(k);
        }
      }
      root.dataset.uiAccent = uiAccentColor || 'default';
    }
    safeSimSetString(getBrowserLocalStorage(), 'yt_ui_accent_color', uiAccentColor);
  }, [uiAccentColor, effectiveTheme]);

  const [continueAudioOnMinimize, setContinueAudioOnMinimize] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('yt_continue_audio_on_minimize');
      return raw === null ? true : normalizeContinueAudioOnMinimize(raw);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_continue_audio_on_minimize', String(continueAudioOnMinimize));
  }, [continueAudioOnMinimize]);

  const computeDefaultSettingsBounds = (vw: number, vh: number): WindowBounds => {
    const w = Math.min(780, Math.max(360, vw - 40));
    const h = Math.min(680, Math.max(340, vh - 96));
    return clampWindowBounds(
      {
        left: Math.max(16, Math.round((vw - w) / 2)),
        top: Math.max(48, Math.round((vh - h) / 2)),
        width: w,
        height: h
      },
      { width: vw, height: vh },
      360,
      340
    );
  };

  const [settingsBounds, setSettingsBounds] = useState<WindowBounds>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    try {
      const raw = localStorage.getItem('yt_settings_bounds');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.width === 'number' && typeof parsed.height === 'number') {
          return clampWindowBounds(parsed, { width: vw, height: vh }, 360, 340);
        }
      }
    } catch {}
    return computeDefaultSettingsBounds(vw, vh);
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_settings_bounds', JSON.stringify(settingsBounds));
  }, [settingsBounds]);

  const [historyBounds, setHistoryBounds] = useState<WindowBounds>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const w = Math.min(720, Math.max(340, vw - 40));
    const h = Math.min(580, Math.max(320, vh - 120));
    return clampWindowBounds(
      {
        left: Math.max(16, Math.round((vw - w) / 2)),
        top: Math.max(84, Math.round((vh - h) / 2)),
        width: w,
        height: h
      },
      { width: vw, height: vh }
    );
  });
  const [quickMenuBounds, setQuickMenuBounds] = useState<WindowBounds>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return clampWindowBounds(
      { left: 20, top: 68, width: 360, height: 240 },
      { width: vw, height: vh },
      240,
      200
    );
  });
  const [historyZIndex, setHistoryZIndex] = useState(() => computeTieredOverlayZIndex('history', 0, 'simulator'));
  const [quickMenuZIndex, setQuickMenuZIndex] = useState(() => computeTieredOverlayZIndex('quick_menu', 0, 'simulator'));
  const [settingsZIndex, setSettingsZIndex] = useState(() => computeTieredOverlayZIndex('settings_modal', 0, 'simulator'));

  const windowZOffsetRef = useRef(0);
  const overlayZOffsetRef = useRef(0);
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
  const windowContainerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragResizeRef = useRef<{
    targetKind: 'video' | 'history' | 'quickMenu' | 'settings';
    type: 'drag' | 'resize';
    videoId?: string;
    dir?: ResizeDirection;
    startX: number;
    startY: number;
    startBounds: WindowBounds;
  } | null>(null);

  const [historyTabVisibility, setHistoryTabVisibility] = useState<HistoryTabVisibility>(() => {
    try {
      return normalizeHistoryTabVisibility(localStorage.getItem('yt_history_tab_visibility'));
    } catch {
      return 'always';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_history_tab_visibility', historyTabVisibility);
  }, [historyTabVisibility]);

  const [showHistoryBottomTab, setShowHistoryBottomTab] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yt_show_history_bottom_tab') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_show_history_bottom_tab', String(showHistoryBottomTab));
  }, [showHistoryBottomTab]);

  const [historyPageScope, setHistoryPageScope] = useState<HistoryPageScope>(() => {
    try {
      return normalizeHistoryPageScope(localStorage.getItem('yt_history_page_scope'));
    } catch {
      return 'all_pages';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_history_page_scope', historyPageScope);
  }, [historyPageScope]);

  const [currentSimPage, setCurrentSimPage] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_sim_current_page') || '/';
    } catch {
      return '/';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_sim_current_page', currentSimPage);
  }, [currentSimPage]);

  const [responseRatings, setResponseRatings] = useState<Record<string, ResponseRatingRecord>>(() => {
    try {
      const raw = localStorage.getItem('yt_response_ratings');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [openRatingNoteKey, setOpenRatingNoteKey] = useState<string | null>(null);
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_response_ratings', JSON.stringify(responseRatings));
  }, [responseRatings]);

  // FEAT-02 Per-Channel Auto-Title Rules persisted in localStorage
  const [channelTitleRules, setChannelTitleRules] = useState<Record<string, 'exempt' | 'force_ai'>>(() => {
    try {
      const raw = localStorage.getItem('yt_channel_title_rules');
      return raw ? normalizeChannelTitleRules(JSON.parse(raw)) : {};
    } catch {
      return {};
    }
  });
  const [ruleMenuOpenId, setRuleMenuOpenId] = useState<string | null>(null);

  // FEAT-03 Summary Persona Preset persisted in localStorage
  const [summaryPersona, setSummaryPersona] = useState<SummaryPersona>(() => {
    try {
      return normalizeSummaryPersona(localStorage.getItem('yt_summary_persona'));
    } catch {
      return 'executive';
    }
  });
  const [windowPersonas, setWindowPersonas] = useState<Record<string, SummaryPersona>>({});

  // FEAT-01 Follow-Along Lock persisted in localStorage + Active Seek State
  const [followAlong, setFollowAlong] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yt_follow_along') !== 'false';
    } catch {
      return true;
    }
  });
  const [activeSeek, setActiveSeek] = useState<Record<string, ActiveSeekState | null>>({});

  const [windowModels, setWindowModels] = useState<{ [id: string]: string }>({});
  const [windowFallbackNote, setWindowFallbackNote] = useState<{ [id: string]: string | null }>({});
  const [simAskFailure, setSimAskFailure] = useState<{ [id: string]: boolean }>({});
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [testRunning, setTestRunning] = useState(false);
  const [testOutput, setTestOutput] = useState<string | null>(null);

  const DEFAULT_SUMMARY_OPTS: SummaryDefaultOpts = {
    transcriptMode: 'fast',
    fc: true,
    autoFactCheck: true,
    src: true,
    img: true,
    gen: false,
    gsearch: true,
    gmaps: false,
    code: false,
    fallback: true,
    txFallback: true,
    think: '',
    mres: '',
    retries: 2,
    factModel: '',
    imgModel: '',
    imgAspect: ''
  };

  const [headerTitleModes, setHeaderTitleModes] = useState<Record<string, SummaryWindowTitleMode>>({});
  const [factCheckResults, setFactCheckResults] = useState<Record<string, FactCheckData | null>>({});
  const [simFactCheckUnavailable, setSimFactCheckUnavailable] = useState<Record<string, boolean>>({});
  const [factCheckingMap, setFactCheckingMap] = useState<Record<string, boolean>>({});

  const FACT_CHECK_LADDER = [...FREE_FACT_CHECK_MODELS];

  const clearTimerMapKey = (mapObj: Record<string, ReturnType<typeof setTimeout>>, key: string) => {
    if (mapObj[key]) {
      clearTimeout(mapObj[key]);
      delete mapObj[key];
    }
  };

  const scheduleTrackedMiscTimer = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      miscTimersRef.current.delete(timer);
      if (isMountedRef.current) fn();
    }, ms);
    miscTimersRef.current.add(timer);
    return timer;
  };

  const cancelWindowFactCheck = (videoId: string) => {
    factCheckSeqRef.current[videoId] = (factCheckSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(factCheckTimersRef.current, videoId);
    setFactCheckingMap((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const cancelWindowTranslations = (videoId: string, clearResults = false) => {
    for (const m of ['summary', 'transcript'] as const) {
      const key = `${videoId}::${m}`;
      translateSeqRef.current[key] = (translateSeqRef.current[key] || 0) + 1;
      clearTimerMapKey(translateTimersRef.current, key);
    }
    setTranslatingMap((prev) => {
      const kSum = `${videoId}::summary`;
      const kTx = `${videoId}::transcript`;
      if (!prev[kSum] && !prev[kTx]) return prev;
      return { ...prev, [kSum]: false, [kTx]: false };
    });
    setTranslatingLangMap((prev) => {
      const kSum = `${videoId}::summary`;
      const kTx = `${videoId}::transcript`;
      if (!prev[kSum] && !prev[kTx]) return prev;
      const next = { ...prev };
      delete next[kSum];
      delete next[kTx];
      return next;
    });
    if (clearResults) {
      setTranslationsMap((prev) => {
        const kSum = `${videoId}::summary`;
        const kTx = `${videoId}::transcript`;
        if (!prev[kSum] && !prev[kTx]) return prev;
        const next = { ...prev };
        delete next[kSum];
        delete next[kTx];
        return next;
      });
    }
  };

  const cancelWindowPodcastGeneration = (videoId: string) => {
    podcastGenSeqRef.current[videoId] = (podcastGenSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(podcastGenTimersRef.current, videoId);
    setPodcastGenerating((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const cancelWindowPodcastInteraction = (videoId: string) => {
    podcastInteractSeqRef.current[videoId] = (podcastInteractSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(podcastInteractTimersRef.current, videoId);
    setPodcastInteracting((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const cancelWindowFollowUpRequests = (videoId: string) => {
    followUpSeqRef.current[videoId] = (followUpSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(followUpTimersRef.current, videoId);
    clearTimerMapKey(followUpTimersRef.current, `${videoId}::regen`);
    followUpInFlightRef.current[videoId] = false;
    setIsAnsweringFollowUp((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
    setRegeneratingTurnIdx((prev) => (prev[videoId] !== null && prev[videoId] !== undefined ? { ...prev, [videoId]: null } : prev));
  };

  const cancelAllWindowAsyncWorkflows = (videoId: string, clearTranslationResults = true) => {
    cancelWindowFactCheck(videoId);
    cancelWindowTranslations(videoId, clearTranslationResults);
    cancelWindowPodcastGeneration(videoId);
    cancelWindowPodcastInteraction(videoId);
    cancelWindowFollowUpRequests(videoId);
  };

  const handleRerunFactCheck = (videoId: string) => {
    if (!openWindowsRef.current[videoId]) return;
    const video = effectiveVideos.find((v) => v.id === videoId);
    const activeWinMode = openWindowsRef.current[videoId]?.mode || 'summary';
    const activeWinSource = openWindowsRef.current[videoId]?.source || 'video';
    const expectedPersona = windowPersonas[videoId] || summaryPersona;

    clearTimerMapKey(factCheckTimersRef.current, videoId);
    const opSeq = (factCheckSeqRef.current[videoId] = (factCheckSeqRef.current[videoId] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getBrowserLocalStorage(), videoId);
    setFactCheckingMap((prev) => ({ ...prev, [videoId]: true }));

    const preferredModel = summaryDefaults.factModel || windowModels[videoId] || defaultSummaryModel || 'gemini-3.8-flash';
    const candidates = buildFactCheckModelCandidates({
      factModel: summaryDefaults.factModel,
      primaryModel: windowModels[videoId] || defaultSummaryModel,
      defaultModel: 'gemini-3.8-flash',
      fallbackLadder: FACT_CHECK_LADDER,
      availableModels: [...FREE_FACT_CHECK_MODELS]
    });
    const simulateUnavailable = Boolean(simFactCheckUnavailable[videoId]);
    const requestedModel = candidates[0] || preferredModel;
    const effectiveModel = simulateUnavailable
      ? candidates.find((m) => m !== requestedModel) || 'gemini-3.5-flash-lite'
      : requestedModel;
    const fallbackFrom = simulateUnavailable && effectiveModel !== requestedModel ? requestedModel : undefined;

    factCheckTimersRef.current[videoId] = setTimeout(() => {
      delete factCheckTimersRef.current[videoId];
      const liveWin = openWindowsRef.current[videoId];
      if (
        !isMountedRef.current ||
        isSimCacheWriteSuppressed(
          getBrowserLocalStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        ) ||
        !isAsyncContextMatch(
          {
            opSeq,
            videoId,
            mode: activeWinMode,
            source: activeWinSource
          },
          {
            closed: !liveWin,
            opSeq: factCheckSeqRef.current[videoId],
            videoId,
            mode: liveWin?.mode,
            source: liveWin?.source
          }
        )
      ) {
        return;
      }
      const baseFact = video?.factCheck || {
        model: effectiveModel,
        summary: 'Verified primary claims against authoritative documentation and technical specifications.',
        claims: [
          {
            timestamp: '[00:15]',
            claim: 'Primary technical assertion matches published reference data.',
            verdict: 'supported' as const,
            evidence: `Cross-checked via Google Search grounding sources (${expectedPersona}).`
          }
        ],
        sources: [
          { uri: safeWatchUrl(videoId) || 'https://www.youtube.com/', title: `${video?.title || 'Video'} Reference` }
        ]
      };
      setFactCheckResults((prev) => ({
        ...prev,
        [videoId]: {
          ...baseFact,
          model: effectiveModel,
          fallbackFrom
        }
      }));
      setFactCheckingMap((prev) => ({ ...prev, [videoId]: false }));
      if (fallbackFrom) {
        showTtsToast(`Fact-Check stepped down: ${fallbackFrom} -> ${effectiveModel}`, videoId);
        announceLive(`Fact-Check model ${fallbackFrom} unavailable, stepped down to ${effectiveModel}`);
      } else {
        showTtsToast(`Fact-check refreshed (${effectiveModel})`, videoId);
        announceLive(`Fact-check completed with ${effectiveModel}`);
      }
    }, 280);
  };

  const [defaultSummaryModel, setDefaultSummaryModel] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_default_summary_model') || 'gemini-3.8-flash';
    } catch {
      return 'gemini-3.8-flash';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_summary_model', defaultSummaryModel);
  }, [defaultSummaryModel]);

  const [defaultSummarySource, setDefaultSummarySource] = useState<'video' | 'text'>(() => {
    try {
      return localStorage.getItem('yt_default_summary_source') === 'text' ? 'text' : 'video';
    } catch {
      return 'video';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_summary_source', defaultSummarySource);
  }, [defaultSummarySource]);

  const [outputLanguage, setOutputLanguage] = useState<string>(() => {
    try {
      return normalizeOutputLanguage(localStorage.getItem('yt_output_language') || 'English');
    } catch {
      return 'English';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_output_language', normalizeOutputLanguage(outputLanguage));
  }, [outputLanguage]);

  const [autoStartSummary, setAutoStartSummary] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yt_auto_start_summary') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_auto_start_summary', String(autoStartSummary));
  }, [autoStartSummary]);

  const [summaryDefaults, setSummaryDefaults] = useState<SummaryDefaultOpts>(() => {
    try {
      const raw = localStorage.getItem('yt_summary_default_opts');
      if (!raw) return DEFAULT_SUMMARY_OPTS;
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SUMMARY_OPTS,
        ...parsed,
        autoFactCheck: normalizeAutoFactCheckSetting(parsed?.autoFactCheck)
      };
    } catch {
      return DEFAULT_SUMMARY_OPTS;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_summary_default_opts', JSON.stringify(summaryDefaults));
  }, [summaryDefaults]);

  const [defaultReadabilityTheme, setDefaultReadabilityTheme] = useState<'system' | 'light' | 'sepia' | 'dark'>(() => {
    try {
      const v = localStorage.getItem('yt_default_readability_theme');
      return v === 'light' || v === 'sepia' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_readability_theme', defaultReadabilityTheme);
  }, [defaultReadabilityTheme]);

  const [defaultSyncYouTubeTheme, setDefaultSyncYouTubeTheme] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yt_default_sync_yt_theme') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_sync_yt_theme', String(defaultSyncYouTubeTheme));
  }, [defaultSyncYouTubeTheme]);

  const [defaultPodcastHostCount, setDefaultPodcastHostCount] = useState<number>(() => {
    try {
      return normalizePodcastHostCount(Number(localStorage.getItem('yt_default_podcast_host_count') || 2));
    } catch {
      return 2;
    }
  });
  const [defaultPodcastHosts, setDefaultPodcastHosts] = useState<PodcastHost[]>(() => {
    try {
      const cnt = normalizePodcastHostCount(Number(localStorage.getItem('yt_default_podcast_host_count') || 2));
      const raw = localStorage.getItem('yt_default_podcast_hosts');
      return buildDefaultPodcastHosts(cnt, raw ? JSON.parse(raw) : undefined);
    } catch {
      return buildDefaultPodcastHosts(2);
    }
  });
  useEffect(() => {
    const simStorage = getBrowserLocalStorage();
    safeSimSetString(simStorage, 'yt_default_podcast_host_count', String(defaultPodcastHostCount));
    safeSimSetString(simStorage, 'yt_default_podcast_hosts', JSON.stringify(defaultPodcastHosts));
  }, [defaultPodcastHostCount, defaultPodcastHosts]);

  const [podcastSynthesisMode, setPodcastSynthesisMode] = useState<PodcastSynthesisMode>(() => {
    try {
      return normalizePodcastSynthesisMode(localStorage.getItem('yt_podcast_synthesis_mode'));
    } catch {
      return 'gemini_tts';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_podcast_synthesis_mode', podcastSynthesisMode);
  }, [podcastSynthesisMode]);

  const [defaultPodcastRate, setDefaultPodcastRate] = useState<number>(() => {
    try {
      const n = parseFloat(localStorage.getItem('yt_default_podcast_rate') || '1.0');
      return Number.isFinite(n) ? Math.max(0.75, Math.min(2.0, n)) : 1.0;
    } catch {
      return 1.0;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_podcast_rate', String(defaultPodcastRate));
  }, [defaultPodcastRate]);

  const [defaultSkipSilence, setDefaultSkipSilence] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yt_default_skip_silence') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_skip_silence', String(defaultSkipSilence));
  }, [defaultSkipSilence]);

  const [voiceInputEngine, setVoiceInputEngine] = useState<VoiceInputEngine>(() => {
    try {
      return normalizeVoiceInputEngine(localStorage.getItem('yt_voice_input_engine'));
    } catch {
      return 'browser';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_voice_input_engine', voiceInputEngine);
  }, [voiceInputEngine]);

  const [defaultTtsVoice, setDefaultTtsVoice] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_default_tts_voice') || 'ai:Kore';
    } catch {
      return 'ai:Kore';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_tts_voice', defaultTtsVoice);
  }, [defaultTtsVoice]);

  const [defaultTtsRate, setDefaultTtsRate] = useState<number>(() => {
    try {
      const n = parseFloat(localStorage.getItem('yt_default_tts_rate') || '1.0');
      return Number.isFinite(n) ? Math.max(0.5, Math.min(2.0, n)) : 1.0;
    } catch {
      return 1.0;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_tts_rate', String(defaultTtsRate));
  }, [defaultTtsRate]);

  const [defaultTtsPitch, setDefaultTtsPitch] = useState<number>(() => {
    try {
      const n = parseFloat(localStorage.getItem('lastTtsPitch') || '1.0');
      return Number.isFinite(n) ? clampPitch(n) : 1.0;
    } catch {
      return 1.0;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'lastTtsPitch', String(defaultTtsPitch));
  }, [defaultTtsPitch]);

  const [defaultTtsVolume, setDefaultTtsVolume] = useState<number>(() => {
    try {
      const n = parseFloat(localStorage.getItem('yt_default_tts_volume') || '1.0');
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1.0;
    } catch {
      return 1.0;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_tts_volume', String(defaultTtsVolume));
  }, [defaultTtsVolume]);

  const [simApiKeys, setSimApiKeys] = useState<StoredApiKeyEntry[]>(() => {
    try {
      const raw = localStorage.getItem('yt_sim_api_keys');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_sim_api_keys', JSON.stringify(simApiKeys));
  }, [simApiKeys]);

  const [customModels, setCustomModels] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('yt_custom_models');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_custom_models', JSON.stringify(customModels));
  }, [customModels]);

  // Request 10: New Free Model & Feature Preferences
  const [decisionCoordinatorEnabled, setDecisionCoordinatorEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yt_decision_coordinator_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_decision_coordinator_enabled', String(decisionCoordinatorEnabled));
  }, [decisionCoordinatorEnabled]);
  const [decisionCoordinatorSessionUnavailable, setDecisionCoordinatorSessionUnavailable] = useState<boolean>(false);

  const cardFrameSelections = React.useMemo<Record<string, ResolvedVideoFrameSelection>>(() => {
    const out: Record<string, ResolvedVideoFrameSelection> = {};
    const coordinatorActive = decisionCoordinatorEnabled && !decisionCoordinatorSessionUnavailable;
    for (const video of MOCK_VIDEOS) {
      const effectiveVideo = effectiveVideos.find((ev) => ev.id === video.id) || video;
      const durationSeconds = effectiveVideo.durationSeconds || parseTimestampToSeconds(effectiveVideo.duration) || 180;
      const candidates = extractCandidateVideoFrames({
        transcript: effectiveVideo.transcript,
        summary: effectiveVideo.summary,
        durationSeconds,
        maxCandidates: 6
      });
      const heatmapPeak = effectiveVideo.heatmapMarkers
        ? findMostReplayedHeatmapTimestamp(effectiveVideo.heatmapMarkers, durationSeconds)
        : null;
      const regenSeq = regeneratedTitleSeqMap[video.id] || 0;

      // Build canonical gemini-decision-1 payload for frame coordination
      const decisionBody = buildBestFrameDecisionBody({
        videoTitle: effectiveVideo.originalTitle || effectiveVideo.title,
        aiTitle: effectiveVideo.aiTitle,
        candidates,
        heatmapPeak,
        durationSeconds,
        hasStoryboard: true
      });
      const availableChoices = decisionBody.questions?.thumbnail_frame?.choices || [];

      let decisionResult: { answers: { thumbnail_frame: { choice: string } } } | null = null;
      if (coordinatorActive && candidates.length > 0) {
        if (effectiveVideo.noBestStandoutFrame) {
          decisionResult = { answers: { thumbnail_frame: { choice: NO_BEST_FRAME_CHOICE } } };
        } else {
          const kindRank = (k: string) =>
            k === 'summary_frame' ? 0 : k === 'chapter' ? 1 : k === 'transcript_cue' ? 2 : 3;
          const rankedCandidates = [...candidates].sort((a, b) => kindRank(a.kind) - kindRank(b.kind));
          const picked = rankedCandidates[regenSeq % rankedCandidates.length] || rankedCandidates[0];
          const safeChoice = availableChoices.includes(picked.id) ? picked.id : NO_BEST_FRAME_CHOICE;
          decisionResult = { answers: { thumbnail_frame: { choice: safeChoice } } };
        }
      }

      out[video.id] = resolveRepresentativeVideoFrame({
        videoId: video.id,
        videoTitle: effectiveVideo.originalTitle || effectiveVideo.title,
        aiTitle: effectiveVideo.aiTitle,
        decisionResult,
        candidates,
        heatmapMarkers: effectiveVideo.heatmapMarkers,
        durationSeconds,
        storyboardConfig: {
          baseUrl: 'https://i.ytimg.com/sb/$L/$N.jpg',
          level: {
            levelIdx: 0,
            w: 160,
            h: 90,
            count: Math.max(10, Math.ceil(durationSeconds / 2)),
            cols: 10,
            rows: 10,
            intervalMs: 2000,
            name: 'M$M',
            sigh: 'sim'
          }
        }
      });
    }
    return out;
  }, [decisionCoordinatorEnabled, decisionCoordinatorSessionUnavailable, effectiveVideos, regeneratedTitleSeqMap]);

  const [transcribeModel, setTranscribeModel] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_transcribe_model') || FREE_TRANSCRIBE_MODELS[0];
    } catch {
      return FREE_TRANSCRIBE_MODELS[0];
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_transcribe_model', transcribeModel);
  }, [transcribeModel]);

  const [translatedTranscriptEnabled, setTranslatedTranscriptEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yt_translated_transcript_enabled') === 'true';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_translated_transcript_enabled', String(translatedTranscriptEnabled));
  }, [translatedTranscriptEnabled]);

  const [translateModel, setTranslateModel] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_translate_model') || FREE_TRANSLATE_MODELS[0];
    } catch {
      return FREE_TRANSLATE_MODELS[0];
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_translate_model', translateModel);
  }, [translateModel]);

  const [translateTargetLang, setTranslateTargetLang] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_translate_target_lang') || 'Spanish';
    } catch {
      return 'Spanish';
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_translate_target_lang', translateTargetLang);
  }, [translateTargetLang]);

  const [selectedTtsModel, setSelectedTtsModel] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_tts_model') || FREE_TTS_MODELS[0];
    } catch {
      return FREE_TTS_MODELS[0];
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_tts_model', selectedTtsModel);
  }, [selectedTtsModel]);

  const [liveFollowUpModel, setLiveFollowUpModel] = useState<string>(() => {
    try {
      return localStorage.getItem('yt_live_followup_model') || FREE_LIVE_MODELS[0];
    } catch {
      return FREE_LIVE_MODELS[0];
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_live_followup_model', liveFollowUpModel);
  }, [liveFollowUpModel]);

  const [customVoiceProfiles, setCustomVoiceProfiles] = useState<CustomVoiceProfile[]>(() => {
    try {
      const raw = localStorage.getItem('yt_custom_voice_profiles');
      return raw ? normalizeCustomVoiceProfiles(JSON.parse(raw)) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_custom_voice_profiles', JSON.stringify(customVoiceProfiles));
  }, [customVoiceProfiles]);

  const [altTitleMode, setAltTitleMode] = useState<AltTitleGenerationMode>(() => {
    try {
      const explicitMode = localStorage.getItem('yt_alt_title_mode');
      if (explicitMode !== null) return normalizeAltTitleMode(explicitMode);
      const saved = localStorage.getItem('yt_alt_titles_enabled');
      return saved === null ? 'on' : normalizeAltTitleMode(saved);
    } catch {
      return 'on';
    }
  });
  const altTitlesEnabled = altTitleMode === 'on';
  const [dearrowSimulated, setDearrowSimulated] = useState(true);
  const [dearrowToggledOriginal, setDearrowToggledOriginal] = useState<{ [id: string]: boolean }>({});
  const [cardTitleModes, setCardTitleModes] = useState<{ [id: string]: 'original' | 'dearrow' | 'ai' }>({});
  const [transcriptModes, setTranscriptModes] = useState<{ [id: string]: 'fast' | 'deep' }>({});

  const handleSetAltTitleMode = (nextMode: AltTitleGenerationMode) => {
    const normalized = normalizeAltTitleMode(nextMode);
    setAltTitleMode(normalized);
    const simStorage = getBrowserLocalStorage();
    safeSimSetString(simStorage, 'yt_alt_title_mode', normalized);
    safeSimSetString(simStorage, 'yt_alt_titles_enabled', String(normalized === 'on'));
    setCardTitleModes((prev) => {
      const next: { [id: string]: 'original' | 'dearrow' | 'ai' } = {};
      for (const [id, m] of Object.entries(prev)) {
        if (normalized === 'off' && m === 'ai') continue;
        if (normalized === 'on' && m === 'original') continue;
        if (normalized === 'manual' && m === 'ai') continue;
        next[id] = m;
      }
      return next;
    });
    announceLive(`AI Video Title mode set to ${normalized}`);
  };

  const handleSetAltTitlesEnabled = (nextEnabled: boolean) => {
    handleSetAltTitleMode(nextEnabled ? 'on' : 'off');
  };

  const handleSetChannelTitleRule = (channelName: string, rule: ChannelTitleRule) => {
    setChannelTitleRules((prev) => {
      const next = setChannelTitleRuleInMap(prev, channelName, rule);
      safeSimSetString(getBrowserLocalStorage(), 'yt_channel_title_rules', JSON.stringify(next));
      return next;
    });
    // Clear manual single-card overrides on cards from this channel so the rule applies immediately
    setCardTitleModes((prev) => {
      const next = { ...prev };
      effectiveVideos.forEach((v) => {
        if (v.channel.trim().toLowerCase() === channelName.trim().toLowerCase()) {
          delete next[v.id];
        }
      });
      return next;
    });
    setRuleMenuOpenId(null);
    announceLive(`Channel rule saved: ${channelName} set to ${rule}`);
  };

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

  const handleSeekTimestamp = (videoId: string, tsStr: string, seconds: number) => {
    const video = effectiveVideos.find((v) => v.id === videoId);
    let cueIdx = -1;
    let cueLineIdx: number | null = null;
    if (video) {
      const parsed = parseTranscriptCues(video.transcript, { skipSilence: skipSilence[videoId] !== false });
      const idx = findTranscriptCueIndexForSeconds(parsed.cues, seconds);
      if (idx >= 0 && parsed.cues[idx]) {
        cueIdx = idx;
        cueLineIdx = parsed.cues[idx].lineIndex;
      }
    }
    setActiveSeek((prev) => ({
      ...prev,
      [videoId]: {
        seconds,
        tsStr,
        cueIndex: cueIdx >= 0 ? cueIdx : 0,
        updatedAt: Date.now()
      }
    }));
    if (cueLineIdx !== null) {
      setActiveTtsLine((prev) => ({ ...prev, [videoId]: cueLineIdx }));
      setActiveTtsTs((prev) => ({ ...prev, [videoId]: tsStr }));
    }
    const cleanTs = tsStr.replace(/[\[\]]/g, '');
    showTtsToast(`Jumped to ${cleanTs}`, videoId);
    announceLive(`Jumped to ${cleanTs}`);
  };

  const toggleCardTitle = (videoId: string, video: MockVideo, allowMusicManual = false) => {
    if (video.isMusic) {
      if (!allowMusicManual) return;
      setCardTitleModes((prev) => {
        const nextMode = prev[videoId] === 'ai' ? 'original' : 'ai';
        return { ...prev, [videoId]: nextMode };
      });
      setDearrowToggledOriginal((prev) => ({ ...prev, [videoId]: false }));
      announceLive(`Toggled AI title for ${video.title}`);
      return;
    }
    const formattedDearrowTitle = video.dearrowTitle
      ? formatDeArrowTitle(video.dearrowTitle, { formatMode: 'clean' }) || video.dearrowTitle
      : '';
    const hasDearrow = Boolean(dearrowSimulated && formattedDearrowTitle);
    const dearrowSameAsOriginal = Boolean(
      hasDearrow &&
        isDeArrowTitleSameAsOriginal(video.originalTitle || video.title, formattedDearrowTitle)
    );
    const currentDecision = resolveAutoTitleDecision({
      altTitlesEnabled,
      altTitleMode,
      isMusic: video.isMusic,
      hasDeArrowTitle: hasDearrow,
      dearrowSameAsOriginal,
      channelName: video.channel,
      channelRules: channelTitleRules,
      manualOverride: cardTitleModes[video.id] || null
    });
    const nextMode = resolveNextFeedCardTitleModeOnToggle({
      currentMode: currentDecision.mode === 'music' ? 'original' : currentDecision.mode,
      hasDeArrowTitle: hasDearrow
    });
    setCardTitleModes((prev) => ({ ...prev, [videoId]: nextMode }));
    setDearrowToggledOriginal((prev) => ({ ...prev, [videoId]: false }));
  };

  const handleClickDearrowButton = (video: MockVideo) => {
    const formattedDearrowTitle = video.dearrowTitle
      ? formatDeArrowTitle(video.dearrowTitle, { formatMode: 'clean' }) || video.dearrowTitle
      : '';
    const hasDearrow = Boolean(dearrowSimulated && formattedDearrowTitle);
    if (!hasDearrow) return;
    const dearrowSameAsOriginal = isDeArrowTitleSameAsOriginal(
      video.originalTitle || video.title,
      formattedDearrowTitle
    );
    const currentDecision = resolveAutoTitleDecision({
      altTitlesEnabled,
      altTitleMode,
      isMusic: video.isMusic,
      hasDeArrowTitle: hasDearrow,
      dearrowSameAsOriginal,
      channelName: video.channel,
      channelRules: channelTitleRules,
      manualOverride: cardTitleModes[video.id] || null
    });
    const effectiveMode =
      video.isMusic && cardTitleModes[video.id] === 'ai' ? 'ai' : currentDecision.mode;
    const result = resolveDeArrowButtonClickResult({
      currentMode: effectiveMode === 'music' ? 'original' : effectiveMode,
      dearrowToggledOriginal: Boolean(dearrowToggledOriginal[video.id]),
      hasDeArrowTitle: hasDearrow
    });
    setCardTitleModes((prev) => ({ ...prev, [video.id]: result.nextMode }));
    setDearrowToggledOriginal((prev) => ({
      ...prev,
      [video.id]: result.nextDearrowToggledOriginal
    }));
    announceLive(
      result.nextMode === 'dearrow'
        ? `Showing DeArrow title for ${video.title}`
        : `Showing original YouTube title for ${video.title}`
    );
  };

  const handleRegenerateCardTitle = (videoId: string, video: MockVideo) => {
    setRegeneratedTitleSeqMap((prev) => ({
      ...prev,
      [videoId]: (prev[videoId] || 0) + 1
    }));
    setCardTitleModes((prev) => ({ ...prev, [videoId]: 'ai' }));
    setDearrowToggledOriginal((prev) => ({ ...prev, [videoId]: false }));
    setHeaderTitleModes((prev) =>
      Object.prototype.hasOwnProperty.call(prev, videoId) || openWindows[videoId]
        ? { ...prev, [videoId]: 'ai' }
        : prev
    );
    announceLive(`Regenerated AI title for ${video.title}`);
    if (openWindows[videoId]) {
      showTtsToast('Regenerated AI video title', videoId);
    }
  };

  // Close menus on outside click
  useEffect(() => {
    const handleClick = () => {
      setActiveMenuId(null);
      setRuleMenuOpenId(null);
      setHeaderOverflowOpen({});
    };
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, []);

  // Global pointer listeners for multi-window drag & resize (summary windows, history, quick menu)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const state = dragResizeRef.current;
      if (!state) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      const s = state.startBounds;
      const minW = state.targetKind === 'quickMenu' ? 240 : state.targetKind === 'settings' ? 360 : 340;
      const minH = state.targetKind === 'quickMenu' ? 200 : state.targetKind === 'settings' ? 340 : 300;

      let nextBounds: WindowBounds;
      if (state.type === 'drag') {
        nextBounds = clampWindowBounds(
          { left: s.left + dx, top: s.top + dy, width: s.width, height: s.height },
          { width: vw, height: vh },
          minW,
          minH
        );
      } else {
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
        nextBounds = clampWindowBounds(
          { left: nextLeft, top: nextTop, width: nextWidth, height: nextHeight },
          { width: vw, height: vh },
          minW,
          minH
        );
      }

      if (state.targetKind === 'history') {
        setHistoryBounds(nextBounds);
      } else if (state.targetKind === 'quickMenu') {
        setQuickMenuBounds(nextBounds);
      } else if (state.targetKind === 'settings') {
        setSettingsBounds(nextBounds);
      } else if (state.videoId) {
        const vid = state.videoId;
        setWindowBounds((prev) => ({ ...prev, [vid]: nextBounds }));
        if (state.type === 'resize') {
          setWindowSizeMap((prev) => ({ ...prev, [vid]: { width: nextBounds.width, height: nextBounds.height } }));
        }
      }
    };

    const handleMouseUp = () => {
      dragResizeRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const openWindowIdsKey = Object.entries(openWindows)
    .filter(([, w]) => !w.minimized)
    .map(([id]) => id)
    .sort()
    .join(',');

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observers: ResizeObserver[] = [];
    const ids = openWindowIdsKey ? openWindowIdsKey.split(',') : [];
    ids.forEach((id) => {
      const el = windowContainerRefs.current[id];
      if (!el) return;
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.round(entry.contentRect.width);
          const h = Math.round(entry.contentRect.height);
          if (w > 0 && h > 0) {
            setWindowSizeMap((prev) => {
              const cur = prev[id];
              if (cur && cur.width === w && cur.height === h) return prev;
              return { ...prev, [id]: { width: w, height: h } };
            });
          }
        }
      });
      ro.observe(el);
      observers.push(ro);
    });
    return () => {
      observers.forEach((o) => o.disconnect());
    };
  }, [openWindowIdsKey]);

  const focusWindow = (id: string) => {
    const winBounds = DIALOG_Z_INDEX_TIERS.simulator.floating_window;
    const maxOffset = winBounds.max - winBounds.base;
    setWindowZIndices((prev) => {
      if (windowZOffsetRef.current < maxOffset) {
        windowZOffsetRef.current += 1;
        return {
          ...prev,
          [id]: computeTieredOverlayZIndex('floating_window', windowZOffsetRef.current, 'simulator')
        };
      }
      const openKeys = Object.keys(prev).filter((k) => k !== id && openWindowsRef.current[k]);
      openKeys.sort((a, b) => (prev[a] || 0) - (prev[b] || 0));
      const renormalized: Record<string, number> = {};
      openKeys.forEach((k, idx) => {
        renormalized[k] = computeTieredOverlayZIndex('floating_window', idx, 'simulator');
      });
      const nextOffset = Math.min(maxOffset, openKeys.length);
      windowZOffsetRef.current = nextOffset;
      renormalized[id] = computeTieredOverlayZIndex('floating_window', nextOffset, 'simulator');
      return renormalized;
    });
    setFocusedVideoId(id);
    setFocusAnimatingVideoId(id);
    if (focusAnimTimerRef.current !== null) {
      window.clearTimeout(focusAnimTimerRef.current);
    }
    focusAnimTimerRef.current = window.setTimeout(() => {
      focusAnimTimerRef.current = null;
      setFocusAnimatingVideoId((cur) => (cur === id ? null : cur));
    }, 450);
  };

  const ensureWindowBounds = (id: string) => {
    setWindowBounds((prev) => {
      if (prev[id]) return prev;
      const existingOpenCount = Object.values(openWindows).filter((w) => !w.minimized).length;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      const computed = computeDefaultWindowBounds({ width: vw, height: vh }, existingOpenCount);
      return { ...prev, [id]: computed };
    });
  };

  const openVideoWindow = (video: MockVideo) => {
    ensureWindowBounds(video.id);
    setOpenWindows((prev) => ({
      ...prev,
      [video.id]: {
        minimized: false,
        mode: prev[video.id]?.mode || 'summary',
        source: prev[video.id]?.source || defaultSummarySource
      }
    }));
    setWindowModels((prev) => (prev[video.id] ? prev : { ...prev, [video.id]: defaultSummaryModel }));
    setComposerModel((prev) => (prev[video.id] ? prev : { ...prev, [video.id]: defaultSummaryModel }));
    setTranscriptModes((prev) =>
      prev[video.id] ? prev : { ...prev, [video.id]: summaryDefaults.transcriptMode }
    );
    setSelectedVoice((prev) => (prev[video.id] ? prev : { ...prev, [video.id]: defaultTtsVoice }));
    setTtsState((prev) => (prev[video.id] ? prev : { ...prev, [video.id]: { status: 'idle', rate: defaultTtsRate } }));
    setTtsVolume((prev) => (prev[video.id] !== undefined ? prev : { ...prev, [video.id]: defaultTtsVolume }));
    setTtsPitch((prev) =>
      prev[video.id] !== undefined ? prev : { ...prev, [video.id]: clampPitch(defaultTtsPitch) }
    );
    setSkipSilence((prev) => (prev[video.id] !== undefined ? prev : { ...prev, [video.id]: defaultSkipSilence }));
    setSyncYouTubeTheme((prev) =>
      prev[video.id] !== undefined ? prev : { ...prev, [video.id]: defaultSyncYouTubeTheme }
    );
    setReadabilityTheme((prev) =>
      prev[video.id]
        ? prev
        : {
            ...prev,
            [video.id]: defaultSyncYouTubeTheme ? simulatedYouTubeTheme : defaultReadabilityTheme
          }
    );
    setPodcastHostCount((prev) =>
      prev[video.id] !== undefined ? prev : { ...prev, [video.id]: defaultPodcastHostCount }
    );
    setPodcastHostsMap((prev) =>
      prev[video.id]
        ? prev
        : { ...prev, [video.id]: buildDefaultPodcastHosts(defaultPodcastHostCount, defaultPodcastHosts) }
    );
    setPodcastRate((prev) => (prev[video.id] !== undefined ? prev : { ...prev, [video.id]: defaultPodcastRate }));
    focusWindow(video.id);
    setActiveMenuId(null);
    try {
      const saved = localStorage.getItem('yt_summariser_draft_' + video.id);
      if (saved && !composerText[video.id]) {
        setComposerText((prev) => ({ ...prev, [video.id]: saved }));
      }
      const savedChat = localStorage.getItem('yt_summariser_chat_' + video.id);
      if (savedChat !== null) {
        const parsedChat = JSON.parse(savedChat);
        if (Array.isArray(parsedChat)) {
          setConversationTurns((prev) => ({ ...prev, [video.id]: parsedChat }));
        }
      }
      if (!podcastEpisodesRef.current[video.id]) {
        const savedPod = loadSimPodcastEpisode(getBrowserLocalStorage(), video.id);
        if (savedPod.episode) {
          setPodcastEpisodes((prev) => ({ ...prev, [video.id]: savedPod.episode }));
        }
      }
    } catch {}
  };

  const handleResetAllSettings = () => {
    setUiAccentColor('');
    setContinueAudioOnMinimize(true);
    setAppThemeMode('system');
    setUiFormatting(DEFAULT_UI_FORMATTING_PREFS);
    setGenFormatting(DEFAULT_GENERATED_TEXT_PREFS);
    setDefaultReadabilityTheme('system');
    setDefaultSyncYouTubeTheme(true);
    setDefaultSummaryModel('gemini-3.8-flash');
    setDefaultSummarySource('video');
    handleSetDefaultSummaryPersona('executive');
    setOutputLanguage('English');
    setAutoStartSummary(true);
    setSummaryDefaults(DEFAULT_SUMMARY_OPTS);
    handleSetAltTitleMode('on');
    setChannelTitleRules({});
    safeSimRemove(getBrowserLocalStorage(), 'yt_channel_title_rules');
    setDefaultPodcastHostCount(2);
    setDefaultPodcastHosts(buildDefaultPodcastHosts(2));
    setPodcastSynthesisMode('gemini_tts');
    setDefaultPodcastRate(1.0);
    setFollowAlong(true);
    safeSimSetString(getBrowserLocalStorage(), 'yt_follow_along', 'true');
    setDefaultSkipSilence(true);
    setVoiceInputEngine('browser');
    setDefaultTtsVoice('ai:Kore');
    setDefaultTtsRate(1.0);
    setDefaultTtsPitch(1.0);
    setDefaultTtsVolume(1.0);
    setShowHistoryBottomTab(true);
    setHistoryPageScope('all_pages');
    setHistoryTabVisibility('always');
    setCustomModels([]);
    setDecisionCoordinatorEnabled(true);
    setDecisionCoordinatorSessionUnavailable(false);
    setTranscribeModel(FREE_TRANSCRIBE_MODELS[0]);
    setTranslatedTranscriptEnabled(false);
    setTranslateModel(FREE_TRANSLATE_MODELS[0]);
    setTranslateTargetLang('Spanish');
    setSelectedTtsModel(FREE_TTS_MODELS[0]);
    setLiveFollowUpModel(FREE_LIVE_MODELS[0]);
    setCustomVoiceProfiles([]);
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setSettingsBounds(computeDefaultSettingsBounds(vw, vh));
    announceLive('All settings reset to factory defaults');
  };

  const handleBuildSettingsExportPayload = (includeApiKeys: boolean) => {
    return buildSettingsExportPayload(
      {
        appThemeMode,
        uiAccentColor,
        uiFormatting,
        genFormatting,
        defaultReadabilityTheme,
        syncYouTubeTheme: defaultSyncYouTubeTheme,
        defaultSummaryModel,
        defaultSummarySource,
        summaryPersona,
        outputLanguage,
        autoStartSummary,
        decisionCoordinatorEnabled,
        translateModel,
        translateTargetLang,
        liveFollowUpModel,
        summaryDefaults,
        altTitleMode,
        channelTitleRules,
        defaultPodcastHostCount,
        defaultPodcastHosts,
        podcastSynthesisMode,
        defaultPodcastRate,
        continueAudioOnMinimize,
        followAlong,
        defaultSkipSilence,
        voiceInputEngine,
        transcribeModel,
        translatedTranscriptEnabled,
        selectedTtsModel,
        defaultTtsVoice,
        defaultTtsRate,
        defaultTtsPitch,
        defaultTtsVolume,
        customVoiceProfiles,
        showHistoryBottomTab,
        historyPageScope,
        historyTabVisibility,
        customModels,
        apiKeys: simApiKeys
      },
      { includeApiKeys }
    );
  };

  const handleImportSettingsJson = (rawInput: string) => {
    const parsed = parseSettingsImportPayload(rawInput);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    const s = parsed.settings;
    if (s.appThemeMode !== undefined) handleSetAppThemeMode(s.appThemeMode);
    if (s.uiAccentColor !== undefined) setUiAccentColor(s.uiAccentColor);
    if (s.uiFormatting !== undefined) setUiFormatting(s.uiFormatting);
    if (s.genFormatting !== undefined) setGenFormatting(s.genFormatting);
    if (s.defaultReadabilityTheme !== undefined) setDefaultReadabilityTheme(s.defaultReadabilityTheme);
    if (s.syncYouTubeTheme !== undefined) setDefaultSyncYouTubeTheme(s.syncYouTubeTheme);

    if (s.customModels !== undefined) setCustomModels(s.customModels);
    if (s.defaultSummaryModel !== undefined) setDefaultSummaryModel(s.defaultSummaryModel);
    if (s.defaultSummarySource !== undefined) setDefaultSummarySource(s.defaultSummarySource);
    if (s.summaryPersona !== undefined) handleSetDefaultSummaryPersona(s.summaryPersona);
    if (s.outputLanguage !== undefined) setOutputLanguage(s.outputLanguage);
    if (s.autoStartSummary !== undefined) setAutoStartSummary(s.autoStartSummary);
    if (s.decisionCoordinatorEnabled !== undefined) {
      setDecisionCoordinatorEnabled(s.decisionCoordinatorEnabled);
      if (s.decisionCoordinatorEnabled) setDecisionCoordinatorSessionUnavailable(false);
    }
    if (s.translateModel !== undefined) setTranslateModel(s.translateModel);
    if (s.translateTargetLang !== undefined) setTranslateTargetLang(s.translateTargetLang);
    if (s.liveFollowUpModel !== undefined) setLiveFollowUpModel(s.liveFollowUpModel);
    if (s.summaryDefaults !== undefined) {
      setSummaryDefaults((prev) => ({ ...prev, ...s.summaryDefaults }));
    }

    if (s.altTitleMode !== undefined) handleSetAltTitleMode(s.altTitleMode);
    if (s.channelTitleRules !== undefined) {
      setChannelTitleRules(s.channelTitleRules);
      safeSimSetString(getBrowserLocalStorage(), 'yt_channel_title_rules', JSON.stringify(s.channelTitleRules));
    }

    if (s.defaultPodcastHostCount !== undefined) {
      setDefaultPodcastHostCount(s.defaultPodcastHostCount);
      if (s.defaultPodcastHosts === undefined) {
        setDefaultPodcastHosts((prev) => buildDefaultPodcastHosts(s.defaultPodcastHostCount!, prev));
      }
    }
    if (s.defaultPodcastHosts !== undefined) {
      setDefaultPodcastHosts(s.defaultPodcastHosts);
    }
    if (s.podcastSynthesisMode !== undefined) setPodcastSynthesisMode(s.podcastSynthesisMode);
    if (s.defaultPodcastRate !== undefined) setDefaultPodcastRate(s.defaultPodcastRate);
    if (s.continueAudioOnMinimize !== undefined) setContinueAudioOnMinimize(s.continueAudioOnMinimize);

    if (s.followAlong !== undefined) {
      setFollowAlong(s.followAlong);
      safeSimSetString(getBrowserLocalStorage(), 'yt_follow_along', String(s.followAlong));
    }
    if (s.defaultSkipSilence !== undefined) setDefaultSkipSilence(s.defaultSkipSilence);
    if (s.voiceInputEngine !== undefined) setVoiceInputEngine(s.voiceInputEngine);
    if (s.transcribeModel !== undefined) setTranscribeModel(s.transcribeModel);
    if (s.translatedTranscriptEnabled !== undefined) {
      setTranslatedTranscriptEnabled(s.translatedTranscriptEnabled);
    }
    if (s.selectedTtsModel !== undefined) setSelectedTtsModel(s.selectedTtsModel);
    if (s.defaultTtsVoice !== undefined) setDefaultTtsVoice(s.defaultTtsVoice);
    if (s.defaultTtsRate !== undefined) setDefaultTtsRate(s.defaultTtsRate);
    if (s.defaultTtsPitch !== undefined) setDefaultTtsPitch(s.defaultTtsPitch);
    if (s.defaultTtsVolume !== undefined) setDefaultTtsVolume(s.defaultTtsVolume);
    if (s.customVoiceProfiles !== undefined) setCustomVoiceProfiles(s.customVoiceProfiles);

    if (s.showHistoryBottomTab !== undefined) setShowHistoryBottomTab(s.showHistoryBottomTab);
    if (s.historyPageScope !== undefined) setHistoryPageScope(s.historyPageScope);
    if (s.historyTabVisibility !== undefined) setHistoryTabVisibility(s.historyTabVisibility);

    let importedKeysCount = 0;
    if (parsed.hasApiKeys) {
      setSimApiKeys((prev) => mergeImportedApiKeys(prev, parsed.apiKeys));
      importedKeysCount = parsed.apiKeys.length;
    }

    announceLive(
      `Imported ${parsed.appliedKeys.length} settings${
        importedKeysCount ? ` and ${importedKeysCount} API key(s)` : ''
      }`
    );
    return {
      ok: true,
      importedCount: parsed.appliedKeys.length,
      importedKeysCount
    };
  };

  const handleRateResponse = (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId = 'main',
    note?: string
  ) => {
    const key = buildResponseRatingKey(videoId, targetType, targetId);
    const existing = responseRatings[key];
    const toggledOff = existing && existing.rating === rating && note === undefined;
    setResponseRatings((prev) => {
      const { nextMap } = applyResponseRating(prev, {
        videoId,
        targetType,
        targetId,
        rating,
        note
      });
      return nextMap;
    });
    if (note !== undefined) {
      announceLive('Rating feedback saved');
    } else if (toggledOff) {
      announceLive('Rating cleared');
    } else {
      announceLive(rating === 'up' ? 'Thumbs up rating saved' : 'Thumbs down rating saved');
    }
  };

  const [copiedVideoId, setCopiedVideoId] = useState<string | null>(null);
  const copyVideoUrl = async (videoId: string) => {
    const url = safeWatchUrl(videoId);
    if (!url) {
      announceLive('Invalid video URL');
      return;
    }
    const res = await copyTextWithFallback(url);
    if (res.ok) {
      setCopiedVideoId(videoId);
      announceLive('Copied video URL to clipboard');
      scheduleTrackedMiscTimer(() => setCopiedVideoId((curr) => (curr === videoId ? null : curr)), 2000);
    } else {
      announceLive('Clipboard write permission denied by browser');
    }
  };

  const [transcriptSearch, setTranscriptSearch] = useState<{ [id: string]: string }>({});
  const [transcriptFilterOnly, setTranscriptFilterOnly] = useState<{ [id: string]: boolean }>({});
  const [activeMatchIndex, setActiveMatchIndex] = useState<{ [id: string]: number }>({});
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<{ [id: string]: string }>({});

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const v = window.speechSynthesis.getVoices();
      if (v && v.length) {
        setBrowserVoices(v);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, []);

  const [ttsState, setTtsState] = useState<{ [id: string]: { status: 'idle' | 'playing' | 'paused'; rate: number } }>({});
  const [ttsVolume, setTtsVolume] = useState<{ [id: string]: number }>({});
  const [ttsPitch, setTtsPitch] = useState<{ [id: string]: number }>({});
  const [skipSilence, setSkipSilence] = useState<{ [id: string]: boolean }>({});
  const [activeTtsLine, setActiveTtsLine] = useState<{ [id: string]: number | null }>({});
  const [activeTtsTs, setActiveTtsTs] = useState<{ [id: string]: string | null }>({});
  const activeTtsTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [ttsToasts, setTtsToasts] = useState<Record<string, { message: string; visible: boolean }>>({});
  const ttsToastTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const activeTtsVideoIdRef = useRef<string | null>(null);
  const ttsRunSeqRef = useRef<Record<string, number>>({});
  const ttsDelayTimerRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const ttsStateRef = useRef(ttsState);
  ttsStateRef.current = ttsState;
  const ttsProgressStateRef = useRef<
    Record<
      string,
      {
        cues: TranscriptCue[];
        totalChars: number;
        estMs: number;
        elapsedBeforePauseMs: number;
        segmentStartedAt: number;
        rate: number;
        charOffset: number;
        fullSpokenLength: number;
        sentenceOffsets: number[];
      }
    >
  >({});
  const ttsSentenceIndexRef = useRef<Record<string, number>>({});
  const ttsPendingRestartRef = useRef<
    Record<
      string,
      {
        startSentenceIndex: number;
        elapsedBeforePauseMs?: number;
      } | null
    >
  >({});
  const selectedVoiceRef = useRef(selectedVoice);
  selectedVoiceRef.current = selectedVoice;
  const skipSilenceRef = useRef(skipSilence);
  skipSilenceRef.current = skipSilence;
  const ttsVolumeRef = useRef(ttsVolume);
  ttsVolumeRef.current = ttsVolume;
  const ttsPitchRef = useRef(ttsPitch);
  ttsPitchRef.current = ttsPitch;
  const defaultTtsVoiceRef = useRef(defaultTtsVoice);
  defaultTtsVoiceRef.current = defaultTtsVoice;
  const browserVoicesRef = useRef(browserVoices);
  browserVoicesRef.current = browserVoices;
  const customVoiceProfilesRef = useRef(customVoiceProfiles);
  customVoiceProfilesRef.current = customVoiceProfiles;
  const selectedTtsModelRef = useRef(selectedTtsModel);
  selectedTtsModelRef.current = selectedTtsModel;
  const effectiveVideosRef = useRef(effectiveVideos);
  effectiveVideosRef.current = effectiveVideos;
  const voiceRunSeqRef = useRef<Record<string, number>>({});
  const voiceRecRef = useRef<Record<string, any>>({});
  const podcastVoiceRunSeqRef = useRef<Record<string, number>>({});
  const podcastVoiceRecRef = useRef<Record<string, any>>({});

  useEffect(() => {
    return () => {
      Object.values(ttsToastTimersRef.current).forEach((t) => clearTimeout(t));
      ttsToastTimersRef.current = {};
    };
  }, []);

  const showTtsToast = (msg: string, targetVideoId?: string | null) => {
    const targetId = targetVideoId || focusedVideoId;
    if (!targetId) return;
    const prevTimer = ttsToastTimersRef.current[targetId];
    if (prevTimer) clearTimeout(prevTimer);
    setTtsToasts((prev) => ({
      ...prev,
      [targetId]: { message: msg, visible: true }
    }));
    ttsToastTimersRef.current[targetId] = setTimeout(() => {
      setTtsToasts((prev) => ({
        ...prev,
        [targetId]: prev[targetId] ? { ...prev[targetId], visible: false } : { message: '', visible: false }
      }));
      delete ttsToastTimersRef.current[targetId];
    }, 1200);
  };

  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    if (historyOpen) {
      bumpHistoryZIndex();
    }
  }, [historyOpen]);
  const [historySearch, setHistorySearch] = useState('');
  const storageBootResultRef = useRef<ReturnType<typeof runSimStorageMigration> | null>(null);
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
  const [closedSummaries, setClosedSummaries] = useState<HistoryItem[]>(() => {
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
  });

  const [readabilityMode, setReadabilityMode] = useState<{ [id: string]: boolean }>({});
  const [readabilityFont, setReadabilityFont] = useState<{ [id: string]: 'serif' | 'sans' }>({});
  const [readabilityTheme, setReadabilityTheme] = useState<{ [id: string]: 'system' | 'light' | 'sepia' | 'dark' }>({});
  const [readabilitySize, setReadabilitySize] = useState<{ [id: string]: number }>({});
  const [exportMenuOpen, setExportMenuOpen] = useState<{ [id: string]: boolean }>({});
  const [simulatedYouTubeTheme, setSimulatedYouTubeTheme] = useState<'dark' | 'light'>('dark');
  const [syncYouTubeTheme, setSyncYouTubeTheme] = useState<{ [id: string]: boolean }>({});

  const [conversationTurns, setConversationTurns] = useState<{ [id: string]: ChatTurn[] }>(() => {
    const initial: { [id: string]: ChatTurn[] } = {
      D_clickbait_chip: [
        {
          q: 'How does the energy efficiency compare to standard servers?',
          a: 'The 128-core RISC-V platform delivers **2.1x higher performance-per-watt** compared to current x86 servers in sparse linear algebra and neural inference workloads, primarily due to out-of-order custom vector units on the 3nm node [02:15].',
          model: 'gemini-3.8-flash',
          sources: [
            { uri: 'https://riscv.org/specifications', title: 'RISC-V Datacenter Benchmarks' },
            { uri: 'https://semianalysis.com/riscv-efficiency', title: 'SemiAnalysis Architecture Analysis' }
          ]
        }
      ]
    };
    try {
      MOCK_VIDEOS.forEach((v) => {
        const raw = localStorage.getItem('yt_summariser_chat_' + v.id);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            initial[v.id] = parsed;
          }
        }
      });
    } catch {}
    return initial;
  });

  const persistChatTurns = (videoId: string, nextTurns: ChatTurn[]) => {
    const res = saveSimChatTurns(
      getBrowserLocalStorage(),
      videoId,
      nextTurns,
      Object.keys(openWindowsRef.current)
    );
    if (!res.ok && res.reason === 'quota_exceeded') {
      showTtsToast('Browser storage full — chat kept in open window only.', videoId);
      announceLive('Browser storage full while saving follow-up chat');
    }
  };

  const [composerText, setComposerText] = useState<{ [id: string]: string }>({});
  const [composerModel, setComposerModel] = useState<{ [id: string]: string }>({});
  const [simFollowUpUnavailable, setSimFollowUpUnavailable] = useState<Record<string, boolean>>({});
  const [simFollowUpErrorKind, setSimFollowUpErrorKind] = useState<Record<string, FollowUpSimulatedErrorKind>>({});
  const [followUpErrorState, setFollowUpErrorState] = useState<
    Record<string, { kind: string; message: string; model: string; pendingQuestion: string } | null>
  >({});
  const [modelCooldowns, setModelCooldowns] = useState<Record<string, boolean>>({});
  const [followUpFallbackNote, setFollowUpFallbackNote] = useState<Record<string, string | null>>({});
  const [followUpMode, setFollowUpMode] = useState<Record<string, 'standard' | 'live'>>({});
  const [liveSessionActive, setLiveSessionActive] = useState<Record<string, boolean>>({});
  const [windowTranslateTargetLang, setWindowTranslateTargetLang] = useState<Record<string, string>>({});
  const [translationsMap, setTranslationsMap] = useState<Record<string, TranslationCacheEntry>>({});
  const [translatingMap, setTranslatingMap] = useState<Record<string, boolean>>({});
  const [translatingLangMap, setTranslatingLangMap] = useState<Record<string, string>>({});
  const [composerGSearch, setComposerGSearch] = useState<{ [id: string]: boolean }>({});
  const [composerGMaps, setComposerGMaps] = useState<{ [id: string]: boolean }>({});
  const [isRecordingVoice, setIsRecordingVoice] = useState<{ [id: string]: boolean }>({});
  const [isAnsweringFollowUp, setIsAnsweringFollowUp] = useState<{ [id: string]: boolean }>({});
  const followUpInFlightRef = useRef<Record<string, boolean>>({});
  const [regeneratingTurnIdx, setRegeneratingTurnIdx] = useState<Record<string, number | null>>({});

  // FEAT-07 Multi-Host Podcast State
  const [podcastHostCount, setPodcastHostCount] = useState<Record<string, number>>({});
  const [podcastHostsMap, setPodcastHostsMap] = useState<Record<string, PodcastHost[]>>({});
  const [podcastEpisodes, setPodcastEpisodes] = useState<Record<string, PodcastEpisode | null>>(() => {
    const loaded = loadAllSimPodcasts(getBrowserLocalStorage());
    return loaded.episodes;
  });
  const [podcastGenerating, setPodcastGenerating] = useState<Record<string, boolean>>({});
  const [podcastInteracting, setPodcastInteracting] = useState<Record<string, boolean>>({});
  const [podcastListeningVoice, setPodcastListeningVoice] = useState<Record<string, boolean>>({});
  const [podcastPlaybackStatus, setPodcastPlaybackStatus] = useState<
    Record<string, 'idle' | 'playing' | 'paused'>
  >({});
  const [podcastActiveTurnIdx, setPodcastActiveTurnIdx] = useState<Record<string, number>>({});
  const [podcastRate, setPodcastRate] = useState<Record<string, number>>({});
  const [podcastQaDraft, setPodcastQaDraft] = useState<Record<string, string>>({});
  const podcastRunSeqRef = useRef<Record<string, number>>({});
  const podcastEpisodesRef = useRef<Record<string, PodcastEpisode | null>>({});
  const podcastFallbackTimerRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const podcastRateRef = useRef<Record<string, number>>({});
  const podcastStatusRef = useRef<Record<string, 'idle' | 'playing' | 'paused'>>({});
  const activePodcastUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const activePodcastVideoIdRef = useRef<string | null>(null);
  const translationsMapRef = useRef<Record<string, TranslationCacheEntry>>({});
  podcastEpisodesRef.current = podcastEpisodes;
  podcastStatusRef.current = podcastPlaybackStatus;
  translationsMapRef.current = translationsMap;

  // Startup migration feedback & cross-tab storage synchronization (never writes back on storage events)
  useEffect(() => {
    const boot = storageBootResultRef.current;
    if (boot?.deferred) {
      announceLive(
        `Storage created by a newer schema (v${boot.schemaVersion}); persistent writes safely deferred.`
      );
    } else if (boot?.corruptedDetected) {
      announceLive('Recovered simulator storage from corrupted cache entries.');
    }
    if (typeof window === 'undefined') return;
    const onStorageSync = (evt: StorageEvent) => {
      if (evt.storageArea !== window.localStorage) return;
      const k = evt.key;
      if (
        k === null ||
        k === SIM_CACHE_DATA_KEY ||
        k === SIM_CACHE_INDEX_KEY ||
        k === SIM_STORAGE_SCHEMA_KEY
      ) {
        const refreshed = loadSimClosedSummaries(getBrowserLocalStorage(), Object.keys(openWindowsRef.current), {
          reconcile: false
        });
        setClosedSummaries(refreshed.items);
      }
      if (k === null || k === SIM_POD_INDEX_KEY || k.startsWith(SIM_POD_PREFIX)) {
        const remotePods = loadAllSimPodcasts(getBrowserLocalStorage()).episodes;
        setPodcastEpisodes((prev) => {
          const next: Record<string, PodcastEpisode | null> = {};
          for (const [vid, ep] of Object.entries(prev)) {
            if (openWindowsRef.current[vid]) {
              next[vid] = ep;
            }
          }
          for (const [vid, ep] of Object.entries(remotePods)) {
            if (!openWindowsRef.current[vid] || !next[vid]) {
              next[vid] = ep;
            }
          }
          return next;
        });
      }
    };
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  useEffect(() => {
    setReadabilityTheme((prev) => {
      const next = { ...prev };
      Object.keys(openWindows).forEach((id) => {
        if (syncYouTubeTheme[id] !== false) {
          next[id] = simulatedYouTubeTheme;
        }
      });
      return next;
    });
    if (typeof document !== 'undefined') {
      if (simulatedYouTubeTheme === 'dark') {
        document.documentElement.setAttribute('dark', '');
      } else {
        document.documentElement.removeAttribute('dark');
      }
    }
  }, [simulatedYouTubeTheme, syncYouTubeTheme, openWindows]);

  const handleExportTxt = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const isTx = mode === 'transcript';
    const divider = '='.repeat(76);
    const subDivider = '-'.repeat(76);
    const content = formatMathSymbolsInText(isTx ? video.transcript : video.summary);
    const persona = windowPersonas[video.id] || summaryPersona;

    let out = `${divider}\n`;
    out += `YOUTUBE FEED SUMMARISER - ${isTx ? 'TRANSCRIPT' : 'SUMMARY'} EXPORT\n`;
    out += `${divider}\n\n`;
    out += `Title:       ${video.title}\n`;
    out += `Channel:     ${video.channel}\n`;
    out += `Video ID:    ${video.id}\n`;
    out += `Video URL:   ${safeWatchUrl(video.id) || ''}\n`;
    out += `Persona:     ${persona}\n`;
    out += `Export Type: ${isTx ? 'Full Transcript' : 'Video Summary'}\n`;
    out += `Exported:    ${new Date().toLocaleString()}\n\n`;
    out += `${subDivider}\nCONTENT\n${subDivider}\n\n`;
    out += content.trim() + '\n\n';
    out += `${divider}\nExported from YouTube Feed Summariser (Gemini)\n${divider}\n`;

    const blob = new Blob([out], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    let a: HTMLAnchorElement | null = null;
    try {
      a = document.createElement('a');
      a.href = url;
      a.download = `${video.title.slice(0, 50).replace(/[/\\?%*:|"<>]/g, '-')}-${mode}.txt`;
      document.body.appendChild(a);
      a.click();
    } finally {
      setTimeout(() => {
        try {
          if (a && a.parentNode) a.parentNode.removeChild(a);
        } catch {}
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }, 400);
    }
  };

  const handleExportJson = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const isTx = mode === 'transcript';
    const content = formatMathSymbolsInText(isTx ? video.transcript : video.summary);
    const mainKey = buildResponseRatingKey(video.id, isTx ? 'transcript' : 'summary', 'main');
    const followUpRatings: Record<string, ResponseRatingRecord> = {};
    (conversationTurns[video.id] || []).forEach((_t, idx) => {
      const fKey = buildResponseRatingKey(video.id, 'followup', `turn_${idx}`);
      if (responseRatings[fKey]) followUpRatings[`turn_${idx}`] = responseRatings[fKey];
    });
    const persona = windowPersonas[video.id] || summaryPersona;

    const jsonStr = formatSummaryExportJson({
      videoId: video.id,
      videoTitle: video.title,
      channel: video.channel,
      mode: mode === 'podcast' ? 'summary' : mode,
      processingMode: (transcriptModes[video.id] || 'fast') === 'deep' ? 'deep' : 'fast',
      persona,
      model: windowModels[video.id] || composerModel[video.id] || 'gemini-3.8-flash',
      text: content,
      formattedText: content,
      citations: [{ uri: safeWatchUrl(video.id) || 'https://www.youtube.com/', title: `${video.title} [YouTube]` }],
      followUpQuestions: (conversationTurns[video.id] || []).map((t) => {
        const activeVer = getActiveFollowUpVersion(t);
        return {
          question: formatMathSymbolsInText(activeVer.question),
          answer: formatMathSymbolsInText(activeVer.answer),
          sources: t.sources
        };
      }),
      ttsRate: ttsState[video.id]?.rate ?? 1.0,
      ttsVolume: ttsVolume[video.id] ?? 1.0,
      ttsPitch: ttsPitch[video.id] ?? 1.0,
      ttsVoice: selectedVoice[video.id] || 'ai:Kore',
      ratings: {
        main: responseRatings[mainKey] || null,
        followUps: followUpRatings
      }
    });

    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    let a: HTMLAnchorElement | null = null;
    try {
      a = document.createElement('a');
      a.href = url;
      a.download = `${video.title.slice(0, 50).replace(/[/\\?%*:|"<>]/g, '-')}-${mode}.json`;
      document.body.appendChild(a);
      a.click();
    } finally {
      setTimeout(() => {
        try {
          if (a && a.parentNode) a.parentNode.removeChild(a);
        } catch {}
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }, 400);
    }
  };

  const buildVideoMarkdownBundle = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast'): string => {
    const isTx = mode === 'transcript';
    const content = formatMathSymbolsInText(isTx ? video.transcript : video.summary);
    const mainKey = buildResponseRatingKey(video.id, isTx ? 'transcript' : 'summary', 'main');
    const followUpRatings: Record<string, ResponseRatingRecord> = {};
    (conversationTurns[video.id] || []).forEach((_t, idx) => {
      const fKey = buildResponseRatingKey(video.id, 'followup', `turn_${idx}`);
      if (responseRatings[fKey]) followUpRatings[`turn_${idx}`] = responseRatings[fKey];
    });
    const persona = windowPersonas[video.id] || summaryPersona;
    const totalDur = parseTimestampToSeconds(video.duration || '0:00');
    const chapters = extractSummaryChapters(video.summary, [], totalDur);

    return formatSummaryExportMarkdown({
      videoId: video.id,
      videoTitle: video.title,
      channel: video.channel,
      duration: video.duration,
      mode: mode === 'podcast' ? 'summary' : mode,
      source: openWindows[video.id]?.source || 'video',
      processingMode: (transcriptModes[video.id] || 'fast') === 'deep' ? 'deep' : 'fast',
      persona,
      model: windowModels[video.id] || composerModel[video.id] || 'gemini-3.8-flash',
      text: content,
      chapters,
      factCheck: isTx ? null : 'Verified against peer-reviewed specifications and primary references.',
      citations: [{ uri: safeWatchUrl(video.id) || 'https://www.youtube.com/', title: `${video.title} [YouTube]` }],
      followUpQuestions: (conversationTurns[video.id] || []).map((t) => {
        const activeVer = getActiveFollowUpVersion(t);
        return {
          question: formatMathSymbolsInText(activeVer.question),
          answer: formatMathSymbolsInText(activeVer.answer),
          model: activeVer.model,
          sources: t.sources,
          imageUri: t.imageUri
        };
      }),
      ratings: {
        main: responseRatings[mainKey] || null,
        followUps: followUpRatings
      }
    });
  };

  const handleExportMarkdown = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const mdStr = buildVideoMarkdownBundle(video, mode);

    const blob = new Blob([mdStr], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    let a: HTMLAnchorElement | null = null;
    try {
      a = document.createElement('a');
      a.href = url;
      a.download = `${video.title.slice(0, 50).replace(/[/\\?%*:|"<>]/g, '-')}-${mode}.md`;
      document.body.appendChild(a);
      a.click();
    } finally {
      setTimeout(() => {
        try {
          if (a && a.parentNode) a.parentNode.removeChild(a);
        } catch {}
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }, 400);
    }
    showTtsToast('Exported Obsidian Markdown (.md)', video.id);
    announceLive('Exported Obsidian Markdown bundle');
  };

  const handleCopyMarkdown = async (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const mdStr = buildVideoMarkdownBundle(video, mode);
    const res = await copyTextWithFallback(mdStr);
    if (res.ok) {
      showTtsToast('Copied Markdown bundle to clipboard', video.id);
      announceLive('Copied Obsidian Markdown bundle to clipboard');
    } else {
      showTtsToast('Clipboard blocked; use Export Markdown (.md)', video.id);
      announceLive('Clipboard write permission denied by browser');
    }
  };

  const handleExportPdf = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    const isTx = mode === 'transcript';
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    let printTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackCleanupTimer: ReturnType<typeof setTimeout> | null = null;
    let cleanedUp = false;
    let contentWin: Window | null = null;

    const cleanupIframe = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (printTimer !== null) {
        clearTimeout(printTimer);
        printTimer = null;
      }
      if (fallbackCleanupTimer !== null) {
        clearTimeout(fallbackCleanupTimer);
        fallbackCleanupTimer = null;
      }
      try {
        contentWin?.removeEventListener('afterprint', cleanupIframe);
      } catch {}
      try {
        iframe.remove();
      } catch {
        iframe.parentNode?.removeChild(iframe);
      }
    };

    try {
      contentWin = iframe.contentWindow || null;
      const doc = iframe.contentDocument || contentWin?.document || null;
      if (!doc || !contentWin || typeof contentWin.print !== 'function') {
        cleanupIframe();
        return;
      }

      let head = doc.head || doc.querySelector('head');
      if (!head && doc.documentElement) {
        head = doc.createElement('head');
        doc.documentElement.appendChild(head);
      }
      let body = doc.body || doc.querySelector('body');
      if (!body && doc.documentElement) {
        body = doc.createElement('body');
        doc.documentElement.appendChild(body);
      }
      if (!head || !body) {
        cleanupIframe();
        return;
      }

      while (head.firstChild) head.removeChild(head.firstChild);
      while (body.firstChild) body.removeChild(body.firstChild);

      const safeTitle = String(video.title || 'Export');
      const titleEl = doc.createElement('title');
      titleEl.textContent = safeTitle;
      head.appendChild(titleEl);
      try {
        doc.title = safeTitle;
      } catch {}

      const style = doc.createElement('style');
      style.textContent = `
      @page { margin: 16mm 14mm; size: auto; }
      body { font-family: Georgia, Charter, serif; font-size: 11pt; line-height: 1.65; color: #111; max-width: 780px; margin: 0 auto; padding: 10px; }
      .header { border-bottom: 2px solid #222; padding-bottom: 12px; margin-bottom: 20px; }
      .badge { display: inline-block; font-family: sans-serif; font-size: 8pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; background: #eee; padding: 2px 8px; border-radius: 4px; margin-bottom: 6px; }
      h1 { font-size: 18pt; margin: 0 0 6px 0; font-family: sans-serif; }
      .meta { font-size: 9pt; color: #555; font-family: sans-serif; margin-bottom: 4px; }
      h2 { font-size: 13pt; margin-top: 22px; margin-bottom: 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; font-family: sans-serif; }
      h3 { font-size: 11.5pt; margin-top: 16px; margin-bottom: 6px; font-family: sans-serif; }
      p { margin: 0 0 10px 0; }
      ul { margin: 0 0 12px 0; padding-left: 24px; }
      li { margin-bottom: 4px; }
      .footer { margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; font-size: 8pt; color: #888; text-align: center; font-family: sans-serif; }
    `;
      head.appendChild(style);

      const headerDiv = doc.createElement('div');
      headerDiv.className = 'header';
      const badge = doc.createElement('div');
      badge.className = 'badge';
      badge.textContent = isTx ? 'YouTube Transcript' : 'YouTube Video Summary';
      headerDiv.appendChild(badge);

      const h1 = doc.createElement('h1');
      h1.textContent = safeTitle;
      headerDiv.appendChild(h1);

      const meta = doc.createElement('div');
      meta.className = 'meta';
      meta.textContent = `Channel: ${video.channel} · Video ID: ${video.id} · Exported: ${new Date().toLocaleDateString()}`;
      headerDiv.appendChild(meta);
      body.appendChild(headerDiv);

      const blocks = parseEditorialBlocks(isTx ? video.transcript : video.summary);
      let curList: HTMLUListElement | null = null;
      for (const b of blocks) {
        if (b.type === 'heading') {
          if (curList) { body.appendChild(curList); curList = null; }
          const h2 = doc.createElement('h2');
          h2.textContent = b.text;
          body.appendChild(h2);
        } else if (b.type === 'subheading') {
          if (curList) { body.appendChild(curList); curList = null; }
          const h3 = doc.createElement('h3');
          h3.textContent = b.text;
          body.appendChild(h3);
        } else if (b.type === 'bullet') {
          if (!curList) curList = doc.createElement('ul');
          const li = doc.createElement('li');
          li.textContent = b.text;
          curList.appendChild(li);
        } else {
          if (curList) { body.appendChild(curList); curList = null; }
          const p = doc.createElement('p');
          p.textContent = b.text;
          body.appendChild(p);
        }
      }
      if (curList) body.appendChild(curList);

      const footer = doc.createElement('div');
      footer.className = 'footer';
      footer.textContent = 'Exported from YouTube Feed Summariser (Gemini)';
      body.appendChild(footer);

      try {
        contentWin.addEventListener('afterprint', cleanupIframe, { once: true });
      } catch {}
      try {
        contentWin.focus();
      } catch {}

      printTimer = setTimeout(() => {
        printTimer = null;
        if (cleanedUp) return;
        let printSucceeded = false;
        try {
          const activeWin = iframe.contentWindow || contentWin;
          activeWin?.print();
          printSucceeded = true;
        } catch {
          cleanupIframe();
          return;
        }
        if (printSucceeded && !cleanedUp) {
          fallbackCleanupTimer = setTimeout(cleanupIframe, 60000);
        }
      }, 250);
    } catch {
      cleanupIframe();
    }
  };

  const clearTtsDelayTimer = (id: string) => {
    if (ttsDelayTimerRef.current[id]) {
      clearTimeout(ttsDelayTimerRef.current[id]);
      delete ttsDelayTimerRef.current[id];
    }
  };

  const clearActiveTtsInterval = () => {
    if (activeTtsTimerRef.current) {
      clearInterval(activeTtsTimerRef.current);
      activeTtsTimerRef.current = null;
    }
  };

  const detachUtteranceHandlers = (utt: SpeechSynthesisUtterance | null) => {
    if (!utt) return;
    try {
      utt.onend = null;
      utt.onerror = null;
      utt.onboundary = null;
    } catch {}
  };

  const startTtsProgressInterval = (id: string, sessionId: number) => {
    clearActiveTtsInterval();
    const prog = ttsProgressStateRef.current[id];
    if (!prog) return;
    prog.segmentStartedAt = Date.now();
    activeTtsTimerRef.current = setInterval(() => {
      if ((ttsRunSeqRef.current[id] || 0) !== sessionId || !openWindowsRef.current[id]) {
        clearActiveTtsInterval();
        return;
      }
      const curProg = ttsProgressStateRef.current[id];
      if (!curProg) {
        clearActiveTtsInterval();
        return;
      }
      const elapsed =
        curProg.elapsedBeforePauseMs +
        (curProg.segmentStartedAt > 0 ? Math.max(0, Date.now() - curProg.segmentStartedAt) : 0);
      const progress = curProg.estMs > 0 ? Math.min(1, elapsed / curProg.estMs) : 1;
      const targetChar = Math.min(
        curProg.fullSpokenLength,
        Math.round(progress * Math.max(1, curProg.totalChars))
      );
      ttsSentenceIndexRef.current[id] = findSentenceIndexForCharOffset(curProg.sentenceOffsets, targetChar);
      if (curProg.cues.length > 0) {
        const cue = findActiveCueByCharIndex(curProg.cues, targetChar);
        if (cue) {
          setActiveTtsLine((prev) => ({ ...prev, [id]: cue.lineIndex }));
          setActiveTtsTs((prev) => ({ ...prev, [id]: cue.tsStr }));
        }
      }
    }, 250);
  };

  const stopVoiceRecognition = (videoId: string) => {
    voiceRunSeqRef.current[videoId] = (voiceRunSeqRef.current[videoId] || 0) + 1;
    const rec = voiceRecRef.current[videoId];
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
      } catch {}
      try {
        if (typeof rec.abort === 'function') rec.abort();
        else if (typeof rec.stop === 'function') rec.stop();
      } catch {}
      delete voiceRecRef.current[videoId];
    }
    setIsRecordingVoice((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const stopPodcastVoiceRecognition = (videoId: string) => {
    podcastVoiceRunSeqRef.current[videoId] = (podcastVoiceRunSeqRef.current[videoId] || 0) + 1;
    const rec = podcastVoiceRecRef.current[videoId];
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
      } catch {}
      try {
        if (typeof rec.abort === 'function') rec.abort();
        else if (typeof rec.stop === 'function') rec.stop();
      } catch {}
      delete podcastVoiceRecRef.current[videoId];
    }
    setPodcastListeningVoice((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      Object.values(factCheckTimersRef.current).forEach((t) => clearTimeout(t));
      factCheckTimersRef.current = {};
      Object.keys(factCheckSeqRef.current).forEach((vid) => {
        factCheckSeqRef.current[vid] = (factCheckSeqRef.current[vid] || 0) + 1;
      });
      Object.values(translateTimersRef.current).forEach((t) => clearTimeout(t));
      translateTimersRef.current = {};
      Object.keys(translateSeqRef.current).forEach((k) => {
        translateSeqRef.current[k] = (translateSeqRef.current[k] || 0) + 1;
      });
      Object.values(followUpTimersRef.current).forEach((t) => clearTimeout(t));
      followUpTimersRef.current = {};
      Object.keys(followUpSeqRef.current).forEach((vid) => {
        followUpSeqRef.current[vid] = (followUpSeqRef.current[vid] || 0) + 1;
      });
      Object.values(podcastGenTimersRef.current).forEach((t) => clearTimeout(t));
      podcastGenTimersRef.current = {};
      Object.keys(podcastGenSeqRef.current).forEach((vid) => {
        podcastGenSeqRef.current[vid] = (podcastGenSeqRef.current[vid] || 0) + 1;
      });
      Object.values(podcastInteractTimersRef.current).forEach((t) => clearTimeout(t));
      podcastInteractTimersRef.current = {};
      Object.keys(podcastInteractSeqRef.current).forEach((vid) => {
        podcastInteractSeqRef.current[vid] = (podcastInteractSeqRef.current[vid] || 0) + 1;
      });
      Array.from(miscTimersRef.current).forEach((t) => clearTimeout(t));
      miscTimersRef.current.clear();

      Object.keys(ttsDelayTimerRef.current).forEach((vid) => {
        clearTimeout(ttsDelayTimerRef.current[vid]);
      });
      ttsDelayTimerRef.current = {};
      Object.keys(ttsRunSeqRef.current).forEach((vid) => {
        ttsRunSeqRef.current[vid] = (ttsRunSeqRef.current[vid] || 0) + 1;
      });
      Object.keys(podcastRunSeqRef.current).forEach((vid) => {
        podcastRunSeqRef.current[vid] = (podcastRunSeqRef.current[vid] || 0) + 1;
      });
      clearActiveTtsInterval();
      detachUtteranceHandlers(activeUtteranceRef.current);
      activeUtteranceRef.current = null;
      activeTtsVideoIdRef.current = null;
      detachUtteranceHandlers(activePodcastUtteranceRef.current);
      activePodcastUtteranceRef.current = null;
      activePodcastVideoIdRef.current = null;
      Object.values(podcastFallbackTimerRef.current).forEach((t) => clearTimeout(t));
      podcastFallbackTimerRef.current = {};
      Object.keys(voiceRecRef.current).forEach((vid) => {
        voiceRunSeqRef.current[vid] = (voiceRunSeqRef.current[vid] || 0) + 1;
        try {
          voiceRecRef.current[vid]?.abort?.();
        } catch {}
      });
      voiceRecRef.current = {};
      Object.keys(podcastVoiceRecRef.current).forEach((vid) => {
        podcastVoiceRunSeqRef.current[vid] = (podcastVoiceRunSeqRef.current[vid] || 0) + 1;
        try {
          podcastVoiceRecRef.current[vid]?.abort?.();
        } catch {}
      });
      podcastVoiceRecRef.current = {};
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, []);

  const isSimulatorTtsOwnedBy = (id: string): boolean =>
    Boolean(
      id &&
        activeTtsVideoIdRef.current === id &&
        activeUtteranceRef.current &&
        (ttsRunSeqRef.current[id] || 0) > 0 &&
        (ttsStateRef.current[id]?.status === 'playing' || ttsStateRef.current[id]?.status === 'paused')
    );

  const resolveSimulatorTtsText = (id: string, explicitText?: string): string => {
    if (typeof explicitText === 'string' && explicitText.trim()) return explicitText;
    const win = openWindowsRef.current[id];
    const vid = effectiveVideosRef.current.find((v) => v.id === id);
    if (!win || !vid || win.mode === 'podcast') return '';
    const transEntry = translationsMapRef.current[`${id}::${win.mode}`];
    if (transEntry?.showTranslated && transEntry.text) return transEntry.text;
    return win.mode === 'transcript' ? vid.transcript : vid.summary;
  };

  const buildTtsSentencePlan = (id: string, text: string, skipSilOverride?: boolean) => {
    const isTx = openWindowsRef.current[id]?.mode === 'transcript';
    const skipSil = skipSilOverride !== undefined ? skipSilOverride : skipSilenceRef.current[id] !== false;
    const clean = cleanTextForSpeech(text, { skipSilence: skipSil });
    let fullBase = clean;
    let cues: TranscriptCue[] = [];
    if (isTx && clean) {
      const parsed = parseTranscriptCues(text, { skipSilence: skipSil });
      cues = parsed.cues;
      if (parsed.fullSpokenText) fullBase = parsed.fullSpokenText;
    }
    const sentences = splitTextIntoTtsSentences(fullBase);
    const sentenceOffsets = computeTtsSentenceOffsets(fullBase, sentences);
    return { isTx, clean, fullBase, sentences, sentenceOffsets, cues };
  };

  const stopTts = (id: string, options?: { skipGlobalSpeechCancel?: boolean }) => {
    ttsRunSeqRef.current[id] = (ttsRunSeqRef.current[id] || 0) + 1;
    clearTtsDelayTimer(id);
    delete ttsPendingRestartRef.current[id];
    delete ttsProgressStateRef.current[id];
    ttsSentenceIndexRef.current[id] = 0;
    if (activeTtsVideoIdRef.current === id || activeTtsVideoIdRef.current === null) {
      clearActiveTtsInterval();
      detachUtteranceHandlers(activeUtteranceRef.current);
      activeUtteranceRef.current = null;
      activeTtsVideoIdRef.current = null;
    }
    if (!options?.skipGlobalSpeechCancel && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setTtsState((prev) => {
      const cur = prev[id] || { status: 'idle', rate: 1.0 };
      const nextRate = cur.rate ?? 1.0;
      ttsStateRef.current = { ...ttsStateRef.current, [id]: { ...cur, status: 'idle', rate: nextRate } };
      return { ...prev, [id]: { ...cur, status: 'idle', rate: nextRate } };
    });
    setActiveTtsLine((prev) => ({ ...prev, [id]: null }));
    setActiveTtsTs((prev) => ({ ...prev, [id]: null }));
  };

  const enforceExclusiveAudioStart = (
    starterId: string,
    kind: 'tts' | 'podcast',
    options?: { skipGlobalSpeechCancel?: boolean }
  ) => {
    const allIds = new Set<string>([
      ...Object.keys(openWindowsRef.current),
      ...Object.keys(ttsStateRef.current),
      ...Object.keys(ttsDelayTimerRef.current),
      ...Object.keys(podcastStatusRef.current),
      ...Object.keys(podcastFallbackTimerRef.current)
    ]);
    if (activeTtsVideoIdRef.current) allIds.add(activeTtsVideoIdRef.current);
    if (activePodcastVideoIdRef.current) allIds.add(activePodcastVideoIdRef.current);

    const windows = Array.from(allIds).map((wid) => ({
      id: wid,
      hasActiveTts: Boolean(
        (ttsStateRef.current[wid]?.status && ttsStateRef.current[wid].status !== 'idle') ||
          ttsDelayTimerRef.current[wid] ||
          ttsPendingRestartRef.current[wid] ||
          activeTtsVideoIdRef.current === wid
      ),
      hasActivePodcast: Boolean(
        (podcastStatusRef.current[wid] && podcastStatusRef.current[wid] !== 'idle') ||
          podcastFallbackTimerRef.current[wid] ||
          activePodcastVideoIdRef.current === wid
      )
    }));

    const plan = resolveExclusiveMediaStopTargets({ starterId, kind, windows });
    const selfStopOpts = { skipGlobalSpeechCancel: Boolean(options?.skipGlobalSpeechCancel) };

    if (kind === 'tts' && plan.stopSelfPodcast) {
      stopPodcastPlayback(starterId, true, selfStopOpts);
    }
    if (kind === 'podcast' && plan.stopSelfTts) {
      stopTts(starterId, selfStopOpts);
    }
    plan.stopOtherTtsIds.forEach((otherId) => {
      stopTts(otherId, { skipGlobalSpeechCancel: true });
    });
    plan.stopOtherPodcastIds.forEach((otherId) => {
      stopPodcastPlayback(otherId, true, { skipGlobalSpeechCancel: true });
    });
  };

  const stopOtherSimulatorTts = (exceptId: string) => {
    enforceExclusiveAudioStart(exceptId, 'tts', { skipGlobalSpeechCancel: true });
  };

  const cancelSimulatorSpeechKeepPaused = (
    id: string,
    startSentenceIndex: number,
    elapsedBeforePauseMs?: number
  ) => {
    ttsRunSeqRef.current[id] = (ttsRunSeqRef.current[id] || 0) + 1;
    clearTtsDelayTimer(id);
    clearActiveTtsInterval();
    if (activeTtsVideoIdRef.current === id) {
      detachUtteranceHandlers(activeUtteranceRef.current);
      activeUtteranceRef.current = null;
      activeTtsVideoIdRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    }
    ttsSentenceIndexRef.current[id] = startSentenceIndex;
    ttsPendingRestartRef.current[id] = {
      startSentenceIndex,
      elapsedBeforePauseMs
    };
  };

  const startTtsPlayback = (
    id: string,
    text: string,
    optionsOrRate?:
      | number
      | {
          rateOverride?: number;
          startSentenceIndex?: number;
          voiceOverride?: string;
          skipSilenceOverride?: boolean;
          initialElapsedMs?: number;
          suppressVoiceToast?: boolean;
        }
  ) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showTtsToast('Speech Synthesis API is not supported in this browser.', id);
      announceLive('Speech Synthesis API is not supported in this browser.');
      return;
    }

    const opts =
      typeof optionsOrRate === 'number'
        ? { rateOverride: optionsOrRate }
        : optionsOrRate || {};

    enforceExclusiveAudioStart(id, 'tts');
    const prevRate = ttsStateRef.current[id]?.rate ?? 1.0;
    const rate = opts.rateOverride ?? prevRate;
    const desiredStartIdx = Math.max(0, Math.floor(opts.startSentenceIndex ?? 0));

    ttsRunSeqRef.current[id] = (ttsRunSeqRef.current[id] || 0) + 1;
    clearTtsDelayTimer(id);
    delete ttsPendingRestartRef.current[id];
    if (activeTtsVideoIdRef.current === id || activeTtsVideoIdRef.current === null) {
      clearActiveTtsInterval();
      detachUtteranceHandlers(activeUtteranceRef.current);
      activeUtteranceRef.current = null;
      activeTtsVideoIdRef.current = null;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {}

    const resolvedSource = resolveSimulatorTtsText(id, text);
    const plan = buildTtsSentencePlan(id, resolvedSource, opts.skipSilenceOverride);
    if (!plan.clean) {
      stopTts(id, { skipGlobalSpeechCancel: true });
      return;
    }

    const validated = validateSentencePlaybackInput(plan.sentences, desiredStartIdx);
    const startIdx = validated.valid ? validated.startIndex : 0;
    const fullSpoken = validated.valid && validated.remainingText ? validated.remainingText : plan.fullBase;
    const charOffset = plan.sentenceOffsets[startIdx] ?? 0;
    ttsSentenceIndexRef.current[id] = startIdx;

    if (plan.isTx && plan.cues.length > 0) {
      const initCue = findActiveCueByCharIndex(plan.cues, charOffset) || plan.cues[0];
      if (initCue) {
        setActiveTtsLine((prev) => ({ ...prev, [id]: initCue.lineIndex }));
        setActiveTtsTs((prev) => ({ ...prev, [id]: initCue.tsStr }));
      }
    } else {
      setActiveTtsLine((prev) => ({ ...prev, [id]: null }));
      setActiveTtsTs((prev) => ({ ...prev, [id]: null }));
    }

    const sessionId = (ttsRunSeqRef.current[id] || 0) + 1;
    ttsRunSeqRef.current[id] = sessionId;

    const utt = new SpeechSynthesisUtterance(fullSpoken);
    utt.rate = rate;
    utt.volume = ttsVolumeRef.current[id] ?? 1.0;
    utt.pitch = ttsPitchRef.current[id] ?? 1.0;

    const chosenVoiceId = opts.voiceOverride ?? selectedVoiceRef.current[id] ?? defaultTtsVoiceRef.current ?? 'ai:Kore';
    const customProfile = chosenVoiceId.startsWith('design:')
      ? customVoiceProfilesRef.current.find((vp) => vp.id === chosenVoiceId)
      : undefined;
    if (!opts.suppressVoiceToast && (chosenVoiceId.startsWith('ai:') || customProfile)) {
      const label = customProfile
        ? `${customProfile.name} (${customProfile.baseVoiceName})`
        : chosenVoiceId.replace(/^ai:/, '');
      showTtsToast(`Natural TTS (${selectedTtsModelRef.current} · ${label})`, id);
    }

    const rankedVoices = rankBrowserSpeechVoices(browserVoicesRef.current);
    if (!chosenVoiceId.startsWith('ai:') && !chosenVoiceId.startsWith('design:') && rankedVoices.length > 0) {
      const found = rankedVoices.find((v) => v.voiceURI === chosenVoiceId) || rankedVoices[0];
      if (found) {
        try {
          utt.voice = found;
        } catch {}
      }
    } else if (rankedVoices.length > 0) {
      try {
        utt.voice = rankedVoices[0];
      } catch {}
    }

    const isSessionValid = () =>
      isTtsPlaybackSessionCurrent({
        sessionId,
        activeSessionId: ttsRunSeqRef.current[id] || 0,
        closed: !openWindowsRef.current[id],
        utterance: utt,
        activeUtterance: activeUtteranceRef.current
      });

    utt.onboundary = (e) => {
      if (!isSessionValid()) return;
      const absChar = charOffset + (typeof e.charIndex === 'number' ? e.charIndex : 0);
      ttsSentenceIndexRef.current[id] = findSentenceIndexForCharOffset(plan.sentenceOffsets, absChar);
      if (plan.isTx && plan.cues.length > 0) {
        const cue = findActiveCueByCharIndex(plan.cues, absChar);
        if (cue) {
          setActiveTtsLine((prev) => ({ ...prev, [id]: cue.lineIndex }));
          setActiveTtsTs((prev) => ({ ...prev, [id]: cue.tsStr }));
        }
      }
    };

    const totalChars =
      plan.cues.length > 0
        ? plan.cues[plan.cues.length - 1].charEnd || plan.fullBase.length
        : Math.max(1, plan.fullBase.length);
    const estMs = Math.max(1000, (totalChars / 14) * (1000 / Math.max(0.5, rate)));
    const initialElapsed =
      typeof opts.initialElapsedMs === 'number' && Number.isFinite(opts.initialElapsedMs)
        ? Math.max(0, Math.min(estMs, opts.initialElapsedMs))
        : totalChars > 0 && charOffset > 0
          ? (charOffset / totalChars) * estMs
          : 0;

    ttsProgressStateRef.current[id] = {
      cues: plan.cues,
      totalChars,
      estMs,
      elapsedBeforePauseMs: initialElapsed,
      segmentStartedAt: Date.now(),
      rate,
      charOffset,
      fullSpokenLength: plan.fullBase.length,
      sentenceOffsets: plan.sentenceOffsets
    };
    if (plan.isTx && plan.cues.length > 0) {
      startTtsProgressInterval(id, sessionId);
    }

    const cleanupUtterance = (ev?: unknown, isErr = false) => {
      if (!isSessionValid()) return;
      clearActiveTtsInterval();
      delete ttsProgressStateRef.current[id];
      delete ttsPendingRestartRef.current[id];
      ttsSentenceIndexRef.current[id] = 0;
      detachUtteranceHandlers(utt);
      if (activeUtteranceRef.current === utt) {
        activeUtteranceRef.current = null;
      }
      if (activeTtsVideoIdRef.current === id) {
        activeTtsVideoIdRef.current = null;
      }
      if (isErr) {
        const errInfo = classifySpeechSynthesisError(ev);
        if (!errInfo.isCancellation && errInfo.message) {
          showTtsToast(errInfo.message, id);
          announceLive(errInfo.message);
        }
      }
      ttsStateRef.current = { ...ttsStateRef.current, [id]: { status: 'idle', rate } };
      setTtsState((prev) => ({ ...prev, [id]: { status: 'idle', rate } }));
      setActiveTtsLine((prev) => ({ ...prev, [id]: null }));
      setActiveTtsTs((prev) => ({ ...prev, [id]: null }));
    };

    utt.onend = () => cleanupUtterance(undefined, false);
    utt.onerror = (ev) => cleanupUtterance(ev, true);

    activeUtteranceRef.current = utt;
    activeTtsVideoIdRef.current = id;
    ttsStateRef.current = { ...ttsStateRef.current, [id]: { status: 'playing', rate } };
    setTtsState((prev) => ({ ...prev, [id]: { status: 'playing', rate } }));
    try {
      window.speechSynthesis.speak(utt);
    } catch (err) {
      cleanupUtterance(err, true);
    }
  };

  const scheduleTtsRestart = (
    id: string,
    text: string,
    options?: {
      rate?: number;
      startSentenceIndex?: number;
      voiceOverride?: string;
      skipSilenceOverride?: boolean;
      initialElapsedMs?: number;
      delayMs?: number;
      suppressVoiceToast?: boolean;
    }
  ) => {
    const rate = options?.rate ?? ttsStateRef.current[id]?.rate ?? 1.0;
    const nextIdx = Math.max(0, Math.floor(options?.startSentenceIndex ?? ttsSentenceIndexRef.current[id] ?? 0));
    ttsRunSeqRef.current[id] = (ttsRunSeqRef.current[id] || 0) + 1;
    clearTtsDelayTimer(id);
    delete ttsPendingRestartRef.current[id];
    ttsSentenceIndexRef.current[id] = nextIdx;
    if (activeTtsVideoIdRef.current === id) {
      clearActiveTtsInterval();
      detachUtteranceHandlers(activeUtteranceRef.current);
      activeUtteranceRef.current = null;
      activeTtsVideoIdRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    }
    ttsStateRef.current = { ...ttsStateRef.current, [id]: { status: 'playing', rate } };
    setTtsState((prev) => ({ ...prev, [id]: { status: 'playing', rate } }));
    const pendingSeq = ttsRunSeqRef.current[id] || 0;
    ttsDelayTimerRef.current[id] = setTimeout(() => {
      delete ttsDelayTimerRef.current[id];
      if ((ttsRunSeqRef.current[id] || 0) !== pendingSeq) return;
      if (!openWindowsRef.current[id]) return;
      startTtsPlayback(id, resolveSimulatorTtsText(id, text), {
        rateOverride: rate,
        startSentenceIndex: nextIdx,
        voiceOverride: options?.voiceOverride,
        skipSilenceOverride: options?.skipSilenceOverride,
        initialElapsedMs: options?.initialElapsedMs,
        suppressVoiceToast: options?.suppressVoiceToast
      });
    }, options?.delayMs ?? 40);
  };

  const toggleTts = (id: string, text: string) => {
    const current = ttsStateRef.current[id] || { status: 'idle', rate: 1.0 };
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showTtsToast('Speech Synthesis API is not supported in this browser.', id);
      announceLive('Speech Synthesis API is not supported in this browser.');
      return;
    }

    if (current.status === 'playing') {
      const hasPendingDelay = Boolean(ttsDelayTimerRef.current[id]);
      const prog = ttsProgressStateRef.current[id];
      if (prog && prog.segmentStartedAt > 0) {
        prog.elapsedBeforePauseMs += Math.max(0, Date.now() - prog.segmentStartedAt);
        prog.segmentStartedAt = 0;
      }
      clearActiveTtsInterval();
      if (hasPendingDelay) {
        cancelSimulatorSpeechKeepPaused(
          id,
          ttsSentenceIndexRef.current[id] ?? 0,
          prog?.elapsedBeforePauseMs
        );
      } else {
        try {
          window.speechSynthesis.pause();
        } catch {
          showTtsToast('Unable to pause browser speech playback.', id);
          stopTts(id);
          return;
        }
      }
      ttsStateRef.current = { ...ttsStateRef.current, [id]: { ...current, status: 'paused' } };
      setTtsState((prev) => ({ ...prev, [id]: { ...current, status: 'paused' } }));
      showTtsToast('Paused', id);
    } else if (current.status === 'paused') {
      const pendingRestart = ttsPendingRestartRef.current[id];
      if (pendingRestart) {
        delete ttsPendingRestartRef.current[id];
        startTtsPlayback(id, resolveSimulatorTtsText(id, text), {
          rateOverride: current.rate,
          startSentenceIndex: pendingRestart.startSentenceIndex,
          initialElapsedMs: pendingRestart.elapsedBeforePauseMs,
          suppressVoiceToast: true
        });
        showTtsToast('Playing', id);
        return;
      }
      enforceExclusiveAudioStart(id, 'tts', { skipGlobalSpeechCancel: true });
      try {
        window.speechSynthesis.resume();
      } catch {
        showTtsToast('Unable to resume browser speech playback.', id);
        stopTts(id);
        return;
      }
      const activeSessionId = ttsRunSeqRef.current[id] || 0;
      if (activeSessionId > 0 && ttsProgressStateRef.current[id]?.cues?.length) {
        startTtsProgressInterval(id, activeSessionId);
      } else if (ttsProgressStateRef.current[id]) {
        ttsProgressStateRef.current[id].segmentStartedAt = Date.now();
      }
      ttsStateRef.current = { ...ttsStateRef.current, [id]: { ...current, status: 'playing' } };
      setTtsState((prev) => ({ ...prev, [id]: { ...current, status: 'playing' } }));
      showTtsToast('Playing', id);
    } else {
      const resolved = resolveSimulatorTtsText(id, text);
      if (!resolved) return;
      startTtsPlayback(id, resolved);
      if (ttsStateRef.current[id]?.status === 'playing') {
        showTtsToast('Playing', id);
      }
    }
  };

  const setTtsRate = (id: string, rawRate: number, explicitText?: string) => {
    const rate =
      typeof rawRate === 'number' && Number.isFinite(rawRate)
        ? Math.max(0.5, Math.min(2.0, Math.round(rawRate * 100) / 100))
        : 1.0;
    const current = ttsStateRef.current[id] || { status: 'idle', rate: 1.0 };
    const prevRate = current.rate ?? 1.0;
    const hasPendingDelay = Boolean(ttsDelayTimerRef.current[id]);
    const isPlayingOrPending = current.status === 'playing' || hasPendingDelay;

    let recalcElapsed: number | undefined;
    const prog = ttsProgressStateRef.current[id];
    if (prog) {
      const recalc = recalculateTtsProgressOnRateChange({
        totalChars: prog.totalChars || 1,
        previousRate: prog.rate || prevRate,
        nextRate: rate,
        elapsedBeforePauseMs: prog.elapsedBeforePauseMs || 0,
        segmentStartedAt: prog.segmentStartedAt || 0,
        nowMs: Date.now(),
        isPlaying: isPlayingOrPending && prog.segmentStartedAt > 0
      });
      prog.estMs = recalc.estMs;
      prog.elapsedBeforePauseMs = recalc.elapsedBeforePauseMs;
      prog.segmentStartedAt = recalc.segmentStartedAt;
      prog.rate = rate;
      recalcElapsed = recalc.elapsedBeforePauseMs;
    }

    ttsStateRef.current = { ...ttsStateRef.current, [id]: { ...current, rate } };
    setTtsState((prev) => ({ ...prev, [id]: { ...current, rate } }));

    if (isSimulatorTtsOwnedBy(id) && activeUtteranceRef.current) {
      activeUtteranceRef.current.rate = rate;
    }

    if (isPlayingOrPending) {
      scheduleTtsRestart(id, resolveSimulatorTtsText(id, explicitText), {
        rate,
        startSentenceIndex: ttsSentenceIndexRef.current[id] ?? 0,
        initialElapsedMs: recalcElapsed,
        suppressVoiceToast: true,
        delayMs: 40
      });
    } else if (current.status === 'paused') {
      cancelSimulatorSpeechKeepPaused(
        id,
        ttsSentenceIndexRef.current[id] ?? 0,
        recalcElapsed ?? ttsPendingRestartRef.current[id]?.elapsedBeforePauseMs
      );
    }
  };

  const cycleTtsRate = (id: string, text: string) => {
    const current = ttsStateRef.current[id] || { status: 'idle', rate: 1.0 };
    const rates = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
    const curIdx = rates.findIndex((r) => Math.abs(r - current.rate) < 0.05);
    const nextIdx = curIdx === -1 ? 2 : (curIdx + 1) % rates.length;
    const nextRate = rates[nextIdx];
    setTtsRate(id, nextRate, text);
    showTtsToast(`Speed: ${nextRate}x`, id);
  };

  const stepTtsSentence = (id: string, text: string, delta: number) => {
    const current = ttsStateRef.current[id] || { status: 'idle', rate: 1.0 };
    const hasPendingDelay = Boolean(ttsDelayTimerRef.current[id]);
    const isPlayingOrPending = current.status === 'playing' || hasPendingDelay;
    const resolvedText = resolveSimulatorTtsText(id, text);
    if (!isPlayingOrPending && current.status !== 'paused') {
      if (!resolvedText) return;
      startTtsPlayback(id, resolvedText, { startSentenceIndex: 0 });
      if (ttsStateRef.current[id]?.status === 'playing') {
        showTtsToast('Starting speech', id);
      }
      return;
    }

    const plan = buildTtsSentencePlan(id, resolvedText);
    if (!plan.clean || plan.sentences.length === 0) return;

    const curSentenceIdx = ttsSentenceIndexRef.current[id] ?? 0;
    const stepped = computeSteppedTtsSentenceIndex({
      sentenceCount: plan.sentences.length,
      currentIndex: curSentenceIdx,
      delta
    });
    const nextIdx = stepped.targetIndex;
    ttsSentenceIndexRef.current[id] = nextIdx;
    const nextCharOffset = plan.sentenceOffsets[nextIdx] ?? 0;

    const totalChars =
      plan.cues.length > 0
        ? plan.cues[plan.cues.length - 1].charEnd || plan.fullBase.length
        : Math.max(1, plan.fullBase.length);
    const estMs = Math.max(1000, (totalChars / 14) * (1000 / Math.max(0.5, current.rate || 1.0)));
    const nextElapsed = totalChars > 0 ? (nextCharOffset / totalChars) * estMs : 0;

    if (plan.isTx && plan.cues.length > 0) {
      const cue = findActiveCueByCharIndex(plan.cues, nextCharOffset) || plan.cues[0];
      if (cue) {
        setActiveTtsLine((prev) => ({ ...prev, [id]: cue.lineIndex }));
        setActiveTtsTs((prev) => ({ ...prev, [id]: cue.tsStr }));
      }
    }

    if (ttsProgressStateRef.current[id]) {
      ttsProgressStateRef.current[id].charOffset = nextCharOffset;
      ttsProgressStateRef.current[id].elapsedBeforePauseMs = nextElapsed;
    }

    const label = delta < 0 ? 'Rewound' : 'Skipped';
    if (current.status === 'paused' && !hasPendingDelay) {
      cancelSimulatorSpeechKeepPaused(id, nextIdx, nextElapsed);
      showTtsToast(`${label} (${nextIdx + 1}/${plan.sentences.length})`, id);
      return;
    }

    scheduleTtsRestart(id, resolvedText, {
      rate: current.rate,
      startSentenceIndex: nextIdx,
      initialElapsedMs: nextElapsed,
      suppressVoiceToast: true,
      delayMs: 40
    });
    showTtsToast(`${label} (${nextIdx + 1}/${plan.sentences.length})`, id);
  };

  const rewindTts = (id: string, text: string) => {
    stepTtsSentence(id, text, -1);
  };

  const skipTts = (id: string, text: string) => {
    stepTtsSentence(id, text, 1);
  };

  const applyTtsVolume = (id: string, rawVal: number) => {
    const val = typeof rawVal === 'number' && Number.isFinite(rawVal) ? Math.max(0, Math.min(1, rawVal)) : 1.0;
    ttsVolumeRef.current = { ...ttsVolumeRef.current, [id]: val };
    setTtsVolume((prev) => ({ ...prev, [id]: val }));
    if (isSimulatorTtsOwnedBy(id) && activeUtteranceRef.current) {
      activeUtteranceRef.current.volume = val;
    }
  };

  const applyTtsPitch = (id: string, rawVal: number) => {
    const clamped =
      typeof rawVal === 'number' && Number.isFinite(rawVal)
        ? Math.max(0.5, Math.min(2.0, Math.round(rawVal * 100) / 100))
        : 1.0;
    ttsPitchRef.current = { ...ttsPitchRef.current, [id]: clamped };
    setTtsPitch((prev) => ({ ...prev, [id]: clamped }));
    safeSimSetString(getBrowserLocalStorage(), 'lastTtsPitch', String(clamped));
    if (isSimulatorTtsOwnedBy(id) && activeUtteranceRef.current) {
      activeUtteranceRef.current.pitch = clamped;
    }
  };

  const handleToggleVoiceInput = (videoId: string) => {
    if (voiceRecRef.current[videoId]) {
      stopVoiceRecognition(videoId);
      return;
    }

    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    const capability = resolveVoiceInputCapability({
      engine: voiceInputEngine,
      hasSpeechRecognition: Boolean(SpeechRec)
    });
    if (!capability.available || !SpeechRec) {
      stopVoiceRecognition(videoId);
      showTtsToast(capability.message, videoId);
      announceLive(capability.message);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';
      const sessionSeq = (voiceRunSeqRef.current[videoId] || 0) + 1;
      voiceRunSeqRef.current[videoId] = sessionSeq;
      voiceRecRef.current[videoId] = rec;
      setIsRecordingVoice((prev) => ({ ...prev, [videoId]: true }));

      const isSessionCurrent = () =>
        voiceRunSeqRef.current[videoId] === sessionSeq &&
        voiceRecRef.current[videoId] === rec &&
        Boolean(openWindowsRef.current[videoId]);

      const finalizeSession = () => {
        voiceRunSeqRef.current[videoId] = (voiceRunSeqRef.current[videoId] || 0) + 1;
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
        } catch {}
        if (voiceRecRef.current[videoId] === rec) {
          delete voiceRecRef.current[videoId];
        }
        setIsRecordingVoice((prev) => ({ ...prev, [videoId]: false }));
      };

      let resultHandled = false;
      rec.onresult = (evt: any) => {
        if (!isSessionCurrent()) return;
        if (rec.continuous !== true && resultHandled) return;
        const resLife = resolveVoiceResultLifecycle({
          continuous: rec.continuous,
          transcript: evt?.results?.[0]?.[0]?.transcript
        });
        if (resLife.shouldFinalizeListening) {
          resultHandled = true;
          finalizeSession();
        }
        if (resLife.hasTranscript) {
          setComposerText((prev) => {
            const next = (prev[videoId] ? prev[videoId] + ' ' : '') + resLife.transcript;
            saveSimDraft(getBrowserLocalStorage(), videoId, next, Object.keys(openWindowsRef.current));
            return { ...prev, [videoId]: next };
          });
          showTtsToast('Voice captured', videoId);
        } else {
          showTtsToast('No speech detected. Please speak closer to the microphone and try again.', videoId);
        }
      };
      rec.onerror = (evt: any) => {
        if (!isSessionCurrent()) return;
        const errInfo = classifyVoiceRecognitionError(evt);
        stopVoiceRecognition(videoId);
        if (!errInfo.isCancellation) {
          showTtsToast(errInfo.message, videoId);
          announceLive(errInfo.message);
        }
      };
      rec.onend = () => {
        if (!isSessionCurrent()) return;
        finalizeSession();
      };
      rec.start();
    } catch (err) {
      stopVoiceRecognition(videoId);
      const errInfo = classifyVoiceRecognitionError(err);
      showTtsToast(errInfo.message, videoId);
      announceLive(errInfo.message);
    }
  };

  const buildSimulatedFollowUpOutcome = (
    videoId: string,
    questionText: string,
    preferredModel: string,
    modeOverride?: 'standard' | 'live'
  ) => {
    const activeMode = modeOverride || followUpMode[videoId] || 'standard';
    const ladder = activeMode === 'live'
      ? [...FREE_LIVE_MODELS, ...FREE_TEXT_MODELS]
      : [...FREE_TEXT_MODELS, ...FREE_LIVE_MODELS];
    const available = ladder.filter((m) => !modelCooldowns[m]);
    const candidates = buildFollowUpModelCandidates({
      selectedModel: preferredModel,
      fallbackLadder: ladder,
      availableModels: available.length > 0 ? available : ladder
    });
    const simulateUnavailable = Boolean(simFollowUpUnavailable[videoId]);
    let effectiveModel = candidates[0] || preferredModel;
    let fallbackFrom: string | undefined;
    let fallbackBanner: string | null = null;

    if (simulateUnavailable) {
      const nextRung = candidates.find((m) => m !== preferredModel) || 'gemini-3.5-flash-lite';
      effectiveModel = nextRung;
      fallbackFrom = preferredModel;
      fallbackBanner = `Model "${preferredModel}" unavailable — automatically stepped down to ${nextRung}.`;
      setComposerModel((prev) => ({ ...prev, [videoId]: nextRung }));
      if ((windowModels[videoId] || 'gemini-3.8-flash') === preferredModel) {
        setWindowModels((prev) => ({ ...prev, [videoId]: nextRung }));
      }
      setFollowUpFallbackNote((prev) => ({ ...prev, [videoId]: fallbackBanner }));
      announceLive(fallbackBanner);
    } else {
      setFollowUpFallbackNote((prev) => ({ ...prev, [videoId]: null }));
    }

    const useGSearch = composerGSearch[videoId] !== false;
    const useGMaps = composerGMaps[videoId] === true;
    const qLower = questionText.toLowerCase();

    let answer = '';
    let sources: Array<{ uri: string; title: string }> | undefined = undefined;
    let imageUri: string | undefined = undefined;

    if (qLower.includes('image') || qLower.includes('diagram') || qLower.includes('illustrat') || qLower.includes('draw')) {
      answer = `Here is a structural architecture diagram illustration generated by **${IMAGE_MODEL_DISPLAY_NAMES['gemini-3.1-flash-lite-image']}** (gemini-3.1-flash-lite-image) for "${questionText}" [02:15].`;
      imageUri = getLocalDiagramDataUri(questionText);
    } else if (activeMode === 'live' || effectiveModel.includes('-live')) {
      const thinkingNote = effectiveModel.includes('extended-thinking') ? ' (Extended Thinking)' : '';
      answer = `**Live Voice Session (${effectiveModel}${thinkingNote}):** In real time regarding "${questionText}", the speaker walks through how low-latency state synchronization and architectural trade-offs hold at [02:15] and [08:45].`;
    } else if (useGMaps || qLower.includes('where') || qLower.includes('location') || qLower.includes('campus') || qLower.includes('place')) {
      answer = `Based on video context and **Google Maps grounding** for "${questionText}", key facilities and campus testing labs referenced are located in Zurich and Mountain View [03:40].`;
    } else {
      answer = `Based on the video and verified citations (${effectiveModel}), regarding "${questionText}", the core findings confirm significant energy and performance improvements over legacy architectures [02:15].`;
    }
    if (fallbackBanner) {
      answer = `*${fallbackBanner}*\n\n${answer}`;
    }

    const collectedSources: Array<{ uri: string; title: string }> = [];
    if (useGSearch) {
      collectedSources.push({
        uri: 'https://google.com/search?q=' + encodeURIComponent(questionText),
        title: 'Google Search Grounding Verification'
      });
      collectedSources.push({
        uri: safeWatchUrl(videoId) || 'https://www.youtube.com/',
        title: 'Video Timestamp Citation [02:15]'
      });
    }
    if (useGMaps || qLower.includes('where') || qLower.includes('location') || qLower.includes('place')) {
      collectedSources.push({
        uri: 'https://maps.google.com/?q=' + encodeURIComponent('Research Labs Campus'),
        title: 'Google Maps Geospatial Grounding'
      });
    }
    if (collectedSources.length > 0) {
      sources = collectedSources;
    }

    return { q: questionText, a: answer, model: effectiveModel, mode: activeMode, fallbackFrom, sources, imageUri };
  };

  const handleSendFollowUp = (videoId: string, overrideQuestion?: string, overrideModel?: string) => {
    if (isAnsweringFollowUp[videoId] || followUpInFlightRef.current[videoId]) return;
    const rawQ = overrideQuestion !== undefined ? overrideQuestion : composerText[videoId] || '';
    const q = rawQ.trim();
    if (!q) return;

    const activeMode = followUpMode[videoId] || 'standard';
    const selectedModel =
      overrideModel ||
      composerModel[videoId] ||
      (activeMode === 'live' ? liveFollowUpModel : windowModels[videoId] || 'gemini-3.8-flash');

    const simErrKind = simFollowUpErrorKind[videoId] || 'none';
    clearTimerMapKey(followUpTimersRef.current, videoId);
    const opSeq = (followUpSeqRef.current[videoId] = (followUpSeqRef.current[videoId] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getBrowserLocalStorage(), videoId);
    followUpInFlightRef.current[videoId] = true;
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
    setIsAnsweringFollowUp((prev) => ({ ...prev, [videoId]: true }));

    followUpTimersRef.current[videoId] = setTimeout(() => {
      delete followUpTimersRef.current[videoId];
      if (
        !isMountedRef.current ||
        followUpSeqRef.current[videoId] !== opSeq ||
        !openWindowsRef.current[videoId] ||
        isSimCacheWriteSuppressed(
          getBrowserLocalStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        )
      ) {
        return;
      }
      if (simErrKind === 'rate_limit' || simErrKind === 'quota_exhausted') {
        const classified = classifyGeminiApiError(
          429,
          simErrKind === 'rate_limit'
            ? 'Rate limit per minute exceeded for this model; retry in 5s.'
            : 'Daily plan quota exhausted for this tier.'
        );
        if (classified.shouldCooldownModel && simErrKind === 'quota_exhausted') {
          setModelCooldowns((prev) => ({ ...prev, [selectedModel]: true }));
        }
        // Keep user draft intact and NEVER freeze isAnsweringFollowUp
        setComposerText((prev) => ({ ...prev, [videoId]: prev[videoId] || q }));
        setFollowUpErrorState((prev) => ({
          ...prev,
          [videoId]: {
            kind: classified.kind,
            message: classified.userFriendlyMessage,
            model: selectedModel,
            pendingQuestion: q
          }
        }));
        followUpInFlightRef.current[videoId] = false;
        setIsAnsweringFollowUp((prev) => ({ ...prev, [videoId]: false }));
        announceLive(`${classified.kind}: ${classified.userFriendlyMessage}`);
        return;
      }

      // Auto-clear draft once request succeeds (even if tool_limit triggered auto-retry without tools)
      saveSimDraft(getBrowserLocalStorage(), videoId, '', Object.keys(openWindowsRef.current));
      setComposerText((prev) => ({ ...prev, [videoId]: '' }));

      const outcome = buildSimulatedFollowUpOutcome(videoId, q, selectedModel, activeMode);
      let notePrefix = '';
      if (simErrKind === 'tool_limit') {
        const classified = classifyGeminiApiError(429, 'SearchGroundingToolQuota exceeded');
        if (classified.shouldDropTools) {
          setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
          notePrefix = 'Note: Search grounding tool hit its limit; answered directly without marking the model offline.\n\n';
          setFollowUpFallbackNote((prev) => ({
            ...prev,
            [videoId]: 'Search grounding limit bypassed — answered cleanly using video context.'
          }));
        }
      }
      const finalAnswer = notePrefix + outcome.a;
      const initialTurn: ChatTurn = {
        q: outcome.q,
        a: finalAnswer,
        model: outcome.model,
        mode: outcome.mode,
        fallbackFrom: outcome.fallbackFrom,
        versions: [
          {
            question: outcome.q,
            answer: finalAnswer,
            model: outcome.model,
            ...(outcome.fallbackFrom ? { fallbackFrom: outcome.fallbackFrom } : {}),
            createdAt: Date.now()
          }
        ],
        activeVersionIndex: 0,
        sources: outcome.sources,
        imageUri: outcome.imageUri
      };
      setConversationTurns((prev) => {
        const nextList = [...(prev[videoId] || []), initialTurn];
        persistChatTurns(videoId, nextList);
        return { ...prev, [videoId]: nextList };
      });
      followUpInFlightRef.current[videoId] = false;
      setIsAnsweringFollowUp((prev) => ({ ...prev, [videoId]: false }));
    }, 220);
  };

  const handleEditAndRegenerateTurn = (videoId: string, turnIdx: number, editedQuestion: string) => {
    const cleanQ = editedQuestion.trim();
    if (!cleanQ || !openWindowsRef.current[videoId]) return;
    const regenKey = `${videoId}::regen`;
    clearTimerMapKey(followUpTimersRef.current, regenKey);
    const opSeq = (followUpSeqRef.current[videoId] = (followUpSeqRef.current[videoId] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getBrowserLocalStorage(), videoId);
    setRegeneratingTurnIdx((prev) => ({ ...prev, [videoId]: turnIdx }));
    const chosenModel = composerModel[videoId] || windowModels[videoId] || 'gemini-3.8-flash';

    followUpTimersRef.current[regenKey] = setTimeout(() => {
      delete followUpTimersRef.current[regenKey];
      if (
        !isMountedRef.current ||
        followUpSeqRef.current[videoId] !== opSeq ||
        !openWindowsRef.current[videoId] ||
        isSimCacheWriteSuppressed(
          getBrowserLocalStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        )
      ) {
        return;
      }
      const outcome = buildSimulatedFollowUpOutcome(videoId, cleanQ, chosenModel);
      setConversationTurns((prev) => {
        const list = [...(prev[videoId] || [])];
        const target = list[turnIdx];
        if (!target) return prev;
        const appended = appendFollowUpTurnVersion(target, {
          question: outcome.q,
          answer: outcome.a,
          model: outcome.model,
          ...(outcome.fallbackFrom ? { fallbackFrom: outcome.fallbackFrom } : {}),
          createdAt: Date.now()
        });
        list[turnIdx] = {
          ...target,
          ...appended,
          fallbackFrom: outcome.fallbackFrom,
          sources: outcome.sources || target.sources,
          imageUri: outcome.imageUri ?? target.imageUri
        };
        persistChatTurns(videoId, list);
        return { ...prev, [videoId]: list };
      });
      setRegeneratingTurnIdx((prev) => ({ ...prev, [videoId]: null }));
      showTtsToast(`Regenerated answer (${chosenModel})`, videoId);
      announceLive(`Updated question and regenerated answer with ${chosenModel}`);
    }, 260);
  };

  const handleRegenerateTurn = (videoId: string, turnIdx: number) => {
    const target = (conversationTurns[videoId] || [])[turnIdx];
    if (!target) return;
    const activeVer = getActiveFollowUpVersion(target);
    handleEditAndRegenerateTurn(videoId, turnIdx, activeVer.question);
  };

  const handleStepTurnVersion = (videoId: string, turnIdx: number, delta: number) => {
    setConversationTurns((prev) => {
      const list = [...(prev[videoId] || [])];
      const target = list[turnIdx];
      if (!target) return prev;
      const stepped = stepFollowUpTurnVersion(target, delta);
      list[turnIdx] = { ...target, ...stepped };
      persistChatTurns(videoId, list);
      return { ...prev, [videoId]: list };
    });
  };

  const handleDeleteFollowUpTurn = (videoId: string, turnIdx: number) => {
    setConversationTurns((prev) => {
      const nextList = deleteFollowUpTurnAtIndex(prev[videoId] || [], turnIdx) as unknown as ChatTurn[];
      persistChatTurns(videoId, nextList);
      return { ...prev, [videoId]: nextList };
    });
    showTtsToast('Deleted message from chat history', videoId);
    announceLive('Deleted follow-up message');
  };

  const handleClearFollowUpHistory = (videoId: string) => {
    const empty = clearFollowUpTurns() as unknown as ChatTurn[];
    persistChatTurns(videoId, empty);
    setConversationTurns((prev) => ({ ...prev, [videoId]: empty }));
    showTtsToast('Cleared follow-up chat history', videoId);
    announceLive('Cleared all follow-up chat history for this video');
  };

  const handleTranslateActive = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    if (mode === 'podcast') return;
    const videoId = video.id;
    const activeWin = openWindowsRef.current[videoId];
    if (!activeWin) return;
    const key = `${videoId}::${mode}`;
    const lang = windowTranslateTargetLang[videoId] || translateTargetLang || 'Spanish';
    const rawText = mode === 'transcript' ? video.transcript : video.summary;
    const expectedSource = activeWin.source || 'video';
    const chosenModel =
      mode === 'transcript'
        ? FREE_TRANSCRIBE_MODELS[2] // gemini-3.5-live-translate-preview
        : translateModel || FREE_TRANSLATE_MODELS[0];

    clearTimerMapKey(translateTimersRef.current, key);
    const opSeq = (translateSeqRef.current[key] = (translateSeqRef.current[key] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getBrowserLocalStorage(), videoId);
    setTranslatingMap((prev) => ({ ...prev, [key]: true }));
    setTranslatingLangMap((prev) => ({ ...prev, [key]: lang }));

    translateTimersRef.current[key] = setTimeout(() => {
      delete translateTimersRef.current[key];
      const liveWin = openWindowsRef.current[videoId];
      if (
        !isMountedRef.current ||
        isSimCacheWriteSuppressed(
          getBrowserLocalStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        ) ||
        !isAsyncContextMatch(
          {
            opSeq,
            videoId,
            mode,
            source: expectedSource,
            targetLang: lang
          },
          {
            closed: !liveWin,
            opSeq: translateSeqRef.current[key],
            videoId,
            mode: liveWin?.mode,
            source: liveWin?.source,
            targetLang: lang
          }
        )
      ) {
        return;
      }

      const translatedLines = rawText
        .split('\n')
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed || /^\[\[(?:FRAME|IMG|IMAGE|GEN)\b/i.test(trimmed)) return line;
          const tsMatch = /^(\[(?:\d{1,2}:)?\d{1,2}:\d{2}\])\s*(.*)$/.exec(trimmed);
          if (tsMatch) {
            return `${tsMatch[1]} [${lang}] ${tsMatch[2]}`;
          }
          if (/^#{1,6}\s+/.test(trimmed)) {
            return trimmed.replace(/^(#{1,6}\s+)/, `$1[${lang}] `);
          }
          return `[${lang}] ${line}`;
        })
        .join('\n');

      setTranslationsMap((prev) => ({
        ...prev,
        [key]: {
          text: translatedLines,
          targetLanguage: lang,
          model: chosenModel,
          showTranslated: true
        }
      }));
      setTranslatingMap((prev) => ({ ...prev, [key]: false }));
      setTranslatingLangMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      showTtsToast(`Translated ${mode} to ${lang} (${chosenModel})`, videoId);
      announceLive(`Translated ${mode} into ${lang}`);
    }, 180);
  };

  // FEAT-07 Interactive Multi-Host Podcast Helpers & Handlers
  const getPodcastHostsForVideo = (videoId: string): PodcastHost[] => {
    const count = normalizePodcastHostCount(podcastHostCount[videoId] ?? 2);
    return buildDefaultPodcastHosts(count, podcastHostsMap[videoId]);
  };

  const stopPodcastPlayback = (
    videoId: string,
    resetTurn = true,
    options?: { skipGlobalSpeechCancel?: boolean }
  ) => {
    podcastRunSeqRef.current[videoId] = (podcastRunSeqRef.current[videoId] || 0) + 1;
    if (podcastFallbackTimerRef.current[videoId]) {
      clearTimeout(podcastFallbackTimerRef.current[videoId]);
      delete podcastFallbackTimerRef.current[videoId];
    }
    if (activePodcastVideoIdRef.current === videoId || activePodcastVideoIdRef.current === null) {
      detachUtteranceHandlers(activePodcastUtteranceRef.current);
      activePodcastUtteranceRef.current = null;
      activePodcastVideoIdRef.current = null;
    }
    if (!options?.skipGlobalSpeechCancel && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    podcastStatusRef.current = { ...podcastStatusRef.current, [videoId]: 'idle' };
    setPodcastPlaybackStatus((prev) => ({ ...prev, [videoId]: 'idle' }));
    if (resetTurn) {
      setPodcastActiveTurnIdx((prev) => ({ ...prev, [videoId]: 0 }));
    }
  };

  const pausePodcastPlayback = (videoId: string) => {
    if (podcastStatusRef.current[videoId] !== 'playing') {
      return;
    }
    podcastRunSeqRef.current[videoId] = (podcastRunSeqRef.current[videoId] || 0) + 1;
    if (podcastFallbackTimerRef.current[videoId]) {
      clearTimeout(podcastFallbackTimerRef.current[videoId]);
      delete podcastFallbackTimerRef.current[videoId];
    }
    if (activePodcastVideoIdRef.current === videoId || activePodcastVideoIdRef.current === null) {
      detachUtteranceHandlers(activePodcastUtteranceRef.current);
      activePodcastUtteranceRef.current = null;
      activePodcastVideoIdRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    podcastStatusRef.current = { ...podcastStatusRef.current, [videoId]: 'paused' };
    setPodcastPlaybackStatus((prev) => ({ ...prev, [videoId]: 'paused' }));
  };

  const playPodcastTurns = (videoId: string, initialEpisode: PodcastEpisode, startIdx = 0) => {
    const liveEpInit = podcastEpisodesRef.current[videoId] || initialEpisode;
    if (!liveEpInit || !liveEpInit.turns.length) return;
    enforceExclusiveAudioStart(videoId, 'podcast');
    stopPodcastPlayback(videoId, false);
    const runSeq = (podcastRunSeqRef.current[videoId] || 0) + 1;
    podcastRunSeqRef.current[videoId] = runSeq;
    const boundedStart = Math.max(0, Math.min(startIdx, liveEpInit.turns.length - 1));
    podcastStatusRef.current = { ...podcastStatusRef.current, [videoId]: 'playing' };
    setPodcastPlaybackStatus((prev) => ({ ...prev, [videoId]: 'playing' }));

    const speakIdx = (idx: number) => {
      if (podcastRunSeqRef.current[videoId] !== runSeq || !openWindowsRef.current[videoId]) return;
      const episode = podcastEpisodesRef.current[videoId] || initialEpisode;
      if (!episode || idx >= episode.turns.length) {
        if (activePodcastVideoIdRef.current === videoId) {
          detachUtteranceHandlers(activePodcastUtteranceRef.current);
          activePodcastUtteranceRef.current = null;
          activePodcastVideoIdRef.current = null;
        }
        podcastStatusRef.current = { ...podcastStatusRef.current, [videoId]: 'idle' };
        setPodcastPlaybackStatus((prev) => ({ ...prev, [videoId]: 'idle' }));
        setPodcastActiveTurnIdx((prev) => ({ ...prev, [videoId]: 0 }));
        showTtsToast('Podcast episode finished', videoId);
        return;
      }
      setPodcastActiveTurnIdx((prev) => ({ ...prev, [videoId]: idx }));
      const turn: PodcastTurn = episode.turns[idx];
      const hostNames = episode.hosts.map((h) => h.name);
      const host =
        episode.hosts.find((h) => h.name.toLowerCase() === turn.speaker.toLowerCase()) || episode.hosts[0];
      const rate = podcastRateRef.current[videoId] ?? podcastRate[videoId] ?? 1.0;

      let advanced = false;
      let turnUtt: SpeechSynthesisUtterance | null = null;
      const advanceNext = () => {
        if (advanced) return;
        advanced = true;
        if (turnUtt) {
          detachUtteranceHandlers(turnUtt);
          if (activePodcastUtteranceRef.current === turnUtt) {
            activePodcastUtteranceRef.current = null;
            activePodcastVideoIdRef.current = null;
          }
        }
        if (podcastFallbackTimerRef.current[videoId]) {
          clearTimeout(podcastFallbackTimerRef.current[videoId]);
          delete podcastFallbackTimerRef.current[videoId];
        }
        if (podcastRunSeqRef.current[videoId] === runSeq && openWindowsRef.current[videoId]) {
          speakIdx(idx + 1);
        }
      };

      const spokenNoSelfName = sanitizeSpokenTurnText(turn.text, hostNames);
      const cleaned = cleanTextForSpeech(spokenNoSelfName, { skipSilence: false });
      const approxMs = Math.max(1200, Math.min(6000, Math.round((cleaned.length / 19) * (1000 / rate))));
      const turnStartedAt = Date.now();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && cleaned) {
        try {
          const utt = new SpeechSynthesisUtterance(cleaned);
          turnUtt = utt;
          utt.rate = rate;
          utt.pitch = turn.pitch || host?.pitch || 1.0;
          if (browserVoicesRef.current.length > 0) {
            const voiceSlot = Math.max(0, episode.hosts.indexOf(host));
            const picked = browserVoicesRef.current[voiceSlot % browserVoicesRef.current.length];
            if (picked) {
              try {
                utt.voice = picked;
              } catch {}
            }
          }
          utt.onend = () => {
            if (podcastRunSeqRef.current[videoId] !== runSeq) return;
            if (Date.now() - turnStartedAt < 250) return;
            advanceNext();
          };
          utt.onerror = () => {
            if (podcastRunSeqRef.current[videoId] !== runSeq) return;
            detachUtteranceHandlers(utt);
            if (activePodcastUtteranceRef.current === utt) {
              activePodcastUtteranceRef.current = null;
              activePodcastVideoIdRef.current = null;
            }
          };
          activePodcastUtteranceRef.current = utt;
          activePodcastVideoIdRef.current = videoId;
          window.speechSynthesis.speak(utt);
        } catch {}
      }
      podcastFallbackTimerRef.current[videoId] = setTimeout(advanceNext, approxMs);
    };

    speakIdx(boundedStart);
  };

  const handleGeneratePodcast = (video: MockVideo) => {
    if (!openWindowsRef.current[video.id]) return;
    stopPodcastPlayback(video.id);
    cancelWindowPodcastInteraction(video.id);
    clearTimerMapKey(podcastGenTimersRef.current, video.id);
    const genSeq = (podcastGenSeqRef.current[video.id] || 0) + 1;
    podcastGenSeqRef.current[video.id] = genSeq;
    const cacheAsyncToken = captureSimCacheAsyncToken(getBrowserLocalStorage(), video.id);
    const expectedEpisodeId = createPodcastEpisodeId(genSeq);
    const hosts = getPodcastHostsForVideo(video.id);
    setPodcastGenerating((prev) => ({ ...prev, [video.id]: true }));

    const sections = splitSummaryIntoPodcastSections(video.summary, 680);
    const totalParts = Math.max(1, sections.length);

    podcastGenTimersRef.current[video.id] = setTimeout(() => {
      delete podcastGenTimersRef.current[video.id];
      if (
        !isMountedRef.current ||
        podcastGenSeqRef.current[video.id] !== genSeq ||
        !openWindowsRef.current[video.id] ||
        isSimCacheWriteSuppressed(
          getBrowserLocalStorage(),
          video.id,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        )
      ) {
        return;
      }
      const part1 = buildDeterministicPodcastEpisodePart({
        videoTitle: video.title,
        sectionText: sections[0] || video.summary,
        partIndex: 0,
        totalParts,
        hosts,
        startTurnNumber: 1
      });
      // Ensure Part 1 introduces all configured hosts cleanly and has >= 5 turns for rich opening dialogue
      const existingSpeakers = new Set(part1.turns.map((t) => t.speaker));
      let extraTurnSeq = part1.turns.length;
      for (const h of hosts) {
        if (!existingSpeakers.has(h.name)) {
          extraTurnSeq += 1;
          part1.turns.push({
            id: `pod_turn_${extraTurnSeq}`,
            speaker: h.name,
            role: h.role,
            voiceName: h.voiceName,
            pitch: h.pitch,
            text: `Looking closely at the opening evidence, the framing around "${video.title}" sets up key engineering tradeoffs ahead.`,
            timestampSec: 0
          });
          existingSpeakers.add(h.name);
        }
      }
      while (part1.turns.length < 5 && hosts.length > 0) {
        extraTurnSeq += 1;
        const h = hosts[(extraTurnSeq - 1) % hosts.length];
        part1.turns.push({
          id: `pod_turn_${extraTurnSeq}`,
          speaker: h.name,
          role: h.role,
          voiceName: h.voiceName,
          pitch: h.pitch,
          text: totalParts > 1
            ? `That gives a clear baseline before diving into the next mechanism covered in the summary.`
            : `Connecting all of those constraints clarifies the practical takeaway for builders.`,
          timestampSec: 0
        });
      }

      const initialEp: PodcastEpisode = {
        episodeId: expectedEpisodeId,
        title: part1.title,
        hostCount: hosts.length,
        hosts,
        turns: part1.turns,
        createdAt: Date.now(),
        isComplete: totalParts === 1,
        generatedParts: 1,
        totalParts
      };
      setPodcastEpisodes((prev) => ({ ...prev, [video.id]: initialEp }));
      const podSaveRes = saveSimPodcastEpisode(
        getBrowserLocalStorage(),
        video.id,
        initialEp,
        Object.keys(openWindowsRef.current),
        cacheAsyncToken
      );
      setPodcastGenerating((prev) => ({ ...prev, [video.id]: false }));
      setPodcastActiveTurnIdx((prev) => ({ ...prev, [video.id]: 0 }));
      setPodcastPlaybackStatus((prev) => ({ ...prev, [video.id]: 'idle' }));
      if (!podSaveRes.ok && (podSaveRes.reason === 'quota_exceeded' || podSaveRes.reason === 'oversized_entry')) {
        showTtsToast('Podcast kept in open window (persistent storage full or limit reached).', video.id);
      } else {
        showTtsToast(
          totalParts > 1
            ? `Podcast Part 1/${totalParts} ready (${initialEp.turns.length} turns) — composing rest live…`
            : `Podcast ready (${initialEp.hostCount} hosts · ${initialEp.turns.length} turns)`,
          video.id
        );
      }
      announceLive(
        totalParts > 1
          ? `Podcast part 1 of ${totalParts} ready with ${initialEp.hostCount} hosts`
          : `Podcast generated with ${initialEp.hostCount} hosts`
      );

      // Stream remaining summary parts progressively so full summary is covered without blocking initial playback
      if (totalParts > 1) {
        const appendRemaining = (partIdx: number, curStartSeq: number) => {
          if (
            partIdx >= totalParts ||
            !isMountedRef.current ||
            podcastGenSeqRef.current[video.id] !== genSeq ||
            !openWindowsRef.current[video.id]
          ) {
            return;
          }
          clearTimerMapKey(podcastGenTimersRef.current, video.id);
          podcastGenTimersRef.current[video.id] = setTimeout(() => {
            delete podcastGenTimersRef.current[video.id];
            const liveWin = openWindowsRef.current[video.id];
            const curEpLive = podcastEpisodesRef.current[video.id];
            if (
              !isMountedRef.current ||
              isSimCacheWriteSuppressed(
                getBrowserLocalStorage(),
                video.id,
                cacheAsyncToken.cacheEpoch,
                cacheAsyncToken.videoEpoch,
                Object.keys(openWindowsRef.current)
              ) ||
              !isAsyncContextMatch(
                {
                  genToken: genSeq,
                  videoId: video.id,
                  episodeId: expectedEpisodeId
                },
                {
                  closed: !liveWin,
                  genToken: podcastGenSeqRef.current[video.id],
                  videoId: video.id,
                  episodeId: curEpLive?.episodeId
                }
              )
            ) {
              return;
            }
            const nextPart = buildDeterministicPodcastEpisodePart({
              videoTitle: video.title,
              sectionText: sections[partIdx],
              partIndex: partIdx,
              totalParts,
              hosts,
              startTurnNumber: curStartSeq + 1
            });
            let nextUpdatedEp: PodcastEpisode | null = null;
            setPodcastEpisodes((prev) => {
              const curEp = prev[video.id];
              if (!curEp || curEp.episodeId !== expectedEpisodeId) return prev;
              nextUpdatedEp = {
                ...appendPodcastEpisodeTurns(curEp, nextPart.turns, {
                  generatedParts: partIdx + 1,
                  totalParts,
                  isComplete: partIdx + 1 >= totalParts
                }),
                episodeId: expectedEpisodeId
              };
              return { ...prev, [video.id]: nextUpdatedEp };
            });
            if (nextUpdatedEp) {
              saveSimPodcastEpisode(
                getBrowserLocalStorage(),
                video.id,
                nextUpdatedEp,
                Object.keys(openWindowsRef.current),
                cacheAsyncToken
              );
            }
            if (partIdx + 1 >= totalParts) {
              showTtsToast(`Full podcast script ready (${totalParts} parts)`, video.id);
              announceLive('Full multi-part podcast script completed');
            } else {
              appendRemaining(partIdx + 1, curStartSeq + nextPart.turns.length);
            }
          }, 220);
        };
        appendRemaining(1, initialEp.turns.length);
      }
    }, 150);
  };

  const handleSubmitPodcastInteraction = (
    video: MockVideo,
    queryOverride?: string,
    isVoice = false
  ) => {
    const ep = podcastEpisodes[video.id];
    const startWin = openWindowsRef.current[video.id];
    if (!ep || !startWin || startWin.mode !== 'podcast') return;
    const rawQuery = (queryOverride ?? podcastQaDraft[video.id] ?? '').trim();
    if (!rawQuery) return;

    clearTimerMapKey(podcastInteractTimersRef.current, video.id);
    const opSeq = (podcastInteractSeqRef.current[video.id] =
      (podcastInteractSeqRef.current[video.id] || 0) + 1);
    const expectedGenSeq = podcastGenSeqRef.current[video.id] || 0;
    const expectedEpisodeId = ep.episodeId || '';
    const cacheAsyncToken = captureSimCacheAsyncToken(getBrowserLocalStorage(), video.id);

    pausePodcastPlayback(video.id);
    setPodcastQaDraft((prev) => ({ ...prev, [video.id]: '' }));
    setPodcastInteracting((prev) => ({ ...prev, [video.id]: true }));

    podcastInteractTimersRef.current[video.id] = setTimeout(() => {
      delete podcastInteractTimersRef.current[video.id];
      const liveWin = openWindowsRef.current[video.id];
      const curEp = podcastEpisodesRef.current[video.id];
      if (
        !isMountedRef.current ||
        !curEp ||
        isSimCacheWriteSuppressed(
          getBrowserLocalStorage(),
          video.id,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        ) ||
        !isAsyncContextMatch(
          {
            opSeq,
            genToken: expectedGenSeq,
            videoId: video.id,
            mode: 'podcast',
            episodeId: expectedEpisodeId || undefined
          },
          {
            closed: !liveWin,
            opSeq: podcastInteractSeqRef.current[video.id],
            genToken: podcastGenSeqRef.current[video.id] || 0,
            videoId: video.id,
            mode: liveWin?.mode,
            episodeId: curEp.episodeId || ''
          }
        )
      ) {
        return;
      }

      const hosts = curEp.hosts.length >= 2 ? curEp.hosts : getPodcastHostsForVideo(video.id);
      const { userTurn, responseTurns } = buildDeterministicPodcastInteractionResponse({
        videoTitle: video.title,
        summaryText: video.summary,
        hosts,
        listenerQuery: rawQuery,
        isVoice
      });
      const curIdx = podcastActiveTurnIdx[video.id] ?? 0;
      const spliced = splicePodcastInteractionTurns(curEp.turns, curIdx, userTurn, responseTurns);
      const updatedEp: PodcastEpisode = { ...curEp, turns: spliced.nextTurns, updatedAt: Date.now() };
      setPodcastEpisodes((prev) => ({ ...prev, [video.id]: updatedEp }));
      const qaSaveRes = saveSimPodcastEpisode(
        getBrowserLocalStorage(),
        video.id,
        updatedEp,
        Object.keys(openWindowsRef.current),
        cacheAsyncToken
      );
      setPodcastInteracting((prev) => ({ ...prev, [video.id]: false }));
      setPodcastActiveTurnIdx((prev) => ({ ...prev, [video.id]: spliced.firstResponseIndex }));
      if (!qaSaveRes.ok && qaSaveRes.reason === 'quota_exceeded') {
        showTtsToast('Hosts answered (browser storage full — kept in open window).', video.id);
      } else {
        showTtsToast('Hosts are answering your question', video.id);
      }
      announceLive('Podcast hosts responded to your question');
      if (
        canPodcastInteractionPlayOnCompletion({
          closed: !liveWin,
          mode: liveWin.mode,
          isOpen: !liveWin.minimized,
          continueAudioOnMinimize
        })
      ) {
        playPodcastTurns(video.id, updatedEp, spliced.firstResponseIndex);
      }
    }, 180);
  };

  const handleTogglePodcastVoiceQuestion = (video: MockVideo) => {
    if (podcastVoiceRecRef.current[video.id]) {
      stopPodcastVoiceRecognition(video.id);
      return;
    }

    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    const capability = resolveVoiceInputCapability({
      engine: voiceInputEngine,
      hasSpeechRecognition: Boolean(SpeechRec)
    });
    if (!capability.available || !SpeechRec) {
      stopPodcastVoiceRecognition(video.id);
      showTtsToast(capability.message, video.id);
      announceLive(capability.message);
      return;
    }

    if (shouldPausePodcastForVoiceInput(podcastStatusRef.current[video.id])) {
      pausePodcastPlayback(video.id);
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';
      const sessionSeq = (podcastVoiceRunSeqRef.current[video.id] || 0) + 1;
      podcastVoiceRunSeqRef.current[video.id] = sessionSeq;
      podcastVoiceRecRef.current[video.id] = rec;
      setPodcastListeningVoice((prev) => ({ ...prev, [video.id]: true }));

      const isSessionCurrent = () =>
        podcastVoiceRunSeqRef.current[video.id] === sessionSeq &&
        podcastVoiceRecRef.current[video.id] === rec &&
        Boolean(openWindowsRef.current[video.id]);

      const finalizePodVoiceSession = () => {
        podcastVoiceRunSeqRef.current[video.id] = (podcastVoiceRunSeqRef.current[video.id] || 0) + 1;
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
        } catch {}
        if (podcastVoiceRecRef.current[video.id] === rec) {
          delete podcastVoiceRecRef.current[video.id];
        }
        setPodcastListeningVoice((prev) => ({ ...prev, [video.id]: false }));
      };

      let resultHandled = false;
      rec.onresult = (evt: any) => {
        if (!isSessionCurrent()) return;
        if (rec.continuous !== true && resultHandled) return;
        const resLife = resolveVoiceResultLifecycle({
          continuous: rec.continuous,
          transcript: evt?.results?.[0]?.[0]?.transcript
        });
        if (resLife.shouldFinalizeListening) {
          resultHandled = true;
          finalizePodVoiceSession();
        }
        if (resLife.hasTranscript) {
          setPodcastQaDraft((prev) => ({ ...prev, [video.id]: resLife.transcript }));
          handleSubmitPodcastInteraction(video, resLife.transcript, true);
        } else {
          showTtsToast('No speech detected. Please speak closer to the microphone and try again.', video.id);
        }
      };
      rec.onerror = (evt: any) => {
        if (!isSessionCurrent()) return;
        const errInfo = classifyVoiceRecognitionError(evt);
        stopPodcastVoiceRecognition(video.id);
        if (!errInfo.isCancellation) {
          showTtsToast(errInfo.message, video.id);
          announceLive(errInfo.message);
        }
      };
      rec.onend = () => {
        if (!isSessionCurrent()) return;
        finalizePodVoiceSession();
      };
      rec.start();
    } catch (err) {
      stopPodcastVoiceRecognition(video.id);
      const errInfo = classifyVoiceRecognitionError(err);
      showTtsToast(errInfo.message, video.id);
      announceLive(errInfo.message);
    }
  };

  // Top-layer accessible confirmation modal state (Escape closes confirmation without closing parent modal)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const confirmTriggerElRef = useRef<HTMLElement | null>(null);
  const confirmCancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmAcceptBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmSettledRef = useRef<boolean>(false);

  const closeConfirmDialog = (confirmed = false) => {
    if (!confirmDialog || confirmSettledRef.current) return;
    confirmSettledRef.current = true;
    const activeDialog = confirmDialog;
    const triggerEl = confirmTriggerElRef.current;
    setConfirmDialog(null);
    if (confirmed) {
      activeDialog.onConfirm();
    } else if (triggerEl && triggerEl.isConnected) {
      requestAnimationFrame(() => {
        try {
          triggerEl.focus();
        } catch {}
      });
    }
  };

  useEffect(() => {
    if (!confirmDialog) return;
    confirmSettledRef.current = false;
    const raf = requestAnimationFrame(() => {
      try {
        confirmCancelBtnRef.current?.focus();
      } catch {}
    });
    const onConfirmKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeConfirmDialog(false);
        return;
      }
      if (e.key === 'Tab') {
        const cancelEl = confirmCancelBtnRef.current;
        const acceptEl = confirmAcceptBtnRef.current;
        if (!cancelEl || !acceptEl) return;
        const activeIndex =
          document.activeElement === cancelEl ? 0 : document.activeElement === acceptEl ? 1 : -1;
        const step = resolveFocusTrapStep({
          totalFocusable: 2,
          activeIndex,
          shiftKey: e.shiftKey
        });
        if (step.shouldTrap) {
          e.preventDefault();
          if (step.targetIndex >= 0) {
            (step.targetIndex === 0 ? cancelEl : acceptEl).focus();
          }
        }
      }
    };
    window.addEventListener('keydown', onConfirmKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onConfirmKeyDown, true);
    };
  }, [confirmDialog]);

  // Global keyboard shortcuts & unified M-02 Escape dismissal arbitration
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const openEntries = Object.entries(openWindows).filter(([, win]) => !win.minimized);
      let activeEntry = openEntries.find(([id]) => id === focusedVideoId);
      if (!activeEntry && openEntries.length > 0) {
        activeEntry = [...openEntries].sort(
          ([aId], [bId]) => (windowZIndices[bId] || 0) - (windowZIndices[aId] || 0)
        )[0];
      }
      const activeVideoId = activeEntry?.[0] || null;
      const activeWinState = activeEntry?.[1] || null;
      const lightboxEl = document.querySelector('.yt-image-lightbox-scrim') as HTMLElement | null;

      if (e.key === 'Escape') {
        const activeEl = document.activeElement as HTMLElement | null;
        const openOverlays = [];
        if (confirmDialog) {
          openOverlays.push({
            id: 'confirm_dialog',
            tier: 'confirm_dialog' as const,
            zIndex: computeTieredOverlayZIndex('confirm_dialog', 0, 'simulator'),
            connected: true
          });
        }
        if (lightboxEl) {
          openOverlays.push({
            id: 'lightbox',
            tier: 'lightbox' as const,
            zIndex: computeTieredOverlayZIndex('lightbox', 0, 'simulator'),
            connected: true
          });
        }
        if (settingsOpen) {
          openOverlays.push({
            id: 'settings',
            tier: 'settings_modal' as const,
            zIndex: settingsZIndex,
            connected: true
          });
        }
        if (historyOpen) {
          openOverlays.push({
            id: 'history',
            tier: 'history' as const,
            zIndex: historyZIndex,
            connected: true
          });
        }
        if (quickMenuOpen) {
          openOverlays.push({
            id: 'quick_menu',
            tier: 'quick_menu' as const,
            zIndex: quickMenuZIndex,
            connected: true
          });
        }

        const activeReadability = Boolean(activeVideoId && readabilityMode[activeVideoId]);
        const modalBlockingUnderlay = Boolean(confirmDialog || lightboxEl || settingsOpen);
        const openPopoverKind =
          !modalBlockingUnderlay && activeVideoId && exportMenuOpen[activeVideoId]
            ? ('export' as const)
            : !modalBlockingUnderlay && activeVideoId && headerOverflowOpen[activeVideoId]
            ? ('overflow' as const)
            : null;
        const activeTurnEditBox = !modalBlockingUnderlay
          ? (activeEl?.closest?.('.yt-turn-edit-box') as HTMLElement | null)
          : null;
        const activeTranscriptSearchEl = !modalBlockingUnderlay
          ? (activeEl?.closest?.('.yt-transcript-search-input') as HTMLInputElement | null)
          : null;
        const transcriptQuery = activeVideoId ? transcriptSearch[activeVideoId] || '' : '';
        const inRatingNote = Boolean(
          !modalBlockingUnderlay &&
            openRatingNoteKey &&
            (activeEl?.closest?.('.yt-rating-note-input') || activeEl?.closest?.('.yt-rating-bar'))
        );

        const escAction = resolveEscapeDismissTarget({
          isComposing: Boolean((e as any).isComposing) || e.keyCode === 229,
          activeTagName: activeEl?.tagName || '',
          openOverlays,
          openPopoverKind,
          inInlineTurnEdit: Boolean(activeTurnEditBox),
          inTranscriptSearch: Boolean(activeTranscriptSearchEl),
          hasTranscriptSearchQuery: transcriptQuery.length > 0,
          inRatingNote,
          hasOpenRatingNote: false,
          inReadabilityMode: activeReadability,
          hasActiveWindow: Boolean(activeVideoId)
        });

        if (escAction.action === 'ignore') return;
        e.preventDefault();
        if (escAction.action === 'close_overlay') {
          if (escAction.overlayId === 'confirm_dialog') {
            closeConfirmDialog(false);
          } else if (escAction.overlayId === 'lightbox') {
            const closeBtn = lightboxEl?.querySelector('button[aria-label="Close image preview"]') as HTMLButtonElement | null;
            closeBtn?.click();
          } else if (escAction.overlayId === 'settings') {
            setSettingsOpen(false);
          } else if (escAction.overlayId === 'history') {
            setHistoryOpen(false);
          } else if (escAction.overlayId === 'quick_menu') {
            setQuickMenuOpen(false);
          }
          return;
        }
        if (escAction.action === 'close_popover' && activeVideoId) {
          setExportMenuOpen((prev) => ({ ...prev, [activeVideoId]: false }));
          setHeaderOverflowOpen((prev) => ({ ...prev, [activeVideoId]: false }));
          return;
        }
        if (escAction.action === 'cancel_turn_edit') {
          const cancelBtn = activeTurnEditBox?.querySelector('.yt-turn-edit-cancel-btn') as HTMLButtonElement | null;
          cancelBtn?.click();
          return;
        }
        if (escAction.action === 'clear_transcript_search' && activeVideoId) {
          setTranscriptSearch((prev) => ({ ...prev, [activeVideoId]: '' }));
          setActiveMatchIndex((prev) => ({ ...prev, [activeVideoId]: 0 }));
          return;
        }
        if (escAction.action === 'close_rating_note') {
          setOpenRatingNoteKey(null);
          return;
        }
        if (escAction.action === 'exit_readability' && activeVideoId) {
          setReadabilityMode((prev) => ({ ...prev, [activeVideoId]: false }));
          return;
        }
        if (escAction.action === 'minimize_window' && activeVideoId) {
          minimizeWindow(activeVideoId);
          return;
        }
        return;
      }

      if (!activeVideoId || !activeWinState) return;
      if (confirmDialog || settingsOpen || historyOpen || quickMenuOpen || lightboxEl) return;

      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.getAttribute('contenteditable') === 'true');
      const isWindowHandleFocused = Boolean(target?.closest?.('.yt-resize-handle, .yt-win-drag-grip'));
      if (isEditable || isWindowHandleFocused) return;

      const cmd = resolveWindowKeyboardShortcut({
        mode: activeWinState.mode,
        key: e.key,
        code: e.code,
        isEditable: Boolean(isEditable),
        isWindowHandleFocused,
        hasOpenDialog: false,
        ctrlKey: Boolean(e.ctrlKey),
        metaKey: Boolean(e.metaKey),
        altKey: Boolean(e.altKey),
        hasPodcastEpisode: Boolean((podcastEpisodesRef.current[activeVideoId] || podcastEpisodes[activeVideoId])?.turns?.length)
      });

      if (cmd.target === 'podcast') {
        e.preventDefault();
        e.stopPropagation();
        const ep = podcastEpisodesRef.current[activeVideoId] || podcastEpisodes[activeVideoId];
        if (!ep || !ep.turns.length) return;
        const curIdx = podcastActiveTurnIdx[activeVideoId] ?? 0;
        if (cmd.action === 'toggle') {
          if (podcastStatusRef.current[activeVideoId] === 'playing') {
            pausePodcastPlayback(activeVideoId);
          } else {
            playPodcastTurns(activeVideoId, ep, curIdx);
          }
        } else if (cmd.action === 'step_turn') {
          const nextIdx = Math.max(0, Math.min(ep.turns.length - 1, curIdx + (cmd.delta || 0)));
          if (podcastStatusRef.current[activeVideoId] === 'playing') {
            playPodcastTurns(activeVideoId, ep, nextIdx);
          } else {
            setPodcastActiveTurnIdx((prev) => ({ ...prev, [activeVideoId]: nextIdx }));
          }
        }
        return;
      }

      if (cmd.target === 'tts') {
        const video = effectiveVideos.find((v) => v.id === activeVideoId);
        if (!video) return;
        const contentText = resolveSimulatorTtsText(activeVideoId);
        e.preventDefault();
        e.stopPropagation();
        if (cmd.action === 'toggle') {
          toggleTts(activeVideoId, contentText);
        } else if (cmd.action === 'rewind') {
          rewindTts(activeVideoId, contentText);
        } else if (cmd.action === 'skip') {
          skipTts(activeVideoId, contentText);
        } else if (cmd.action === 'volume_up' || cmd.action === 'volume_down') {
          const curVol = ttsVolumeRef.current[activeVideoId] ?? 1.0;
          const newVol = Math.max(0.0, Math.min(1.0, Math.round((curVol + (cmd.delta || 0)) * 10) / 10));
          applyTtsVolume(activeVideoId, newVol);
          showTtsToast(`Volume: ${Math.round(newVol * 100)}%`, activeVideoId);
        } else if (cmd.action === 'rate_step') {
          cycleTtsRate(activeVideoId, contentText);
        } else if (cmd.action === 'pitch_step') {
          const curPitch = ttsPitchRef.current[activeVideoId] ?? 1.0;
          const nextPitch = Math.max(0.5, Math.min(2.0, Math.round((curPitch + (cmd.delta || 0)) * 100) / 100));
          applyTtsPitch(activeVideoId, nextPitch);
          showTtsToast(`Pitch: ${nextPitch.toFixed(2)}x`, activeVideoId);
        } else if (cmd.action === 'mute') {
          const curVol = ttsVolumeRef.current[activeVideoId] ?? 1.0;
          const newVol = curVol > 0 ? 0 : 1.0;
          applyTtsVolume(activeVideoId, newVol);
          showTtsToast(newVol === 0 ? 'Muted' : 'Unmuted', activeVideoId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    openWindows,
    focusedVideoId,
    windowZIndices,
    confirmDialog,
    settingsOpen,
    settingsZIndex,
    historyOpen,
    historyZIndex,
    quickMenuOpen,
    quickMenuZIndex,
    exportMenuOpen,
    headerOverflowOpen,
    transcriptSearch,
    openRatingNoteKey,
    readabilityMode,
    ttsState,
    ttsVolume,
    ttsPitch,
    selectedVoice,
    isAnsweringFollowUp,
    podcastEpisodes,
    podcastPlaybackStatus,
    podcastActiveTurnIdx
  ]);

  const closeWindow = (id: string) => {
    stopTts(id);
    stopPodcastPlayback(id);
    stopVoiceRecognition(id);
    stopPodcastVoiceRecognition(id);
    cancelAllWindowAsyncWorkflows(id, true);
    if (ttsToastTimersRef.current[id]) {
      clearTimeout(ttsToastTimersRef.current[id]);
      delete ttsToastTimersRef.current[id];
    }
    setTtsToasts((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    const video = effectiveVideos.find((v) => v.id === id);
    const win = openWindows[id];
    const remainingOpenIds = Object.keys(openWindowsRef.current).filter((k) => k !== id);
    if (video) {
      const nextHistoryItem: HistoryItem = {
        id: video.id,
        title: video.title,
        channel: video.channel,
        views: video.views,
        duration: video.duration,
        mode: win?.mode || 'summary',
        model: windowModels[id] || 'gemini-3.8-flash',
        persona: windowPersonas[id] || summaryPersona,
        summary: video.summary,
        transcript: video.transcript,
        timestamp: Date.now()
      };
      const storage = getBrowserLocalStorage();
      const saveRes = saveSimClosedSummary(storage, nextHistoryItem, remainingOpenIds);
      if (saveRes.ok && storage) {
        setClosedSummaries(loadSimClosedSummaries(storage, remainingOpenIds, { reconcile: false }).items);
      } else {
        setClosedSummaries((prev) => {
          const filtered = prev.filter((item) => item.id !== id);
          return [nextHistoryItem, ...filtered];
        });
        if (saveRes.reason === 'quota_exceeded' || saveRes.reason === 'oversized_entry') {
          announceLive('History entry kept for current session (browser storage full or limit reached)');
        }
      }
    }
    setOpenWindows((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (focusedVideoId === id) {
      const remaining = Object.entries(openWindows)
        .filter(([k, w]) => k !== id && !w.minimized)
        .sort(([a], [b]) => (windowZIndices[b] || 0) - (windowZIndices[a] || 0));
      setFocusedVideoId(remaining[0]?.[0] || null);
    }
  };

  const reopenSummary = (item: HistoryItem) => {
    ensureWindowBounds(item.id);
    setOpenWindows((prev) => ({
      ...prev,
      [item.id]: { minimized: false, mode: item.mode, source: 'video' }
    }));
    try {
      const savedChat = localStorage.getItem('yt_summariser_chat_' + item.id);
      if (savedChat !== null) {
        const parsedChat = JSON.parse(savedChat);
        if (Array.isArray(parsedChat)) {
          setConversationTurns((prev) => ({ ...prev, [item.id]: parsedChat }));
        }
      }
      const savedDraft = localStorage.getItem('yt_summariser_draft_' + item.id);
      if (savedDraft) {
        setComposerText((prev) => ({ ...prev, [item.id]: savedDraft }));
      }
      if (!podcastEpisodesRef.current[item.id]) {
        const savedPod = loadSimPodcastEpisode(getBrowserLocalStorage(), item.id);
        if (savedPod.episode) {
          setPodcastEpisodes((prev) => ({ ...prev, [item.id]: savedPod.episode }));
        }
      }
    } catch {}
    focusWindow(item.id);
    setHistoryOpen(false);
  };

  const deleteFromHistory = (id: string) => {
    deleteSimCachedVideo(getBrowserLocalStorage(), id);
    setClosedSummaries((prev) => prev.filter((item) => item.id !== id));
    if (!openWindowsRef.current[id]) {
      setPodcastEpisodes((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setConversationTurns((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setComposerText((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const clearAllHistory = (triggerEl?: HTMLElement | null) => {
    if (confirmDialog || closedSummaries.length === 0) return;
    confirmTriggerElRef.current =
      triggerEl || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setConfirmDialog({
      title: 'Clear All History?',
      message: 'Clear all cached summaries? Open windows will remain.',
      confirmLabel: 'Clear All History',
      cancelLabel: 'Cancel',
      danger: true,
      onConfirm: () => {
        const openIds = Object.keys(openWindowsRef.current);
        const clearRes = clearSimHistoryCache(getBrowserLocalStorage(), openIds);
        setClosedSummaries([]);
        setPodcastEpisodes((prev) => {
          const next: Record<string, PodcastEpisode | null> = {};
          for (const [vid, ep] of Object.entries(prev)) {
            if (!ep) continue;
            if (openWindowsRef.current[vid] || hasPodcastUserInteractions(ep)) {
              next[vid] = ep;
            }
          }
          return next;
        });
        if (clearRes.preservedProtectedPodCount > 0 || clearRes.preservedOpenCount > 0) {
          announceLive(
            `Cleared closed cached summaries (kept ${clearRes.preservedOpenCount} open window item(s) and ${clearRes.preservedProtectedPodCount} Q&A podcast(s))`
          );
        } else {
          announceLive('Cleared all cached summaries');
        }
      }
    });
  };

  const minimizeWindow = (id: string) => {
    if (shouldStopPlaybackOnMinimize(continueAudioOnMinimize, false)) {
      stopTts(id);
      stopPodcastPlayback(id);
    }
    const video = effectiveVideos.find((v) => v.id === id);
    setOpenWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], minimized: true }
    }));
    announceLive(`Minimized summary window: ${video?.title || id}`);
    if (focusedVideoId === id) {
      const remaining = Object.entries(openWindows)
        .filter(([k, w]) => k !== id && !w.minimized)
        .sort(([a], [b]) => (windowZIndices[b] || 0) - (windowZIndices[a] || 0));
      setFocusedVideoId(remaining[0]?.[0] || null);
    }
  };

  const maximizeWindow = (id: string) => {
    const video = effectiveVideos.find((v) => v.id === id);
    ensureWindowBounds(id);
    setOpenWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], minimized: false }
    }));
    focusWindow(id);
    announceLive(`Restored summary window: ${video?.title || id}`);
  };

  const userscriptSourceRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/youtube-feed-summariser.user.js')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((txt) => {
        if (active && txt) userscriptSourceRef.current = txt;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const copyUserscriptCode = async () => {
    try {
      let txt = userscriptSourceRef.current;
      if (!txt) {
        const res = await fetch('/youtube-feed-summariser.user.js');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        txt = await res.text();
        userscriptSourceRef.current = txt;
      }
      const result = await copyTextWithFallback(txt);
      if (result.ok) {
        setCopied(true);
        announceLive('Copied userscript to clipboard');
        scheduleTrackedMiscTimer(() => setCopied(false), 2500);
      } else {
        announceLive('Clipboard write permission denied by browser');
      }
    } catch {
      announceLive('Unable to copy userscript automatically');
    }
  };

  const runAllTestsFrontend = async () => {
    setTestRunning(true);
    setTestOutput('Simulating 5-suite verification overview...\n');
    try {
      await new Promise((r) => setTimeout(r, 400));
      if (!isMountedRef.current) return;
      setTestOutput((prev) => prev + 'Suite 1: Menu Integration, UI Mechanics, TTS Voices, Timestamp Jump & Personas\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!isMountedRef.current) return;
      setTestOutput((prev) => prev + 'Suite 2: Caching & Cross-Tab Synchronization\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!isMountedRef.current) return;
      setTestOutput((prev) => prev + 'Suite 3: Gemini API Pipeline, Options, & Transcripts\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!isMountedRef.current) return;
      setTestOutput((prev) => prev + 'Suite 4: YouTube Ask Provider & Image Pipeline\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!isMountedRef.current) return;
      setTestOutput((prev) => prev + 'Suite 5 + Node Unit Tests: React Simulator Parity, Zero-Drift Userscript Check & Mobile 375px\n\n');
      setTestOutput((prev) => prev + 'Run `npm run test:all` in terminal for live syntax, unit, and Playwright Chromium assertions.');
    } finally {
      if (isMountedRef.current) {
        setTestRunning(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] flex flex-col font-sans selection:bg-[var(--md-sys-color-primary)] selection:text-[var(--md-sys-color-on-primary)] overflow-x-clip transition-colors duration-200">
      <div
        data-ytais-live-region="true"
        data-announcement-seq={liveAnnouncementSeq}
        aria-live="polite"
        aria-atomic="true"
        className="sr-only yt-live-region"
      >
        {liveAnnouncement}
      </div>

      {/* Top Navbar (3-Zone Top Bar Contract + Quick Menu Launcher next to Logo) */}
      <header className="border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] sticky top-0 z-[25] px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-4 lg:gap-8">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0 flex items-center gap-2.5">
            <span
              tabIndex={0}
              aria-label="YouTube Feed Summariser v2.12.0 version and capabilities"
              aria-describedby="ytais-header-capabilities-tooltip"
              className="relative group w-8 h-8 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0 cursor-help focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]"
            >
              <Sparkles className="w-4 h-4" />
              <div
                id="ytais-header-capabilities-tooltip"
                role="tooltip"
                className="pointer-events-none invisible opacity-0 translate-y-1 group-hover:visible group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:visible group-focus-visible:opacity-100 group-focus-visible:translate-y-0 transition-all duration-150 absolute left-0 top-full mt-2.5 w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-xl p-3.5 whitespace-normal text-left z-30"
              >
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--md-sys-color-outline-variant)]/70">
                  <span className="font-sans text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                    YouTube Feed Summariser
                  </span>
                  <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
                    v2.12.0
                  </span>
                </div>
                <p className="font-sans text-[11px] font-normal leading-snug text-[var(--md-sys-color-on-surface-variant)] mb-2">
                  Gemini-powered Tampermonkey &amp; Violentmonkey userscript + interactive simulator:
                </p>
                <ul className="font-sans text-[11px] font-normal leading-snug space-y-1.5 text-[var(--md-sys-color-on-surface)]">
                  <li>
                    <strong className="font-semibold">Summaries &amp; Personas:</strong> Executive, Technical, Study &amp; Timeline briefs, &gt;45m chapter chunking, citations &amp; AI diagrams.
                  </li>
                  <li>
                    <strong className="font-semibold">DeArrow-Aware Titles:</strong> Non-clickbait AI titles (&le; 150 chars), per-channel rules, heatmap frames &amp; AI labels.
                  </li>
                  <li>
                    <strong className="font-semibold">TTS &amp; Podcast Studio:</strong> Natural Neural TTS (0.85x&ndash;1.5x) &amp; 2&ndash;6 host interactive podcasts with voice/text Q&amp;A.
                  </li>
                  <li>
                    <strong className="font-semibold">Transcripts &amp; Offline Export:</strong> Translation, search-grounded fact-check, Readability &amp; Markdown/Obsidian/JSON/PDF.
                  </li>
                </ul>
              </div>
            </span>
            <span>YouTube Feed Summariser</span>
          </span>
          <button
            type="button"
            data-ytais-launcher="true"
            onClick={() => {
              bumpQuickMenuZIndex();
              setQuickMenuOpen((prev) => !prev);
            }}
            aria-expanded={quickMenuOpen}
            aria-label="Open Summariser Quick Menu (Previous Summaries & Settings)"
            title="Summariser Menu (Previous Summaries & Settings)"
            className={`p-1.5 rounded-full border transition-colors cursor-pointer yt-topbar-launcher-btn whitespace-nowrap shrink-0 ${
              quickMenuOpen
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/50'
                : 'bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        <nav className="flex flex-wrap items-center gap-1 sm:gap-2 max-w-full" aria-label="Primary sections">
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className={`px-3.5 py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'simulator'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>Simulator</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className={`px-3.5 py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'code'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>Userscript</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tests')}
            className={`px-3.5 py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'tests'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Tests</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('docs')}
            className={`px-3.5 py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'docs'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Architecture</span>
          </button>
          <button
            type="button"
            onClick={() => {
              bumpHistoryZIndex();
              setHistoryOpen(true);
            }}
            className="px-3.5 py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] whitespace-nowrap shrink-0 cursor-pointer"
            title="Browse previous summaries (History)"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>History ({closedSummaries.length})</span>
          </button>
        </nav>

        <button
          type="button"
          onClick={copyUserscriptCode}
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] transition-opacity shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copied!' : 'Copy Userscript'}</span>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 relative overflow-y-auto overflow-x-clip">
        {activeTab === 'simulator' && (
          <div ref={simulatorContainerRef} className="p-3 sm:p-8 max-w-7xl mx-auto space-y-6">
            <FeedSimulatorGrid
              videos={effectiveVideos}
              appThemeMode={appThemeMode}
              effectiveTheme={effectiveTheme}
              onSetAppThemeMode={handleSetAppThemeMode}
              altTitlesEnabled={altTitlesEnabled}
              onSetAltTitlesEnabled={handleSetAltTitlesEnabled}
              altTitleMode={altTitleMode}
              onSetAltTitleMode={handleSetAltTitleMode}
              currentSimPage={currentSimPage}
              onSetCurrentSimPage={setCurrentSimPage}
              dearrowSimulated={dearrowSimulated}
              onSetDearrowSimulated={setDearrowSimulated}
              simulatedYouTubeTheme={simulatedYouTubeTheme}
              onSetSimulatedYouTubeTheme={setSimulatedYouTubeTheme}
              historyTabVisibility={historyTabVisibility}
              onSetHistoryTabVisibility={setHistoryTabVisibility}
              summaryPersona={summaryPersona}
              onSetSummaryPersona={handleSetDefaultSummaryPersona}
              channelTitleRules={channelTitleRules}
              onSetChannelTitleRule={handleSetChannelTitleRule}
              ruleMenuOpenId={ruleMenuOpenId}
              setRuleMenuOpenId={setRuleMenuOpenId}
              dearrowToggledOriginal={dearrowToggledOriginal}
              onClickDearrowButton={handleClickDearrowButton}
              cardTitleModes={cardTitleModes}
              cardFrameSelections={cardFrameSelections}
              onToggleCardTitle={toggleCardTitle}
              onRegenerateCardTitle={handleRegenerateCardTitle}
              activeMenuId={activeMenuId}
              setActiveMenuId={setActiveMenuId}
              onOpenVideoWindow={openVideoWindow}
            />

            {Object.entries(openWindows).map(([videoId, winState], winIdx) => {
              if (winState.minimized) return null;
              const video = effectiveVideos.find((v) => v.id === videoId);
              if (!video) return null;

              const vw = viewportSize.width;
              const vh = viewportSize.height;
              const rawBounds = windowBounds[videoId] || computeDefaultWindowBounds({ width: vw, height: vh }, winIdx);
              const bounds = clampWindowBounds(rawBounds, { width: vw, height: vh });
              const liveSize = windowSizeMap[videoId];
              const effectiveWidth = liveSize?.width ? Math.min(liveSize.width, bounds.width) : bounds.width;
              const effectiveHeight = liveSize?.height ? Math.min(liveSize.height, bounds.height) : bounds.height;
              const adaptive = getAdaptiveWindowFlags(effectiveWidth, effectiveHeight);
              const showOptionsRow = !adaptive.collapseOptionsRow || Boolean(compactOptionsExpanded[videoId]);
              const zIndex = windowZIndices[videoId] || computeTieredOverlayZIndex('floating_window', 0, 'simulator');
              const isFocused = focusedVideoId === videoId;
              const persona = windowPersonas[videoId] || summaryPersona;

              const startDrag = (e: React.MouseEvent) => {
                if (e.button !== 0) return;
                const target = e.target as HTMLElement;
                if (target.closest('button, a, input, select')) return;
                e.preventDefault();
                focusWindow(videoId);
                dragResizeRef.current = {
                  targetKind: 'video',
                  type: 'drag',
                  videoId,
                  startX: e.clientX,
                  startY: e.clientY,
                  startBounds: bounds
                };
              };

              const startResize = (dir: ResizeDirection) => (e: React.MouseEvent) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                focusWindow(videoId);
                dragResizeRef.current = {
                  targetKind: 'video',
                  type: 'resize',
                  videoId,
                  dir,
                  startX: e.clientX,
                  startY: e.clientY,
                  startBounds: bounds
                };
              };

              const handleResizeKeyDown = (dir: ResizeDirection) => (e: React.KeyboardEvent) => {
                const adj = applyKeyboardWindowAdjustment(bounds, 'resize', dir, e.key, e.shiftKey, {
                  width: vw,
                  height: vh
                });
                if (!adj.handled) return;
                e.preventDefault();
                e.stopPropagation();
                focusWindow(videoId);
                setWindowBounds((prev) => ({ ...prev, [videoId]: adj.bounds }));
                setWindowSizeMap((prev) => ({
                  ...prev,
                  [videoId]: { width: adj.bounds.width, height: adj.bounds.height }
                }));
              };

              const handleGripKeyDown = (e: React.KeyboardEvent) => {
                const adj = applyKeyboardWindowAdjustment(bounds, 'move', null, e.key, e.shiftKey, {
                  width: vw,
                  height: vh
                });
                if (!adj.handled) return;
                e.preventDefault();
                e.stopPropagation();
                focusWindow(videoId);
                setWindowBounds((prev) => ({ ...prev, [videoId]: adj.bounds }));
              };

              return (
                <FloatingSummaryWindow
                  key={videoId}
                  video={video}
                  winState={winState}
                  bounds={bounds}
                  zIndex={zIndex}
                  isFocused={isFocused}
                  isFocusAnimating={focusAnimatingVideoId === videoId}
                  adaptive={adaptive}
                  showOptionsRow={showOptionsRow}
                  compactOptionsExpanded={Boolean(compactOptionsExpanded[videoId])}
                  setContainerRef={(el) => {
                    windowContainerRefs.current[videoId] = el;
                  }}
                  onFocus={() => focusWindow(videoId)}
                  onStartDrag={startDrag}
                  onStartResize={startResize}
                  onResizeKeyDown={handleResizeKeyDown}
                  onGripKeyDown={handleGripKeyDown}
                  toast={ttsToasts[videoId]}
                  effectiveTheme={effectiveTheme}
                  readabilityMode={Boolean(readabilityMode[videoId])}
                  readabilityTheme={readabilityTheme[videoId] || 'system'}
                  readabilityFont={readabilityFont[videoId] || 'serif'}
                  readabilitySize={readabilitySize[videoId] || 17}
                  syncYouTubeTheme={syncYouTubeTheme[videoId] !== false}
                  simulatedYouTubeTheme={simulatedYouTubeTheme}
                  onToggleReadabilityMode={() =>
                    setReadabilityMode((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                  }
                  onExitReadability={() => setReadabilityMode((prev) => ({ ...prev, [videoId]: false }))}
                  onToggleSyncYouTubeTheme={() => {
                    const isCurrentlySync = syncYouTubeTheme[videoId] !== false;
                    const nextSync = !isCurrentlySync;
                    setSyncYouTubeTheme((prev) => ({ ...prev, [videoId]: nextSync }));
                    if (nextSync) {
                      setReadabilityTheme((prev) => ({ ...prev, [videoId]: simulatedYouTubeTheme }));
                    }
                  }}
                  onSelectReadabilityTheme={(t) => {
                    setSyncYouTubeTheme((prev) => ({ ...prev, [videoId]: false }));
                    setReadabilityTheme((prev) => ({ ...prev, [videoId]: t }));
                  }}
                  onToggleReadabilityFont={() =>
                    setReadabilityFont((prev) => ({
                      ...prev,
                      [videoId]: (prev[videoId] || 'serif') === 'serif' ? 'sans' : 'serif'
                    }))
                  }
                  onChangeReadabilitySize={(delta) =>
                    setReadabilitySize((prev) => ({
                      ...prev,
                      [videoId]: Math.max(13, Math.min(26, (prev[videoId] || 17) + delta))
                    }))
                  }
                  exportMenuOpen={Boolean(exportMenuOpen[videoId])}
                  onToggleExportMenu={() =>
                    setExportMenuOpen((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                  }
                  headerOverflowOpen={Boolean(headerOverflowOpen[videoId])}
                  onToggleHeaderOverflow={(e) => {
                    e.stopPropagation();
                    setHeaderOverflowOpen((prev) => ({ ...prev, [videoId]: !prev[videoId] }));
                  }}
                  onCloseHeaderOverflow={() => setHeaderOverflowOpen((prev) => ({ ...prev, [videoId]: false }))}
                  copiedVideoUrl={copiedVideoId === videoId}
                  onCopyVideoUrl={() => copyVideoUrl(videoId)}
                  onOpenHistory={() => {
                    bumpHistoryZIndex();
                    setHistoryOpen(true);
                  }}
                  onOpenSettings={() => {
                    bumpSettingsZIndex();
                    setSettingsOpen(true);
                  }}
                  genFormatting={genFormatting}
                  onMinimize={() => minimizeWindow(videoId)}
                  onClose={() => closeWindow(videoId)}
                  onExportTxt={() => {
                    setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                    handleExportTxt(video, winState.mode);
                  }}
                  onExportPdf={() => {
                    setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                    handleExportPdf(video, winState.mode);
                  }}
                  onExportJson={() => {
                    setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                    handleExportJson(video, winState.mode);
                  }}
                  onExportMarkdown={() => {
                    setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                    handleExportMarkdown(video, winState.mode);
                  }}
                  onCopyMarkdown={() => {
                    setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                    void handleCopyMarkdown(video, winState.mode);
                  }}
                  onChangeWinMode={(m) => {
                    if (m !== winState.mode) {
                      stopTts(videoId);
                      stopVoiceRecognition(videoId);
                      stopPodcastVoiceRecognition(videoId);
                      cancelWindowFactCheck(videoId);
                      cancelWindowTranslations(videoId, false);
                    }
                    if (m !== 'podcast') {
                      stopPodcastPlayback(videoId, false);
                      cancelWindowPodcastInteraction(videoId);
                    }
                    setOpenWindows((prev) => ({ ...prev, [videoId]: { ...prev[videoId], mode: m } }));
                  }}
                  onChangeWinSource={(s) => {
                    if (s !== winState.source) {
                      stopTts(videoId);
                      stopPodcastPlayback(videoId, false);
                      stopVoiceRecognition(videoId);
                      stopPodcastVoiceRecognition(videoId);
                      cancelWindowFactCheck(videoId);
                      cancelWindowTranslations(videoId, false);
                      cancelWindowPodcastInteraction(videoId);
                    }
                    setOpenWindows((prev) => ({ ...prev, [videoId]: { ...prev[videoId], source: s } }));
                  }}
                  selectedModel={windowModels[videoId] || 'gemini-3.8-flash'}
                  onSelectModel={(val) => {
                    setWindowModels((prev) => ({ ...prev, [videoId]: val }));
                    setWindowFallbackNote((prev) => ({ ...prev, [videoId]: null }));
                  }}
                  simAskFailure={Boolean(simAskFailure[videoId])}
                  onToggleSimAskFailure={(checked) =>
                    setSimAskFailure((prev) => ({ ...prev, [videoId]: checked }))
                  }
                  fallbackNote={windowFallbackNote[videoId] || null}
                  onRegenerate={() => {
                    stopTts(videoId);
                    stopPodcastPlayback(videoId);
                    cancelAllWindowAsyncWorkflows(videoId, true);
                    const selectedModel = windowModels[videoId] || 'gemini-3.8-flash';
                    if (selectedModel === 'Ask' && simAskFailure[videoId]) {
                      const decision = resolveAskFallbackPlan({
                        currentModel: 'YouTube Ask (Gemini in the page)',
                        fallbackLadder: [...FREE_TEXT_MODELS],
                        availableModels: [...FREE_TEXT_MODELS],
                        hasApiKey: true,
                        errorMessage: "YouTube's Ask button didn't appear on this video"
                      });
                      if (decision.shouldFallback && decision.nextModel) {
                        setWindowModels((prev) => ({ ...prev, [videoId]: decision.nextModel! }));
                        setWindowFallbackNote((prev) => ({ ...prev, [videoId]: decision.note || null }));
                        showTtsToast(`Ask failed — switched to ${decision.nextModel}`, videoId);
                        announceLive(`YouTube Ask failed, switched to ${decision.nextModel}`);
                        return;
                      }
                    }
                    setWindowFallbackNote((prev) => ({ ...prev, [videoId]: null }));
                    setRegeneratedTitleSeqMap((prev) => ({ ...prev, [videoId]: (prev[videoId] || 0) + 1 }));
                    showTtsToast(`Regenerated with ${selectedModel} (${persona})`, videoId);
                  }}
                  onToggleCompactOptions={() =>
                    setCompactOptionsExpanded((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                  }
                  transcriptMode={transcriptModes[videoId] || 'fast'}
                  onSetTranscriptMode={(m) => setTranscriptModes((prev) => ({ ...prev, [videoId]: m }))}
                  persona={persona}
                  onSelectPersona={(p) => handleSelectWindowPersona(videoId, p)}
                  altTitlesEnabled={altTitlesEnabled}
                  onSetAltTitlesEnabled={handleSetAltTitlesEnabled}
                  headerTitleMode={headerTitleModes[videoId] || 'ai'}
                  onToggleHeaderTitleMode={() =>
                    setHeaderTitleModes((prev) => {
                      const nextMode: SummaryWindowTitleMode = (prev[videoId] || 'ai') === 'ai' ? 'original' : 'ai';
                      announceLive(`Window title switched to ${nextMode === 'ai' ? 'AI summary title' : 'original video title'}`);
                      return { ...prev, [videoId]: nextMode };
                    })
                  }
                  onRegenerateTitle={() => handleRegenerateCardTitle(videoId, video)}
                  showFactCheck={summaryDefaults.fc}
                  autoFactCheck={summaryDefaults.autoFactCheck !== false}
                  showSources={summaryDefaults.src}
                  showVisuals={summaryDefaults.img}
                  factModel={summaryDefaults.factModel || 'gemini-3.8-flash'}
                  factCheckResult={factCheckResults[videoId]}
                  simFactCheckUnavailable={Boolean(simFactCheckUnavailable[videoId])}
                  onToggleSimFactCheckUnavailable={(val) =>
                    setSimFactCheckUnavailable((prev) => ({ ...prev, [videoId]: val }))
                  }
                  isRunningFactCheck={Boolean(factCheckingMap[videoId])}
                  onRerunFactCheck={() => handleRerunFactCheck(videoId)}
                  onToggleSummaryOpt={(patch) => setSummaryDefaults((prev) => ({ ...prev, ...patch }))}
                  tts={ttsState[videoId] || { status: 'idle', rate: 1.0 }}
                  currentVol={ttsVolume[videoId] ?? 1.0}
                  currentPitch={ttsPitch[videoId] ?? 1.0}
                  skipSilence={skipSilence[videoId] !== false}
                  selectedVoice={selectedVoice[videoId] || defaultTtsVoice || 'ai:Kore'}
                  browserVoices={browserVoices}
                  customVoiceProfiles={customVoiceProfiles}
                  ttsModel={selectedTtsModel}
                  activeTtsLine={activeTtsLine[videoId] ?? null}
                  activeTtsTs={activeTtsTs[videoId] ?? null}
                  onSelectVoice={(v) => {
                    selectedVoiceRef.current = { ...selectedVoiceRef.current, [videoId]: v };
                    setSelectedVoice((prev) => ({ ...prev, [videoId]: v }));
                    const curStatus = ttsStateRef.current[videoId]?.status || 'idle';
                    const hasPendingDelay = Boolean(ttsDelayTimerRef.current[videoId]);
                    if (curStatus === 'playing' || hasPendingDelay) {
                      scheduleTtsRestart(videoId, resolveSimulatorTtsText(videoId), {
                        voiceOverride: v,
                        startSentenceIndex: ttsSentenceIndexRef.current[videoId] ?? 0,
                        delayMs: 40
                      });
                    } else if (curStatus === 'paused') {
                      cancelSimulatorSpeechKeepPaused(
                        videoId,
                        ttsSentenceIndexRef.current[videoId] ?? 0,
                        ttsPendingRestartRef.current[videoId]?.elapsedBeforePauseMs ??
                          ttsProgressStateRef.current[videoId]?.elapsedBeforePauseMs
                      );
                    }
                  }}
                  onToggleTts={(txt) => toggleTts(videoId, txt)}
                  onRewindTts={(txt) => rewindTts(videoId, txt)}
                  onSkipTts={(txt) => skipTts(videoId, txt)}
                  onStopTts={() => stopTts(videoId)}
                  onSetTtsRate={(r) => setTtsRate(videoId, r)}
                  onCycleTtsRate={(txt) => cycleTtsRate(videoId, txt)}
                  onSetTtsVolume={(val) => applyTtsVolume(videoId, val)}
                  onSetTtsPitch={(val) => applyTtsPitch(videoId, val)}
                  onToggleSkipSilence={(txt) => {
                    const next = !(skipSilenceRef.current[videoId] !== false);
                    skipSilenceRef.current = { ...skipSilenceRef.current, [videoId]: next };
                    setSkipSilence((prev) => ({ ...prev, [videoId]: next }));
                    showTtsToast(next ? 'Skip Silence: ON' : 'Skip Silence: OFF', videoId);
                    const curStatus = ttsStateRef.current[videoId]?.status || 'idle';
                    const hasPendingDelay = Boolean(ttsDelayTimerRef.current[videoId]);
                    const resolved = resolveSimulatorTtsText(videoId, txt);
                    const nextPlan = buildTtsSentencePlan(videoId, resolved, next);
                    const maxIdx = Math.max(0, nextPlan.sentences.length - 1);
                    const preservedIdx = Math.max(
                      0,
                      Math.min(maxIdx, ttsSentenceIndexRef.current[videoId] ?? 0)
                    );
                    ttsSentenceIndexRef.current[videoId] = preservedIdx;
                    if (curStatus === 'playing' || hasPendingDelay) {
                      scheduleTtsRestart(videoId, resolved, {
                        skipSilenceOverride: next,
                        startSentenceIndex: preservedIdx,
                        suppressVoiceToast: true,
                        delayMs: 40
                      });
                    } else if (curStatus === 'paused') {
                      cancelSimulatorSpeechKeepPaused(
                        videoId,
                        preservedIdx,
                        ttsPendingRestartRef.current[videoId]?.elapsedBeforePauseMs ??
                          ttsProgressStateRef.current[videoId]?.elapsedBeforePauseMs
                      );
                    }
                  }}
                  activeSeek={activeSeek[videoId] || null}
                  followAlong={followAlong}
                  onToggleFollowAlong={handleToggleFollowAlong}
                  onSeekTimestamp={(tsStr, sec) => handleSeekTimestamp(videoId, tsStr, sec)}
                  transcriptSearchQuery={transcriptSearch[videoId] || ''}
                  onChangeTranscriptSearch={(q) => setTranscriptSearch((prev) => ({ ...prev, [videoId]: q }))}
                  transcriptFilterOnly={Boolean(transcriptFilterOnly[videoId])}
                  onChangeTranscriptFilterOnly={(checked) =>
                    setTranscriptFilterOnly((prev) => ({ ...prev, [videoId]: checked }))
                  }
                  activeMatchIndex={activeMatchIndex[videoId] ?? 0}
                  onSetActiveMatchIndex={(idx) => setActiveMatchIndex((prev) => ({ ...prev, [videoId]: idx }))}
                  closedSummariesCount={closedSummaries.length}
                  responseRatings={responseRatings}
                  openRatingNoteKey={openRatingNoteKey}
                  setOpenRatingNoteKey={setOpenRatingNoteKey}
                  onRateResponse={handleRateResponse}
                  onShowToast={showTtsToast}
                  turns={conversationTurns[videoId] || []}
                  isAnsweringFollowUp={Boolean(isAnsweringFollowUp[videoId])}
                  regeneratingTurnIdx={regeneratingTurnIdx[videoId] ?? null}
                  onEditAndRegenerateTurn={(tIdx, editedQ) => handleEditAndRegenerateTurn(videoId, tIdx, editedQ)}
                  onRegenerateTurn={(tIdx) => handleRegenerateTurn(videoId, tIdx)}
                  onStepTurnVersion={(tIdx, delta) => handleStepTurnVersion(videoId, tIdx, delta)}
                  onDeleteTurn={(tIdx) => handleDeleteFollowUpTurn(videoId, tIdx)}
                  onClearChatHistory={() => handleClearFollowUpHistory(videoId)}
                  followUpMode={followUpMode[videoId] || 'standard'}
                  onChangeFollowUpMode={(nextMode) => {
                    setFollowUpMode((prev) => ({ ...prev, [videoId]: nextMode }));
                    setComposerModel((prev) => ({
                      ...prev,
                      [videoId]: nextMode === 'live' ? liveFollowUpModel : 'gemini-3.8-flash'
                    }));
                  }}
                  liveSessionActive={Boolean(liveSessionActive[videoId])}
                  onToggleLiveSession={() => {
                    setLiveSessionActive((prev) => {
                      const next = !prev[videoId];
                      showTtsToast(
                        next
                          ? `Live Conversation session started (${liveFollowUpModel})`
                          : 'Live Conversation session ended',
                        videoId
                      );
                      return { ...prev, [videoId]: next };
                    });
                  }}
                  simFollowUpErrorKind={simFollowUpErrorKind[videoId] || 'none'}
                  onChangeSimFollowUpErrorKind={(k) => {
                    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: k }));
                  }}
                  followUpErrorState={followUpErrorState[videoId] || null}
                  onRetryFollowUpError={() => {
                    const err = followUpErrorState[videoId];
                    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
                    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
                    if (err?.pendingQuestion) {
                      handleSendFollowUp(videoId, err.pendingQuestion, composerModel[videoId] || err.model);
                    }
                  }}
                  onTryNextFollowUpModel={() => {
                    const err = followUpErrorState[videoId];
                    const curM = composerModel[videoId] || err?.model || 'gemini-3.8-flash';
                    const nextM = FREE_TEXT_MODELS.find((m) => m !== curM && !modelCooldowns[m]) || 'gemini-3.5-flash-lite';
                    setComposerModel((prev) => ({ ...prev, [videoId]: nextM }));
                    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
                    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
                    if (err?.pendingQuestion) {
                      handleSendFollowUp(videoId, err.pendingQuestion, nextM);
                    }
                  }}
                  onResetModelCooldowns={() => {
                    setModelCooldowns({});
                    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
                    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
                    showTtsToast('Model cooldowns reset', videoId);
                  }}
                  translateTargetLang={windowTranslateTargetLang[videoId] || translateTargetLang}
                  onChangeTranslateTargetLang={(lang) =>
                    setWindowTranslateTargetLang((prev) => ({ ...prev, [videoId]: lang }))
                  }
                  translationEntry={translationsMap[`${videoId}::${winState.mode}`] || null}
                  isTranslating={Boolean(translatingMap[`${videoId}::${winState.mode}`])}
                  translatingTargetLang={translatingLangMap[`${videoId}::${winState.mode}`] || ''}
                  onTranslateActive={() => handleTranslateActive(video, winState.mode)}
                  onToggleTranslationView={() => {
                    const key = `${videoId}::${winState.mode}`;
                    setTranslationsMap((prev) => {
                      const existing = prev[key];
                      if (!existing) return prev;
                      return {
                        ...prev,
                        [key]: { ...existing, showTranslated: !existing.showTranslated }
                      };
                    });
                  }}
                  translatedTranscriptEnabled={translatedTranscriptEnabled}
                  onToggleTranslatedTranscript={() => {
                    const nextVal = !translatedTranscriptEnabled;
                    setTranslatedTranscriptEnabled(nextVal);
                    if (nextVal && winState.mode === 'transcript') {
                      handleTranslateActive(video, 'transcript');
                    }
                  }}
                  decisionCoordinatorEnabled={decisionCoordinatorEnabled}
                  decisionCoordinatorSessionUnavailable={decisionCoordinatorSessionUnavailable}
                  onToggleSimDecisionUnavailable={(val) => {
                    setDecisionCoordinatorSessionUnavailable(val);
                    announceLive(
                      val
                        ? 'gemini-decision-1 unavailable: reverted to deterministic ladder for this session'
                        : 'gemini-decision-1 coordinator restored'
                    );
                  }}
                  composerText={composerText[videoId] || ''}
                  onChangeComposerText={(text) => {
                    setComposerText((prev) => ({ ...prev, [videoId]: text }));
                    saveSimDraft(
                      getBrowserLocalStorage(),
                      videoId,
                      text,
                      Object.keys(openWindowsRef.current)
                    );
                  }}
                  composerModel={composerModel[videoId] || 'gemini-3.8-flash'}
                  onSelectComposerModel={(mId) => {
                    setComposerModel((prev) => ({ ...prev, [videoId]: mId }));
                    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
                  }}
                  simFollowUpUnavailable={Boolean(simFollowUpUnavailable[videoId])}
                  onToggleSimFollowUpUnavailable={(checked) =>
                    setSimFollowUpUnavailable((prev) => ({ ...prev, [videoId]: checked }))
                  }
                  followUpFallbackNote={followUpFallbackNote[videoId] || null}
                  composerGSearch={composerGSearch[videoId] !== false}
                  onToggleComposerGSearch={() =>
                    setComposerGSearch((prev) => ({ ...prev, [videoId]: prev[videoId] === false }))
                  }
                  composerGMaps={composerGMaps[videoId] === true}
                  onToggleComposerGMaps={() =>
                    setComposerGMaps((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                  }
                  isRecordingVoice={Boolean(isRecordingVoice[videoId])}
                  voiceInputEngine={voiceInputEngine}
                  onToggleVoiceInput={() => handleToggleVoiceInput(videoId)}
                  onSendFollowUp={() => handleSendFollowUp(videoId)}
                  podcastHostCount={normalizePodcastHostCount(podcastHostCount[videoId] ?? 2)}
                  podcastHosts={getPodcastHostsForVideo(videoId)}
                  podcastEpisode={podcastEpisodes[videoId] || null}
                  podcastGenerating={Boolean(podcastGenerating[videoId])}
                  podcastInteracting={Boolean(podcastInteracting[videoId])}
                  podcastListeningVoice={Boolean(podcastListeningVoice[videoId])}
                  podcastPlaybackStatus={podcastPlaybackStatus[videoId] || 'idle'}
                  podcastActiveTurnIdx={podcastActiveTurnIdx[videoId] ?? 0}
                  podcastRate={podcastRate[videoId] ?? 1.0}
                  podcastQaDraft={podcastQaDraft[videoId] || ''}
                  onChangePodcastHostCount={(nextCount) => {
                    const clamped = normalizePodcastHostCount(nextCount);
                    setPodcastHostCount((prev) => ({ ...prev, [videoId]: clamped }));
                    setPodcastHostsMap((prev) => ({
                      ...prev,
                      [videoId]: buildDefaultPodcastHosts(clamped, prev[videoId])
                    }));
                  }}
                  onUpdatePodcastHost={(hostIdx, field, val) => {
                    setPodcastHostsMap((prev) => {
                      const current = buildDefaultPodcastHosts(
                        podcastHostCount[videoId] ?? 2,
                        prev[videoId]
                      );
                      const updated = current.map((h, i) =>
                        i === hostIdx
                          ? {
                              ...h,
                              [field]: val
                            }
                          : h
                      );
                      return { ...prev, [videoId]: buildDefaultPodcastHosts(updated.length, updated) };
                    });
                  }}
                  onGeneratePodcast={() => handleGeneratePodcast(video)}
                  onTogglePodcastPlayback={() => {
                    const ep = podcastEpisodes[videoId];
                    if (!ep) return;
                    const st = podcastPlaybackStatus[videoId] || 'idle';
                    if (st === 'playing') {
                      pausePodcastPlayback(videoId);
                    } else {
                      playPodcastTurns(videoId, ep, podcastActiveTurnIdx[videoId] ?? 0);
                    }
                  }}
                  onStepPodcastTurn={(delta) => {
                    const ep = podcastEpisodes[videoId];
                    if (!ep || !ep.turns.length) return;
                    const cur = podcastActiveTurnIdx[videoId] ?? 0;
                    const nextIdx = Math.max(0, Math.min(ep.turns.length - 1, cur + delta));
                    if ((podcastPlaybackStatus[videoId] || 'idle') === 'playing') {
                      playPodcastTurns(videoId, ep, nextIdx);
                    } else {
                      setPodcastActiveTurnIdx((prev) => ({ ...prev, [videoId]: nextIdx }));
                    }
                  }}
                  onStopPodcastPlayback={() => stopPodcastPlayback(videoId, true)}
                  onChangePodcastRate={(nextRate) => {
                    podcastRateRef.current[videoId] = nextRate;
                    setPodcastRate((prev) => ({ ...prev, [videoId]: nextRate }));
                    if ((podcastPlaybackStatus[videoId] || 'idle') === 'playing' && podcastEpisodes[videoId]) {
                      playPodcastTurns(
                        videoId,
                        podcastEpisodes[videoId]!,
                        podcastActiveTurnIdx[videoId] ?? 0
                      );
                    }
                  }}
                  onPlayPodcastFromTurn={(idx) => {
                    const ep = podcastEpisodes[videoId];
                    if (ep) playPodcastTurns(videoId, ep, idx);
                  }}
                  onChangePodcastQaDraft={(val) =>
                    setPodcastQaDraft((prev) => ({ ...prev, [videoId]: val }))
                  }
                  onSubmitPodcastInteraction={(q, isVoice) =>
                    handleSubmitPodcastInteraction(video, q, Boolean(isVoice))
                  }
                  onTogglePodcastVoiceQuestion={() => handleTogglePodcastVoiceQuestion(video)}
                />
              );
            })}

            <HistoryDock
              historyOpen={historyOpen}
              setHistoryOpen={setHistoryOpen}
              historyBounds={clampWindowBounds(historyBounds, viewportSize)}
              historyZIndex={historyZIndex}
              onFocusHistory={bumpHistoryZIndex}
              onStartHistoryDrag={(e) => {
                if (e.button !== 0) return;
                if ((e.target as HTMLElement).closest('button, a, input, select')) return;
                e.preventDefault();
                bumpHistoryZIndex();
                dragResizeRef.current = {
                  targetKind: 'history',
                  type: 'drag',
                  startX: e.clientX,
                  startY: e.clientY,
                  startBounds: clampWindowBounds(historyBounds, viewportSize)
                };
              }}
              onStartHistoryResize={(dir) => (e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                bumpHistoryZIndex();
                dragResizeRef.current = {
                  targetKind: 'history',
                  type: 'resize',
                  dir,
                  startX: e.clientX,
                  startY: e.clientY,
                  startBounds: clampWindowBounds(historyBounds, viewportSize)
                };
              }}
              onHistoryResizeKeyDown={(dir) => (e) => {
                const adj = applyKeyboardWindowAdjustment(
                  clampWindowBounds(historyBounds, viewportSize),
                  'resize',
                  dir,
                  e.key,
                  e.shiftKey,
                  viewportSize
                );
                if (!adj.handled) return;
                e.preventDefault();
                e.stopPropagation();
                setHistoryBounds(adj.bounds);
              }}
              onHistoryGripKeyDown={(e) => {
                const adj = applyKeyboardWindowAdjustment(
                  clampWindowBounds(historyBounds, viewportSize),
                  'move',
                  null,
                  e.key,
                  e.shiftKey,
                  viewportSize
                );
                if (!adj.handled) return;
                e.preventDefault();
                e.stopPropagation();
                setHistoryBounds(adj.bounds);
              }}
              onOpenSettings={() => {
                bumpSettingsZIndex();
                setSettingsOpen(true);
              }}
              historySearch={historySearch}
              setHistorySearch={setHistorySearch}
              closedSummaries={closedSummaries}
              onReopenSummary={reopenSummary}
              onDeleteFromHistory={deleteFromHistory}
              onClearAllHistory={clearAllHistory}
              historyTabVisibility={historyTabVisibility}
              showHistoryBottomTab={showHistoryBottomTab}
              historyPageScope={historyPageScope}
              currentSimPage={currentSimPage}
              isFullscreen={isFullscreen}
              openWindows={openWindows}
              focusedVideoId={focusedVideoId}
              videos={effectiveVideos}
              ttsState={ttsState}
              podcastPlaybackStatus={podcastPlaybackStatus}
              onToggleTtsPlayback={(vid) => {
                toggleTts(vid, resolveSimulatorTtsText(vid));
              }}
              onStopTtsPlayback={(vid) => stopTts(vid)}
              onTogglePodcastPlayback={(vid) => {
                const ep = podcastEpisodes[vid];
                if (!ep) return;
                const st = podcastPlaybackStatus[vid] || 'idle';
                if (st === 'playing') pausePodcastPlayback(vid);
                else playPodcastTurns(vid, ep, podcastActiveTurnIdx[vid] ?? 0);
              }}
              onStopPodcastPlayback={(vid) => stopPodcastPlayback(vid, true)}
              onMaximizeWindow={maximizeWindow}
              onCloseWindow={closeWindow}
            />
          </div>
        )}

        {activeTab !== 'simulator' && (
          <SettingsDocsTabs
            activeTab={activeTab}
            copied={copied}
            onCopyUserscript={copyUserscriptCode}
            testRunning={testRunning}
            testOutput={testOutput}
            onRunTestsFrontend={runAllTestsFrontend}
            appThemeMode={appThemeMode}
            onSetAppThemeMode={handleSetAppThemeMode}
          />
        )}
      </main>

      <QuickMenuWindow
        open={quickMenuOpen}
        bounds={clampWindowBounds(quickMenuBounds, viewportSize, 240, 200)}
        zIndex={quickMenuZIndex}
        closedSummariesCount={closedSummaries.length}
        onClose={() => setQuickMenuOpen(false)}
        onFocus={bumpQuickMenuZIndex}
        onStartDrag={(e) => {
          if (e.button !== 0) return;
          if ((e.target as HTMLElement).closest('button, a, input, select')) return;
          e.preventDefault();
          bumpQuickMenuZIndex();
          dragResizeRef.current = {
            targetKind: 'quickMenu',
            type: 'drag',
            startX: e.clientX,
            startY: e.clientY,
            startBounds: clampWindowBounds(quickMenuBounds, viewportSize, 240, 200)
          };
        }}
        onStartResize={(dir) => (e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          bumpQuickMenuZIndex();
          dragResizeRef.current = {
            targetKind: 'quickMenu',
            type: 'resize',
            dir,
            startX: e.clientX,
            startY: e.clientY,
            startBounds: clampWindowBounds(quickMenuBounds, viewportSize, 240, 200)
          };
        }}
        onResizeKeyDown={(dir) => (e) => {
          const adj = applyKeyboardWindowAdjustment(
            clampWindowBounds(quickMenuBounds, viewportSize, 240, 200),
            'resize',
            dir,
            e.key,
            e.shiftKey,
            viewportSize,
            240,
            200
          );
          if (!adj.handled) return;
          e.preventDefault();
          e.stopPropagation();
          setQuickMenuBounds(adj.bounds);
        }}
        onGripKeyDown={(e) => {
          const adj = applyKeyboardWindowAdjustment(
            clampWindowBounds(quickMenuBounds, viewportSize, 240, 200),
            'move',
            null,
            e.key,
            e.shiftKey,
            viewportSize,
            240,
            200
          );
          if (!adj.handled) return;
          e.preventDefault();
          e.stopPropagation();
          setQuickMenuBounds(adj.bounds);
        }}
        onOpenHistory={() => {
          bumpHistoryZIndex();
          setHistoryOpen(true);
        }}
        onOpenSettings={() => {
          bumpSettingsZIndex();
          setSettingsOpen(true);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        bounds={clampWindowBounds(settingsBounds, viewportSize, 360, 340)}
        zIndex={settingsZIndex}
        onFocus={bumpSettingsZIndex}
        onStartDrag={(e) => {
          if (e.button !== 0) return;
          if ((e.target as HTMLElement).closest('button, a, input, select')) return;
          e.preventDefault();
          bumpSettingsZIndex();
          dragResizeRef.current = {
            targetKind: 'settings',
            type: 'drag',
            startX: e.clientX,
            startY: e.clientY,
            startBounds: clampWindowBounds(settingsBounds, viewportSize, 360, 340)
          };
        }}
        onStartResize={(dir) => (e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          bumpSettingsZIndex();
          dragResizeRef.current = {
            targetKind: 'settings',
            type: 'resize',
            dir,
            startX: e.clientX,
            startY: e.clientY,
            startBounds: clampWindowBounds(settingsBounds, viewportSize, 360, 340)
          };
        }}
        onResizeKeyDown={(dir) => (e) => {
          const adj = applyKeyboardWindowAdjustment(
            clampWindowBounds(settingsBounds, viewportSize, 360, 340),
            'resize',
            dir,
            e.key,
            e.shiftKey,
            viewportSize,
            360,
            340
          );
          if (!adj.handled) return;
          e.preventDefault();
          e.stopPropagation();
          setSettingsBounds(adj.bounds);
        }}
        onGripKeyDown={(e) => {
          const adj = applyKeyboardWindowAdjustment(
            clampWindowBounds(settingsBounds, viewportSize, 360, 340),
            'move',
            null,
            e.key,
            e.shiftKey,
            viewportSize,
            360,
            340
          );
          if (!adj.handled) return;
          e.preventDefault();
          e.stopPropagation();
          setSettingsBounds(adj.bounds);
        }}
        appThemeMode={appThemeMode}
        effectiveTheme={effectiveTheme}
        onSetAppThemeMode={handleSetAppThemeMode}
        uiAccentColor={uiAccentColor}
        onChangeUiAccentColor={(hex) => {
          const norm = normalizeAccentColorHex(hex);
          setUiAccentColor(norm);
          announceLive(norm ? `UI accent color updated to ${norm}` : 'Restored default UI accent color');
        }}
        continueAudioOnMinimize={continueAudioOnMinimize}
        onSetContinueAudioOnMinimize={(next) => {
          const val = normalizeContinueAudioOnMinimize(next);
          setContinueAudioOnMinimize(val);
          if (!val) {
            Object.entries(openWindowsRef.current).forEach(([wid, wState]) => {
              if (wState?.minimized) {
                stopTts(wid);
                stopPodcastPlayback(wid);
              }
            });
          }
          announceLive(val ? 'Audio continues playing when minimized' : 'Audio stops when window is minimized');
        }}
        uiFormatting={uiFormatting}
        onChangeUiFormatting={(patch) => setUiFormatting((prev) => normalizeUiFormattingPrefs({ ...prev, ...patch }))}
        genFormatting={genFormatting}
        onChangeGenFormatting={(patch) => setGenFormatting((prev) => normalizeGeneratedTextPrefs({ ...prev, ...patch }))}
        onResetFormattingDefaults={() => {
          setUiFormatting(DEFAULT_UI_FORMATTING_PREFS);
          setGenFormatting(DEFAULT_GENERATED_TEXT_PREFS);
          announceLive('Formatting preferences reset to defaults');
        }}
        defaultReadabilityTheme={defaultReadabilityTheme}
        onSetDefaultReadabilityTheme={setDefaultReadabilityTheme}
        defaultSyncYouTubeTheme={defaultSyncYouTubeTheme}
        onSetDefaultSyncYouTubeTheme={setDefaultSyncYouTubeTheme}
        defaultSummaryModel={defaultSummaryModel}
        onSetDefaultSummaryModel={setDefaultSummaryModel}
        defaultSummarySource={defaultSummarySource}
        onSetDefaultSummarySource={setDefaultSummarySource}
        summaryPersona={summaryPersona}
        onSetSummaryPersona={handleSetDefaultSummaryPersona}
        outputLanguage={outputLanguage}
        onSetOutputLanguage={(val) => setOutputLanguage(normalizeOutputLanguage(val))}
        autoStartSummary={autoStartSummary}
        onSetAutoStartSummary={setAutoStartSummary}
        summaryDefaults={summaryDefaults}
        onChangeSummaryDefaults={(patch) => setSummaryDefaults((prev) => ({ ...prev, ...patch }))}
        altTitleMode={altTitleMode}
        onSetAltTitleMode={handleSetAltTitleMode}
        channelTitleRules={channelTitleRules}
        onSetChannelTitleRule={handleSetChannelTitleRule}
        onClearCachedTitles={() => {
          setCardTitleModes({});
          announceLive('Cleared cached AI video title overrides');
        }}
        defaultPodcastHostCount={defaultPodcastHostCount}
        onSetDefaultPodcastHostCount={(cnt) => {
          const clamped = normalizePodcastHostCount(cnt);
          setDefaultPodcastHostCount(clamped);
          setDefaultPodcastHosts((prev) => buildDefaultPodcastHosts(clamped, prev));
        }}
        defaultPodcastHosts={defaultPodcastHosts}
        onUpdateDefaultPodcastHost={(idx, field, value) => {
          setDefaultPodcastHosts((prev) =>
            buildDefaultPodcastHosts(
              prev.length,
              prev.map((h, i) => (i === idx ? { ...h, [field]: value } : h))
            )
          );
        }}
        podcastSynthesisMode={podcastSynthesisMode}
        onSetPodcastSynthesisMode={(m) => setPodcastSynthesisMode(normalizePodcastSynthesisMode(m))}
        defaultPodcastRate={defaultPodcastRate}
        onSetDefaultPodcastRate={(r) => setDefaultPodcastRate(Math.max(0.75, Math.min(2.0, r)))}
        followAlong={followAlong}
        onToggleFollowAlong={handleToggleFollowAlong}
        defaultSkipSilence={defaultSkipSilence}
        onSetDefaultSkipSilence={setDefaultSkipSilence}
        voiceInputEngine={voiceInputEngine}
        onSetVoiceInputEngine={(eng) => {
          const nextEng = normalizeVoiceInputEngine(eng);
          setVoiceInputEngine(nextEng);
          if (nextEng === 'gemini') {
            Object.keys(voiceRecRef.current).forEach(stopVoiceRecognition);
            Object.keys(podcastVoiceRecRef.current).forEach(stopPodcastVoiceRecognition);
          }
        }}
        defaultTtsVoice={defaultTtsVoice}
        onSetDefaultTtsVoice={setDefaultTtsVoice}
        browserVoices={browserVoices}
        defaultTtsRate={defaultTtsRate}
        onSetDefaultTtsRate={(r) => setDefaultTtsRate(Math.max(0.5, Math.min(2.0, r)))}
        defaultTtsPitch={defaultTtsPitch}
        onSetDefaultTtsPitch={(p) => setDefaultTtsPitch(clampPitch(p))}
        defaultTtsVolume={defaultTtsVolume}
        onSetDefaultTtsVolume={(v) => setDefaultTtsVolume(Math.max(0, Math.min(1, v)))}
        showHistoryBottomTab={showHistoryBottomTab}
        onSetShowHistoryBottomTab={setShowHistoryBottomTab}
        historyPageScope={historyPageScope}
        onSetHistoryPageScope={(sc) => setHistoryPageScope(normalizeHistoryPageScope(sc))}
        historyTabVisibility={historyTabVisibility}
        onSetHistoryTabVisibility={setHistoryTabVisibility}
        currentSimPage={currentSimPage}
        onSetCurrentSimPage={setCurrentSimPage}
        closedSummariesCount={closedSummaries.length}
        onClearAllHistory={clearAllHistory}
        apiKeys={simApiKeys}
        onAddApiKey={(name, key) =>
          setSimApiKeys((prev) => [
            ...prev,
            { id: 'k_' + Math.random().toString(36).slice(2, 8), name, key }
          ])
        }
        onRenameApiKey={(id, name) =>
          setSimApiKeys((prev) => prev.map((k) => (k.id === id ? { ...k, name } : k)))
        }
        onDeleteApiKey={(id) => setSimApiKeys((prev) => prev.filter((k) => k.id !== id))}
        customModels={customModels}
        onAddCustomModel={(mid) =>
          setCustomModels((prev) => (prev.includes(mid) ? prev : [...prev, mid]))
        }
        onRemoveCustomModel={(mid) => setCustomModels((prev) => prev.filter((m) => m !== mid))}
        onRefreshModels={() => announceLive('Gemini model availability refreshed')}
        onResetAllSettings={handleResetAllSettings}
        decisionCoordinatorEnabled={decisionCoordinatorEnabled}
        onSetDecisionCoordinatorEnabled={setDecisionCoordinatorEnabled}
        decisionCoordinatorSessionUnavailable={decisionCoordinatorSessionUnavailable}
        onRestoreDecisionCoordinatorSession={() => {
          setDecisionCoordinatorSessionUnavailable(false);
          announceLive('Restored gemini-decision-1 coordinator for this session');
        }}
        transcribeModel={transcribeModel}
        onSetTranscribeModel={setTranscribeModel}
        translatedTranscriptEnabled={translatedTranscriptEnabled}
        onSetTranslatedTranscriptEnabled={setTranslatedTranscriptEnabled}
        translateModel={translateModel}
        onSetTranslateModel={setTranslateModel}
        translateTargetLang={translateTargetLang}
        onSetTranslateTargetLang={setTranslateTargetLang}
        selectedTtsModel={selectedTtsModel}
        onSetSelectedTtsModel={setSelectedTtsModel}
        liveFollowUpModel={liveFollowUpModel}
        onSetLiveFollowUpModel={setLiveFollowUpModel}
        customVoiceProfiles={customVoiceProfiles}
        onAddCustomVoiceProfile={(prof) => {
          const merged = normalizeCustomVoiceProfiles([...customVoiceProfiles, prof]);
          setCustomVoiceProfiles(merged);
          const created = merged[merged.length - 1];
          if (created) setDefaultTtsVoice(created.id);
          announceLive(`Saved Voice Design profile "${prof.name}"`);
        }}
        onDeleteCustomVoiceProfile={(id) => {
          setCustomVoiceProfiles((prev) => prev.filter((vp) => vp.id !== id));
          if (defaultTtsVoice === id) setDefaultTtsVoice('ai:Kore');
        }}
        onBuildExportPayload={handleBuildSettingsExportPayload}
        onImportSettingsJson={handleImportSettingsJson}
      />

      {confirmDialog && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 yt-confirm-dialog-scrim"
          style={{ zIndex: computeTieredOverlayZIndex('confirm_dialog', 0, 'simulator') }}
          data-testid="sim-confirm-dialog-scrim"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="sim-confirm-dialog-title"
          aria-describedby="sim-confirm-dialog-desc"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeConfirmDialog(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] shadow-2xl p-5 space-y-3 yt-confirm-dialog-box"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="sim-confirm-dialog-title"
              className="text-base font-semibold text-[var(--md-sys-color-on-surface)] yt-confirm-dialog-title"
            >
              {confirmDialog.title}
            </h3>
            <p
              id="sim-confirm-dialog-desc"
              className="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)] yt-confirm-dialog-message"
            >
              {confirmDialog.message}
            </p>
            <div className="pt-2 flex items-center justify-end gap-2.5 yt-confirm-dialog-actions">
              <button
                ref={confirmCancelBtnRef}
                type="button"
                onClick={() => closeConfirmDialog(false)}
                className="px-4 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-confirm-cancel-btn"
              >
                {confirmDialog.cancelLabel}
              </button>
              <button
                ref={confirmAcceptBtnRef}
                type="button"
                onClick={() => closeConfirmDialog(true)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-confirm-accept-btn ${
                  confirmDialog.danger
                    ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 hover:opacity-90 yt-confirm-danger-btn'
                    : 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
