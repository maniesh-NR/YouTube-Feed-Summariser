import { createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js';
import { synthesizeSimulatorVideoSummaryTitle } from '../utils/simulator-title-synth';
import {
  NO_BEST_FRAME_CHOICE,
  buildBestFrameDecisionBody,
  extractCandidateVideoFrames,
  findMostReplayedHeatmapTimestamp,
  formatDeArrowTitle,
  hasAiMadeBadgeInRoot,
  isDeArrowTitleSameAsOriginal,
  normalizeAltTitleMode,
  normalizeChannelTitleRules,
  parseTimestampToSeconds,
  resolveAutoTitleDecision,
  resolveDeArrowButtonClickResult,
  resolveNextFeedCardTitleModeOnToggle,
  resolveRepresentativeVideoFrame,
  setChannelTitleRuleInMap,
  type AltTitleGenerationMode,
  type ChannelTitleRule,
  type ResolvedVideoFrameSelection,
  type SummaryWindowTitleMode
} from '../utils/userscript-helpers';
import { MOCK_VIDEOS, type MockVideo } from '../components/SimulatorTypes';
import {
  getBrowserLocalStorage,
  recordSimAiMadeVideo,
  safeSimSetString
} from '../utils/simulator-storage';

export interface UseSimAltTitlesParams {
  simulatorContainerRef: { current: HTMLDivElement | null };
  activeTab: () => string;
  openWindows: () => Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>;
  decisionCoordinatorEnabled: () => boolean;
  decisionCoordinatorSessionUnavailable: () => boolean;
  setHeaderTitleModes: (
    updater:
      | Record<string, SummaryWindowTitleMode>
      | ((prev: Record<string, SummaryWindowTitleMode>) => Record<string, SummaryWindowTitleMode>)
  ) => void;
  announceLive: (msg: string) => void;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
}

export function useSimAltTitles(params: UseSimAltTitlesParams) {
  const [aiBadgeDetectedMap, setAiBadgeDetectedMap] = createSignal<Record<string, boolean>>({});
  const [regeneratedTitleSeqMap, setRegeneratedTitleSeqMap] = createSignal<Record<string, number>>({});

  createEffect(on(() => [params.activeTab()], () => {
    if (params.activeTab() !== 'simulator' || typeof document === 'undefined') return;
    const root = params.simulatorContainerRef.current;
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
    onCleanup(() => observer.disconnect());
  }));

  const effectiveVideos = createMemo(() =>
    MOCK_VIDEOS.map((video) => {
      const hasDetectedBadge = Object.prototype.hasOwnProperty.call(aiBadgeDetectedMap(), video.id)
        ? Boolean(aiBadgeDetectedMap()[video.id])
        : Boolean(video.isAiGenerated);
      const regenSeq = regeneratedTitleSeqMap()[video.id] || 0;
      const aiTitle = synthesizeSimulatorVideoSummaryTitle(video, hasDetectedBadge, regenSeq);
      return {
        ...video,
        renderAiBadge: Boolean(video.isAiGenerated),
        isAiGenerated: hasDetectedBadge,
        aiTitle
      };
    })
  );

  const cardFrameSelections = createMemo<Record<string, ResolvedVideoFrameSelection>>(() => {
    const out: Record<string, ResolvedVideoFrameSelection> = {};
    const coordinatorActive =
      params.decisionCoordinatorEnabled() && !params.decisionCoordinatorSessionUnavailable();
    for (const video of MOCK_VIDEOS) {
      const effectiveVideo = effectiveVideos().find((ev) => ev.id === video.id) || video;
      const durationSeconds =
        effectiveVideo.durationSeconds || parseTimestampToSeconds(effectiveVideo.duration) || 180;
      const candidates = extractCandidateVideoFrames({
        transcript: effectiveVideo.transcript,
        summary: effectiveVideo.summary,
        durationSeconds,
        maxCandidates: 6
      });
      const heatmapPeak = effectiveVideo.heatmapMarkers
        ? findMostReplayedHeatmapTimestamp(effectiveVideo.heatmapMarkers, durationSeconds)
        : null;
      const regenSeq = regeneratedTitleSeqMap()[video.id] || 0;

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
  });

  const [channelTitleRules, setChannelTitleRules] = createSignal<Record<string, 'exempt' | 'force_ai'>>(
    (() => {
      try {
        const raw = localStorage.getItem('yt_channel_title_rules');
        return raw ? normalizeChannelTitleRules(JSON.parse(raw)) : {};
      } catch {
        return {};
      }
    })()
  );
  const [ruleMenuOpenId, setRuleMenuOpenId] = createSignal<string | null>(null);

  const [altTitleMode, setAltTitleMode] = createSignal<AltTitleGenerationMode>((() => {
    try {
      const explicitMode = localStorage.getItem('yt_alt_title_mode');
      if (explicitMode !== null) return normalizeAltTitleMode(explicitMode);
      const saved = localStorage.getItem('yt_alt_titles_enabled');
      return saved === null ? 'on' : normalizeAltTitleMode(saved);
    } catch {
      return 'on';
    }
  })());
  const altTitlesEnabled = () => altTitleMode() === 'on';
  const [dearrowSimulated, setDearrowSimulated] = createSignal(true);
  const [dearrowToggledOriginal, setDearrowToggledOriginal] = createSignal<{ [id: string]: boolean }>({});
  const [cardTitleModes, setCardTitleModes] = createSignal<{ [id: string]: 'original' | 'dearrow' | 'ai' }>({});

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
    params.announceLive(`AI Video Title mode set to ${normalized}`);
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
    setCardTitleModes((prev) => {
      const next = { ...prev };
      effectiveVideos().forEach((v) => {
        if (v.channel.trim().toLowerCase() === channelName.trim().toLowerCase()) {
          delete next[v.id];
        }
      });
      return next;
    });
    setRuleMenuOpenId(null);
    params.announceLive(`Channel rule saved: ${channelName} set to ${rule}`);
  };

  const toggleCardTitle = (videoId: string, video: MockVideo, allowMusicManual = false) => {
    if (video.isMusic) {
      if (!allowMusicManual) return;
      setCardTitleModes((prev) => {
        const nextMode = prev[videoId] === 'ai' ? 'original' : 'ai';
        return { ...prev, [videoId]: nextMode };
      });
      setDearrowToggledOriginal((prev) => ({ ...prev, [videoId]: false }));
      params.announceLive(`Toggled AI title for ${video.title}`);
      return;
    }
    const formattedDearrowTitle = video.dearrowTitle
      ? formatDeArrowTitle(video.dearrowTitle, { formatMode: 'clean' }) || video.dearrowTitle
      : '';
    const hasDearrow = Boolean(dearrowSimulated() && formattedDearrowTitle);
    const dearrowSameAsOriginal = Boolean(
      hasDearrow &&
        isDeArrowTitleSameAsOriginal(video.originalTitle || video.title, formattedDearrowTitle)
    );
    const currentDecision = resolveAutoTitleDecision({
      altTitlesEnabled: altTitlesEnabled(),
      altTitleMode: altTitleMode(),
      isMusic: video.isMusic,
      hasDeArrowTitle: hasDearrow,
      dearrowSameAsOriginal,
      channelName: video.channel,
      channelRules: channelTitleRules(),
      manualOverride: cardTitleModes()[video.id] || null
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
    const hasDearrow = Boolean(dearrowSimulated() && formattedDearrowTitle);
    if (!hasDearrow) return;
    const dearrowSameAsOriginal = isDeArrowTitleSameAsOriginal(
      video.originalTitle || video.title,
      formattedDearrowTitle
    );
    const currentDecision = resolveAutoTitleDecision({
      altTitlesEnabled: altTitlesEnabled(),
      altTitleMode: altTitleMode(),
      isMusic: video.isMusic,
      hasDeArrowTitle: hasDearrow,
      dearrowSameAsOriginal,
      channelName: video.channel,
      channelRules: channelTitleRules(),
      manualOverride: cardTitleModes()[video.id] || null
    });
    const effectiveMode =
      video.isMusic && cardTitleModes()[video.id] === 'ai' ? 'ai' : currentDecision.mode;
    const result = resolveDeArrowButtonClickResult({
      currentMode: effectiveMode === 'music' ? 'original' : effectiveMode,
      dearrowToggledOriginal: Boolean(dearrowToggledOriginal()[video.id]),
      hasDeArrowTitle: hasDearrow
    });
    setCardTitleModes((prev) => ({ ...prev, [video.id]: result.nextMode }));
    setDearrowToggledOriginal((prev) => ({
      ...prev,
      [video.id]: result.nextDearrowToggledOriginal
    }));
    params.announceLive(
      result.nextMode === 'dearrow'
        ? `Showing DeArrow title for ${video.title}`
        : `Showing original YouTube title for ${video.title}`
    );
  };

  const handleApplyCardTitleMode = (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => {
    setCardTitleModes((prev) => ({ ...prev, [video.id]: mode }));
    setDearrowToggledOriginal((prev) => ({ ...prev, [video.id]: false }));
    params.announceLive(`Title mode set to ${mode} for ${video.channel}`);
  };

  const handleRegenerateCardTitle = (videoId: string, video: MockVideo) => {
    setRegeneratedTitleSeqMap((prev) => ({
      ...prev,
      [videoId]: (prev[videoId] || 0) + 1
    }));
    setCardTitleModes((prev) => ({ ...prev, [videoId]: 'ai' }));
    setDearrowToggledOriginal((prev) => ({ ...prev, [videoId]: false }));
    params.setHeaderTitleModes((prev) =>
      Object.prototype.hasOwnProperty.call(prev, videoId) || params.openWindows()[videoId]
        ? { ...prev, [videoId]: 'ai' }
        : prev
    );
    params.announceLive(`Regenerated AI title for ${video.title}`);
    if (params.openWindows()[videoId]) {
      params.showTtsToast('Regenerated AI video title', videoId);
    }
  };

  return {
    effectiveVideos,
    cardFrameSelections,
    altTitleMode,
    altTitlesEnabled,
    dearrowSimulated,
    setDearrowSimulated,
    dearrowToggledOriginal,
    cardTitleModes,
    setCardTitleModes,
    channelTitleRules,
    setChannelTitleRules,
    ruleMenuOpenId,
    setRuleMenuOpenId,
    setRegeneratedTitleSeqMap,
    handleSetAltTitleMode,
    handleSetAltTitlesEnabled,
    handleSetChannelTitleRule,
    toggleCardTitle,
    handleClickDearrowButton,
    handleApplyCardTitleMode,
    handleRegenerateCardTitle
  };
}
