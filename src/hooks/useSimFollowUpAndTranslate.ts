import { createEffect, createSignal, type Accessor, type Setter } from 'solid-js';
import {
  FREE_TEXT_MODELS,
  FREE_TRANSCRIBE_MODELS,
  FREE_TRANSLATE_MODELS,
  appendFollowUpTurnVersion,
  classifyGeminiApiError,
  clearFollowUpTurns,
  deleteFollowUpTurnAtIndex,
  getActiveFollowUpVersion,
  isAsyncContextMatch,
  stepFollowUpTurnVersion
} from '../utils/userscript-helpers';
import { resolveSimulatedFollowUpOutcome } from '../utils/simulator-followup';
import {
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  saveSimChatTurns,
  saveSimDraft,
  type SimStorageLike
} from '../utils/simulator-storage';
import {
  MOCK_VIDEOS,
  type ChatTurn,
  type FollowUpSimulatedErrorKind,
  type MockVideo,
  type TranslationCacheEntry
} from '../components/SimulatorTypes';

export interface SimWindowFollowUpRef {
  mode: 'summary' | 'transcript' | 'podcast';
  source?: 'video' | 'text';
}

export interface SimulatedFollowUpOutcomeResult {
  q: string;
  a: string;
  model: string;
  mode: 'standard' | 'live';
  fallbackFrom?: string;
  sources?: ChatTurn['sources'];
  imageUri?: string;
}

export interface FollowUpErrorBannerState {
  kind: string;
  message: string;
  model: string;
  pendingQuestion: string;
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

function clearTimerMapEntry(
  mapObj: Record<string, ReturnType<typeof setTimeout>>,
  key: string
) {
  if (mapObj[key]) {
    clearTimeout(mapObj[key]);
    delete mapObj[key];
  }
}

export function useSimFollowUpAndTranslate(opts: UseSimFollowUpAndTranslateOptions) {
  const {
    openWindowsRef,
    isMountedRef,
    followUpTimersRef,
    followUpSeqRef,
    translateTimersRef,
    translateSeqRef,
    liveFollowUpModel,
    windowModels,
    setWindowModels,
    translateTargetLang,
    translateModel,
    showTtsToast,
    announceLive,
    getStorage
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
              {
                uri: 'https://semianalysis.com/riscv-efficiency',
                title: 'SemiAnalysis Architecture Analysis'
              }
            ]
          }
        ]
      };
      try {
        MOCK_VIDEOS.forEach((v) => {
          const raw = localStorage.getItem('yt_summariser_chat_' + v.id);
          if (raw !== null) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              initial[v.id] = parsed;
            }
          }
        });
      } catch {}
      return initial;
    })()
  );

  const persistChatTurns = (videoId: string, nextTurns: ChatTurn[]) => {
    const res = saveSimChatTurns(
      getStorage(),
      videoId,
      nextTurns,
      Object.keys(openWindowsRef.current)
    );
    if (!res.ok && res.reason === 'quota_exceeded') {
      showTtsToast('Browser storage full — chat kept in open window only.', videoId);
      announceLive('Browser storage full while saving follow-up chat');
    }
  };

  const [composerText, setComposerText] = createSignal<{ [id: string]: string }>({});
  const [composerModel, setComposerModel] = createSignal<{ [id: string]: string }>({});
  const [simFollowUpUnavailable, setSimFollowUpUnavailable] = createSignal<Record<string, boolean>>({});
  const [simFollowUpErrorKind, setSimFollowUpErrorKind] = createSignal<
    Record<string, FollowUpSimulatedErrorKind>
  >({});
  const [followUpErrorState, setFollowUpErrorState] = createSignal<
    Record<string, FollowUpErrorBannerState | null>
  >({});
  const [modelCooldowns, setModelCooldowns] = createSignal<Record<string, boolean>>({});
  const [followUpFallbackNote, setFollowUpFallbackNote] = createSignal<
    Record<string, string | null>
  >({});
  const [followUpMode, setFollowUpMode] = createSignal<Record<string, 'standard' | 'live'>>({});
  const [liveSessionActive, setLiveSessionActive] = createSignal<Record<string, boolean>>({});
  const [windowTranslateTargetLang, setWindowTranslateTargetLang] = createSignal<
    Record<string, string>
  >({});
  const [translationsMap, setTranslationsMap] = createSignal<Record<string, TranslationCacheEntry>>(
    {}
  );
  const [translatingMap, setTranslatingMap] = createSignal<Record<string, boolean>>({});
  const [translatingLangMap, setTranslatingLangMap] = createSignal<Record<string, string>>({});
  const [composerGSearch, setComposerGSearch] = createSignal<{ [id: string]: boolean }>({});
  const [composerGMaps, setComposerGMaps] = createSignal<{ [id: string]: boolean }>({});
  const [isRecordingVoice, setIsRecordingVoice] = createSignal<{ [id: string]: boolean }>({});
  const [isAnsweringFollowUp, setIsAnsweringFollowUp] = createSignal<{ [id: string]: boolean }>({});
  const followUpInFlightRef = { current: {} as Record<string, boolean> };
  const [regeneratingTurnIdx, setRegeneratingTurnIdx] = createSignal<
    Record<string, number | null>
  >({});

  const translationsMapRef = { current: {} as Record<string, TranslationCacheEntry> };
  createEffect(() => {
    translationsMapRef.current = translationsMap();
  });

  const buildSimulatedFollowUpOutcome = (
    videoId: string,
    questionText: string,
    preferredModel: string,
    modeOverride?: 'standard' | 'live'
  ): SimulatedFollowUpOutcomeResult => {
    const activeMode = modeOverride || followUpMode()[videoId] || 'standard';
    const outcome = resolveSimulatedFollowUpOutcome({
      videoId,
      questionText,
      preferredModel,
      activeMode,
      modelCooldowns: modelCooldowns(),
      simulateUnavailable: Boolean(simFollowUpUnavailable()[videoId]),
      useGSearch: composerGSearch()[videoId] !== false,
      useGMaps: composerGMaps()[videoId] === true
    });

    if (outcome.fallbackBanner) {
      setComposerModel((prev) => ({ ...prev, [videoId]: outcome.model }));
      if ((windowModels()[videoId] || 'gemini-3.8-flash') === preferredModel) {
        setWindowModels((prev) => ({ ...prev, [videoId]: outcome.model }));
      }
      setFollowUpFallbackNote((prev) => ({ ...prev, [videoId]: outcome.fallbackBanner }));
      announceLive(outcome.fallbackBanner);
    } else {
      setFollowUpFallbackNote((prev) => ({ ...prev, [videoId]: null }));
    }

    return {
      q: outcome.q,
      a: outcome.a,
      model: outcome.model,
      mode: outcome.mode,
      fallbackFrom: outcome.fallbackFrom,
      sources: outcome.sources,
      imageUri: outcome.imageUri
    };
  };

  const handleSendFollowUp = (videoId: string, overrideQuestion?: string, overrideModel?: string) => {
    if (isAnsweringFollowUp()[videoId] || followUpInFlightRef.current[videoId]) return;
    const rawQ = overrideQuestion !== undefined ? overrideQuestion : composerText()[videoId] || '';
    const q = rawQ.trim();
    if (!q) return;

    const activeMode = followUpMode()[videoId] || 'standard';
    const selectedModel =
      overrideModel ||
      composerModel()[videoId] ||
      (activeMode === 'live' ? liveFollowUpModel() : windowModels()[videoId] || 'gemini-3.8-flash');

    const simErrKind = simFollowUpErrorKind()[videoId] || 'none';
    clearTimerMapEntry(followUpTimersRef.current, videoId);
    const opSeq = (followUpSeqRef.current[videoId] = (followUpSeqRef.current[videoId] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getStorage(), videoId);
    followUpInFlightRef.current[videoId] = true;
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
    setIsAnsweringFollowUp((prev) => ({ ...prev, [videoId]: true }));

    followUpTimersRef.current[videoId] = setTimeout(() => {
      delete followUpTimersRef.current[videoId];
      if (
        !isMountedRef.current ||
        followUpSeqRef.current[videoId] !== opSeq ||
        !openWindowsRef.current[videoId] ||
        isSimCacheWriteSuppressed(
          getStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        )
      ) {
        return;
      }
      if (simErrKind === 'rate_limit' || simErrKind === 'quota_exhausted') {
        const classified = classifyGeminiApiError(
          429,
          simErrKind === 'rate_limit'
            ? 'Rate limit per minute exceeded for this model; retry in 5s.'
            : 'Daily plan quota exhausted for this tier.'
        );
        if (classified.shouldCooldownModel && simErrKind === 'quota_exhausted') {
          setModelCooldowns((prev) => ({ ...prev, [selectedModel]: true }));
        }
        setComposerText((prev) => ({ ...prev, [videoId]: prev[videoId] || q }));
        setFollowUpErrorState((prev) => ({
          ...prev,
          [videoId]: {
            kind: classified.kind,
            message: classified.userFriendlyMessage,
            model: selectedModel,
            pendingQuestion: q
          }
        }));
        followUpInFlightRef.current[videoId] = false;
        setIsAnsweringFollowUp((prev) => ({ ...prev, [videoId]: false }));
        announceLive(`${classified.kind}: ${classified.userFriendlyMessage}`);
        return;
      }

      saveSimDraft(getStorage(), videoId, '', Object.keys(openWindowsRef.current));
      setComposerText((prev) => ({ ...prev, [videoId]: '' }));

      const outcome = buildSimulatedFollowUpOutcome(videoId, q, selectedModel, activeMode);
      let notePrefix = '';
      if (simErrKind === 'tool_limit') {
        const classified = classifyGeminiApiError(429, 'SearchGroundingToolQuota exceeded');
        if (classified.shouldDropTools) {
          setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
          notePrefix =
            'Note: Search grounding tool hit its limit; answered directly without marking the model offline.\n\n';
          setFollowUpFallbackNote((prev) => ({
            ...prev,
            [videoId]: 'Search grounding limit bypassed — answered cleanly using video context.'
          }));
        }
      }
      const finalAnswer = notePrefix + outcome.a;
      const initialTurn: ChatTurn = {
        q: outcome.q,
        a: finalAnswer,
        model: outcome.model,
        mode: outcome.mode,
        fallbackFrom: outcome.fallbackFrom,
        versions: [
          {
            question: outcome.q,
            answer: finalAnswer,
            model: outcome.model,
            ...(outcome.fallbackFrom ? { fallbackFrom: outcome.fallbackFrom } : {}),
            createdAt: Date.now()
          }
        ],
        activeVersionIndex: 0,
        sources: outcome.sources,
        imageUri: outcome.imageUri
      };
      setConversationTurns((prev) => {
        const nextList = [...(prev[videoId] || []), initialTurn];
        persistChatTurns(videoId, nextList);
        return { ...prev, [videoId]: nextList };
      });
      followUpInFlightRef.current[videoId] = false;
      setIsAnsweringFollowUp((prev) => ({ ...prev, [videoId]: false }));
    }, 220);
  };

  const handleEditAndRegenerateTurn = (
    videoId: string,
    turnIdx: number,
    editedQuestion: string
  ) => {
    const cleanQ = editedQuestion.trim();
    if (!cleanQ || !openWindowsRef.current[videoId]) return;
    const regenKey = `${videoId}::regen`;
    clearTimerMapEntry(followUpTimersRef.current, regenKey);
    const opSeq = (followUpSeqRef.current[videoId] = (followUpSeqRef.current[videoId] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getStorage(), videoId);
    setRegeneratingTurnIdx((prev) => ({ ...prev, [videoId]: turnIdx }));
    const chosenModel = composerModel()[videoId] || windowModels()[videoId] || 'gemini-3.8-flash';

    followUpTimersRef.current[regenKey] = setTimeout(() => {
      delete followUpTimersRef.current[regenKey];
      if (
        !isMountedRef.current ||
        followUpSeqRef.current[videoId] !== opSeq ||
        !openWindowsRef.current[videoId] ||
        isSimCacheWriteSuppressed(
          getStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        )
      ) {
        return;
      }
      const outcome = buildSimulatedFollowUpOutcome(videoId, cleanQ, chosenModel);
      setConversationTurns((prev) => {
        const list = [...(prev[videoId] || [])];
        const target = list[turnIdx];
        if (!target) return prev;
        const appended = appendFollowUpTurnVersion(target, {
          question: outcome.q,
          answer: outcome.a,
          model: outcome.model,
          ...(outcome.fallbackFrom ? { fallbackFrom: outcome.fallbackFrom } : {}),
          createdAt: Date.now()
        });
        list[turnIdx] = {
          ...target,
          ...appended,
          fallbackFrom: outcome.fallbackFrom,
          sources: outcome.sources || target.sources,
          imageUri: outcome.imageUri ?? target.imageUri
        };
        persistChatTurns(videoId, list);
        return { ...prev, [videoId]: list };
      });
      setRegeneratingTurnIdx((prev) => ({ ...prev, [videoId]: null }));
      showTtsToast(`Regenerated answer (${chosenModel})`, videoId);
      announceLive(`Updated question and regenerated answer with ${chosenModel}`);
    }, 260);
  };

  const handleRegenerateTurn = (videoId: string, turnIdx: number) => {
    const target = (conversationTurns()[videoId] || [])[turnIdx];
    if (!target) return;
    const activeVer = getActiveFollowUpVersion(target);
    handleEditAndRegenerateTurn(videoId, turnIdx, activeVer.question);
  };

  const handleStepTurnVersion = (videoId: string, turnIdx: number, delta: number) => {
    setConversationTurns((prev) => {
      const list = [...(prev[videoId] || [])];
      const target = list[turnIdx];
      if (!target) return prev;
      const stepped = stepFollowUpTurnVersion(target, delta);
      list[turnIdx] = { ...target, ...stepped };
      persistChatTurns(videoId, list);
      return { ...prev, [videoId]: list };
    });
  };

  const handleDeleteFollowUpTurn = (videoId: string, turnIdx: number) => {
    setConversationTurns((prev) => {
      const nextList = deleteFollowUpTurnAtIndex(
        prev[videoId] || [],
        turnIdx
      ) as unknown as ChatTurn[];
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
    setComposerModel((prev) => ({
      ...prev,
      [videoId]: nextMode === 'live' ? liveFollowUpModel() : 'gemini-3.8-flash'
    }));
  };

  const handleToggleLiveSession = (videoId: string) => {
    setLiveSessionActive((prev) => {
      const next = !prev[videoId];
      showTtsToast(
        next
          ? `Live Conversation session started (${liveFollowUpModel()})`
          : 'Live Conversation session ended',
        videoId
      );
      return { ...prev, [videoId]: next };
    });
  };

  const handleRetryFollowUpError = (videoId: string) => {
    const err = followUpErrorState()[videoId];
    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
    if (err?.pendingQuestion) {
      handleSendFollowUp(videoId, err.pendingQuestion, composerModel()[videoId] || err.model);
    }
  };

  const handleTryNextFollowUpModel = (videoId: string) => {
    const err = followUpErrorState()[videoId];
    const curM = composerModel()[videoId] || err?.model || 'gemini-3.8-flash';
    const nextM =
      FREE_TEXT_MODELS.find((m) => m !== curM && !modelCooldowns()[m]) || 'gemini-3.5-flash-lite';
    setComposerModel((prev) => ({ ...prev, [videoId]: nextM }));
    setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: 'none' }));
    setFollowUpErrorState((prev) => ({ ...prev, [videoId]: null }));
    if (err?.pendingQuestion) {
      handleSendFollowUp(videoId, err.pendingQuestion, nextM);
    }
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

  const handleTranslateActive = (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => {
    if (mode === 'podcast') return;
    const videoId = video.id;
    const activeWin = openWindowsRef.current[videoId];
    if (!activeWin) return;
    const key = `${videoId}::${mode}`;
    const lang = windowTranslateTargetLang()[videoId] || translateTargetLang() || 'Spanish';
    const rawText = mode === 'transcript' ? video.transcript : video.summary;
    const expectedSource = activeWin.source || 'video';
    const chosenModel =
      mode === 'transcript'
        ? FREE_TRANSCRIBE_MODELS[2]
        : translateModel() || FREE_TRANSLATE_MODELS[0];

    clearTimerMapEntry(translateTimersRef.current, key);
    const opSeq = (translateSeqRef.current[key] = (translateSeqRef.current[key] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getStorage(), videoId);
    setTranslatingMap((prev) => ({ ...prev, [key]: true }));
    setTranslatingLangMap((prev) => ({ ...prev, [key]: lang }));

    translateTimersRef.current[key] = setTimeout(() => {
      delete translateTimersRef.current[key];
      const liveWin = openWindowsRef.current[videoId];
      if (
        !isMountedRef.current ||
        isSimCacheWriteSuppressed(
          getStorage(),
          videoId,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        ) ||
        !isAsyncContextMatch(
          {
            opSeq,
            videoId,
            mode,
            source: expectedSource,
            targetLang: lang
          },
          {
            closed: !liveWin,
            opSeq: translateSeqRef.current[key],
            videoId,
            mode: liveWin?.mode,
            source: liveWin?.source,
            targetLang: lang
          }
        )
      ) {
        return;
      }

      const translatedLines = rawText
        .split('\n')
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed || /^\[\[(?:FRAME|IMG|IMAGE|GEN)\b/i.test(trimmed)) return line;
          const tsMatch = /^(\[(?:\d{1,2}:)?\d{1,2}:\d{2}\])\s*(.*)$/.exec(trimmed);
          if (tsMatch) {
            return `${tsMatch[1]} [${lang}] ${tsMatch[2]}`;
          }
          if (/^#{1,6}\s+/.test(trimmed)) {
            return trimmed.replace(/^(#{1,6}\s+)/, `$1[${lang}] `);
          }
          return `[${lang}] ${line}`;
        })
        .join('\n');

      setTranslationsMap((prev) => ({
        ...prev,
        [key]: {
          text: translatedLines,
          targetLanguage: lang,
          model: chosenModel,
          showTranslated: true
        }
      }));
      setTranslatingMap((prev) => ({ ...prev, [key]: false }));
      setTranslatingLangMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      showTtsToast(`Translated ${mode} to ${lang} (${chosenModel})`, videoId);
      announceLive(`Translated ${mode} into ${lang}`);
    }, 180);
  };

  const handleToggleTranslationView = (videoId: string, mode: 'summary' | 'transcript' | 'podcast') => {
    const key = `${videoId}::${mode}`;
    setTranslationsMap((prev) => {
      const existing = prev[key];
      if (!existing) return prev;
      return {
        ...prev,
        [key]: { ...existing, showTranslated: !existing.showTranslated }
      };
    });
  };

  return {
    conversationTurns,
    setConversationTurns,
    composerText,
    setComposerText,
    composerModel,
    setComposerModel,
    simFollowUpUnavailable,
    setSimFollowUpUnavailable,
    simFollowUpErrorKind,
    setSimFollowUpErrorKind,
    followUpErrorState,
    modelCooldowns,
    followUpFallbackNote,
    followUpMode,
    liveSessionActive,
    windowTranslateTargetLang,
    setWindowTranslateTargetLang,
    translationsMap,
    setTranslationsMap,
    translationsMapRef,
    translatingMap,
    setTranslatingMap,
    translatingLangMap,
    setTranslatingLangMap,
    composerGSearch,
    setComposerGSearch,
    composerGMaps,
    setComposerGMaps,
    isRecordingVoice,
    setIsRecordingVoice,
    isAnsweringFollowUp,
    setIsAnsweringFollowUp,
    followUpInFlightRef,
    regeneratingTurnIdx,
    setRegeneratingTurnIdx,
    handleSendFollowUp,
    handleEditAndRegenerateTurn,
    handleRegenerateTurn,
    handleStepTurnVersion,
    handleDeleteFollowUpTurn,
    handleClearFollowUpHistory,
    handleChangeFollowUpMode,
    handleToggleLiveSession,
    handleRetryFollowUpError,
    handleTryNextFollowUpModel,
    handleResetModelCooldowns,
    handleChangeComposerText,
    handleSelectComposerModel,
    handleTranslateActive,
    handleToggleTranslationView
  };
}
