import type { Setter } from 'solid-js';
import type {
  AltTitleGenerationMode,
  AppThemeMode,
  ChannelTitleRule,
  CustomVoiceProfile,
  EffectiveTheme,
  GeneratedTextFormattingPrefs,
  HistoryPageScope,
  HistoryTabVisibility,
  PodcastHost,
  PodcastSynthesisMode,
  SummaryPersona,
  SummaryPromptTemplate,
  UiFormattingPrefs,
  VoiceInputEngine,
  SettingsExportPayload
} from '../../utils/userscript-helpers';

export interface SummaryDefaultOpts {
  transcriptMode: 'fast' | 'deep';
  fc: boolean;
  autoFactCheck: boolean;
  src: boolean;
  img: boolean;
  gen: boolean;
  gsearch: boolean;
  gmaps: boolean;
  code: boolean;
  fallback: boolean;
  txFallback: boolean;
  think: '' | 'low' | 'medium' | 'high';
  mres: '' | 'MEDIA_RESOLUTION_LOW' | 'MEDIA_RESOLUTION_MEDIUM' | 'MEDIA_RESOLUTION_HIGH';
  retries: number;
  factModel: string;
  imgModel: string;
  imgAspect: string;
}

export interface StoredApiKeyEntry {
  id: string;
  name: string;
  key: string;
}

export type SettingsCategory =
  | 'all'
  | 'appearance'
  | 'summaries'
  | 'titles'
  | 'podcast'
  | 'transcript_tts'
  | 'history'
  | 'keys';

export const SETTINGS_CATEGORIES: Array<{ id: SettingsCategory; label: string }> = [
  { id: 'all', label: 'All Settings' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'summaries', label: 'Summaries' },
  { id: 'titles', label: 'Video Titles' },
  { id: 'podcast', label: 'Podcast' },
  { id: 'transcript_tts', label: 'Transcript & TTS' },
  { id: 'history', label: 'History & Dock' },
  { id: 'keys', label: 'Keys & Models' }
];

export const AI_VOICE_OPTIONS = [
  { id: 'ai:Kore', name: 'Gemini Kore (Natural Female)' },
  { id: 'ai:Puck', name: 'Gemini Puck (Natural Male)' },
  { id: 'ai:Zephyr', name: 'Gemini Zephyr (Warm Female)' },
  { id: 'ai:Fenrir', name: 'Gemini Fenrir (Deep Male)' },
  { id: 'ai:Charon', name: 'Gemini Charon (Calm Male)' }
];


export interface AppearanceTabSectionProps {
  appThemeMode: AppThemeMode;
  effectiveTheme: EffectiveTheme;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
  uiAccentColor: string;
  onChangeUiAccentColor: (hex: string) => void;
  uiFormatting: UiFormattingPrefs;
  onChangeUiFormatting: (patch: Partial<UiFormattingPrefs>) => void;
  genFormatting: GeneratedTextFormattingPrefs;
  onChangeGenFormatting: (patch: Partial<GeneratedTextFormattingPrefs>) => void;
  onResetFormattingDefaults: () => void;
  defaultReadabilityTheme: 'system' | 'light' | 'sepia' | 'dark';
  onSetDefaultReadabilityTheme: (theme: 'system' | 'light' | 'sepia' | 'dark') => void;
  defaultSyncYouTubeTheme: boolean;
  onSetDefaultSyncYouTubeTheme: (sync: boolean) => void;
  wheelRef: { current: HTMLDivElement | null };
  pickAccentAtClientPos: (clientX: number, clientY: number) => void;
  hexDraft: string | null;
  setHexDraft: Setter<string | null>;
  normalizedAccent: string;
  wheelPoint: { nx: number; ny: number };
}

export interface SummariesTabSectionProps {
  defaultSummaryModel: string;
  onSetDefaultSummaryModel: (model: string) => void;
  defaultSummarySource: 'video' | 'text';
  onSetDefaultSummarySource: (source: 'video' | 'text') => void;
  summaryPersona: SummaryPersona;
  onSetSummaryPersona: (persona: SummaryPersona) => void;
  outputLanguage: string;
  onSetOutputLanguage: (lang: string) => void;
  autoStartSummary: boolean;
  onSetAutoStartSummary: (enabled: boolean) => void;
  summaryDefaults: SummaryDefaultOpts;
  onChangeSummaryDefaults: (patch: Partial<SummaryDefaultOpts>) => void;
  allSummaryModels: string[];
  decisionCoordinatorEnabled?: boolean;
  onSetDecisionCoordinatorEnabled?: (enabled: boolean) => void;
  decisionCoordinatorSessionUnavailable?: boolean;
  onRestoreDecisionCoordinatorSession?: () => void;
  translateModel?: string;
  onSetTranslateModel?: (model: string) => void;
  translateTargetLang?: string;
  onSetTranslateTargetLang?: (lang: string) => void;
  liveFollowUpModel?: string;
  onSetLiveFollowUpModel?: (model: string) => void;
  customPromptTemplates?: SummaryPromptTemplate[];
  onSetCustomPromptTemplates?: (templates: SummaryPromptTemplate[]) => void;
  activePromptTemplateId?: string;
  onSetActivePromptTemplateId?: (id: string) => void;
}

export interface TitlesTabSectionProps {
  altTitleMode: AltTitleGenerationMode;
  onSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  channelTitleRules: Record<string, 'exempt' | 'force_ai'>;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
  onClearCachedTitles: () => void;
  newRuleChannel: string;
  setNewRuleChannel: Setter<string>;
  newRuleAction: 'exempt' | 'force_ai';
  setNewRuleAction: Setter<'exempt' | 'force_ai'>;
}

export interface PodcastTabSectionProps {
  defaultPodcastHostCount: number;
  onSetDefaultPodcastHostCount: (count: number) => void;
  defaultPodcastHosts: PodcastHost[];
  onUpdateDefaultPodcastHost: (idx: number, field: 'name' | 'voiceName', value: string) => void;
  podcastSynthesisMode: PodcastSynthesisMode;
  onSetPodcastSynthesisMode: (mode: PodcastSynthesisMode) => void;
  defaultPodcastRate: number;
  onSetDefaultPodcastRate: (rate: number) => void;
  continueAudioOnMinimize: boolean;
  onSetContinueAudioOnMinimize: (enabled: boolean) => void;
}

export interface TranscriptTtsTabSectionProps {
  voiceInputEngine: VoiceInputEngine;
  onSetVoiceInputEngine: (engine: VoiceInputEngine) => void;
  transcribeModel?: string;
  onSetTranscribeModel?: (model: string) => void;
  translatedTranscriptEnabled?: boolean;
  onSetTranslatedTranscriptEnabled?: (enabled: boolean) => void;
  translateModel?: string;
  onSetTranslateModel?: (model: string) => void;
  translateTargetLang?: string;
  onSetTranslateTargetLang?: (lang: string) => void;
  selectedTtsModel?: string;
  onSetSelectedTtsModel?: (model: string) => void;
  defaultTtsVoice: string;
  onSetDefaultTtsVoice: (voiceId: string) => void;
  browserVoices: SpeechSynthesisVoice[];
  rankedBrowserVoices: SpeechSynthesisVoice[];
  defaultTtsRate: number;
  onSetDefaultTtsRate: (rate: number) => void;
  defaultTtsPitch: number;
  onSetDefaultTtsPitch: (pitch: number) => void;
  defaultTtsVolume: number;
  onSetDefaultTtsVolume: (volume: number) => void;
  liveFollowUpModel?: string;
  onSetLiveFollowUpModel?: (model: string) => void;
  customVoiceProfiles?: CustomVoiceProfile[];
  onAddCustomVoiceProfile?: (profile: Omit<CustomVoiceProfile, 'id'>) => void;
  onDeleteCustomVoiceProfile?: (id: string) => void;
  followAlong: boolean;
  onToggleFollowAlong: () => void;
  defaultSkipSilence: boolean;
  onSetDefaultSkipSilence: (skip: boolean) => void;
  continueAudioOnMinimize?: boolean;
  onSetContinueAudioOnMinimize?: (enabled: boolean) => void;
  newVoiceName: string;
  setNewVoiceName: Setter<string>;
  newVoiceBase: string;
  setNewVoiceBase: Setter<string>;
  newVoiceStylePrompt: string;
  setNewVoiceStylePrompt: Setter<string>;
}

export interface HistoryTabSectionProps {
  showHistoryBottomTab: boolean;
  onSetShowHistoryBottomTab: (show: boolean) => void;
  historyTabVisibility: HistoryTabVisibility;
  onSetHistoryTabVisibility: (vis: HistoryTabVisibility) => void;
  historyPageScope: HistoryPageScope;
  onSetHistoryPageScope: (scope: HistoryPageScope) => void;
  currentSimPage: string;
  onSetCurrentSimPage: (path: string) => void;
  isVideoPage: boolean;
  closedSummariesCount: number;
  onClearAllHistory: (triggerEl?: HTMLElement | null) => void;
}

export interface KeysModelsTabSectionProps {
  apiKeys: StoredApiKeyEntry[];
  onAddApiKey: (name: string, key: string) => void;
  onRenameApiKey: (id: string, name: string) => void;
  onDeleteApiKey: (id: string) => void;
  customModels: string[];
  onAddCustomModel: (modelId: string) => void;
  onRemoveCustomModel: (modelId: string) => void;
  onRefreshModels: () => void;
  onResetAllSettings: () => void;
  newKeyName: string;
  setNewKeyName: Setter<string>;
  newKeyValue: string;
  setNewKeyValue: Setter<string>;
  newCustomModel: string;
  setNewCustomModel: Setter<string>;
  includeApiKeysInExport: boolean;
  setIncludeApiKeysInExport: Setter<boolean>;
  showPasteImportBox: boolean;
  setShowPasteImportBox: Setter<boolean>;
  pasteImportText: string;
  setPasteImportText: Setter<string>;
  transferStatus: { kind: 'success' | 'error'; message: string } | null;
  triggerDownloadSettings: () => void;
  triggerCopyExportJson: () => void;
  handleApplyImportRaw: (rawText: string) => void;
  importFileInputRef: { current: HTMLInputElement | null };
  transferCardRef: { current: HTMLDivElement | null };
}
