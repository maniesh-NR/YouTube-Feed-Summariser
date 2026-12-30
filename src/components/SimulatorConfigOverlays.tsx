import { Show, Suspense, createEffect, createSignal, lazy, type Accessor, type Component, type Setter } from 'solid-js';
import {
  buildDefaultPodcastHosts,
  clampPitch,
  clampWindowBounds,
  DEFAULT_GENERATED_TEXT_PREFS,
  DEFAULT_UI_FORMATTING_PREFS,
  normalizeAccentColorHex,
  normalizeContinueAudioOnMinimize,
  normalizeCustomVoiceProfiles,
  normalizeGeneratedTextPrefs,
  normalizeHistoryPageScope,
  normalizeOutputLanguage,
  normalizePodcastHostCount,
  normalizePodcastSynthesisMode,
  normalizeUiFormattingPrefs,
  normalizeVoiceInputEngine,
  type AltTitleGenerationMode,
  type ChannelTitleRule,
  type CustomVoiceProfile,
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
  type WindowBounds
} from '../utils/userscript-helpers';
import type { StoredApiKeyEntry, SummaryDefaultOpts } from './SettingsModal';

const LazyQuickMenuWindow = lazy(() =>
  import('./QuickMenuWindow').then((mod) => ({ default: mod.QuickMenuWindow }))
);
const LazySettingsModal = lazy(() =>
  import('./SettingsModal').then((mod) => ({ default: mod.SettingsModal }))
);

export interface SimulatorConfigOverlaysProps {
  quickMenuOpen: Accessor<boolean>;
  setQuickMenuOpen: Setter<boolean>;
  quickMenuBounds: Accessor<WindowBounds>;
  setQuickMenuBounds: Setter<WindowBounds>;
  quickMenuZIndex: Accessor<number>;
  bumpQuickMenuZIndex: () => void;
  settingsOpen: Accessor<boolean>;
  setSettingsOpen: Setter<boolean>;
  settingsBounds: Accessor<WindowBounds>;
  setSettingsBounds: Setter<WindowBounds>;
  settingsZIndex: Accessor<number>;
  bumpSettingsZIndex: () => void;
  bumpHistoryZIndex: () => void;
  setHistoryOpen: Setter<boolean>;
  viewportSize: Accessor<{ width: number; height: number }>;
  closedSummariesCount: Accessor<number>;
  createOverlayHandlers: (
    key: 'history' | 'quickMenu' | 'settings',
    opts: {
      minWidth: number;
      minHeight: number;
      getBounds: () => WindowBounds;
      setBounds: (next: WindowBounds) => void;
      onFocus: () => void;
    }
  ) => {
    onStartDrag: (e: MouseEvent) => void;
    onStartResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
    onResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
    onGripKeyDown: (e: KeyboardEvent) => void;
  };
  appThemeMode: Accessor<'system' | 'light' | 'dark'>;
  effectiveTheme: Accessor<'dark' | 'light'>;
  handleSetAppThemeMode: (mode: 'system' | 'light' | 'dark') => void;
  uiAccentColor: Accessor<string>;
  setUiAccentColor: Setter<string>;
  continueAudioOnMinimize: Accessor<boolean>;
  setContinueAudioOnMinimize: Setter<boolean>;
  openWindowsRef: { current: Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }> };
  stopTts: (videoId: string) => void;
  stopPodcastPlayback: (videoId: string, showToast?: boolean) => void;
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
  handleSetDefaultSummaryPersona: (p: SummaryPersona) => void;
  outputLanguage: Accessor<string>;
  setOutputLanguage: Setter<string>;
  autoStartSummary: Accessor<boolean>;
  setAutoStartSummary: Setter<boolean>;
  summaryDefaults: Accessor<SummaryDefaultOpts>;
  setSummaryDefaults: Setter<SummaryDefaultOpts>;
  altTitleMode: Accessor<AltTitleGenerationMode>;
  handleSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  channelTitleRules: Accessor<Record<string, 'exempt' | 'force_ai'>>;
  handleSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
  setCardTitleModes: Setter<{ [id: string]: 'ai' | 'dearrow' | 'original' }>;
  defaultPodcastHostCount: Accessor<number>;
  setDefaultPodcastHostCount: Setter<number>;
  defaultPodcastHosts: Accessor<PodcastHost[]>;
  setDefaultPodcastHosts: Setter<PodcastHost[]>;
  podcastSynthesisMode: Accessor<PodcastSynthesisMode>;
  setPodcastSynthesisMode: Setter<PodcastSynthesisMode>;
  defaultPodcastRate: Accessor<number>;
  setDefaultPodcastRate: Setter<number>;
  followAlong: Accessor<boolean>;
  handleToggleFollowAlong: () => void;
  defaultSkipSilence: Accessor<boolean>;
  setDefaultSkipSilence: Setter<boolean>;
  voiceInputEngine: Accessor<'browser' | 'gemini'>;
  setVoiceInputEngine: Setter<'browser' | 'gemini'>;
  voiceRecRef: { current: Record<string, any> };
  podcastVoiceRecRef: { current: Record<string, any> };
  stopVoiceRecognition: (videoId: string) => void;
  stopPodcastVoiceRecognition: (videoId: string) => void;
  defaultTtsVoice: Accessor<string>;
  setDefaultTtsVoice: Setter<string>;
  browserVoices: Accessor<SpeechSynthesisVoice[]>;
  defaultTtsRate: Accessor<number>;
  setDefaultTtsRate: Setter<number>;
  defaultTtsPitch: Accessor<number>;
  setDefaultTtsPitch: Setter<number>;
  defaultTtsVolume: Accessor<number>;
  setDefaultTtsVolume: Setter<number>;
  showHistoryBottomTab: Accessor<boolean>;
  setShowHistoryBottomTab: Setter<boolean>;
  historyPageScope: Accessor<HistoryPageScope>;
  setHistoryPageScope: Setter<HistoryPageScope>;
  historyTabVisibility: Accessor<HistoryTabVisibility>;
  setHistoryTabVisibility: Setter<HistoryTabVisibility>;
  currentSimPage: Accessor<string>;
  setCurrentSimPage: Setter<string>;
  clearAllHistory: () => void;
  simApiKeys: Accessor<StoredApiKeyEntry[]>;
  setSimApiKeys: Setter<StoredApiKeyEntry[]>;
  customModels: Accessor<string[]>;
  setCustomModels: Setter<string[]>;
  handleResetAllSettings: () => void;
  decisionCoordinatorEnabled: Accessor<boolean>;
  setDecisionCoordinatorEnabled: Setter<boolean>;
  decisionCoordinatorSessionUnavailable: Accessor<boolean>;
  setDecisionCoordinatorSessionUnavailable: Setter<boolean>;
  transcribeModel: Accessor<string>;
  setTranscribeModel: Setter<string>;
  translatedTranscriptEnabled: Accessor<boolean>;
  setTranslatedTranscriptEnabled: Setter<boolean>;
  translateModel: Accessor<string>;
  setTranslateModel: Setter<string>;
  translateTargetLang: Accessor<string>;
  setTranslateTargetLang: Setter<string>;
  selectedTtsModel: Accessor<string>;
  setSelectedTtsModel: Setter<string>;
  liveFollowUpModel: Accessor<string>;
  setLiveFollowUpModel: Setter<string>;
  customVoiceProfiles: Accessor<CustomVoiceProfile[]>;
  setCustomVoiceProfiles: Setter<CustomVoiceProfile[]>;
  customPromptTemplates: Accessor<SummaryPromptTemplate[]>;
  setCustomPromptTemplates: Setter<SummaryPromptTemplate[]>;
  activePromptTemplateId: Accessor<string>;
  setActivePromptTemplateId: Setter<string>;
  handleBuildSettingsExportPayload: (includeApiKeys: boolean) => SettingsExportPayload;
  handleImportSettingsJson: (raw: string) => { ok: boolean; error?: string; importedKeys?: number };
  announceLive: (msg: string) => void;
}

export const SimulatorConfigOverlays: Component<SimulatorConfigOverlaysProps> = (props) => {
  const [quickMenuEverOpened, setQuickMenuEverOpened] = createSignal(false);
  const [settingsEverOpened, setSettingsEverOpened] = createSignal(false);
  createEffect(() => {
    if (props.quickMenuOpen()) setQuickMenuEverOpened(true);
  });
  createEffect(() => {
    if (props.settingsOpen()) setSettingsEverOpened(true);
  });

  return (
    <>
      <Show when={quickMenuEverOpened() || props.quickMenuOpen()}>
        <Suspense fallback={null}>
          <LazyQuickMenuWindow
            open={props.quickMenuOpen()}
            bounds={clampWindowBounds(props.quickMenuBounds(), props.viewportSize(), 240, 200)}
            zIndex={props.quickMenuZIndex()}
            closedSummariesCount={props.closedSummariesCount()}
            onClose={() => props.setQuickMenuOpen(false)}
            onFocus={props.bumpQuickMenuZIndex}
            {...props.createOverlayHandlers('quickMenu', {
              minWidth: 240,
              minHeight: 200,
              getBounds: () => props.quickMenuBounds(),
              setBounds: props.setQuickMenuBounds,
              onFocus: props.bumpQuickMenuZIndex
            })}
            onOpenHistory={() => {
              props.bumpHistoryZIndex();
              props.setHistoryOpen(true);
            }}
            onOpenSettings={() => {
              props.bumpSettingsZIndex();
              props.setSettingsOpen(true);
            }}
          />
        </Suspense>
      </Show>

      <Show when={settingsEverOpened() || props.settingsOpen()}>
        <Suspense fallback={null}>
          <LazySettingsModal
            open={props.settingsOpen()}
            onClose={() => props.setSettingsOpen(false)}
        bounds={clampWindowBounds(props.settingsBounds(), props.viewportSize(), 360, 340)}
        zIndex={props.settingsZIndex()}
        onFocus={props.bumpSettingsZIndex}
        {...props.createOverlayHandlers('settings', {
          minWidth: 360,
          minHeight: 340,
          getBounds: () => props.settingsBounds(),
          setBounds: props.setSettingsBounds,
          onFocus: props.bumpSettingsZIndex
        })}
        appThemeMode={props.appThemeMode()}
        effectiveTheme={props.effectiveTheme()}
        onSetAppThemeMode={props.handleSetAppThemeMode}
        uiAccentColor={props.uiAccentColor()}
        onChangeUiAccentColor={(hex) => {
          const norm = normalizeAccentColorHex(hex);
          props.setUiAccentColor(norm);
          props.announceLive(norm ? `UI accent color updated to ${norm}` : 'Restored default UI accent color');
        }}
        continueAudioOnMinimize={props.continueAudioOnMinimize()}
        onSetContinueAudioOnMinimize={(next) => {
          const val = normalizeContinueAudioOnMinimize(next);
          props.setContinueAudioOnMinimize(val);
          if (!val) {
            Object.entries(props.openWindowsRef.current).forEach(([wid, wState]) => {
              if (wState?.minimized) {
                props.stopTts(wid);
                props.stopPodcastPlayback(wid);
              }
            });
          }
          props.announceLive(val ? 'Audio continues playing when minimized' : 'Audio stops when window is minimized');
        }}
        uiFormatting={props.uiFormatting()}
        onChangeUiFormatting={(patch) => props.setUiFormatting((prev) => normalizeUiFormattingPrefs({ ...prev, ...patch }))}
        genFormatting={props.genFormatting()}
        onChangeGenFormatting={(patch) => props.setGenFormatting((prev) => normalizeGeneratedTextPrefs({ ...prev, ...patch }))}
        onResetFormattingDefaults={() => {
          props.setUiFormatting(DEFAULT_UI_FORMATTING_PREFS);
          props.setGenFormatting(DEFAULT_GENERATED_TEXT_PREFS);
          props.announceLive('Formatting preferences reset to defaults');
        }}
        defaultReadabilityTheme={props.defaultReadabilityTheme()}
        onSetDefaultReadabilityTheme={props.setDefaultReadabilityTheme}
        defaultSyncYouTubeTheme={props.defaultSyncYouTubeTheme()}
        onSetDefaultSyncYouTubeTheme={props.setDefaultSyncYouTubeTheme}
        defaultSummaryModel={props.defaultSummaryModel()}
        onSetDefaultSummaryModel={props.setDefaultSummaryModel}
        defaultSummarySource={props.defaultSummarySource()}
        onSetDefaultSummarySource={props.setDefaultSummarySource}
        summaryPersona={props.summaryPersona()}
        onSetSummaryPersona={props.handleSetDefaultSummaryPersona}
        outputLanguage={props.outputLanguage()}
        onSetOutputLanguage={(val) => props.setOutputLanguage(normalizeOutputLanguage(val))}
        autoStartSummary={props.autoStartSummary()}
        onSetAutoStartSummary={props.setAutoStartSummary}
        summaryDefaults={props.summaryDefaults()}
        onChangeSummaryDefaults={(patch) => props.setSummaryDefaults((prev) => ({ ...prev, ...patch }))}
        altTitleMode={props.altTitleMode()}
        onSetAltTitleMode={props.handleSetAltTitleMode}
        channelTitleRules={props.channelTitleRules()}
        onSetChannelTitleRule={props.handleSetChannelTitleRule}
        onClearCachedTitles={() => {
          props.setCardTitleModes({});
          props.announceLive('Cleared cached AI video title overrides');
        }}
        defaultPodcastHostCount={props.defaultPodcastHostCount()}
        onSetDefaultPodcastHostCount={(cnt) => {
          const clamped = normalizePodcastHostCount(cnt);
          props.setDefaultPodcastHostCount(clamped);
          props.setDefaultPodcastHosts((prev) => buildDefaultPodcastHosts(clamped, prev));
        }}
        defaultPodcastHosts={props.defaultPodcastHosts()}
        onUpdateDefaultPodcastHost={(idx, field, value) => {
          props.setDefaultPodcastHosts((prev) =>
            buildDefaultPodcastHosts(
              prev.length,
              prev.map((h, i) => (i === idx ? { ...h, [field]: value } : h))
            )
          );
        }}
        podcastSynthesisMode={props.podcastSynthesisMode()}
        onSetPodcastSynthesisMode={(m) => props.setPodcastSynthesisMode(normalizePodcastSynthesisMode(m))}
        defaultPodcastRate={props.defaultPodcastRate()}
        onSetDefaultPodcastRate={(r) => props.setDefaultPodcastRate(Math.max(0.75, Math.min(2.0, r)))}
        followAlong={props.followAlong()}
        onToggleFollowAlong={props.handleToggleFollowAlong}
        defaultSkipSilence={props.defaultSkipSilence()}
        onSetDefaultSkipSilence={props.setDefaultSkipSilence}
        voiceInputEngine={props.voiceInputEngine()}
        onSetVoiceInputEngine={(eng) => {
          const nextEng = normalizeVoiceInputEngine(eng);
          props.setVoiceInputEngine(nextEng);
          if (nextEng === 'gemini') {
            Object.keys(props.voiceRecRef.current).forEach(props.stopVoiceRecognition);
            Object.keys(props.podcastVoiceRecRef.current).forEach(props.stopPodcastVoiceRecognition);
          }
        }}
        defaultTtsVoice={props.defaultTtsVoice()}
        onSetDefaultTtsVoice={props.setDefaultTtsVoice}
        browserVoices={props.browserVoices()}
        defaultTtsRate={props.defaultTtsRate()}
        onSetDefaultTtsRate={(r) => props.setDefaultTtsRate(Math.max(0.5, Math.min(2.0, r)))}
        defaultTtsPitch={props.defaultTtsPitch()}
        onSetDefaultTtsPitch={(p) => props.setDefaultTtsPitch(clampPitch(p))}
        defaultTtsVolume={props.defaultTtsVolume()}
        onSetDefaultTtsVolume={(v) => props.setDefaultTtsVolume(Math.max(0, Math.min(1, v)))}
        showHistoryBottomTab={props.showHistoryBottomTab()}
        onSetShowHistoryBottomTab={props.setShowHistoryBottomTab}
        historyPageScope={props.historyPageScope()}
        onSetHistoryPageScope={(sc) => props.setHistoryPageScope(normalizeHistoryPageScope(sc))}
        historyTabVisibility={props.historyTabVisibility()}
        onSetHistoryTabVisibility={props.setHistoryTabVisibility}
        currentSimPage={props.currentSimPage()}
        onSetCurrentSimPage={props.setCurrentSimPage}
        closedSummariesCount={props.closedSummariesCount()}
        onClearAllHistory={props.clearAllHistory}
        apiKeys={props.simApiKeys()}
        onAddApiKey={(name, key) =>
          props.setSimApiKeys((prev) => [
            ...prev,
            { id: 'k_' + Math.random().toString(36).slice(2, 8), name, key }
          ])
        }
        onRenameApiKey={(id, name) =>
          props.setSimApiKeys((prev) => prev.map((k) => (k.id === id ? { ...k, name } : k)))
        }
        onDeleteApiKey={(id) => props.setSimApiKeys((prev) => prev.filter((k) => k.id !== id))}
        customModels={props.customModels()}
        onAddCustomModel={(mid) =>
          props.setCustomModels((prev) => (prev.includes(mid) ? prev : [...prev, mid]))
        }
        onRemoveCustomModel={(mid) => props.setCustomModels((prev) => prev.filter((m) => m !== mid))}
        onRefreshModels={() => props.announceLive('Gemini model availability refreshed')}
        onResetAllSettings={props.handleResetAllSettings}
        decisionCoordinatorEnabled={props.decisionCoordinatorEnabled()}
        onSetDecisionCoordinatorEnabled={props.setDecisionCoordinatorEnabled}
        decisionCoordinatorSessionUnavailable={props.decisionCoordinatorSessionUnavailable()}
        onRestoreDecisionCoordinatorSession={() => {
          props.setDecisionCoordinatorSessionUnavailable(false);
          props.announceLive('Restored gemini-decision-1 coordinator for this session');
        }}
        transcribeModel={props.transcribeModel()}
        onSetTranscribeModel={props.setTranscribeModel}
        translatedTranscriptEnabled={props.translatedTranscriptEnabled()}
        onSetTranslatedTranscriptEnabled={props.setTranslatedTranscriptEnabled}
        translateModel={props.translateModel()}
        onSetTranslateModel={props.setTranslateModel}
        translateTargetLang={props.translateTargetLang()}
        onSetTranslateTargetLang={props.setTranslateTargetLang}
        selectedTtsModel={props.selectedTtsModel()}
        onSetSelectedTtsModel={props.setSelectedTtsModel}
        liveFollowUpModel={props.liveFollowUpModel()}
        onSetLiveFollowUpModel={props.setLiveFollowUpModel}
        customVoiceProfiles={props.customVoiceProfiles()}
        onAddCustomVoiceProfile={(prof) => {
          const merged = normalizeCustomVoiceProfiles([...props.customVoiceProfiles(), prof]);
          props.setCustomVoiceProfiles(merged);
          const created = merged[merged.length - 1];
          if (created) props.setDefaultTtsVoice(created.id);
          props.announceLive(`Saved Voice Design profile "${prof.name}"`);
        }}
        onDeleteCustomVoiceProfile={(id) => {
          props.setCustomVoiceProfiles((prev) => prev.filter((vp) => vp.id !== id));
          if (props.defaultTtsVoice() === id) props.setDefaultTtsVoice('ai:Kore');
        }}
        customPromptTemplates={props.customPromptTemplates()}
        onSetCustomPromptTemplates={(next) => {
          props.setCustomPromptTemplates(next);
          props.announceLive(`Saved ${next.length} custom prompt template${next.length === 1 ? '' : 's'}`);
        }}
        activePromptTemplateId={props.activePromptTemplateId()}
        onSetActivePromptTemplateId={(id) => {
          props.setActivePromptTemplateId(id);
          props.announceLive(id ? `Active prompt template set to ${id}` : 'Prompt template reset to Default');
        }}
            onBuildExportPayload={props.handleBuildSettingsExportPayload}
            onImportSettingsJson={props.handleImportSettingsJson}
          />
        </Suspense>
      </Show>
    </>
  );
};
