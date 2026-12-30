import {
  buildDefaultPodcastHosts,
  FREE_TEXT_MODELS,
  normalizePodcastHostCount,
  resolveActivePromptTemplate,
  resolveAskFallbackPlan,
  type SummaryPersona
} from '../../utils/userscript-helpers';
import type { MockVideo } from '../SimulatorTypes';
import type { OpenSummaryWindowsLayerProps } from './open-windows-layer-types';

export function buildWindowRegenerateHandler(
  props: OpenSummaryWindowsLayerProps,
  videoId: string,
  getPersona: () => SummaryPersona
): () => void {
  return () => {
    props.stopTts(videoId);
    props.stopPodcastPlayback(videoId);
    props.cancelAllWindowAsyncWorkflows(videoId, true);
    const selectedModel = props.windowModels()[videoId] || 'gemini-3.8-flash';
    if (selectedModel === 'Ask' && props.simAskFailure()[videoId]) {
      const decision = resolveAskFallbackPlan({
        currentModel: 'YouTube Ask (Gemini in the page)',
        fallbackLadder: [...FREE_TEXT_MODELS],
        availableModels: [...FREE_TEXT_MODELS],
        hasApiKey: true,
        errorMessage: "YouTube's Ask button didn't appear on this video"
      });
      if (decision.shouldFallback && decision.nextModel) {
        props.setWindowModels((prev) => ({ ...prev, [videoId]: decision.nextModel! }));
        props.setWindowFallbackNote((prev) => ({ ...prev, [videoId]: decision.note || null }));
        props.showTtsToast(`Ask failed — switched to ${decision.nextModel}`, videoId);
        props.announceLive(`YouTube Ask failed, switched to ${decision.nextModel}`);
        return;
      }
    }
    props.setWindowFallbackNote((prev) => ({ ...prev, [videoId]: null }));
    props.setRegeneratedTitleSeqMap((prev) => ({ ...prev, [videoId]: (prev[videoId] || 0) + 1 }));
    const activeTpl = resolveActivePromptTemplate(
      props.activePromptTemplateId(),
      props.customPromptTemplates()
    );
    props.showTtsToast(
      `Regenerated with ${selectedModel} (${getPersona()}${activeTpl ? ` · ${activeTpl.label}` : ''})`,
      videoId
    );
  };
}

export function buildWindowTtsHandlers(props: OpenSummaryWindowsLayerProps, videoId: string) {
  const onSelectVoice = (v: string) => {
    props.selectedVoiceRef.current = { ...props.selectedVoiceRef.current, [videoId]: v };
    props.setSelectedVoice((prev) => ({ ...prev, [videoId]: v }));
    const curStatus = props.ttsStateRef.current[videoId]?.status || 'idle';
    const hasPendingDelay = Boolean(props.ttsDelayTimerRef.current[videoId]);
    if (curStatus === 'playing' || hasPendingDelay) {
      props.scheduleTtsRestart(videoId, props.resolveSimulatorTtsText(videoId), {
        voiceOverride: v,
        startSentenceIndex: props.ttsSentenceIndexRef.current[videoId] ?? 0,
        delayMs: 40
      });
    } else if (curStatus === 'paused') {
      props.cancelSimulatorSpeechKeepPaused(
        videoId,
        props.ttsSentenceIndexRef.current[videoId] ?? 0,
        props.ttsPendingRestartRef.current[videoId]?.elapsedBeforePauseMs ??
          props.ttsProgressStateRef.current[videoId]?.elapsedBeforePauseMs
      );
    }
  };

  const onToggleSkipSilence = (txt?: string) => {
    const next = !(props.skipSilenceRef.current[videoId] !== false);
    props.skipSilenceRef.current = { ...props.skipSilenceRef.current, [videoId]: next };
    props.setSkipSilence((prev) => ({ ...prev, [videoId]: next }));
    props.showTtsToast(next ? 'Skip Silence: ON' : 'Skip Silence: OFF', videoId);
    const curStatus = props.ttsStateRef.current[videoId]?.status || 'idle';
    const hasPendingDelay = Boolean(props.ttsDelayTimerRef.current[videoId]);
    const resolved = props.resolveSimulatorTtsText(videoId, txt);
    const nextPlan = props.buildTtsSentencePlan(videoId, resolved, next);
    const maxIdx = Math.max(0, nextPlan.sentences.length - 1);
    const preservedIdx = Math.max(0, Math.min(maxIdx, props.ttsSentenceIndexRef.current[videoId] ?? 0));
    props.ttsSentenceIndexRef.current[videoId] = preservedIdx;
    if (curStatus === 'playing' || hasPendingDelay) {
      props.scheduleTtsRestart(videoId, resolved, {
        skipSilenceOverride: next,
        startSentenceIndex: preservedIdx,
        suppressVoiceToast: true,
        delayMs: 40
      });
    } else if (curStatus === 'paused') {
      props.cancelSimulatorSpeechKeepPaused(
        videoId,
        preservedIdx,
        props.ttsPendingRestartRef.current[videoId]?.elapsedBeforePauseMs ??
          props.ttsProgressStateRef.current[videoId]?.elapsedBeforePauseMs
      );
    }
  };

  return { onSelectVoice, onToggleSkipSilence };
}

export function buildWindowPodcastHandlers(
  props: OpenSummaryWindowsLayerProps,
  videoId: string,
  getVideo: () => MockVideo | undefined
) {
  return {
    onChangePodcastHostCount: (nextCount: number) => {
      const clamped = normalizePodcastHostCount(nextCount);
      props.setPodcastHostCount((prev) => ({ ...prev, [videoId]: clamped }));
      props.setPodcastHostsMap((prev) => ({
        ...prev,
        [videoId]: buildDefaultPodcastHosts(clamped, prev[videoId])
      }));
    },
    onUpdatePodcastHost: (hostIdx: number, field: 'name' | 'pitch' | 'role' | 'voiceName', val: string | number) => {
      props.setPodcastHostsMap((prev) => {
        const current = buildDefaultPodcastHosts(props.podcastHostCount()[videoId] ?? 2, prev[videoId]);
        const updated = current.map((h, i) => (i === hostIdx ? { ...h, [field]: val } : h));
        return { ...prev, [videoId]: buildDefaultPodcastHosts(updated.length, updated) };
      });
    },
    onTogglePodcastPlayback: () => {
      const ep = props.podcastEpisodes()[videoId];
      if (!ep) return;
      const st = props.podcastPlaybackStatus()[videoId] || 'idle';
      if (st === 'playing') {
        props.pausePodcastPlayback(videoId);
      } else {
        props.playPodcastTurns(videoId, ep, props.podcastActiveTurnIdx()[videoId] ?? 0);
      }
    },
    onStepPodcastTurn: (delta: number) => {
      const ep = props.podcastEpisodes()[videoId];
      if (!ep || !ep.turns.length) return;
      const cur = props.podcastActiveTurnIdx()[videoId] ?? 0;
      const nextIdx = Math.max(0, Math.min(ep.turns.length - 1, cur + delta));
      if ((props.podcastPlaybackStatus()[videoId] || 'idle') === 'playing') {
        props.playPodcastTurns(videoId, ep, nextIdx);
      } else {
        props.setPodcastActiveTurnIdx((prev) => ({ ...prev, [videoId]: nextIdx }));
      }
    },
    onChangePodcastRate: (nextRate: number) => {
      props.podcastRateRef.current[videoId] = nextRate;
      props.setPodcastRate((prev) => ({ ...prev, [videoId]: nextRate }));
      if ((props.podcastPlaybackStatus()[videoId] || 'idle') === 'playing' && props.podcastEpisodes()[videoId]) {
        props.playPodcastTurns(
          videoId,
          props.podcastEpisodes()[videoId]!,
          props.podcastActiveTurnIdx()[videoId] ?? 0
        );
      }
    },
    onPlayPodcastFromTurn: (idx: number) => {
      const ep = props.podcastEpisodes()[videoId];
      if (ep) props.playPodcastTurns(videoId, ep, idx);
    },
    onSubmitPodcastInteraction: (q?: string, isVoice?: boolean) =>
      props.handleSubmitPodcastInteraction(getVideo()!, q || '', Boolean(isVoice)),
    onTogglePodcastVoiceQuestion: () => props.handleTogglePodcastVoiceQuestion(getVideo()!)
  };
}
