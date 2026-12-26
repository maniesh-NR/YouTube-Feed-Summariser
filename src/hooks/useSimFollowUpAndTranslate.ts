import { type Accessor, type Setter } from 'solid-js';
import {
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
import {
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  saveSimDraft,
  type SimStorageLike
} from '../utils/simulator-storage';
import type {
  ChatTurn,
  FollowUpSimulatedErrorKind,
  MockVideo,
  TranslationCacheEntry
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

export interface UseSimFollowUpAndTranslateOptions {
  openWindowsRef: { current: Record<string, SimWindowFollowUpRef | undefined> };
  isMountedRef: { current: boolean };
  followUpTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  followUpSeqRef: { current: Record<string, number> };
  followUpInFlightRef: { current: Record<string, boolean> };
  translateTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  translateSeqRef: { current: Record<string, number> };
  isAnsweringFollowUp: Accessor<Record<string, boolean>>;
  setIsAnsweringFollowUp: Setter<Record<string, boolean>>;
  composerText: Accessor<Record<string, string>>;
  setComposerText: Setter<Record<string, string>>;
  followUpMode: Accessor<Record<string, 'standard' | 'live'>>;
  composerModel: Accessor<Record<string, string>>;
  liveFollowUpModel: Accessor<string>;
  windowModels: Accessor<Record<string, string>>;
  simFollowUpErrorKind: Accessor<Record<string, FollowUpSimulatedErrorKind>>;
  setSimFollowUpErrorKind: Setter<Record<string, FollowUpSimulatedErrorKind>>;
  setFollowUpErrorState: Setter<
    Record<
      string,
      {
        kind: string;
        message: string;
        model: string;
        pendingQuestion: string;
      } | null
    >
  >;
  setModelCooldowns: Setter<Record<string, boolean>>;
  setFollowUpFallbackNote: Setter<Record<string, string | null>>;
  conversationTurns: Accessor<Record<string, ChatTurn[]>>;
  setConversationTurns: Setter<Record<string, ChatTurn[]>>;
  setRegeneratingTurnIdx: Setter<Record<string, number | null>>;
  windowTranslateTargetLang: Accessor<Record<string, string>>;
  translateTargetLang: Accessor<string>;
  translateModel: Accessor<string>;
  setTranslatingMap: Setter<Record<string, boolean>>;
  setTranslatingLangMap: Setter<Record<string, string>>;
  setTranslationsMap: Setter<Record<string, TranslationCacheEntry>>;
  clearTimerMapKey: (mapObj: Record<string, ReturnType<typeof setTimeout>>, key: string) => void;
  buildSimulatedFollowUpOutcome: (
    videoId: string,
    questionText: string,
    preferredModel: string,
    modeOverride?: 'standard' | 'live'
  ) => SimulatedFollowUpOutcomeResult;
  persistChatTurns: (videoId: string, turns: ChatTurn[]) => void;
  showTtsToast: (msg: string, videoId?: string) => void;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
}

export function useSimFollowUpAndTranslate(opts: UseSimFollowUpAndTranslateOptions) {
  const {
    openWindowsRef,
    isMountedRef,
    followUpTimersRef,
    followUpSeqRef,
    followUpInFlightRef,
    translateTimersRef,
    translateSeqRef,
    isAnsweringFollowUp,
    setIsAnsweringFollowUp,
    composerText,
    setComposerText,
    followUpMode,
    composerModel,
    liveFollowUpModel,
    windowModels,
    simFollowUpErrorKind,
    setSimFollowUpErrorKind,
    setFollowUpErrorState,
    setModelCooldowns,
    setFollowUpFallbackNote,
    conversationTurns,
    setConversationTurns,
    setRegeneratingTurnIdx,
    windowTranslateTargetLang,
    translateTargetLang,
    translateModel,
    setTranslatingMap,
    setTranslatingLangMap,
    setTranslationsMap,
    clearTimerMapKey,
    buildSimulatedFollowUpOutcome,
    persistChatTurns,
    showTtsToast,
    announceLive,
    getStorage
  } = opts;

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
    clearTimerMapKey(followUpTimersRef.current, videoId);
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
          notePrefix = 'Note: Search grounding tool hit its limit; answered directly without marking the model offline.\n\n';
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

  const handleEditAndRegenerateTurn = (videoId: string, turnIdx: number, editedQuestion: string) => {
    const cleanQ = editedQuestion.trim();
    if (!cleanQ || !openWindowsRef.current[videoId]) return;
    const regenKey = `${videoId}::regen`;
    clearTimerMapKey(followUpTimersRef.current, regenKey);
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

    clearTimerMapKey(translateTimersRef.current, key);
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

  return {
    handleSendFollowUp,
    handleEditAndRegenerateTurn,
    handleRegenerateTurn,
    handleStepTurnVersion,
    handleDeleteFollowUpTurn,
    handleClearFollowUpHistory,
    handleTranslateActive
  };
}
