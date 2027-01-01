import { type Accessor, type Setter } from 'solid-js';
import {
  classifyVoiceRecognitionError,
  resolveVoiceInputCapability,
  resolveVoiceResultLifecycle,
  shouldPausePodcastForVoiceInput,
  type PodcastEpisode,
  type PodcastHost
} from '../utils/userscript-helpers';
import {
  saveSimDraft,
  type SimStorageLike
} from '../utils/simulator-storage';
import type { MockVideo } from '../components/SimulatorTypes';
import { useSimPodcastGen } from './useSimPodcastGen';

export interface SimWindowVoicePodcastRef {
  mode: 'summary' | 'transcript' | 'podcast';
  minimized?: boolean;
}

export interface UseSimVoiceAndPodcastGenOptions {
  openWindowsRef: { current: Record<string, SimWindowVoicePodcastRef | undefined> };
  isMountedRef: { current: boolean };
  voiceRecRef: { current: Record<string, any> };
  voiceRunSeqRef: { current: Record<string, number> };
  podcastVoiceRecRef: { current: Record<string, any> };
  podcastVoiceRunSeqRef: { current: Record<string, number> };
  podcastGenSeqRef: { current: Record<string, number> };
  podcastGenTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastInteractSeqRef: { current: Record<string, number> };
  podcastInteractTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  podcastStatusRef: { current: Record<string, 'idle' | 'playing' | 'paused'> };
  podcastEpisodes: Accessor<Record<string, PodcastEpisode | null>>;
  setPodcastEpisodes: Setter<Record<string, PodcastEpisode | null>>;
  setPodcastGenerating: Setter<Record<string, boolean>>;
  setPodcastInteracting: Setter<Record<string, boolean>>;
  setPodcastActiveTurnIdx: Setter<Record<string, number>>;
  setPodcastPlaybackStatus: Setter<Record<string, 'idle' | 'playing' | 'paused'>>;
  podcastActiveTurnIdx: Accessor<Record<string, number>>;
  podcastQaDraft: Accessor<Record<string, string>>;
  setPodcastQaDraft: Setter<Record<string, string>>;
  setComposerText: Setter<Record<string, string>>;
  setIsRecordingVoice: Setter<Record<string, boolean>>;
  setPodcastListeningVoice: Setter<Record<string, boolean>>;
  voiceInputEngine: Accessor<string>;
  continueAudioOnMinimize: Accessor<boolean>;
  stopPodcastPlayback: (videoId: string) => void;
  pausePodcastPlayback: (videoId: string) => void;
  playPodcastTurns: (videoId: string, ep: PodcastEpisode, startIdx: number) => void;
  cancelWindowPodcastInteraction: (videoId: string) => void;
  clearTimerMapKey: (mapObj: Record<string, ReturnType<typeof setTimeout>>, key: string) => void;
  getPodcastHostsForVideo: (videoId: string) => PodcastHost[];
  showTtsToast: (msg: string, videoId?: string) => void;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
}

export function useSimVoiceAndPodcastGen(opts: UseSimVoiceAndPodcastGenOptions) {
  const {
    openWindowsRef,
    isMountedRef,
    voiceRecRef,
    voiceRunSeqRef,
    podcastVoiceRecRef,
    podcastVoiceRunSeqRef,
    podcastGenSeqRef,
    podcastGenTimersRef,
    podcastInteractSeqRef,
    podcastInteractTimersRef,
    podcastEpisodesRef,
    podcastStatusRef,
    podcastEpisodes,
    setPodcastEpisodes,
    setPodcastGenerating,
    setPodcastInteracting,
    setPodcastActiveTurnIdx,
    setPodcastPlaybackStatus,
    podcastActiveTurnIdx,
    podcastQaDraft,
    setPodcastQaDraft,
    setComposerText,
    setIsRecordingVoice,
    setPodcastListeningVoice,
    voiceInputEngine,
    continueAudioOnMinimize,
    stopPodcastPlayback,
    pausePodcastPlayback,
    playPodcastTurns,
    cancelWindowPodcastInteraction,
    clearTimerMapKey,
    getPodcastHostsForVideo,
    showTtsToast,
    announceLive,
    getStorage
  } = opts;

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

  const cleanupAllVoiceRecognizers = () => {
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
      engine: voiceInputEngine(),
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
            saveSimDraft(getStorage(), videoId, next, Object.keys(openWindowsRef.current));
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

  const { handleGeneratePodcast, handleSubmitPodcastInteraction } = useSimPodcastGen({
    openWindowsRef,
    isMountedRef,
    podcastGenSeqRef,
    podcastGenTimersRef,
    podcastInteractSeqRef,
    podcastInteractTimersRef,
    podcastEpisodesRef,
    podcastEpisodes,
    setPodcastEpisodes,
    setPodcastGenerating,
    setPodcastInteracting,
    setPodcastActiveTurnIdx,
    setPodcastPlaybackStatus,
    podcastActiveTurnIdx,
    podcastQaDraft,
    setPodcastQaDraft,
    continueAudioOnMinimize,
    stopPodcastPlayback,
    pausePodcastPlayback,
    playPodcastTurns,
    cancelWindowPodcastInteraction,
    clearTimerMapKey,
    getPodcastHostsForVideo,
    showTtsToast,
    announceLive,
    getStorage
  });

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
      engine: voiceInputEngine(),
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

  return {
    stopVoiceRecognition,
    stopPodcastVoiceRecognition,
    cleanupAllVoiceRecognizers,
    handleToggleVoiceInput,
    handleGeneratePodcast,
    handleSubmitPodcastInteraction,
    handleTogglePodcastVoiceQuestion
  };
}
