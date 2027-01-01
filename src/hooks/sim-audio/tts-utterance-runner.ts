import type { Setter } from 'solid-js';
import {
  classifySpeechSynthesisError,
  findActiveCueByCharIndex,
  findSentenceIndexForCharOffset,
  isTtsPlaybackSessionCurrent,
  rankBrowserSpeechVoices,
  validateSentencePlaybackInput,
  type TranscriptCue
} from '../../utils/userscript-helpers';
import {
  detachUtteranceHandlers,
  type SimAudioRefs,
  type SimTtsRestartOptions,
  type SimTtsStartOptions,
  type SimTtsStateMap,
  type SimWindowAudioContextRef
} from './types-and-refs';

export interface TtsUtteranceRunnerDeps {
  refs: SimAudioRefs;
  openWindowsRef: { current: Record<string, SimWindowAudioContextRef | undefined> };
  ttsStateRef: { current: SimTtsStateMap };
  setTtsState: Setter<SimTtsStateMap>;
  ttsVolumeRef: { current: Record<string, number> };
  ttsPitchRef: { current: Record<string, number> };
  selectedVoiceRef: { current: Record<string, string> };
  defaultTtsVoiceRef: { current: string };
  browserVoicesRef: { current: SpeechSynthesisVoice[] };
  customVoiceProfilesRef: { current: Array<{ id: string; name: string; baseVoiceName: string }> };
  selectedTtsModelRef: { current: string };
  setActiveTtsLine: Setter<Record<string, number | null>>;
  setActiveTtsTs: Setter<Record<string, string | null>>;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
  clearTtsDelayTimer: (id: string) => void;
  clearActiveTtsInterval: () => void;
  startTtsProgressInterval: (id: string, sessionId: number) => void;
  resolveSimulatorTtsText: (id: string, explicitText?: string) => string;
  buildTtsSentencePlan: (
    id: string,
    text: string,
    skipSilOverride?: boolean
  ) => {
    isTx: boolean;
    clean: string;
    fullBase: string;
    sentences: string[];
    sentenceOffsets: number[];
    cues: TranscriptCue[];
  };
  stopTts: (id: string, options?: { skipGlobalSpeechCancel?: boolean }) => void;
  enforceExclusiveAudioStart: (
    starterId: string,
    kind: 'tts' | 'podcast',
    options?: { skipGlobalSpeechCancel?: boolean }
  ) => void;
}

export function createTtsUtteranceRunner(deps: TtsUtteranceRunnerDeps) {
  const {
    refs,
    openWindowsRef,
    ttsStateRef,
    setTtsState,
    ttsVolumeRef,
    ttsPitchRef,
    selectedVoiceRef,
    defaultTtsVoiceRef,
    browserVoicesRef,
    customVoiceProfilesRef,
    selectedTtsModelRef,
    setActiveTtsLine,
    setActiveTtsTs,
    showTtsToast,
    announceLive,
    clearTtsDelayTimer,
    clearActiveTtsInterval,
    startTtsProgressInterval,
    resolveSimulatorTtsText,
    buildTtsSentencePlan,
    stopTts,
    enforceExclusiveAudioStart
  } = deps;
  const {
    activeUtteranceRef,
    activeTtsVideoIdRef,
    ttsRunSeqRef,
    ttsDelayTimerRef,
    ttsProgressStateRef,
    ttsSentenceIndexRef,
    ttsPendingRestartRef
  } = refs;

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
      typeof optionsOrRate === 'number' ? { rateOverride: optionsOrRate } : optionsOrRate || {};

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

    const chosenVoiceId =
      optsLocal.voiceOverride ?? selectedVoiceRef.current[id] ?? defaultTtsVoiceRef.current ?? 'ai:Kore';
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
        try { utt.voice = found; } catch {}
      }
    } else if (rankedVoices.length > 0) {
      try { utt.voice = rankedVoices[0]; } catch {}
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
      if (activeUtteranceRef.current === utt) activeUtteranceRef.current = null;
      if (activeTtsVideoIdRef.current === id) activeTtsVideoIdRef.current = null;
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
        try { window.speechSynthesis.cancel(); } catch {}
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

  return { startTtsPlayback, scheduleTtsRestart };
}
