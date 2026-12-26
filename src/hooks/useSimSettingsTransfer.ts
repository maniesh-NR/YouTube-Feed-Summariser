import { type Accessor, type Setter } from 'solid-js';
import { computeDefaultSettingsBounds } from '../utils/simulator-title-synth';
import { safeSimRemove, safeSimSetString, type SimStorageLike } from '../utils/simulator-storage';
import {
  DEFAULT_GENERATED_TEXT_PREFS,
  DEFAULT_UI_FORMATTING_PREFS,
  FREE_LIVE_MODELS,
  FREE_TRANSCRIBE_MODELS,
  FREE_TRANSLATE_MODELS,
  FREE_TTS_MODELS,
  buildDefaultPodcastHosts,
  buildSettingsExportPayload,
  mergeImportedApiKeys,
  parseSettingsImportPayload,
  type AltTitleGenerationMode,
  type AppThemeMode,
  type CustomVoiceProfile,
  type GeneratedTextFormattingPrefs,
  type HistoryPageScope,
  type HistoryTabVisibility,
  type PodcastHost,
  type PodcastSynthesisMode,
  type SummaryPersona,
  type UiFormattingPrefs,
  type VoiceInputEngine,
  type WindowBounds
} from '../utils/userscript-helpers';
import type { StoredApiKeyEntry, SummaryDefaultOpts } from '../components/SettingsModal';

export interface UseSimSettingsTransferOptions {
  defaultSummaryOpts: SummaryDefaultOpts;
  appThemeMode: Accessor<AppThemeMode>;
  setAppThemeMode: Setter<AppThemeMode>;
  handleSetAppThemeMode: (mode: AppThemeMode) => void;
  uiAccentColor: Accessor<string>;
  setUiAccentColor: Setter<string>;
  uiFormatting: Accessor<UiFormattingPrefs>;
  setUiFormatting: Setter<UiFormattingPrefs>;
  genFormatting: Accessor<GeneratedTextFormattingPrefs>;
  setGenFormatting: Setter<GeneratedTextFormattingPrefs>;
  defaultReadabilityTheme: Accessor<'system' | 'light' | 'sepia' | 'dark'>;
  setDefaultReadabilityTheme: Setter<'system' | 'light' | 'sepia' | 'dark'>;
  defaultSyncYouTubeTheme: Accessor<boolean>;
  setDefaultSyncYouTubeTheme: Setter<boolean>;
  defaultSummaryModel: Accessor<string>;
  setDefaultSummaryModel: Setter<string>;
  defaultSummarySource: Accessor<'video' | 'text'>;
  setDefaultSummarySource: Setter<'video' | 'text'>;
  summaryPersona: Accessor<SummaryPersona>;
  handleSetDefaultSummaryPersona: (persona: SummaryPersona) => void;
  outputLanguage: Accessor<string>;
  setOutputLanguage: Setter<string>;
  autoStartSummary: Accessor<boolean>;
  setAutoStartSummary: Setter<boolean>;
  decisionCoordinatorEnabled: Accessor<boolean>;
  setDecisionCoordinatorEnabled: Setter<boolean>;
  setDecisionCoordinatorSessionUnavailable: Setter<boolean>;
  translateModel: Accessor<string>;
  setTranslateModel: Setter<string>;
  translateTargetLang: Accessor<string>;
  setTranslateTargetLang: Setter<string>;
  liveFollowUpModel: Accessor<string>;
  setLiveFollowUpModel: Setter<string>;
  summaryDefaults: Accessor<SummaryDefaultOpts>;
  setSummaryDefaults: Setter<SummaryDefaultOpts>;
  altTitleMode: Accessor<AltTitleGenerationMode>;
  handleSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  channelTitleRules: Accessor<Record<string, 'exempt' | 'force_ai'>>;
  setChannelTitleRules: Setter<Record<string, 'exempt' | 'force_ai'>>;
  defaultPodcastHostCount: Accessor<number>;
  setDefaultPodcastHostCount: Setter<number>;
  defaultPodcastHosts: Accessor<PodcastHost[]>;
  setDefaultPodcastHosts: Setter<PodcastHost[]>;
  podcastSynthesisMode: Accessor<PodcastSynthesisMode>;
  setPodcastSynthesisMode: Setter<PodcastSynthesisMode>;
  defaultPodcastRate: Accessor<number>;
  setDefaultPodcastRate: Setter<number>;
  continueAudioOnMinimize: Accessor<boolean>;
  setContinueAudioOnMinimize: Setter<boolean>;
  followAlong: Accessor<boolean>;
  setFollowAlong: Setter<boolean>;
  defaultSkipSilence: Accessor<boolean>;
  setDefaultSkipSilence: Setter<boolean>;
  voiceInputEngine: Accessor<VoiceInputEngine>;
  setVoiceInputEngine: Setter<VoiceInputEngine>;
  transcribeModel: Accessor<string>;
  setTranscribeModel: Setter<string>;
  translatedTranscriptEnabled: Accessor<boolean>;
  setTranslatedTranscriptEnabled: Setter<boolean>;
  selectedTtsModel: Accessor<string>;
  setSelectedTtsModel: Setter<string>;
  defaultTtsVoice: Accessor<string>;
  setDefaultTtsVoice: Setter<string>;
  defaultTtsRate: Accessor<number>;
  setDefaultTtsRate: Setter<number>;
  defaultTtsPitch: Accessor<number>;
  setDefaultTtsPitch: Setter<number>;
  defaultTtsVolume: Accessor<number>;
  setDefaultTtsVolume: Setter<number>;
  customVoiceProfiles: Accessor<CustomVoiceProfile[]>;
  setCustomVoiceProfiles: Setter<CustomVoiceProfile[]>;
  showHistoryBottomTab: Accessor<boolean>;
  setShowHistoryBottomTab: Setter<boolean>;
  historyPageScope: Accessor<HistoryPageScope>;
  setHistoryPageScope: Setter<HistoryPageScope>;
  historyTabVisibility: Accessor<HistoryTabVisibility>;
  setHistoryTabVisibility: Setter<HistoryTabVisibility>;
  customModels: Accessor<string[]>;
  setCustomModels: Setter<string[]>;
  simApiKeys: Accessor<StoredApiKeyEntry[]>;
  setSimApiKeys: Setter<StoredApiKeyEntry[]>;
  setSettingsBounds: Setter<WindowBounds>;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
}

export function useSimSettingsTransfer(opts: UseSimSettingsTransferOptions) {
  const handleResetAllSettings = () => {
    opts.setUiAccentColor('');
    opts.setContinueAudioOnMinimize(true);
    opts.setAppThemeMode('system');
    opts.setUiFormatting(DEFAULT_UI_FORMATTING_PREFS);
    opts.setGenFormatting(DEFAULT_GENERATED_TEXT_PREFS);
    opts.setDefaultReadabilityTheme('system');
    opts.setDefaultSyncYouTubeTheme(true);
    opts.setDefaultSummaryModel('gemini-3.8-flash');
    opts.setDefaultSummarySource('video');
    opts.handleSetDefaultSummaryPersona('executive');
    opts.setOutputLanguage('English');
    opts.setAutoStartSummary(true);
    opts.setSummaryDefaults(opts.defaultSummaryOpts);
    opts.handleSetAltTitleMode('on');
    opts.setChannelTitleRules({});
    safeSimRemove(opts.getStorage(), 'yt_channel_title_rules');
    opts.setDefaultPodcastHostCount(2);
    opts.setDefaultPodcastHosts(buildDefaultPodcastHosts(2));
    opts.setPodcastSynthesisMode('gemini_tts');
    opts.setDefaultPodcastRate(1.0);
    opts.setFollowAlong(true);
    safeSimSetString(opts.getStorage(), 'yt_follow_along', 'true');
    opts.setDefaultSkipSilence(true);
    opts.setVoiceInputEngine('browser');
    opts.setDefaultTtsVoice('ai:Kore');
    opts.setDefaultTtsRate(1.0);
    opts.setDefaultTtsPitch(1.0);
    opts.setDefaultTtsVolume(1.0);
    opts.setShowHistoryBottomTab(true);
    opts.setHistoryPageScope('all_pages');
    opts.setHistoryTabVisibility('always');
    opts.setCustomModels([]);
    opts.setDecisionCoordinatorEnabled(true);
    opts.setDecisionCoordinatorSessionUnavailable(false);
    opts.setTranscribeModel(FREE_TRANSCRIBE_MODELS[0]);
    opts.setTranslatedTranscriptEnabled(false);
    opts.setTranslateModel(FREE_TRANSLATE_MODELS[0]);
    opts.setTranslateTargetLang('Spanish');
    opts.setSelectedTtsModel(FREE_TTS_MODELS[0]);
    opts.setLiveFollowUpModel(FREE_LIVE_MODELS[0]);
    opts.setCustomVoiceProfiles([]);
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    opts.setSettingsBounds(computeDefaultSettingsBounds(vw, vh));
    opts.announceLive('All settings reset to factory defaults');
  };

  const handleBuildSettingsExportPayload = (includeApiKeys: boolean) => {
    return buildSettingsExportPayload(
      {
        appThemeMode: opts.appThemeMode(),
        uiAccentColor: opts.uiAccentColor(),
        uiFormatting: opts.uiFormatting(),
        genFormatting: opts.genFormatting(),
        defaultReadabilityTheme: opts.defaultReadabilityTheme(),
        syncYouTubeTheme: opts.defaultSyncYouTubeTheme(),
        defaultSummaryModel: opts.defaultSummaryModel(),
        defaultSummarySource: opts.defaultSummarySource(),
        summaryPersona: opts.summaryPersona(),
        outputLanguage: opts.outputLanguage(),
        autoStartSummary: opts.autoStartSummary(),
        decisionCoordinatorEnabled: opts.decisionCoordinatorEnabled(),
        translateModel: opts.translateModel(),
        translateTargetLang: opts.translateTargetLang(),
        liveFollowUpModel: opts.liveFollowUpModel(),
        summaryDefaults: opts.summaryDefaults(),
        altTitleMode: opts.altTitleMode(),
        channelTitleRules: opts.channelTitleRules(),
        defaultPodcastHostCount: opts.defaultPodcastHostCount(),
        defaultPodcastHosts: opts.defaultPodcastHosts(),
        podcastSynthesisMode: opts.podcastSynthesisMode(),
        defaultPodcastRate: opts.defaultPodcastRate(),
        continueAudioOnMinimize: opts.continueAudioOnMinimize(),
        followAlong: opts.followAlong(),
        defaultSkipSilence: opts.defaultSkipSilence(),
        voiceInputEngine: opts.voiceInputEngine(),
        transcribeModel: opts.transcribeModel(),
        translatedTranscriptEnabled: opts.translatedTranscriptEnabled(),
        selectedTtsModel: opts.selectedTtsModel(),
        defaultTtsVoice: opts.defaultTtsVoice(),
        defaultTtsRate: opts.defaultTtsRate(),
        defaultTtsPitch: opts.defaultTtsPitch(),
        defaultTtsVolume: opts.defaultTtsVolume(),
        customVoiceProfiles: opts.customVoiceProfiles(),
        showHistoryBottomTab: opts.showHistoryBottomTab(),
        historyPageScope: opts.historyPageScope(),
        historyTabVisibility: opts.historyTabVisibility(),
        customModels: opts.customModels(),
        apiKeys: opts.simApiKeys()
      },
      { includeApiKeys }
    );
  };

  const handleImportSettingsJson = (rawInput: string) => {
    const parsed = parseSettingsImportPayload(rawInput);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    const s = parsed.settings;
    if (s.appThemeMode !== undefined) opts.handleSetAppThemeMode(s.appThemeMode);
    if (s.uiAccentColor !== undefined) opts.setUiAccentColor(s.uiAccentColor);
    if (s.uiFormatting !== undefined) opts.setUiFormatting(s.uiFormatting);
    if (s.genFormatting !== undefined) opts.setGenFormatting(s.genFormatting);
    if (s.defaultReadabilityTheme !== undefined) opts.setDefaultReadabilityTheme(s.defaultReadabilityTheme);
    if (s.syncYouTubeTheme !== undefined) opts.setDefaultSyncYouTubeTheme(s.syncYouTubeTheme);

    if (s.customModels !== undefined) opts.setCustomModels(s.customModels);
    if (s.defaultSummaryModel !== undefined) opts.setDefaultSummaryModel(s.defaultSummaryModel);
    if (s.defaultSummarySource !== undefined) opts.setDefaultSummarySource(s.defaultSummarySource);
    if (s.summaryPersona !== undefined) opts.handleSetDefaultSummaryPersona(s.summaryPersona);
    if (s.outputLanguage !== undefined) opts.setOutputLanguage(s.outputLanguage);
    if (s.autoStartSummary !== undefined) opts.setAutoStartSummary(s.autoStartSummary);
    if (s.decisionCoordinatorEnabled !== undefined) {
      opts.setDecisionCoordinatorEnabled(s.decisionCoordinatorEnabled);
      if (s.decisionCoordinatorEnabled) opts.setDecisionCoordinatorSessionUnavailable(false);
    }
    if (s.translateModel !== undefined) opts.setTranslateModel(s.translateModel);
    if (s.translateTargetLang !== undefined) opts.setTranslateTargetLang(s.translateTargetLang);
    if (s.liveFollowUpModel !== undefined) opts.setLiveFollowUpModel(s.liveFollowUpModel);
    if (s.summaryDefaults !== undefined) {
      opts.setSummaryDefaults((prev) => ({ ...prev, ...s.summaryDefaults }));
    }

    if (s.altTitleMode !== undefined) opts.handleSetAltTitleMode(s.altTitleMode);
    if (s.channelTitleRules !== undefined) {
      opts.setChannelTitleRules(s.channelTitleRules);
      safeSimSetString(
        opts.getStorage(),
        'yt_channel_title_rules',
        JSON.stringify(s.channelTitleRules)
      );
    }

    if (s.defaultPodcastHostCount !== undefined) {
      opts.setDefaultPodcastHostCount(s.defaultPodcastHostCount);
      if (s.defaultPodcastHosts === undefined) {
        opts.setDefaultPodcastHosts((prev) => buildDefaultPodcastHosts(s.defaultPodcastHostCount!, prev));
      }
    }
    if (s.defaultPodcastHosts !== undefined) {
      opts.setDefaultPodcastHosts(s.defaultPodcastHosts);
    }
    if (s.podcastSynthesisMode !== undefined) opts.setPodcastSynthesisMode(s.podcastSynthesisMode);
    if (s.defaultPodcastRate !== undefined) opts.setDefaultPodcastRate(s.defaultPodcastRate);
    if (s.continueAudioOnMinimize !== undefined) opts.setContinueAudioOnMinimize(s.continueAudioOnMinimize);

    if (s.followAlong !== undefined) {
      opts.setFollowAlong(s.followAlong);
      safeSimSetString(opts.getStorage(), 'yt_follow_along', String(s.followAlong));
    }
    if (s.defaultSkipSilence !== undefined) opts.setDefaultSkipSilence(s.defaultSkipSilence);
    if (s.voiceInputEngine !== undefined) opts.setVoiceInputEngine(s.voiceInputEngine);
    if (s.transcribeModel !== undefined) opts.setTranscribeModel(s.transcribeModel);
    if (s.translatedTranscriptEnabled !== undefined) {
      opts.setTranslatedTranscriptEnabled(s.translatedTranscriptEnabled);
    }
    if (s.selectedTtsModel !== undefined) opts.setSelectedTtsModel(s.selectedTtsModel);
    if (s.defaultTtsVoice !== undefined) opts.setDefaultTtsVoice(s.defaultTtsVoice);
    if (s.defaultTtsRate !== undefined) opts.setDefaultTtsRate(s.defaultTtsRate);
    if (s.defaultTtsPitch !== undefined) opts.setDefaultTtsPitch(s.defaultTtsPitch);
    if (s.defaultTtsVolume !== undefined) opts.setDefaultTtsVolume(s.defaultTtsVolume);
    if (s.customVoiceProfiles !== undefined) opts.setCustomVoiceProfiles(s.customVoiceProfiles);

    if (s.showHistoryBottomTab !== undefined) opts.setShowHistoryBottomTab(s.showHistoryBottomTab);
    if (s.historyPageScope !== undefined) opts.setHistoryPageScope(s.historyPageScope);
    if (s.historyTabVisibility !== undefined) opts.setHistoryTabVisibility(s.historyTabVisibility);

    let importedKeysCount = 0;
    if (parsed.hasApiKeys) {
      opts.setSimApiKeys((prev) => mergeImportedApiKeys(prev, parsed.apiKeys));
      importedKeysCount = parsed.apiKeys.length;
    }

    opts.announceLive(
      `Imported ${parsed.appliedKeys.length} settings${
        importedKeysCount ? ` and ${importedKeysCount} API key(s)` : ''
      }`
    );
    return {
      ok: true,
      importedCount: parsed.appliedKeys.length,
      importedKeysCount
    };
  };

  return {
    handleResetAllSettings,
    handleBuildSettingsExportPayload,
    handleImportSettingsJson
  };
}
