import { createEffect, createSignal, type Accessor } from 'solid-js';
import {
  FREE_TRANSCRIBE_MODELS,
  FREE_TRANSLATE_MODELS,
  isAsyncContextMatch
} from '../utils/userscript-helpers';
import {
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  type SimStorageLike
} from '../utils/simulator-storage';
import type { MockVideo, TranslationCacheEntry } from '../components/SimulatorTypes';
import type { SimWindowFollowUpRef } from './useSimFollowUpAndTranslate';

export interface UseSimTranslateOptions {
  openWindowsRef: { current: Record<string, SimWindowFollowUpRef | undefined> };
  isMountedRef: { current: boolean };
  translateTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  translateSeqRef: { current: Record<string, number> };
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

export function useSimTranslate(opts: UseSimTranslateOptions) {
  const {
    openWindowsRef,
    isMountedRef,
    translateTimersRef,
    translateSeqRef,
    translateTargetLang,
    translateModel,
    showTtsToast,
    announceLive,
    getStorage
  } = opts;

  const [windowTranslateTargetLang, setWindowTranslateTargetLang] = createSignal<
    Record<string, string>
  >({});
  const [translationsMap, setTranslationsMap] = createSignal<Record<string, TranslationCacheEntry>>(
    {}
  );
  const [translatingMap, setTranslatingMap] = createSignal<Record<string, boolean>>({});
  const [translatingLangMap, setTranslatingLangMap] = createSignal<Record<string, string>>({});

  const translationsMapRef = { current: {} as Record<string, TranslationCacheEntry> };
  createEffect(() => {
    translationsMapRef.current = translationsMap();
  });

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
    windowTranslateTargetLang,
    setWindowTranslateTargetLang,
    translationsMap,
    setTranslationsMap,
    translationsMapRef,
    translatingMap,
    setTranslatingMap,
    translatingLangMap,
    setTranslatingLangMap,
    handleTranslateActive,
    handleToggleTranslationView
  };
}
