import type { Accessor, Setter } from 'solid-js';
import {
  appendFollowUpTurnVersion,
  classifyGeminiApiError
} from '../../utils/userscript-helpers';
import { resolveSimulatedFollowUpOutcome } from '../../utils/simulator-followup';
import {
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  saveSimDraft,
  type SimStorageLike
} from '../../utils/simulator-storage';
import type { ChatTurn, FollowUpSimulatedErrorKind } from '../../components/SimulatorTypes';

export interface FollowUpErrorBannerState {
  kind: string;
  message: string;
  model: string;
  pendingQuestion: string;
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

export function clearTimerMapEntry(
  mapObj: Record<string, ReturnType<typeof setTimeout>>,
  key: string
) {
  if (mapObj[key]) {
    clearTimeout(mapObj[key]);
    delete mapObj[key];
  }
}

export interface FollowUpRunnerDeps {
  openWindowsRef: { current: Record<string, { mode: string; source?: string } | undefined> };
  isMountedRef: { current: boolean };
  followUpTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  followUpSeqRef: { current: Record<string, number> };
  followUpInFlightRef: { current: Record<string, boolean> };
  liveFollowUpModel: Accessor<string>;
  windowModels: Accessor<Record<string, string>>;
  setWindowModels: Setter<Record<string, string>>;
  composerText: Accessor<{ [id: string]: string }>;
  setComposerText: Setter<{ [id: string]: string }>;
  composerModel: Accessor<{ [id: string]: string }>;
  setComposerModel: Setter<{ [id: string]: string }>;
  followUpMode: Accessor<Record<string, 'standard' | 'live'>>;
  modelCooldowns: Accessor<Record<string, boolean>>;
  setModelCooldowns: Setter<Record<string, boolean>>;
  simFollowUpUnavailable: Accessor<Record<string, boolean>>;
  simFollowUpErrorKind: Accessor<Record<string, FollowUpSimulatedErrorKind>>;
  setSimFollowUpErrorKind: Setter<Record<string, FollowUpSimulatedErrorKind>>;
  composerGSearch: Accessor<{ [id: string]: boolean }>;
  composerGMaps: Accessor<{ [id: string]: boolean }>;
  isAnsweringFollowUp: Accessor<{ [id: string]: boolean }>;
  setIsAnsweringFollowUp: Setter<{ [id: string]: boolean }>;
  setFollowUpErrorState: Setter<Record<string, FollowUpErrorBannerState | null>>;
  setFollowUpFallbackNote: Setter<Record<string, string | null>>;
  setRegeneratingTurnIdx: Setter<Record<string, number | null>>;
  setConversationTurns: Setter<{ [id: string]: ChatTurn[] }>;
  persistChatTurns: (videoId: string, nextTurns: ChatTurn[]) => void;
  showTtsToast: (msg: string, videoId?: string) => void;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
}

export function createFollowUpRunner(deps: FollowUpRunnerDeps) {
  const {
    openWindowsRef, isMountedRef, followUpTimersRef, followUpSeqRef, followUpInFlightRef,
    liveFollowUpModel, windowModels, setWindowModels, composerText, setComposerText,
    composerModel, setComposerModel, followUpMode, modelCooldowns, setModelCooldowns,
    simFollowUpUnavailable, simFollowUpErrorKind, setSimFollowUpErrorKind,
    composerGSearch, composerGMaps, isAnsweringFollowUp, setIsAnsweringFollowUp,
    setFollowUpErrorState, setFollowUpFallbackNote, setRegeneratingTurnIdx,
    setConversationTurns, persistChatTurns, showTtsToast, announceLive, getStorage
  } = deps;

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
      q: outcome.q, a: outcome.a, model: outcome.model, mode: outcome.mode,
      fallbackFrom: outcome.fallbackFrom, sources: outcome.sources, imageUri: outcome.imageUri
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
        !isMountedRef.current || followUpSeqRef.current[videoId] !== opSeq ||
        !openWindowsRef.current[videoId] ||
        isSimCacheWriteSuppressed(getStorage(), videoId, cacheAsyncToken.cacheEpoch, cacheAsyncToken.videoEpoch, Object.keys(openWindowsRef.current))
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
          [videoId]: { kind: classified.kind, message: classified.userFriendlyMessage, model: selectedModel, pendingQuestion: q }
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
        q: outcome.q, a: finalAnswer, model: outcome.model, mode: outcome.mode,
        fallbackFrom: outcome.fallbackFrom,
        versions: [{
          question: outcome.q, answer: finalAnswer, model: outcome.model,
          ...(outcome.fallbackFrom ? { fallbackFrom: outcome.fallbackFrom } : {}),
          createdAt: Date.now()
        }],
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
    clearTimerMapEntry(followUpTimersRef.current, regenKey);
    const opSeq = (followUpSeqRef.current[videoId] = (followUpSeqRef.current[videoId] || 0) + 1);
    const cacheAsyncToken = captureSimCacheAsyncToken(getStorage(), videoId);
    setRegeneratingTurnIdx((prev) => ({ ...prev, [videoId]: turnIdx }));
    const chosenModel = composerModel()[videoId] || windowModels()[videoId] || 'gemini-3.8-flash';

    followUpTimersRef.current[regenKey] = setTimeout(() => {
      delete followUpTimersRef.current[regenKey];
      if (
        !isMountedRef.current || followUpSeqRef.current[videoId] !== opSeq ||
        !openWindowsRef.current[videoId] ||
        isSimCacheWriteSuppressed(getStorage(), videoId, cacheAsyncToken.cacheEpoch, cacheAsyncToken.videoEpoch, Object.keys(openWindowsRef.current))
      ) {
        return;
      }
      const outcome = buildSimulatedFollowUpOutcome(videoId, cleanQ, chosenModel);
      setConversationTurns((prev) => {
        const list = [...(prev[videoId] || [])];
        const target = list[turnIdx];
        if (!target) return prev;
        const appended = appendFollowUpTurnVersion(target, {
          question: outcome.q, answer: outcome.a, model: outcome.model,
          ...(outcome.fallbackFrom ? { fallbackFrom: outcome.fallbackFrom } : {}),
          createdAt: Date.now()
        });
        list[turnIdx] = {
          ...target, ...appended,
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

  return { buildSimulatedFollowUpOutcome, handleSendFollowUp, handleEditAndRegenerateTurn };
}
