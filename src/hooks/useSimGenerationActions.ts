import {
  FREE_FACT_CHECK_MODELS,
  buildFactCheckModelCandidates,
  isAsyncContextMatch,
  safeWatchUrl,
  type SummaryPersona
} from '../utils/userscript-helpers';
import type { FactCheckData, MockVideo, TranslationCacheEntry } from '../components/SimulatorTypes';
import type { SummaryDefaultOpts } from '../components/SettingsModal';
import {
  captureSimCacheAsyncToken,
  getBrowserLocalStorage,
  isSimCacheWriteSuppressed
} from '../utils/simulator-storage';

export interface UseSimGenerationActionsParams {
  isMountedRef: { current: boolean };
  miscTimersRef: { current: Set<ReturnType<typeof setTimeout>> };
  factCheckTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  factCheckSeqRef: { current: Record<string, number> };
  translateTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  translateSeqRef: { current: Record<string, number> };
  podcastGenTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastGenSeqRef: { current: Record<string, number> };
  podcastInteractTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastInteractSeqRef: { current: Record<string, number> };
  followUpTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  followUpSeqRef: { current: Record<string, number> };
  followUpInFlightRef: { current: Record<string, boolean> };
  openWindowsRef: {
    current: Record<
      string,
      { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
    >;
  };
  effectiveVideos: () => MockVideo[];
  windowPersonas: () => Record<string, SummaryPersona>;
  summaryPersona: () => SummaryPersona;
  summaryDefaults: () => SummaryDefaultOpts;
  windowModels: () => Record<string, string>;
  defaultSummaryModel: () => string;
  simFactCheckUnavailable: () => Record<string, boolean>;
  setFactCheckingMap: (
    updater:
      | Record<string, boolean>
      | ((prev: Record<string, boolean>) => Record<string, boolean>)
  ) => void;
  setFactCheckResults: (
    updater:
      | Record<string, FactCheckData | null>
      | ((prev: Record<string, FactCheckData | null>) => Record<string, FactCheckData | null>)
  ) => void;
  setTranslatingMap: (
    updater:
      | Record<string, boolean>
      | ((prev: Record<string, boolean>) => Record<string, boolean>)
  ) => void;
  setTranslatingLangMap: (
    updater:
      | Record<string, string>
      | ((prev: Record<string, string>) => Record<string, string>)
  ) => void;
  setTranslationsMap: (
    updater:
      | Record<string, TranslationCacheEntry>
      | ((prev: Record<string, TranslationCacheEntry>) => Record<string, TranslationCacheEntry>)
  ) => void;
  setPodcastGenerating: (
    updater:
      | Record<string, boolean>
      | ((prev: Record<string, boolean>) => Record<string, boolean>)
  ) => void;
  setPodcastInteracting: (
    updater:
      | Record<string, boolean>
      | ((prev: Record<string, boolean>) => Record<string, boolean>)
  ) => void;
  setIsAnsweringFollowUp: (
    updater:
      | Record<string, boolean>
      | ((prev: Record<string, boolean>) => Record<string, boolean>)
  ) => void;
  setRegeneratingTurnIdx: (
    updater:
      | Record<string, number | null>
      | ((prev: Record<string, number | null>) => Record<string, number | null>)
  ) => void;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
}

export function useSimGenerationActions(params: UseSimGenerationActionsParams) {
  const clearTimerMapKey = (mapObj: Record<string, ReturnType<typeof setTimeout>>, key: string) => {
    if (mapObj[key]) {
      clearTimeout(mapObj[key]);
      delete mapObj[key];
    }
  };

  const scheduleTrackedMiscTimer = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      params.miscTimersRef.current.delete(timer);
      if (params.isMountedRef.current) fn();
    }, ms);
    params.miscTimersRef.current.add(timer);
    return timer;
  };

  const cancelWindowFactCheck = (videoId: string) => {
    params.factCheckSeqRef.current[videoId] = (params.factCheckSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(params.factCheckTimersRef.current, videoId);
    params.setFactCheckingMap((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const cancelWindowTranslations = (videoId: string, clearResults = false) => {
    for (const m of ['summary', 'transcript'] as const) {
      const key = `${videoId}::${m}`;
      params.translateSeqRef.current[key] = (params.translateSeqRef.current[key] || 0) + 1;
      clearTimerMapKey(params.translateTimersRef.current, key);
    }
    params.setTranslatingMap((prev) => {
      const kSum = `${videoId}::summary`;
      const kTx = `${videoId}::transcript`;
      if (!prev[kSum] && !prev[kTx]) return prev;
      return { ...prev, [kSum]: false, [kTx]: false };
    });
    params.setTranslatingLangMap((prev) => {
      const kSum = `${videoId}::summary`;
      const kTx = `${videoId}::transcript`;
      if (!prev[kSum] && !prev[kTx]) return prev;
      const next = { ...prev };
      delete next[kSum];
      delete next[kTx];
      return next;
    });
    if (clearResults) {
      params.setTranslationsMap((prev) => {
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
    params.podcastGenSeqRef.current[videoId] = (params.podcastGenSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(params.podcastGenTimersRef.current, videoId);
    params.setPodcastGenerating((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const cancelWindowPodcastInteraction = (videoId: string) => {
    params.podcastInteractSeqRef.current[videoId] =
      (params.podcastInteractSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(params.podcastInteractTimersRef.current, videoId);
    params.setPodcastInteracting((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
  };

  const cancelWindowFollowUpRequests = (videoId: string) => {
    params.followUpSeqRef.current[videoId] = (params.followUpSeqRef.current[videoId] || 0) + 1;
    clearTimerMapKey(params.followUpTimersRef.current, videoId);
    clearTimerMapKey(params.followUpTimersRef.current, `${videoId}::regen`);
    params.followUpInFlightRef.current[videoId] = false;
    params.setIsAnsweringFollowUp((prev) => (prev[videoId] ? { ...prev, [videoId]: false } : prev));
    params.setRegeneratingTurnIdx((prev) =>
      prev[videoId] !== null && prev[videoId] !== undefined ? { ...prev, [videoId]: null } : prev
    );
  };

  const cancelAllWindowAsyncWorkflows = (videoId: string, clearTranslationResults = true) => {
    cancelWindowFactCheck(videoId);
    cancelWindowTranslations(videoId, clearTranslationResults);
    cancelWindowPodcastGeneration(videoId);
    cancelWindowPodcastInteraction(videoId);
    cancelWindowFollowUpRequests(videoId);
  };

  const handleRerunFactCheck = (videoId: string) => {
    if (!params.openWindowsRef.current[videoId]) return;
    const video = params.effectiveVideos().find((v) => v.id === videoId);
    const activeWinMode = params.openWindowsRef.current[videoId]?.mode || 'summary';
    const activeWinSource = params.openWindowsRef.current[videoId]?.source || 'video';
    const expectedPersona = params.windowPersonas()[videoId] || params.summaryPersona();

    clearTimerMapKey(params.factCheckTimersRef.current, videoId);
    const opSeq = (params.factCheckSeqRef.current[videoId] =
      (params.factCheckSeqRef.current[videoId] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getBrowserLocalStorage(), videoId);
    params.setFactCheckingMap((prev) => ({ ...prev, [videoId]: true }));

    const preferredModel =
      params.summaryDefaults().factModel ||
      params.windowModels()[videoId] ||
      params.defaultSummaryModel() ||
      'gemini-3.8-flash';
    const candidates = buildFactCheckModelCandidates({
      factModel: params.summaryDefaults().factModel,
      primaryModel: params.windowModels()[videoId] || params.defaultSummaryModel(),
      defaultModel: 'gemini-3.8-flash',
      fallbackLadder: [...FREE_FACT_CHECK_MODELS],
      availableModels: [...FREE_FACT_CHECK_MODELS]
    });
    const simulateUnavailable = Boolean(params.simFactCheckUnavailable()[videoId]);
    const requestedModel = candidates[0] || preferredModel;
    const effectiveModel = simulateUnavailable
      ? candidates.find((m) => m !== requestedModel) || 'gemini-3.5-flash-lite'
      : requestedModel;
    const fallbackFrom =
      simulateUnavailable && effectiveModel !== requestedModel ? requestedModel : undefined;

    params.factCheckTimersRef.current[videoId] = setTimeout(() => {
      delete params.factCheckTimersRef.current[videoId];
      const liveWin = params.openWindowsRef.current[videoId];
      if (
        !params.isMountedRef.current ||
        isSimCacheWriteSuppressed(
          getBrowserLocalStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(params.openWindowsRef.current)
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
            opSeq: params.factCheckSeqRef.current[videoId],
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
      params.setFactCheckResults((prev) => ({
        ...prev,
        [videoId]: {
          ...baseFact,
          model: effectiveModel,
          fallbackFrom
        }
      }));
      params.setFactCheckingMap((prev) => ({ ...prev, [videoId]: false }));
      if (fallbackFrom) {
        params.showTtsToast(`Fact-Check stepped down: ${fallbackFrom} -> ${effectiveModel}`, videoId);
        params.announceLive(`Fact-Check model ${fallbackFrom} unavailable, stepped down to ${effectiveModel}`);
      } else {
        params.showTtsToast(`Fact-check refreshed (${effectiveModel})`, videoId);
        params.announceLive(`Fact-check completed with ${effectiveModel}`);
      }
    }, 280);
  };

  return {
    clearTimerMapKey,
    scheduleTrackedMiscTimer,
    cancelWindowFactCheck,
    cancelWindowTranslations,
    cancelWindowPodcastGeneration,
    cancelWindowPodcastInteraction,
    cancelWindowFollowUpRequests,
    cancelAllWindowAsyncWorkflows,
    handleRerunFactCheck
  };
}
