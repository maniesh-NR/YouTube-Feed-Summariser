import { createSignal, type Accessor, type Setter } from 'solid-js';
import {
  FREE_TEXT_MODELS,
  clearFollowUpTurns,
  deleteFollowUpTurnAtIndex,
  getActiveFollowUpVersion,
  stepFollowUpTurnVersion
} from '../utils/userscript-helpers';
import {
  saveSimChatTurns,
  saveSimDraft,
  type SimStorageLike
} from '../utils/simulator-storage';
import {
  MOCK_VIDEOS,
  type ChatTurn,
  type FollowUpSimulatedErrorKind
} from '../components/SimulatorTypes';
import { useSimTranslate } from './useSimTranslate';
import {
  createFollowUpRunner,
  type FollowUpErrorBannerState,
  type SimulatedFollowUpOutcomeResult
} from './sim-followup/follow-up-runner';

export type { FollowUpErrorBannerState, SimulatedFollowUpOutcomeResult };

export interface SimWindowFollowUpRef {
  mode: 'summary' | 'transcript' | 'podcast';
  source?: 'video' | 'text';
}

export interface UseSimFollowUpAndTranslateOptions {
  openWindowsRef: { current: Record<string, SimWindowFollowUpRef | undefined> };
  isMountedRef: { current: boolean };
  followUpTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  followUpSeqRef: { current: Record<string, number> };
  translateTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  translateSeqRef: { current: Record<string, number> };
  liveFollowUpModel: Accessor<string>;
  windowModels: Accessor<Record<string, string>>;
  setWindowModels: Setter<Record<string, string>>;
  translateTargetLang: Accessor<string>;
  translateModel: Accessor<string>;
  showTtsToast: (msg: string, videoId?: string) => void;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
}

export function useSimFollowUpAndTranslate(opts: UseSimFollowUpAndTranslateOptions) {
  const {
    openWindowsRef, isMountedRef, followUpTimersRef, followUpSeqRef,
    translateTimersRef, translateSeqRef, liveFollowUpModel, windowModels,
    setWindowModels, translateTargetLang, translateModel, showTtsToast,
    announceLive, getStorage
  } = opts;

  const [conversationTurns, setConversationTurns] = createSignal<{ [id: string]: ChatTurn[] }>(
    (() => {
      const initial: { [id: string]: ChatTurn[] } = {
        D_clickbait_chip: [
          {
            q: 'How does the energy efficiency compare to standard servers?',
            a: 'The 128-core RISC-V platform delivers **2.1x higher performance-per-watt** compared to current x86 servers in sparse linear algebra and neural inference workloads, primarily due to out-of-order custom vector units on the 3nm node [02:15].',
            model: 'gemini-3.8-flash',
            sources: [
              { uri: 'https://riscv.org/specifications', title: 'RISC-V Datacenter Benchmarks' },
              { uri: 'https://semianalysis.com/riscv-efficiency', title: 'SemiAnalysis Architecture Analysis' }
            ]
          }
        ]
      };
      try {
        MOCK_VIDEOS.forEach((v) => {
          const raw = localStorage.getItem('yt_summariser_chat_' + v.id);
          if (raw !== null) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) initial[v.id] = parsed;
          }
        });
      } catch {}
      return initial;
    })()
  );

  const persistChatTurns = (videoId: string, nextTurns: ChatTurn[]) => {
    const res = saveSimChatTurns(getStorage(), videoId, nextTurns, Object.keys(openWindowsRef.current));
    if (!res.ok && res.reason === 'quota_exceeded') {
      showTtsToast('Browser storage full — chat kept in open window only.', videoId);
      announceLive('Browser storage full while saving follow-up chat');
    }
  };

  const [composerText, setComposerText] = createSignal<{ [id: string]: string }>({});
  const [composerModel, setComposerModel] = createSignal<{ [id: string]: string }>({});
  const [simFollowUpUnavailable, setSimFollowUpUnavailable] = createSignal<Record<string, boolean>>({});
  const [simFollowUpErrorKind, setSimFollowUpErrorKind] = createSignal<Record<string, FollowUpSimulatedErrorKind>>({});
  const [followUpErrorState, setFollowUpErrorState] = createSignal<Record<string, FollowUpErrorBannerState | null>>({});
  const [modelCooldowns, setModelCooldowns] = createSignal<Record<string, boolean>>({});
  const [followUpFallbackNote, setFollowUpFallbackNote] = createSignal<Record<string, string | null>>({});
  const [followUpMode, setFollowUpMode] = createSignal<Record<string, 'standard' | 'live'>>({});
  const [liveSessionActive, setLiveSessionActive] = createSignal<Record<string, boolean>>({});
  const translate = useSimTranslate({
    openWindowsRef, isMountedRef, translateTimersRef, translateSeqRef,
    translateTargetLang, translateModel, showTtsToast, announceLive, getStorage
  });
  const [composerGSearch, setComposerGSearch] = createSignal<{ [id: string]: boolean }>({});
  const [composerGMaps, setComposerGMaps] = createSignal<{ [id: string]: boolean }>({});
  const [isRecordingVoice, setIsRecordingVoice] = createSignal<{ [id: string]: boolean }>({});
  const [isAnsweringFollowUp, setIsAnsweringFollowUp] = createSignal<{ [id: string]: boolean }>({});
  const followUpInFlightRef = { current: {} as Record<string, boolean> };
  const [regeneratingTurnIdx, setRegeneratingTurnIdx] = createSignal<Record<string, number | null>>({});

  const { handleSendFollowUp, handleEditAndRegenerateTurn } = createFollowUpRunner({
    openWindowsRef, isMountedRef, followUpTimersRef, followUpSeqRef, followUpInFlightRef,
    liveFollowUpModel, windowModels, setWindowModels, composerText, setComposerText,
    composerModel, setComposerModel, followUpMode, modelCooldowns, setModelCooldowns,
    simFollowUpUnavailable, simFollowUpErrorKind, setSimFollowUpErrorKind,
    composerGSearch, composerGMaps, isAnsweringFollowUp, setIsAnsweringFollowUp,
    setFollowUpErrorState, setFollowUpFallbackNote, setRegeneratingTurnIdx,
    setConversationTurns, persistChatTurns, showTtsToast, announceLive, getStorage
  });

  const handleRegenerateTurn = (videoId: string, turnIdx: number) => {
    const target = (conversationTurns()[videoId] || [])[turnIdx];
    if (!target) return;
    handleEditAndRegenerateTurn(videoId, turnIdx, getActiveFollowUpVersion(target).question);
  };

  const handleStepTurnVersion = (videoId: string, turnIdx: number, delta: number) => {
    setConversationTurns((prev) => {
      const list = [...(prev[videoId] || [])];
      const target = list[turnIdx];
      if (!target) return prev;
      list[turnIdx] = { ...target, ...stepFollowUpTurnVersion(target, delta) };
      persistChatTurns(videoId, list);
      return { ...prev, [videoId]: list };
    });
  };

  const handleDeleteFollowUpTurn = (videoId: string, turnIdx: number) => {
    setConversationTurns((prev) => {
      const nextList = deleteFollowUpTurnAtIndex(prev[videoId] || [], turnIdx) as unknown as ChatTurn[];
      persistChatTurns(videoId, nextList);
      return { ...prev, [videoId]: nextList };
    });
    showTtsToast('Deleted message from chat history', videoId);
    announceLive('Deleted follow-up message');
  };

  const handleClearFollowUpHistory = (videoId: string) => {
    const empty = clearFollowUpTurns() as unknown as ChatTurn[];
    persistChatTurns(videoId, empty);
    setConversationTurns((prev) => ({ ...prev, [videoId]: empty }));
    showTtsToast('Cleared follow-up chat history', videoId);
    announceLive('Cleared all follow-up chat history for this video');
  };

  const handleChangeFollowUpMode = (videoId: string, nextMode: 'standard' | 'live') => {
    setFollowUpMode((prev) => ({ ...prev, [videoId]: nextMode }));
    setComposerModel((prev) => ({ ...prev, [videoId]: nextMode === 'live' ? liveFollowUpModel() : 'gemini-3.8-flash' }));
  };

  const handleToggleLiveSession = (videoId: string) => {
    setLiveSessionActive((prev) => {
      const next = !prev[videoId];
      showTtsToast(next ? `Live Conversation session started (${liveFollowUpModel()})` : 'Live Conversation session ended', videoId);
      return { ...prev, [videoId]: next };
    });
  };

  const handleRetryFollowUpError = (videoId: string) => {
    const err = followUpErrorState()[videoId];
    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
    if (err?.pendingQuestion) handleSendFollowUp(videoId, err.pendingQuestion, composerModel()[videoId] || err.model);
  };

  const handleTryNextFollowUpModel = (videoId: string) => {
    const err = followUpErrorState()[videoId];
    const curM = composerModel()[videoId] || err?.model || 'gemini-3.8-flash';
    const nextM = FREE_TEXT_MODELS.find((m) => m !== curM && !modelCooldowns()[m]) || 'gemini-3.5-flash-lite';
    setComposerModel((prev) => ({ ...prev, [videoId]: nextM }));
    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
    if (err?.pendingQuestion) handleSendFollowUp(videoId, err.pendingQuestion, nextM);
  };

  const handleResetModelCooldowns = (videoId: string) => {
    setModelCooldowns({});
    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
    showTtsToast('Model cooldowns reset', videoId);
  };

  const handleChangeComposerText = (videoId: string, text: string) => {
    setComposerText((prev) => ({ ...prev, [videoId]: text }));
    saveSimDraft(getStorage(), videoId, text, Object.keys(openWindowsRef.current));
  };

  const handleSelectComposerModel = (videoId: string, modelId: string) => {
    setComposerModel((prev) => ({ ...prev, [videoId]: modelId }));
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
  };

  return {
    conversationTurns, setConversationTurns,
    composerText, setComposerText,
    composerModel, setComposerModel,
    simFollowUpUnavailable, setSimFollowUpUnavailable,
    simFollowUpErrorKind, setSimFollowUpErrorKind,
    followUpErrorState, modelCooldowns, followUpFallbackNote, followUpMode, liveSessionActive,
    windowTranslateTargetLang: translate.windowTranslateTargetLang,
    setWindowTranslateTargetLang: translate.setWindowTranslateTargetLang,
    translationsMap: translate.translationsMap,
    setTranslationsMap: translate.setTranslationsMap,
    translationsMapRef: translate.translationsMapRef,
    translatingMap: translate.translatingMap,
    setTranslatingMap: translate.setTranslatingMap,
    translatingLangMap: translate.translatingLangMap,
    setTranslatingLangMap: translate.setTranslatingLangMap,
    composerGSearch, setComposerGSearch,
    composerGMaps, setComposerGMaps,
    isRecordingVoice, setIsRecordingVoice,
    isAnsweringFollowUp, setIsAnsweringFollowUp,
    followUpInFlightRef,
    regeneratingTurnIdx, setRegeneratingTurnIdx,
    handleSendFollowUp, handleEditAndRegenerateTurn, handleRegenerateTurn,
    handleStepTurnVersion, handleDeleteFollowUpTurn, handleClearFollowUpHistory,
    handleChangeFollowUpMode, handleToggleLiveSession,
    handleRetryFollowUpError, handleTryNextFollowUpModel, handleResetModelCooldowns,
    handleChangeComposerText, handleSelectComposerModel,
    handleTranslateActive: translate.handleTranslateActive,
    handleToggleTranslationView: translate.handleToggleTranslationView
  };
}
