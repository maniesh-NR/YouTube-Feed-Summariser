import type { Accessor, Setter } from 'solid-js';
import type {
  CustomVoiceProfile,
  PodcastEpisode,
  TranscriptCue
} from '../../utils/userscript-helpers';
import type { SimStorageLike } from '../../utils/simulator-storage';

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

export interface SimTtsStartOptions {
  rateOverride?: number;
  startSentenceIndex?: number;
  voiceOverride?: string;
  skipSilenceOverride?: boolean;
  initialElapsedMs?: number;
  suppressVoiceToast?: boolean;
}

export interface SimTtsRestartOptions {
  rate?: number;
  startSentenceIndex?: number;
  voiceOverride?: string;
  skipSilenceOverride?: boolean;
  initialElapsedMs?: number;
  delayMs?: number;
  suppressVoiceToast?: boolean;
}

export interface SimAudioRefs {
  activeTtsTimerRef: { current: ReturnType<typeof setInterval> | null };
  activeUtteranceRef: { current: SpeechSynthesisUtterance | null };
  activeTtsVideoIdRef: { current: string | null };
  ttsRunSeqRef: { current: Record<string, number> };
  ttsDelayTimerRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  ttsProgressStateRef: { current: Record<string, SimTtsProgressEntry> };
  ttsSentenceIndexRef: { current: Record<string, number> };
  ttsPendingRestartRef: {
    current: Record<
      string,
      {
        startSentenceIndex: number;
        elapsedBeforePauseMs?: number;
      } | null
    >;
  };
  podcastRunSeqRef: { current: Record<string, number> };
  podcastFallbackTimerRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastStatusRef: { current: Record<string, SimTtsStatus> };
  activePodcastUtteranceRef: { current: SpeechSynthesisUtterance | null };
  activePodcastVideoIdRef: { current: string | null };
}

export function createSimAudioRefs(): SimAudioRefs {
  return {
    activeTtsTimerRef: { current: null },
    activeUtteranceRef: { current: null },
    activeTtsVideoIdRef: { current: null },
    ttsRunSeqRef: { current: {} },
    ttsDelayTimerRef: { current: {} },
    ttsProgressStateRef: { current: {} },
    ttsSentenceIndexRef: { current: {} },
    ttsPendingRestartRef: { current: {} },
    podcastRunSeqRef: { current: {} },
    podcastFallbackTimerRef: { current: {} },
    podcastStatusRef: { current: {} },
    activePodcastUtteranceRef: { current: null },
    activePodcastVideoIdRef: { current: null }
  };
}

export function detachUtteranceHandlers(utt: SpeechSynthesisUtterance | null): void {
  if (!utt) return;
  try {
    utt.onend = null;
    utt.onerror = null;
    utt.onboundary = null;
  } catch {}
}

export function clearTtsDelayTimerRef(
  refs: Pick<SimAudioRefs, 'ttsDelayTimerRef'>,
  id: string
): void {
  if (refs.ttsDelayTimerRef.current[id]) {
    clearTimeout(refs.ttsDelayTimerRef.current[id]);
    delete refs.ttsDelayTimerRef.current[id];
  }
}

export function clearActiveTtsIntervalRef(
  refs: Pick<SimAudioRefs, 'activeTtsTimerRef'>
): void {
  if (refs.activeTtsTimerRef.current) {
    clearInterval(refs.activeTtsTimerRef.current);
    refs.activeTtsTimerRef.current = null;
  }
}
