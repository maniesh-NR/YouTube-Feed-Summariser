import type { Accessor, Setter } from 'solid-js';
import {
  cleanTextForSpeech,
  sanitizeSpokenTurnText,
  type PodcastEpisode,
  type PodcastTurn
} from '../../utils/userscript-helpers';
import {
  detachUtteranceHandlers,
  type SimAudioRefs,
  type SimTtsStatus,
  type SimWindowAudioContextRef
} from './types-and-refs';

export interface SimPodcastAudioEngineDeps {
  refs: SimAudioRefs;
  openWindowsRef: { current: Record<string, SimWindowAudioContextRef | undefined> };
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  podcastRateRef: { current: Record<string, number> };
  podcastRate: Accessor<Record<string, number>>;
  browserVoicesRef: { current: SpeechSynthesisVoice[] };
  setPodcastPlaybackStatus: Setter<Record<string, SimTtsStatus>>;
  setPodcastActiveTurnIdx: Setter<Record<string, number>>;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  enforceExclusiveAudioStart: (
    starterId: string,
    kind: 'tts' | 'podcast',
    options?: { skipGlobalSpeechCancel?: boolean }
  ) => void;
}

export function createSimPodcastAudioEngine(deps: SimPodcastAudioEngineDeps) {
  const {
    refs,
    openWindowsRef,
    podcastEpisodesRef,
    podcastRateRef,
    podcastRate,
    browserVoicesRef,
    setPodcastPlaybackStatus,
    setPodcastActiveTurnIdx,
    showTtsToast,
    enforceExclusiveAudioStart
  } = deps;

  const {
    podcastRunSeqRef,
    podcastFallbackTimerRef,
    podcastStatusRef,
    activePodcastUtteranceRef,
    activePodcastVideoIdRef
  } = refs;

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
      const rate = podcastRateRef.current[videoId] ?? podcastRate()[videoId] ?? 1.0;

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

  return {
    stopPodcastPlayback,
    pausePodcastPlayback,
    playPodcastTurns
  };
}
