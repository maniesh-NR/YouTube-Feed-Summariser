import { createEffect, onCleanup, onMount } from 'solid-js';
import {
  cleanTextForSpeech,
  parseTranscriptCues,
  findActiveCueByCharIndex,
  rankBrowserSpeechVoices,
  isTtsPlaybackSessionCurrent,
  classifySpeechSynthesisError,
  validateSentencePlaybackInput,
  resolveExclusiveMediaStopTargets,
  splitTextIntoTtsSentences,
  computeTtsSentenceOffsets,
  findSentenceIndexForCharOffset,
  type TranscriptCue
} from '../utils/userscript-helpers';
import {
  clearActiveTtsIntervalRef,
  clearTtsDelayTimerRef,
  createSimAudioRefs,
  detachUtteranceHandlers,
  type SimTtsRestartOptions,
  type SimTtsStartOptions,
  type UseSimTtsAndPodcastAudioOptions
} from './sim-audio/types-and-refs';
import { createSimPodcastAudioEngine } from './sim-audio/podcast-audio-engine';
import { createSimTtsPlaybackControls } from './sim-audio/tts-playback-controls';

export type {
  SimTtsStatus,
  SimTtsStateMap,
  SimTtsProgressEntry,
  SimWindowAudioContextRef,
  SimVideoAudioSource,
  SimTranslationAudioEntry,
  UseSimTtsAndPodcastAudioOptions
} from './sim-audio/types-and-refs';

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

  const refs = createSimAudioRefs();
  const {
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
    activePodcastVideoIdRef
  } = refs;

  createEffect(() => {
    podcastStatusRef.current = podcastPlaybackStatus();
  });

  const clearTtsDelayTimer = (id: string) => clearTtsDelayTimerRef(refs, id);
  const clearActiveTtsInterval = () => clearActiveTtsIntervalRef(refs);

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

  // Wired below once podcastEngine is created; enforceExclusiveAudioStart references stopPodcastPlayback lazily at call time.
  let stopPodcastPlaybackRef: (
    videoId: string,
    resetTurn?: boolean,
    options?: { skipGlobalSpeechCancel?: boolean }
  ) => void = () => {};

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
      stopPodcastPlaybackRef(starterId, true, selfStopOpts);
    }
    if (kind === 'podcast' && plan.stopSelfTts) {
      stopTts(starterId, selfStopOpts);
    }
    plan.stopOtherTtsIds.forEach((otherId) => {
      stopTts(otherId, { skipGlobalSpeechCancel: true });
    });
    plan.stopOtherPodcastIds.forEach((otherId) => {
      stopPodcastPlaybackRef(otherId, true, { skipGlobalSpeechCancel: true });
    });
  };

  const podcastEngine = createSimPodcastAudioEngine({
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
  });
  stopPodcastPlaybackRef = podcastEngine.stopPodcastPlayback;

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
    optionsOrRate?: number | SimTtsStartOptions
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

  const scheduleTtsRestart = (id: string, text: string, options?: SimTtsRestartOptions) => {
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

  const ttsControls = createSimTtsPlaybackControls({
    refs,
    ttsStateRef,
    setTtsState,
    ttsVolumeRef,
    setTtsVolume,
    ttsPitchRef,
    setTtsPitch,
    setActiveTtsLine,
    setActiveTtsTs,
    showTtsToast,
    announceLive,
    getStorage,
    clearActiveTtsInterval,
    startTtsProgressInterval,
    isSimulatorTtsOwnedBy,
    resolveSimulatorTtsText,
    buildTtsSentencePlan,
    stopTts,
    enforceExclusiveAudioStart,
    cancelSimulatorSpeechKeepPaused,
    startTtsPlayback,
    scheduleTtsRestart
  });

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
    stopPodcastPlayback: podcastEngine.stopPodcastPlayback,
    pausePodcastPlayback: podcastEngine.pausePodcastPlayback,
    playPodcastTurns: podcastEngine.playPodcastTurns,
    stopTts,
    enforceExclusiveAudioStart,
    stopOtherSimulatorTts,
    cancelSimulatorSpeechKeepPaused,
    startTtsPlayback,
    scheduleTtsRestart,
    toggleTts: ttsControls.toggleTts,
    setTtsRate: ttsControls.setTtsRate,
    cycleTtsRate: ttsControls.cycleTtsRate,
    stepTtsSentence: ttsControls.stepTtsSentence,
    rewindTts: ttsControls.rewindTts,
    skipTts: ttsControls.skipTts,
    applyTtsVolume: ttsControls.applyTtsVolume,
    applyTtsPitch: ttsControls.applyTtsPitch
  };
}
