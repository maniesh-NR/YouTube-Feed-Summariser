import { For, Show, Suspense, lazy, type Component } from 'solid-js';
import {
  clampWindowBounds,
  computeDefaultWindowBounds,
  computeTieredOverlayZIndex,
  getAdaptiveWindowFlags,
  normalizePodcastHostCount,
  resolveActivePromptTemplate,
  type SummaryWindowTitleMode
} from '../utils/userscript-helpers';
import {
  buildWindowPodcastHandlers,
  buildWindowRegenerateHandler,
  buildWindowTtsHandlers
} from './summary-window/open-windows-callbacks';
import type { OpenSummaryWindowsLayerProps } from './summary-window/open-windows-layer-types';

export type { OpenSummaryWindowsLayerProps };

const LazyFloatingSummaryWindow = lazy(() =>
  import('./FloatingSummaryWindow').then((mod) => ({ default: mod.FloatingSummaryWindow }))
);

export const OpenSummaryWindowsLayer: Component<OpenSummaryWindowsLayerProps> = (props) => {
  return (
    <For each={Object.keys(props.openWindows())}>
      {(videoId, winIdx) => {
        const winState = () => props.openWindows()[videoId];
        const video = () => props.effectiveVideos().find((v) => v.id === videoId);
        const bounds = () => {
          const vw = props.viewportSize().width;
          const vh = props.viewportSize().height;
          const rawBounds = props.windowBounds()[videoId] || computeDefaultWindowBounds({ width: vw, height: vh }, winIdx());
          return clampWindowBounds(rawBounds, { width: vw, height: vh });
        };
        const adaptive = () => {
          const b = bounds();
          const liveSize = props.windowSizeMap()[videoId];
          const effectiveWidth = liveSize?.width ? Math.min(liveSize.width, b.width) : b.width;
          const effectiveHeight = liveSize?.height ? Math.min(liveSize.height, b.height) : b.height;
          return getAdaptiveWindowFlags(effectiveWidth, effectiveHeight);
        };
        const showOptionsRow = () => !adaptive().collapseOptionsRow || Boolean(props.compactOptionsExpanded()[videoId]);
        const zIndex = () => props.windowZIndices()[videoId] || computeTieredOverlayZIndex('floating_window', 0, 'simulator');
        const isFocused = () => props.focusedVideoId() === videoId;
        const persona = () => props.windowPersonas()[videoId] || props.summaryPersona();
        const focusWin = () => props.focusWindow(videoId);

        const onRegenerate = buildWindowRegenerateHandler(props, videoId, persona);
        const ttsHandlers = buildWindowTtsHandlers(props, videoId);
        const podcastHandlers = buildWindowPodcastHandlers(props, videoId, video);

        return (
          <Show when={winState() && !winState()!.minimized && video()}>
            <Suspense fallback={null}>
              <LazyFloatingSummaryWindow
                video={video()!}
                winState={winState()!}
                bounds={bounds()}
                zIndex={zIndex()}
                isFocused={isFocused()}
                isFocusAnimating={props.focusAnimatingVideoId() === videoId}
                adaptive={adaptive()}
                showOptionsRow={showOptionsRow()}
                compactOptionsExpanded={Boolean(props.compactOptionsExpanded()[videoId])}
                setContainerRef={(el) => {
                  props.windowContainerRefs.current[videoId] = el;
                }}
                onFocus={() => props.focusWindow(videoId)}
                onStartDrag={(e) => props.startVideoDrag(videoId, bounds(), focusWin)(e)}
                onStartResize={(dir) => (e) => props.startVideoResize(videoId, bounds(), focusWin)(dir)(e)}
                onResizeKeyDown={(dir) => (e) => props.createVideoResizeKeyDown(videoId, bounds(), focusWin)(dir)(e)}
                onGripKeyDown={(e) => props.createVideoGripKeyDown(videoId, bounds(), focusWin)(e)}
                toast={props.ttsToasts()[videoId]}
                effectiveTheme={props.effectiveTheme()}
                readabilityMode={Boolean(props.readabilityMode()[videoId])}
                readabilityTheme={props.readabilityTheme()[videoId] || 'system'}
                readabilityFont={props.readabilityFont()[videoId] || 'serif'}
                readabilitySize={props.readabilitySize()[videoId] || 17}
                syncYouTubeTheme={props.syncYouTubeTheme()[videoId] !== false}
                simulatedYouTubeTheme={props.simulatedYouTubeTheme()}
                onToggleReadabilityMode={() =>
                  props.setReadabilityMode((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                }
                onExitReadability={() => props.setReadabilityMode((prev) => ({ ...prev, [videoId]: false }))}
                onToggleSyncYouTubeTheme={() => {
                  const isCurrentlySync = props.syncYouTubeTheme()[videoId] !== false;
                  const nextSync = !isCurrentlySync;
                  props.setSyncYouTubeTheme((prev) => ({ ...prev, [videoId]: nextSync }));
                  if (nextSync) {
                    props.setReadabilityTheme((prev) => ({ ...prev, [videoId]: props.simulatedYouTubeTheme() }));
                  }
                }}
                onSelectReadabilityTheme={(t) => {
                  props.setSyncYouTubeTheme((prev) => ({ ...prev, [videoId]: false }));
                  props.setReadabilityTheme((prev) => ({ ...prev, [videoId]: t }));
                }}
                onToggleReadabilityFont={() =>
                  props.setReadabilityFont((prev) => ({
                    ...prev,
                    [videoId]: (prev[videoId] || 'serif') === 'serif' ? 'sans' : 'serif'
                  }))
                }
                onChangeReadabilitySize={(delta) =>
                  props.setReadabilitySize((prev) => ({
                    ...prev,
                    [videoId]: Math.max(13, Math.min(26, (prev[videoId] || 17) + delta))
                  }))
                }
                exportMenuOpen={Boolean(props.exportMenuOpen()[videoId])}
                onToggleExportMenu={() =>
                  props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                }
                headerOverflowOpen={Boolean(props.headerOverflowOpen()[videoId])}
                onToggleHeaderOverflow={(e) => {
                  e.stopPropagation();
                  props.setHeaderOverflowOpen((prev) => ({ ...prev, [videoId]: !prev[videoId] }));
                }}
                onCloseHeaderOverflow={() => props.setHeaderOverflowOpen((prev) => ({ ...prev, [videoId]: false }))}
                copiedVideoUrl={props.copiedVideoId() === videoId}
                onCopyVideoUrl={() => props.copyVideoUrl(videoId)}
                onOpenHistory={() => {
                  props.bumpHistoryZIndex();
                  props.setHistoryOpen(true);
                }}
                onOpenSettings={() => {
                  props.bumpSettingsZIndex();
                  props.setSettingsOpen(true);
                }}
                genFormatting={props.genFormatting()}
                onMinimize={() => props.minimizeWindow(videoId)}
                onClose={() => props.closeWindow(videoId)}
                onExportTxt={() => {
                  props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                  props.handleExportTxt(video()!, winState()!.mode);
                }}
                onExportPdf={() => {
                  props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                  props.handleExportPdf(video()!, winState()!.mode);
                }}
                onExportJson={() => {
                  props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                  props.handleExportJson(video()!, winState()!.mode);
                }}
                onExportMarkdown={() => {
                  props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                  props.handleExportMarkdown(video()!, winState()!.mode);
                }}
                onCopyMarkdown={() => {
                  props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                  void props.handleCopyMarkdown(video()!, winState()!.mode);
                }}
                openWindowsCount={Object.keys(props.openWindows()).length}
                onSnapWindow={(preset) => props.snapSingleWindow(videoId, preset)}
                onTileWindows={props.tileOpenWindows}
                onBatchExportOpen={(fmt) => {
                  void props.handleBatchExportOpenWindows(fmt);
                }}
                onChangeWinMode={(m) => {
                  if (m !== winState()!.mode) {
                    props.stopTts(videoId);
                    props.stopVoiceRecognition(videoId);
                    props.stopPodcastVoiceRecognition(videoId);
                    props.cancelWindowFactCheck(videoId);
                    props.cancelWindowTranslations(videoId, false);
                  }
                  if (m !== 'podcast') {
                    props.stopPodcastPlayback(videoId, false);
                    props.cancelWindowPodcastInteraction(videoId);
                  }
                  props.setOpenWindows((prev) => ({ ...prev, [videoId]: { ...prev[videoId], mode: m } }));
                }}
                onChangeWinSource={(s) => {
                  if (s !== winState()!.source) {
                    props.stopTts(videoId);
                    props.stopPodcastPlayback(videoId, false);
                    props.stopVoiceRecognition(videoId);
                    props.stopPodcastVoiceRecognition(videoId);
                    props.cancelWindowFactCheck(videoId);
                    props.cancelWindowTranslations(videoId, false);
                    props.cancelWindowPodcastInteraction(videoId);
                  }
                  props.setOpenWindows((prev) => ({ ...prev, [videoId]: { ...prev[videoId], source: s } }));
                }}
                selectedModel={props.windowModels()[videoId] || 'gemini-3.8-flash'}
                onSelectModel={(val) => {
                  props.setWindowModels((prev) => ({ ...prev, [videoId]: val }));
                  props.setWindowFallbackNote((prev) => ({ ...prev, [videoId]: null }));
                }}
                simAskFailure={Boolean(props.simAskFailure()[videoId])}
                onToggleSimAskFailure={(checked) =>
                  props.setSimAskFailure((prev) => ({ ...prev, [videoId]: checked }))
                }
                fallbackNote={props.windowFallbackNote()[videoId] || null}
                onRegenerate={onRegenerate}
                onToggleCompactOptions={() =>
                  props.setCompactOptionsExpanded((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                }
                transcriptMode={props.transcriptModes()[videoId] || 'fast'}
                onSetTranscriptMode={(m) => props.setTranscriptModes((prev) => ({ ...prev, [videoId]: m }))}
                persona={persona()}
                onSelectPersona={(p) => props.handleSelectWindowPersona(videoId, p)}
                customPromptTemplates={props.customPromptTemplates()}
                activePromptTemplateId={props.activePromptTemplateId()}
                onSelectPromptTemplate={(id) => {
                  props.onSelectPromptTemplate(id);
                  const activeTpl = resolveActivePromptTemplate(id, props.customPromptTemplates());
                  props.showTtsToast(
                    activeTpl ? `Template: ${activeTpl.label}` : 'Template: Default',
                    videoId
                  );
                  props.announceLive(
                    activeTpl
                      ? `Prompt template switched to ${activeTpl.label}`
                      : 'Prompt template reset to Default'
                  );
                }}
                altTitlesEnabled={props.altTitlesEnabled()}
                onSetAltTitlesEnabled={props.handleSetAltTitlesEnabled}
                headerTitleMode={props.headerTitleModes()[videoId] || 'ai'}
                onToggleHeaderTitleMode={() =>
                  props.setHeaderTitleModes((prev) => {
                    const nextMode: SummaryWindowTitleMode = (prev[videoId] || 'ai') === 'ai' ? 'original' : 'ai';
                    props.announceLive(`Window title switched to ${nextMode === 'ai' ? 'AI summary title' : 'original video title'}`);
                    return { ...prev, [videoId]: nextMode };
                  })
                }
                onRegenerateTitle={() => props.handleRegenerateCardTitle(videoId, video()!)}
                showFactCheck={props.summaryDefaults().fc}
                autoFactCheck={props.summaryDefaults().autoFactCheck !== false}
                showSources={props.summaryDefaults().src}
                showVisuals={props.summaryDefaults().img}
                factModel={props.summaryDefaults().factModel || 'gemini-3.8-flash'}
                factCheckResult={props.factCheckResults()[videoId]}
                simFactCheckUnavailable={Boolean(props.simFactCheckUnavailable()[videoId])}
                onToggleSimFactCheckUnavailable={(val) =>
                  props.setSimFactCheckUnavailable((prev) => ({ ...prev, [videoId]: val }))
                }
                isRunningFactCheck={Boolean(props.factCheckingMap()[videoId])}
                onRerunFactCheck={() => props.handleRerunFactCheck(videoId)}
                onToggleSummaryOpt={(patch) => props.setSummaryDefaults((prev) => ({ ...prev, ...patch }))}
                tts={props.ttsState()[videoId] || { status: 'idle', rate: 1.0 }}
                currentVol={props.ttsVolume()[videoId] ?? 1.0}
                currentPitch={props.ttsPitch()[videoId] ?? 1.0}
                skipSilence={props.skipSilence()[videoId] !== false}
                selectedVoice={props.selectedVoice()[videoId] || props.defaultTtsVoice() || 'ai:Kore'}
                browserVoices={props.browserVoices()}
                customVoiceProfiles={props.customVoiceProfiles()}
                ttsModel={props.selectedTtsModel()}
                activeTtsLine={props.activeTtsLine()[videoId] ?? null}
                activeTtsTs={props.activeTtsTs()[videoId] ?? null}
                onSelectVoice={ttsHandlers.onSelectVoice}
                onToggleTts={(txt) => props.toggleTts(videoId, txt)}
                onRewindTts={(txt) => props.rewindTts(videoId, txt)}
                onSkipTts={(txt) => props.skipTts(videoId, txt)}
                onStopTts={() => props.stopTts(videoId)}
                onSetTtsRate={(r) => props.setTtsRate(videoId, r)}
                onCycleTtsRate={(txt) => props.cycleTtsRate(videoId, txt)}
                onSetTtsVolume={(val) => props.applyTtsVolume(videoId, val)}
                onSetTtsPitch={(val) => props.applyTtsPitch(videoId, val)}
                onToggleSkipSilence={ttsHandlers.onToggleSkipSilence}
                activeSeek={props.activeSeek()[videoId] || null}
                simPlaybackPlaying={Boolean(props.simPlaybackPlaying?.()[videoId])}
                followAlong={props.followAlong()}
                onToggleFollowAlong={props.handleToggleFollowAlong}
                onSeekTimestamp={(tsStr, sec) => props.handleSeekTimestamp(videoId, tsStr, sec)}
                onToggleSimPlayback={() => props.handleToggleSimPlayback?.(videoId)}
                transcriptSearchQuery={props.transcriptSearch()[videoId] || ''}
                onChangeTranscriptSearch={(q) => props.setTranscriptSearch((prev) => ({ ...prev, [videoId]: q }))}
                transcriptFilterOnly={Boolean(props.transcriptFilterOnly()[videoId])}
                onChangeTranscriptFilterOnly={(checked) =>
                  props.setTranscriptFilterOnly((prev) => ({ ...prev, [videoId]: checked }))
                }
                activeMatchIndex={props.activeMatchIndex()[videoId] ?? 0}
                onSetActiveMatchIndex={(idx) => props.setActiveMatchIndex((prev) => ({ ...prev, [videoId]: idx }))}
                closedSummariesCount={props.closedSummariesCount()}
                responseRatings={props.responseRatings()}
                openRatingNoteKey={props.openRatingNoteKey()}
                setOpenRatingNoteKey={props.setOpenRatingNoteKey}
                onRateResponse={props.handleRateResponse}
                onShowToast={props.showTtsToast}
                turns={props.conversationTurns()[videoId] || []}
                isAnsweringFollowUp={Boolean(props.isAnsweringFollowUp()[videoId])}
                regeneratingTurnIdx={props.regeneratingTurnIdx()[videoId] ?? null}
                onEditAndRegenerateTurn={(tIdx, editedQ) => props.handleEditAndRegenerateTurn(videoId, tIdx, editedQ)}
                onRegenerateTurn={(tIdx) => props.handleRegenerateTurn(videoId, tIdx)}
                onStepTurnVersion={(tIdx, delta) => props.handleStepTurnVersion(videoId, tIdx, delta)}
                onDeleteTurn={(tIdx) => props.handleDeleteFollowUpTurn(videoId, tIdx)}
                onClearChatHistory={() => props.handleClearFollowUpHistory(videoId)}
                followUpMode={props.followUpMode()[videoId] || 'standard'}
                onChangeFollowUpMode={(nextMode) => props.handleChangeFollowUpMode(videoId, nextMode)}
                liveSessionActive={Boolean(props.liveSessionActive()[videoId])}
                onToggleLiveSession={() => props.handleToggleLiveSession(videoId)}
                simFollowUpErrorKind={props.simFollowUpErrorKind()[videoId] || 'none'}
                onChangeSimFollowUpErrorKind={(k) => {
                  props.setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: k }));
                }}
                followUpErrorState={props.followUpErrorState()[videoId] || null}
                onRetryFollowUpError={() => props.handleRetryFollowUpError(videoId)}
                onTryNextFollowUpModel={() => props.handleTryNextFollowUpModel(videoId)}
                onResetModelCooldowns={() => props.handleResetModelCooldowns(videoId)}
                translateTargetLang={props.windowTranslateTargetLang()[videoId] || props.translateTargetLang()}
                onChangeTranslateTargetLang={(lang) =>
                  props.setWindowTranslateTargetLang((prev) => ({ ...prev, [videoId]: lang }))
                }
                translationEntry={props.translationsMap()[`${videoId}::${winState()!.mode}`] || null}
                isTranslating={Boolean(props.translatingMap()[`${videoId}::${winState()!.mode}`])}
                translatingTargetLang={props.translatingLangMap()[`${videoId}::${winState()!.mode}`] || ''}
                onTranslateActive={() => props.handleTranslateActive(video()!, winState()!.mode)}
                onToggleTranslationView={() => props.handleToggleTranslationView(videoId, winState()!.mode)}
                translatedTranscriptEnabled={props.translatedTranscriptEnabled()}
                onToggleTranslatedTranscript={() => {
                  const nextVal = !props.translatedTranscriptEnabled();
                  props.setTranslatedTranscriptEnabled(nextVal);
                  if (nextVal && winState()!.mode === 'transcript') {
                    props.handleTranslateActive(video()!, 'transcript');
                  }
                }}
                decisionCoordinatorEnabled={props.decisionCoordinatorEnabled()}
                decisionCoordinatorSessionUnavailable={props.decisionCoordinatorSessionUnavailable()}
                onToggleSimDecisionUnavailable={(val) => {
                  props.setDecisionCoordinatorSessionUnavailable(val);
                  props.announceLive(
                    val
                      ? 'gemini-decision-1 unavailable: reverted to deterministic ladder for this session'
                      : 'gemini-decision-1 coordinator restored'
                  );
                }}
                composerText={props.composerText()[videoId] || ''}
                onChangeComposerText={(text) => props.handleChangeComposerText(videoId, text)}
                composerModel={props.composerModel()[videoId] || 'gemini-3.8-flash'}
                onSelectComposerModel={(mId) => props.handleSelectComposerModel(videoId, mId)}
                simFollowUpUnavailable={Boolean(props.simFollowUpUnavailable()[videoId])}
                onToggleSimFollowUpUnavailable={(checked) =>
                  props.setSimFollowUpUnavailable((prev) => ({ ...prev, [videoId]: checked }))
                }
                followUpFallbackNote={props.followUpFallbackNote()[videoId] || null}
                composerGSearch={props.composerGSearch()[videoId] !== false}
                onToggleComposerGSearch={() =>
                  props.setComposerGSearch((prev) => ({ ...prev, [videoId]: prev[videoId] === false }))
                }
                composerGMaps={props.composerGMaps()[videoId] === true}
                onToggleComposerGMaps={() =>
                  props.setComposerGMaps((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
                }
                isRecordingVoice={Boolean(props.isRecordingVoice()[videoId])}
                voiceInputEngine={props.voiceInputEngine()}
                onToggleVoiceInput={() => props.handleToggleVoiceInput(videoId)}
                onSendFollowUp={() => props.handleSendFollowUp(videoId)}
                podcastHostCount={normalizePodcastHostCount(props.podcastHostCount()[videoId] ?? 2)}
                podcastHosts={props.getPodcastHostsForVideo(videoId)}
                podcastEpisode={props.podcastEpisodes()[videoId] || null}
                podcastGenerating={Boolean(props.podcastGenerating()[videoId])}
                podcastInteracting={Boolean(props.podcastInteracting()[videoId])}
                podcastListeningVoice={Boolean(props.podcastListeningVoice()[videoId])}
                podcastPlaybackStatus={props.podcastPlaybackStatus()[videoId] || 'idle'}
                podcastActiveTurnIdx={props.podcastActiveTurnIdx()[videoId] ?? 0}
                podcastRate={props.podcastRate()[videoId] ?? 1.0}
                podcastQaDraft={props.podcastQaDraft()[videoId] || ''}
                onChangePodcastHostCount={podcastHandlers.onChangePodcastHostCount}
                onUpdatePodcastHost={podcastHandlers.onUpdatePodcastHost}
                onGeneratePodcast={() => props.handleGeneratePodcast(video()!)}
                onTogglePodcastPlayback={podcastHandlers.onTogglePodcastPlayback}
                onStepPodcastTurn={podcastHandlers.onStepPodcastTurn}
                onStopPodcastPlayback={() => props.stopPodcastPlayback(videoId, true)}
                onChangePodcastRate={podcastHandlers.onChangePodcastRate}
                onPlayPodcastFromTurn={podcastHandlers.onPlayPodcastFromTurn}
                onChangePodcastQaDraft={(val) =>
                  props.setPodcastQaDraft((prev) => ({ ...prev, [videoId]: val }))
                }
                onSubmitPodcastInteraction={podcastHandlers.onSubmitPodcastInteraction}
                onTogglePodcastVoiceQuestion={podcastHandlers.onTogglePodcastVoiceQuestion}
              />
            </Suspense>
          </Show>
        );
      }}
    </For>
  );
};
