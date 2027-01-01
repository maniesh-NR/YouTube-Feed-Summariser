import { createMemo, createSignal, type Component } from 'solid-js';
import {
  colorWheelPointToHex,
  hexToColorWheelPoint,
  normalizeAccentColorHex,
  rankBrowserSpeechVoices
} from '../../utils/userscript-helpers';
import { AppearanceTabSection } from './AppearanceTabSection';
import { HistoryTabSection } from './HistoryTabSection';
import { KeysModelsTabSection } from './KeysModelsTabSection';
import { PodcastTabSection } from './PodcastTabSection';
import { SummariesTabSection } from './SummariesTabSection';
import { TitlesTabSection } from './TitlesTabSection';
import { TranscriptTtsTabSection } from './TranscriptTtsTabSection';
import {
  BUILTIN_SUMMARY_MODELS,
  type SettingsModalProps
} from './settings-modal-types';
import {
  copySettingsPayload,
  downloadSettingsPayload,
  formatImportSettingsStatus,
  type TransferStatus
} from './settings-transfer';
import type { SettingsCategory } from './types';

export interface SettingsSectionsListProps {
  modalProps: SettingsModalProps;
  showSection: (cat: SettingsCategory) => boolean;
  transferCardRef: { current: HTMLDivElement | null };
}

export const SettingsSectionsList: Component<SettingsSectionsListProps> = (props) => {
  const [newRuleChannel, setNewRuleChannel] = createSignal('');
  const [newRuleAction, setNewRuleAction] = createSignal<'exempt' | 'force_ai'>('exempt');
  const [newKeyName, setNewKeyName] = createSignal('');
  const [newKeyValue, setNewKeyValue] = createSignal('');
  const [newCustomModel, setNewCustomModel] = createSignal('');
  const [newVoiceName, setNewVoiceName] = createSignal('');
  const [newVoiceBase, setNewVoiceBase] = createSignal('Kore');
  const [newVoiceStylePrompt, setNewVoiceStylePrompt] = createSignal('');
  const [hexDraft, setHexDraft] = createSignal<string | null>(null);
  const [includeApiKeysInExport, setIncludeApiKeysInExport] = createSignal(false);
  const [showPasteImportBox, setShowPasteImportBox] = createSignal(false);
  const [pasteImportText, setPasteImportText] = createSignal('');
  const [transferStatus, setTransferStatus] = createSignal<TransferStatus | null>(null);

  const wheelRef = { current: null } as { current: HTMLDivElement | null };
  const importFileInputRef = { current: null } as { current: HTMLInputElement | null };

  const rankedBrowserVoices = createMemo(() =>
    rankBrowserSpeechVoices(props.modalProps.browserVoices)
  );
  const normalizedAccent = createMemo(() =>
    normalizeAccentColorHex(props.modalProps.uiAccentColor)
  );
  const wheelPoint = createMemo(() =>
    hexToColorWheelPoint(normalizedAccent() || '#93C5FD')
  );
  const allSummaryModels = createMemo(() =>
    Array.from(
      new Set([
        ...BUILTIN_SUMMARY_MODELS,
        ...props.modalProps.customModels,
        props.modalProps.defaultSummaryModel
      ])
    )
  );
  const isVideoPage = createMemo(
    () =>
      props.modalProps.currentSimPage.startsWith('/watch') ||
      props.modalProps.currentSimPage.startsWith('/shorts') ||
      props.modalProps.currentSimPage.startsWith('/live')
  );

  const triggerDownloadSettings = () => {
    if (!props.modalProps.onBuildExportPayload) return;
    setTransferStatus(
      downloadSettingsPayload(props.modalProps.onBuildExportPayload(includeApiKeysInExport()))
    );
  };

  const triggerCopyExportJson = async () => {
    if (!props.modalProps.onBuildExportPayload) return;
    setTransferStatus(
      await copySettingsPayload(props.modalProps.onBuildExportPayload(includeApiKeysInExport()))
    );
  };

  const handleApplyImportRaw = (rawText: string) => {
    if (!props.modalProps.onImportSettingsJson) return;
    const result = props.modalProps.onImportSettingsJson(rawText);
    setTransferStatus(formatImportSettingsStatus(result));
    if (result.ok) {
      setPasteImportText('');
      setShowPasteImportBox(false);
    }
  };

  const pickAccentAtClientPos = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = Math.min(rect.width, rect.height) / 2;
    let nx = (clientX - cx) / r;
    let ny = (clientY - cy) / r;
    const dist = Math.hypot(nx, ny);
    if (dist > 1) {
      nx /= dist;
      ny /= dist;
    }
    setHexDraft(null);
    props.modalProps.onChangeUiAccentColor(colorWheelPointToHex(nx, ny, 76));
  };

  return (
    <>
      {props.showSection('appearance') && (
        <AppearanceTabSection
          appThemeMode={props.modalProps.appThemeMode}
          effectiveTheme={props.modalProps.effectiveTheme}
          onSetAppThemeMode={props.modalProps.onSetAppThemeMode}
          uiAccentColor={props.modalProps.uiAccentColor}
          onChangeUiAccentColor={props.modalProps.onChangeUiAccentColor}
          uiFormatting={props.modalProps.uiFormatting}
          onChangeUiFormatting={props.modalProps.onChangeUiFormatting}
          genFormatting={props.modalProps.genFormatting}
          onChangeGenFormatting={props.modalProps.onChangeGenFormatting}
          onResetFormattingDefaults={props.modalProps.onResetFormattingDefaults}
          defaultReadabilityTheme={props.modalProps.defaultReadabilityTheme}
          onSetDefaultReadabilityTheme={props.modalProps.onSetDefaultReadabilityTheme}
          defaultSyncYouTubeTheme={props.modalProps.defaultSyncYouTubeTheme}
          onSetDefaultSyncYouTubeTheme={props.modalProps.onSetDefaultSyncYouTubeTheme}
          wheelRef={wheelRef}
          pickAccentAtClientPos={pickAccentAtClientPos}
          hexDraft={hexDraft()}
          setHexDraft={setHexDraft}
          normalizedAccent={normalizedAccent()}
          wheelPoint={wheelPoint()}
        />
      )}

      {props.showSection('summaries') && (
        <SummariesTabSection
          defaultSummaryModel={props.modalProps.defaultSummaryModel}
          onSetDefaultSummaryModel={props.modalProps.onSetDefaultSummaryModel}
          defaultSummarySource={props.modalProps.defaultSummarySource}
          onSetDefaultSummarySource={props.modalProps.onSetDefaultSummarySource}
          summaryPersona={props.modalProps.summaryPersona}
          onSetSummaryPersona={props.modalProps.onSetSummaryPersona}
          outputLanguage={props.modalProps.outputLanguage}
          onSetOutputLanguage={props.modalProps.onSetOutputLanguage}
          autoStartSummary={props.modalProps.autoStartSummary}
          onSetAutoStartSummary={props.modalProps.onSetAutoStartSummary}
          summaryDefaults={props.modalProps.summaryDefaults}
          onChangeSummaryDefaults={props.modalProps.onChangeSummaryDefaults}
          allSummaryModels={allSummaryModels()}
          decisionCoordinatorEnabled={props.modalProps.decisionCoordinatorEnabled}
          onSetDecisionCoordinatorEnabled={props.modalProps.onSetDecisionCoordinatorEnabled}
          decisionCoordinatorSessionUnavailable={props.modalProps.decisionCoordinatorSessionUnavailable}
          onRestoreDecisionCoordinatorSession={props.modalProps.onRestoreDecisionCoordinatorSession}
          translateModel={props.modalProps.translateModel}
          onSetTranslateModel={props.modalProps.onSetTranslateModel}
          translateTargetLang={props.modalProps.translateTargetLang}
          onSetTranslateTargetLang={props.modalProps.onSetTranslateTargetLang}
          liveFollowUpModel={props.modalProps.liveFollowUpModel}
          onSetLiveFollowUpModel={props.modalProps.onSetLiveFollowUpModel}
          customPromptTemplates={props.modalProps.customPromptTemplates}
          onSetCustomPromptTemplates={props.modalProps.onSetCustomPromptTemplates}
          activePromptTemplateId={props.modalProps.activePromptTemplateId}
          onSetActivePromptTemplateId={props.modalProps.onSetActivePromptTemplateId}
        />
      )}

      {props.showSection('titles') && (
        <TitlesTabSection
          altTitleMode={props.modalProps.altTitleMode}
          onSetAltTitleMode={props.modalProps.onSetAltTitleMode}
          channelTitleRules={props.modalProps.channelTitleRules}
          onSetChannelTitleRule={props.modalProps.onSetChannelTitleRule}
          onClearCachedTitles={props.modalProps.onClearCachedTitles}
          newRuleChannel={newRuleChannel()}
          setNewRuleChannel={setNewRuleChannel}
          newRuleAction={newRuleAction()}
          setNewRuleAction={setNewRuleAction}
        />
      )}

      {props.showSection('podcast') && (
        <PodcastTabSection
          defaultPodcastHostCount={props.modalProps.defaultPodcastHostCount}
          onSetDefaultPodcastHostCount={props.modalProps.onSetDefaultPodcastHostCount}
          defaultPodcastHosts={props.modalProps.defaultPodcastHosts}
          onUpdateDefaultPodcastHost={props.modalProps.onUpdateDefaultPodcastHost}
          podcastSynthesisMode={props.modalProps.podcastSynthesisMode}
          onSetPodcastSynthesisMode={props.modalProps.onSetPodcastSynthesisMode}
          defaultPodcastRate={props.modalProps.defaultPodcastRate}
          onSetDefaultPodcastRate={props.modalProps.onSetDefaultPodcastRate}
          continueAudioOnMinimize={props.modalProps.continueAudioOnMinimize}
          onSetContinueAudioOnMinimize={props.modalProps.onSetContinueAudioOnMinimize}
        />
      )}

      {props.showSection('transcript_tts') && (
        <TranscriptTtsTabSection
          voiceInputEngine={props.modalProps.voiceInputEngine}
          onSetVoiceInputEngine={props.modalProps.onSetVoiceInputEngine}
          transcribeModel={props.modalProps.transcribeModel}
          onSetTranscribeModel={props.modalProps.onSetTranscribeModel}
          translatedTranscriptEnabled={props.modalProps.translatedTranscriptEnabled}
          onSetTranslatedTranscriptEnabled={props.modalProps.onSetTranslatedTranscriptEnabled}
          translateModel={props.modalProps.translateModel}
          onSetTranslateModel={props.modalProps.onSetTranslateModel}
          translateTargetLang={props.modalProps.translateTargetLang}
          onSetTranslateTargetLang={props.modalProps.onSetTranslateTargetLang}
          selectedTtsModel={props.modalProps.selectedTtsModel}
          onSetSelectedTtsModel={props.modalProps.onSetSelectedTtsModel}
          defaultTtsVoice={props.modalProps.defaultTtsVoice}
          onSetDefaultTtsVoice={props.modalProps.onSetDefaultTtsVoice}
          browserVoices={props.modalProps.browserVoices}
          rankedBrowserVoices={rankedBrowserVoices()}
          defaultTtsRate={props.modalProps.defaultTtsRate}
          onSetDefaultTtsRate={props.modalProps.onSetDefaultTtsRate}
          defaultTtsPitch={props.modalProps.defaultTtsPitch}
          onSetDefaultTtsPitch={props.modalProps.onSetDefaultTtsPitch}
          defaultTtsVolume={props.modalProps.defaultTtsVolume}
          onSetDefaultTtsVolume={props.modalProps.onSetDefaultTtsVolume}
          liveFollowUpModel={props.modalProps.liveFollowUpModel}
          onSetLiveFollowUpModel={props.modalProps.onSetLiveFollowUpModel}
          customVoiceProfiles={props.modalProps.customVoiceProfiles}
          onAddCustomVoiceProfile={props.modalProps.onAddCustomVoiceProfile}
          onDeleteCustomVoiceProfile={props.modalProps.onDeleteCustomVoiceProfile}
          followAlong={props.modalProps.followAlong}
          onToggleFollowAlong={props.modalProps.onToggleFollowAlong}
          defaultSkipSilence={props.modalProps.defaultSkipSilence}
          onSetDefaultSkipSilence={props.modalProps.onSetDefaultSkipSilence}
          continueAudioOnMinimize={props.modalProps.continueAudioOnMinimize}
          onSetContinueAudioOnMinimize={props.modalProps.onSetContinueAudioOnMinimize}
          newVoiceName={newVoiceName()}
          setNewVoiceName={setNewVoiceName}
          newVoiceBase={newVoiceBase()}
          setNewVoiceBase={setNewVoiceBase}
          newVoiceStylePrompt={newVoiceStylePrompt()}
          setNewVoiceStylePrompt={setNewVoiceStylePrompt}
        />
      )}

      {props.showSection('history') && (
        <HistoryTabSection
          showHistoryBottomTab={props.modalProps.showHistoryBottomTab}
          onSetShowHistoryBottomTab={props.modalProps.onSetShowHistoryBottomTab}
          historyTabVisibility={props.modalProps.historyTabVisibility}
          onSetHistoryTabVisibility={props.modalProps.onSetHistoryTabVisibility}
          historyPageScope={props.modalProps.historyPageScope}
          onSetHistoryPageScope={props.modalProps.onSetHistoryPageScope}
          currentSimPage={props.modalProps.currentSimPage}
          onSetCurrentSimPage={props.modalProps.onSetCurrentSimPage}
          isVideoPage={isVideoPage()}
          closedSummariesCount={props.modalProps.closedSummariesCount}
          onClearAllHistory={props.modalProps.onClearAllHistory}
        />
      )}

      {props.showSection('keys') && (
        <KeysModelsTabSection
          apiKeys={props.modalProps.apiKeys}
          onAddApiKey={props.modalProps.onAddApiKey}
          onRenameApiKey={props.modalProps.onRenameApiKey}
          onDeleteApiKey={props.modalProps.onDeleteApiKey}
          customModels={props.modalProps.customModels}
          onAddCustomModel={props.modalProps.onAddCustomModel}
          onRemoveCustomModel={props.modalProps.onRemoveCustomModel}
          onRefreshModels={props.modalProps.onRefreshModels}
          onResetAllSettings={props.modalProps.onResetAllSettings}
          newKeyName={newKeyName()}
          setNewKeyName={setNewKeyName}
          newKeyValue={newKeyValue()}
          setNewKeyValue={setNewKeyValue}
          newCustomModel={newCustomModel()}
          setNewCustomModel={setNewCustomModel}
          includeApiKeysInExport={includeApiKeysInExport()}
          setIncludeApiKeysInExport={setIncludeApiKeysInExport}
          showPasteImportBox={showPasteImportBox()}
          setShowPasteImportBox={setShowPasteImportBox}
          pasteImportText={pasteImportText()}
          setPasteImportText={setPasteImportText}
          transferStatus={transferStatus()}
          triggerDownloadSettings={triggerDownloadSettings}
          triggerCopyExportJson={triggerCopyExportJson}
          handleApplyImportRaw={handleApplyImportRaw}
          importFileInputRef={importFileInputRef}
          transferCardRef={props.transferCardRef}
        />
      )}
    </>
  );
};
