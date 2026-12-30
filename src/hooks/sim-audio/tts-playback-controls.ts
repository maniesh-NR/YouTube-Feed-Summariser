import type { Setter } from 'solid-js';
import {
  computeSteppedTtsSentenceIndex,
  findActiveCueByCharIndex,
  recalculateTtsProgressOnRateChange,
  type TranscriptCue
} from '../../utils/userscript-helpers';
import { safeSimSetString, type SimStorageLike } from '../../utils/simulator-storage';
import type {
  SimAudioRefs,
  SimTtsRestartOptions,
  SimTtsStartOptions,
  SimTtsStateMap
} from './types-and-refs';

export interface SimTtsSentencePlan {
  isTx: boolean;
  clean: string;
  fullBase: string;
  sentences: string[];
  sentenceOffsets: number[];
  cues: TranscriptCue[];
}

export interface SimTtsPlaybackControlsDeps {
  refs: SimAudioRefs;
  ttsStateRef: { current: SimTtsStateMap };
  setTtsState: Setter<SimTtsStateMap>;
  ttsVolumeRef: { current: Record<string, number> };
  setTtsVolume: Setter<Record<string, number>>;
  ttsPitchRef: { current: Record<string, number> };
  setTtsPitch: Setter<Record<string, number>>;
  setActiveTtsLine: Setter<{ [id: string]: number | null }>;
  setActiveTtsTs: Setter<{ [id: string]: string | null }>;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
  clearActiveTtsInterval: () => void;
  startTtsProgressInterval: (id: string, sessionId: number) => void;
  isSimulatorTtsOwnedBy: (id: string) => boolean;
  resolveSimulatorTtsText: (id: string, explicitText?: string) => string;
  buildTtsSentencePlan: (id: string, text: string, skipSilOverride?: boolean) => SimTtsSentencePlan;
  stopTts: (id: string, options?: { skipGlobalSpeechCancel?: boolean }) => void;
  enforceExclusiveAudioStart: (
    starterId: string,
    kind: 'tts' | 'podcast',
    options?: { skipGlobalSpeechCancel?: boolean }
  ) => void;
  cancelSimulatorSpeechKeepPaused: (
    id: string,
    startSentenceIndex: number,
    elapsedBeforePauseMs?: number
  ) => void;
  startTtsPlayback: (id: string, text: string, optionsOrRate?: number | SimTtsStartOptions) => void;
  scheduleTtsRestart: (id: string, text: string, options?: SimTtsRestartOptions) => void;
}

export function createSimTtsPlaybackControls(deps: SimTtsPlaybackControlsDeps) {
  const {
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
  } = deps;

  const {
    activeUtteranceRef,
    ttsRunSeqRef,
    ttsDelayTimerRef,
    ttsProgressStateRef,
    ttsSentenceIndexRef,
    ttsPendingRestartRef
  } = refs;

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
