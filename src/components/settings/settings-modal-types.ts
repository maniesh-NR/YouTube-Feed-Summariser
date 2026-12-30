import {
  FREE_TEXT_MODELS,
  type AltTitleGenerationMode,
  type AppThemeMode,
  type ChannelTitleRule,
  type CustomVoiceProfile,
  type EffectiveTheme,
  type GeneratedTextFormattingPrefs,
  type HistoryPageScope,
  type HistoryTabVisibility,
  type PodcastHost,
  type PodcastSynthesisMode,
  type ResizeDirection,
  type SettingsExportPayload,
  type SummaryPersona,
  type SummaryPromptTemplate,
  type UiFormattingPrefs,
  type VoiceInputEngine,
  type WindowBounds
} from '../../utils/userscript-helpers';
import type { StoredApiKeyEntry, SummaryDefaultOpts } from './types';

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  bounds: WindowBounds;
  zIndex: number;
  onFocus: () => void;
  onStartDrag: (e: MouseEvent) => void;
  onStartResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
  onResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
  onGripKeyDown: (e: KeyboardEvent) => void;
  // Appearance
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
  // Video Summaries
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
  customPromptTemplates?: SummaryPromptTemplate[];
  onSetCustomPromptTemplates?: (templates: SummaryPromptTemplate[]) => void;
  activePromptTemplateId?: string;
  onSetActivePromptTemplateId?: (id: string) => void;
  // Video Titles
  altTitleMode: AltTitleGenerationMode;
  onSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  channelTitleRules: Record<string, 'exempt' | 'force_ai'>;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
  onClearCachedTitles: () => void;
  // Podcast
  defaultPodcastHostCount: number;
  onSetDefaultPodcastHostCount: (count: number) => void;
  defaultPodcastHosts: PodcastHost[];
  onUpdateDefaultPodcastHost: (idx: number, field: 'name' | 'voiceName', value: string) => void;
  podcastSynthesisMode: PodcastSynthesisMode;
  onSetPodcastSynthesisMode: (mode: PodcastSynthesisMode) => void;
  defaultPodcastRate: number;
  onSetDefaultPodcastRate: (rate: number) => void;
  // Transcript & TTS
  continueAudioOnMinimize: boolean;
  onSetContinueAudioOnMinimize: (enabled: boolean) => void;
  followAlong: boolean;
  onToggleFollowAlong: () => void;
  defaultSkipSilence: boolean;
  onSetDefaultSkipSilence: (skip: boolean) => void;
  voiceInputEngine: VoiceInputEngine;
  onSetVoiceInputEngine: (engine: VoiceInputEngine) => void;
  defaultTtsVoice: string;
  onSetDefaultTtsVoice: (voiceId: string) => void;
  browserVoices: SpeechSynthesisVoice[];
  defaultTtsRate: number;
  onSetDefaultTtsRate: (rate: number) => void;
  defaultTtsPitch: number;
  onSetDefaultTtsPitch: (pitch: number) => void;
  defaultTtsVolume: number;
  onSetDefaultTtsVolume: (volume: number) => void;
  // History & Dock
  showHistoryBottomTab: boolean;
  onSetShowHistoryBottomTab: (show: boolean) => void;
  historyPageScope: HistoryPageScope;
  onSetHistoryPageScope: (scope: HistoryPageScope) => void;
  historyTabVisibility: HistoryTabVisibility;
  onSetHistoryTabVisibility: (vis: HistoryTabVisibility) => void;
  currentSimPage: string;
  onSetCurrentSimPage: (path: string) => void;
  closedSummariesCount: number;
  onClearAllHistory: (triggerEl?: HTMLElement | null) => void;
  // Keys & Models
  apiKeys: StoredApiKeyEntry[];
  onAddApiKey: (name: string, key: string) => void;
  onRenameApiKey: (id: string, name: string) => void;
  onDeleteApiKey: (id: string) => void;
  customModels: string[];
  onAddCustomModel: (modelId: string) => void;
  onRemoveCustomModel: (modelId: string) => void;
  onRefreshModels: () => void;
  onResetAllSettings: () => void;
  // Free Models, Coordinator, Translate, Transcribe, Natural TTS & Voice Design, Live
  decisionCoordinatorEnabled?: boolean;
  onSetDecisionCoordinatorEnabled?: (enabled: boolean) => void;
  decisionCoordinatorSessionUnavailable?: boolean;
  onRestoreDecisionCoordinatorSession?: () => void;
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
  liveFollowUpModel?: string;
  onSetLiveFollowUpModel?: (model: string) => void;
  customVoiceProfiles?: CustomVoiceProfile[];
  onAddCustomVoiceProfile?: (profile: Omit<CustomVoiceProfile, 'id'>) => void;
  onDeleteCustomVoiceProfile?: (id: string) => void;
  onBuildExportPayload?: (includeApiKeys: boolean) => SettingsExportPayload;
  onImportSettingsJson?: (rawInput: string) => {
    ok: boolean;
    error?: string;
    importedCount?: number;
    importedKeysCount?: number;
  };
}

export const SETTINGS_RESIZE_HANDLES: Array<{
  dir: ResizeDirection;
  orientation: 'horizontal' | 'vertical';
  label: string;
  cls: string;
}> = [
  { dir: 'n', orientation: 'horizontal', label: 'Resize settings top', cls: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize z-30 yt-resize-n' },
  { dir: 's', orientation: 'horizontal', label: 'Resize settings bottom', cls: 'left-3 right-3 bottom-0 h-1.5 cursor-ns-resize z-30 yt-resize-s' },
  { dir: 'e', orientation: 'vertical', label: 'Resize settings right', cls: 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 yt-resize-e' },
  { dir: 'w', orientation: 'vertical', label: 'Resize settings left', cls: 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 yt-resize-w' },
  { dir: 'nw', orientation: 'horizontal', label: 'Resize settings top-left corner', cls: 'left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-nw' },
  { dir: 'ne', orientation: 'horizontal', label: 'Resize settings top-right corner', cls: 'right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-ne' },
  { dir: 'sw', orientation: 'horizontal', label: 'Resize settings bottom-left corner', cls: 'left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-sw' },
  { dir: 'se', orientation: 'horizontal', label: 'Resize settings bottom-right corner', cls: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-se' }
];

export const BUILTIN_SUMMARY_MODELS = [...FREE_TEXT_MODELS, 'Ask'];
