import { createEffect, onCleanup, onMount, type Accessor, type Setter } from 'solid-js';
import {
  cleanTextForSpeech,
  parseTranscriptCues,
  findActiveCueByCharIndex,
  rankBrowserSpeechVoices,
  sanitizeSpokenTurnText,
  isTtsPlaybackSessionCurrent,
  classifySpeechSynthesisError,
  validateSentencePlaybackInput,
  resolveExclusiveMediaStopTargets,
  splitTextIntoTtsSentences,
  computeSteppedTtsSentenceIndex,
  recalculateTtsProgressOnRateChange,
  computeTtsSentenceOffsets,
  findSentenceIndexForCharOffset,
  type TranscriptCue,
  type CustomVoiceProfile,
  type PodcastEpisode,
  type PodcastTurn
} from '../utils/userscript-helpers';
import { safeSimSetString, type SimStorageLike } from '../utils/simulator-storage';

export type SimTtsStatus = 'idle' | 'playing' | 'paused';
export type SimTtsStateMap = { [id: string]: { status: SimTtsStatus; rate: number } };

export interface SimTtsProgressEntry {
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

export interface SimWindowAudioContextRef {
  mode: 'summary' | 'transcript' | 'podcast';
}

export interface SimVideoAudioSource {
  id: string;
  summary: string;
  transcript: string;
}

export interface SimTranslationAudioEntry {
  showTranslated?: boolean;
  text?: string;
}

export interface UseSimTtsAndPodcastAudioOptions {
  openWindowsRef: { current: Record<string, SimWindowAudioContextRef | undefined> };
  effectiveVideosRef: { current: SimVideoAudioSource[] };
  translationsMapRef: { current: Record<string, SimTranslationAudioEntry | undefined> };
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  podcastRateRef: { current: Record<string, number> };
  podcastRate: Accessor<Record<string, number>>;
  podcastPlaybackStatus: Accessor<Record<string, SimTtsStatus>>;
  setPodcastPlaybackStatus: Setter<Record<string, SimTtsStatus>>;
  setPodcastActiveTurnIdx: Setter<Record<string, number>>;
  ttsStateRef: { current: SimTtsStateMap };
  setTtsState: Setter<SimTtsStateMap>;
  ttsVolumeRef: { current: Record<string, number> };
  setTtsVolume: Setter<Record<string, number>>;
  ttsPitchRef: { current: Record<string, number> };
  setTtsPitch: Setter<Record<string, number>>;
  skipSilenceRef: { current: Record<string, boolean> };
  selectedVoiceRef: { current: Record<string, string> };
  defaultTtsVoiceRef: { current: string };
  browserVoicesRef: { current: SpeechSynthesisVoice[] };
  customVoiceProfilesRef: { current: CustomVoiceProfile[] };
  selectedTtsModelRef: { current: string };
  setActiveTtsLine: Setter<{ [id: string]: number | null }>;
  setActiveTtsTs: Setter<{ [id: string]: string | null }>;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
}

export function useSimTtsAndPodcastAudio(opts: UseSimTtsAndPodcastAudioOptions) {
  const {
    openWindowsRef,
    effectiveVideosRef,
    translationsMapRef,
    podcastEpisodesRef,
    podcastRateRef,
    podcastRate,
    podcastPlaybackStatus,
    setPodcastPlaybackStatus,
    setPodcastActiveTurnIdx,
    ttsStateRef,
    setTtsState,
    ttsVolumeRef,
    setTtsVolume,
    ttsPitchRef,
    setTtsPitch,
    skipSilenceRef,
    selectedVoiceRef,
    defaultTtsVoiceRef,
    browserVoicesRef,
    customVoiceProfilesRef,
    selectedTtsModelRef,
    setActiveTtsLine,
    setActiveTtsTs,
    showTtsToast,
    announceLive,
    getStorage
  } = opts;

  const activeTtsTimerRef = { current: null as ReturnType<typeof setInterval> | null };
  const activeUtteranceRef = { current: null as SpeechSynthesisUtterance | null };
  const activeTtsVideoIdRef = { current: null as string | null };
  const ttsRunSeqRef = { current: {} as Record<string, number> };
  const ttsDelayTimerRef = { current: {} as Record<string, ReturnType<typeof setTimeout>> };
  const ttsProgressStateRef = { current: {} as Record<string, SimTtsProgressEntry> };
  const ttsSentenceIndexRef = { current: {} as Record<string, number> };
  const ttsPendingRestartRef = {
    current: {} as Record<
      string,
      {
        startSentenceIndex: number;
        elapsedBeforePauseMs?: number;
      } | null
    >
  };

  const podcastRunSeqRef = { current: {} as Record<string, number> };
  const podcastFallbackTimerRef = { current: {} as Record<string, ReturnType<typeof setTimeout>> };
  const podcastStatusRef = { current: {} as Record<string, SimTtsStatus> };
  const activePodcastUtteranceRef = { current: null as SpeechSynthesisUtterance | null };
  const activePodcastVideoIdRef = { current: null as string | null };

  createEffect(() => {
    podcastStatusRef.current = podcastPlaybackStatus();
  });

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

  const cleanupAudioOnUnmount = () => {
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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  };

  onMount(() => {
    onCleanup(cleanupAudioOnUnmount);
  });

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

    const optsLocal =
      typeof optionsOrRate === 'number'
        ? { rateOverride: optionsOrRate }
        : optionsOrRate || {};

    enforceExclusiveAudioStart(id, 'tts');
    const prevRate = ttsStateRef.current[id]?.rate ?? 1.0;
    const rate = optsLocal.rateOverride ?? prevRate;
    const desiredStartIdx = Math.max(0, Math.floor(optsLocal.startSentenceIndex ?? 0));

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
    const plan = buildTtsSentencePlan(id, resolvedSource, optsLocal.skipSilenceOverride);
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

    const chosenVoiceId = optsLocal.voiceOverride ?? selectedVoiceRef.current[id] ?? defaultTtsVoiceRef.current ?? 'ai:Kore';
    const customProfile = chosenVoiceId.startsWith('design:')
      ? customVoiceProfilesRef.current.find((vp) => vp.id === chosenVoiceId)
      : undefined;
    if (!optsLocal.suppressVoiceToast && (chosenVoiceId.startsWith('ai:') || customProfile)) {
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
      typeof optsLocal.initialElapsedMs === 'number' && Number.isFinite(optsLocal.initialElapsedMs)
        ? Math.max(0, Math.min(estMs, optsLocal.initialElapsedMs))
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
    safeSimSetString(getStorage(), 'lastTtsPitch', String(clamped));
    if (isSimulatorTtsOwnedBy(id) && activeUtteranceRef.current) {
      activeUtteranceRef.current.pitch = clamped;
    }
  };

  return {
    activeTtsTimerRef,
    activeUtteranceRef,
    activeTtsVideoIdRef,
    ttsRunSeqRef,
    ttsDelayTimerRef,
    ttsProgressStateRef,
    ttsSentenceIndexRef,
    ttsPendingRestartRef,
    podcastRunSeqRef,
    podcastFallbackTimerRef,
    podcastStatusRef,
    activePodcastUtteranceRef,
    activePodcastVideoIdRef,
    clearTtsDelayTimer,
    clearActiveTtsInterval,
    detachUtteranceHandlers,
    startTtsProgressInterval,
    cleanupAudioOnUnmount,
    isSimulatorTtsOwnedBy,
    resolveSimulatorTtsText,
    buildTtsSentencePlan,
    stopPodcastPlayback,
    pausePodcastPlayback,
    playPodcastTurns,
    stopTts,
    enforceExclusiveAudioStart,
    stopOtherSimulatorTts,
    cancelSimulatorSpeechKeepPaused,
    startTtsPlayback,
    scheduleTtsRestart,
    toggleTts,
    setTtsRate,
    cycleTtsRate,
    stepTtsSentence,
    rewindTts,
    skipTts,
    applyTtsVolume,
    applyTtsPitch
  };
}
