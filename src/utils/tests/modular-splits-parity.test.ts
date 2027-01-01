import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Modular splits for 02a/02b2/03b2/04a2/05e/05g/06b/08a1b/08a2/09a2/09b2/10a3/10b1, podcast helper, and test suites stay synced and under limits', () => {
  const root = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'userscript/manifest.json'), 'utf8'));
  const modules: Array<{ path: string; lineCount: number }> = manifest.modules || [];
  const names = modules.map((m) => m.path);

  assert.equal(modules.length, 167, 'Userscript manifest tracks 167 modular files');
  for (const removed of [
    'userscript/src/00-config-and-state.js',
    'userscript/src/01-storage-and-retention.js',
    'userscript/src/02a-dom-icons-and-formatting.js',
    'userscript/src/02b1-chapters-and-exports.js',
    'userscript/src/02b2-pdf-speech-and-batch-export.js',
    'userscript/src/03b2-models-tts-and-followup.js',
    'userscript/src/04a2-titles-personas-and-watch.js',
    'userscript/src/05e-async-gemini-and-decisions.js',
    'userscript/src/05g-transcript-fetch-and-youtube-ask.js',
    'userscript/src/06a-markdown-factcheck-and-visuals.js',
    'userscript/src/06b-tts-images-and-producer.js',
    'userscript/src/07a1-overlay-manager-and-window-core.js',
    'userscript/src/07a2a-window-dock-bounds-and-player.js',
    'userscript/src/07b1-window-toolbar-and-tts-controls.js',
    'userscript/src/07c1-window-composer-and-options.js',
    'userscript/src/07c2a-window-followup-live-voice-and-query.js',
    'userscript/src/07d1b-window-body-factcheck-and-followup.js',
    'userscript/src/07d2-window-ratings-transcript-and-speech.js',
    'userscript/src/07e1a-window-podcast-generation.js',
    'userscript/src/07e1b-window-podcast-playback.js',
    'userscript/src/07f-window-readability-and-exports.js',
    'userscript/src/08a1b-settings-dialog-summaries-and-titles.js',
    'userscript/src/08a2-settings-dialog-media-and-keys.js',
    'userscript/src/08b1a-dock-fullscreen-and-history-shell.js',
    'userscript/src/09a2-dearrow-and-thumbnails.js',
    'userscript/src/09b1-feed-cards-and-titles.js',
    'userscript/src/09b2-feed-observers-and-css.js',
    'userscript/src/10a3-styles-toolbar-tts-and-transcript.js',
    'userscript/src/10b1-styles-controls-and-thread.js',
    'userscript/src/06a1-markdown-dom-renderer.js',
    'userscript/src/07d1a-window-body-core-and-modes.js',
    'userscript/src/07d2a-window-ratings-and-transcript-search.js',
    'userscript/src/07e2-window-podcast-studio-and-player.js',
    'userscript/src/10a3b-styles-toast-and-transcript.js',
    'userscript/src/10c2-styles-light-theme-palette-and-shadow.js',
    'userscript/src/11a-events-sync-and-commands.js',
    'userscript/src/11b-migration-init-and-tests.js'
  ]) {
    assert.equal(names.includes(removed), false, `${removed} removed after split`);
  }

  for (const added of [
    'userscript/src/01a-storage-taxonomy-and-eviction.js',
    'userscript/src/01b-storage-reconcile-and-gm-wrappers.js',
    'userscript/src/02a1-dom-helpers-and-icons.js',
    'userscript/src/02a2-math-formatting-and-editorial.js',
    'userscript/src/02b2a-pdf-speech-and-subtitles.js',
    'userscript/src/02b2b-followup-metrics-and-batch-export.js',
    'userscript/src/03b2a-models-tts-and-voice-profiles.js',
    'userscript/src/03b2b-followup-branches-stars-and-search.js',
    'userscript/src/04a2a-titles-personas-and-watch-title.js',
    'userscript/src/04a2b-watch-revert-and-thumbnails.js',
    'userscript/src/05e1-async-abort-models-and-decisions.js',
    'userscript/src/05e1b-decision-coordinator-and-raw.js',
    'userscript/src/05e2-dearrow-decisions-and-gemini-raw.js',
    'userscript/src/05e2b-gemini-raw-api.js',
    'userscript/src/05g1-transcript-fetch-routes.js',
    'userscript/src/05g2-youtube-ask-provider.js',
    'userscript/src/06a1a-markdown-inline-and-tables.js',
    'userscript/src/06a1b-markdown-block-and-visual-renderer.js',
    'userscript/src/06a2-factcheck-and-visual-coordinator.js',
    'userscript/src/06b1-tts-translate-and-ai-images.js',
    'userscript/src/06b2-fallback-policy-and-producer.js',
    'userscript/src/07a1a-overlay-manager-and-focus-trap.js',
    'userscript/src/07a1b-window-constructor-and-core-jobs.js',
    'userscript/src/07b1a-window-toolbar-and-options-row.js',
    'userscript/src/07b1b-window-tts-controls-and-voices.js',
    'userscript/src/07c1a-window-advanced-panel-and-selects.js',
    'userscript/src/07c1b-window-composer-and-incremental-sync.js',
    'userscript/src/07d2a1-window-ratings-and-transcript-search-bar.js',
    'userscript/src/07d2a2-window-transcript-actions-and-speed.js',
    'userscript/src/07d2b-window-transcript-body-and-speech.js',
    'userscript/src/07e2a-window-podcast-setup-and-player.js',
    'userscript/src/07e2b-window-podcast-waveform-and-search.js',
    'userscript/src/07f1-window-mode-and-theme-sync.js',
    'userscript/src/07f2-window-readability-view.js',
    'userscript/src/07f3-window-exports-and-render-all.js',
    'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js',
    'userscript/src/08a1b2-settings-dialog-language-and-titles.js',
    'userscript/src/08a2a-settings-dialog-podcast-tts-and-history.js',
    'userscript/src/08a2b-settings-dialog-keys-and-transfer.js',
    'userscript/src/09a2a-dearrow-formatting-and-thumbnails.js',
    'userscript/src/09a2b-dearrow-dom-inspection-and-sync.js',
    'userscript/src/09b1a-feed-cards-and-rules.js',
    'userscript/src/09b1b-feed-ai-titles-and-refresh.js',
    'userscript/src/09b2a-feed-visibility-and-queue.js',
    'userscript/src/09b2b-feed-mutations-and-css.js',
    'userscript/src/10a3a-styles-toolbar-and-tts-controls.js',
    'userscript/src/10a3b1-styles-toast-and-transcript-bar.js',
    'userscript/src/10a3b2-styles-chapters-and-transcript-lines.js',
    'userscript/src/10b1a-styles-controls-visuals-and-lightbox.js',
    'userscript/src/10b1b-styles-confirm-factcheck-and-thread.js',
    'userscript/src/11a1-keyboard-and-escape-events.js',
    'userscript/src/11a2-cross-tab-sync-and-commands.js',
    'userscript/src/11b1-migration-and-init.js',
    'userscript/src/11b2-test-surface-core.js',
    'userscript/src/11b3-test-surface-extended.js'
  ]) {
    assert.equal(names.includes(added), true, `${added} present in manifest.json`);
  }

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  for (const mod of modules) {
    const actualLines = countLines(mod.path);
    assert.ok(actualLines <= 800, `${mod.path} (${actualLines} lines) stays <= 800 lines`);
  }

  for (const mod of [
    'userscript/src/01a-storage-taxonomy-and-eviction.js',
    'userscript/src/01b-storage-reconcile-and-gm-wrappers.js',
    'userscript/src/02a1-dom-helpers-and-icons.js',
    'userscript/src/02a2-math-formatting-and-editorial.js',
    'userscript/src/02b2a-pdf-speech-and-subtitles.js',
    'userscript/src/02b2b-followup-metrics-and-batch-export.js',
    'userscript/src/07d2a1-window-ratings-and-transcript-search-bar.js',
    'userscript/src/07d2a2-window-transcript-actions-and-speed.js',
    'userscript/src/07d2b-window-transcript-body-and-speech.js',
    'userscript/src/07f1-window-mode-and-theme-sync.js',
    'userscript/src/07f2-window-readability-view.js',
    'userscript/src/07f3-window-exports-and-render-all.js',
    'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js',
    'userscript/src/08a1b2-settings-dialog-language-and-titles.js',
    'userscript/src/09b1a-feed-cards-and-rules.js',
    'userscript/src/09b1b-feed-ai-titles-and-refresh.js',
    'userscript/src/09b2a-feed-visibility-and-queue.js',
    'userscript/src/09b2b-feed-mutations-and-css.js',
    'userscript/src/10b1a-styles-controls-visuals-and-lightbox.js',
    'userscript/src/10b1b-styles-confirm-factcheck-and-thread.js',
    'userscript/src/11b1-migration-and-init.js',
    'userscript/src/11b2-test-surface-core.js',
    'userscript/src/11b3-test-surface-extended.js'
  ]) {
    assert.ok(countLines(mod) < 600, `${mod} stays < 600 lines`);
  }

  for (const removed of [
    'userscript/src/04b1-window-bounds-and-history-prefs.js',
    'userscript/src/04b2-summary-cache-and-invalidation.js',
    'userscript/src/07b2a-window-tts-core-playback.js',
    'userscript/src/08a1a-settings-dialog-shell-and-appearance.js',
    'userscript/src/10a1-styles-tokens-and-shell.js'
  ]) {
    assert.equal(names.includes(removed), false, `${removed} removed from manifest.json`);
  }
  for (const mod of [
    'userscript/src/04b1a-alt-titles-drafts-and-history-prefs.js',
    'userscript/src/04b1b-window-bounds-and-interactions.js',
    'userscript/src/04b2a-cache-index-rw-and-clear.js',
    'userscript/src/04b2b-dearrow-title-formatting-and-state.js',
    'userscript/src/07a2a1-window-dock-bounds-and-lifecycle.js',
    'userscript/src/07a2a2-window-player-seek-and-modal.js',
    'userscript/src/07b2a1-window-tts-cue-highlight-and-timers.js',
    'userscript/src/07b2a2-window-tts-start-pause-and-stop.js',
    'userscript/src/07d1b1-window-body-factcheck-and-thread-bar.js',
    'userscript/src/07d1b2-window-body-turns-and-scroll.js',
    'userscript/src/08a1a1-settings-dialog-shell-and-search.js',
    'userscript/src/08a1a2-settings-dialog-appearance-and-accent.js',
    'userscript/src/08b1a1-dock-fullscreen-and-history-tab.js',
    'userscript/src/08b1a2-history-dialog-shell-and-filters.js',
    'userscript/src/10a1a-styles-tokens-dock-and-floating-shell.js',
    'userscript/src/10a1b-styles-win-header-compact-and-ratings.js',
    'userscript/src/10c2a-styles-light-theme-palette.js',
    'userscript/src/10c2b-styles-command-palette-and-shadow.js'
  ]) {
    assert.equal(names.includes(mod), true, `${mod} present in manifest.json`);
    assert.ok(countLines(mod) < 550, `${mod} stays < 550 lines`);
  }
  for (const mod of [
    'userscript/src/00a-config-and-telemetry-redaction.js',
    'userscript/src/00b-overlay-tiers-and-runtime-caches.js',
    'userscript/src/02b1a-chapters-and-chunking.js',
    'userscript/src/02b1b-markdown-and-obsidian-export.js',
    'userscript/src/07c2a1-window-live-session-and-voice.js',
    'userscript/src/07c2a2-window-followup-query-execution.js',
    'userscript/src/07e1a1-window-podcast-hosts-and-prefetch.js',
    'userscript/src/07e1a2-window-podcast-script-and-turns.js',
    'userscript/src/07e1b1-window-podcast-audio-player.js',
    'userscript/src/07e1b2-window-podcast-waveform-and-voice.js'
  ]) {
    assert.equal(names.includes(mod), true, `${mod} present in manifest.json`);
    assert.ok(countLines(mod) < 500, `${mod} stays < 500 lines`);
  }
  for (const mod of modules) {
    assert.ok(countLines(mod.path) < 450, `${mod.path} (${countLines(mod.path)} lines) stays < 450 lines`);
  }

  // Simulator component & controller splits
  assert.ok(countLines('src/App.tsx') < 160);
  assert.ok(countLines('src/hooks/useSimController.ts') < 280);
  assert.ok(countLines('src/hooks/useSimControllerCore.ts') < 450);
  assert.ok(countLines('src/components/summary-window/SummaryContentSection.tsx') < 400);
  assert.ok(countLines('src/components/summary-window/SummaryActionAndTranslateBars.tsx') < 300);
  assert.ok(countLines('src/components/summary-window/SummaryFactCheckBox.tsx') < 220);
  assert.ok(countLines('src/components/summary-window/TranscriptTabSection.tsx') < 400);
  assert.ok(countLines('src/components/summary-window/useTranscriptTabController.ts') < 400);
  assert.ok(countLines('src/components/summary-window/TranscriptToolbar.tsx') < 420);
  assert.ok(countLines('src/components/summary-window/TranscriptCueRow.tsx') < 220);
  assert.ok(countLines('src/components/summary-window/transcript-prefs.ts') < 120);
  assert.ok(countLines('src/components/summary-window/SummaryWindowHeader.tsx') < 480);
  assert.ok(countLines('src/components/summary-window/SummaryHeaderMenus.tsx') < 400);
  assert.ok(countLines('src/components/summary-window/SummaryHeaderLayoutPopover.tsx') < 400);
  assert.ok(countLines('src/data/mock-videos.ts') < 400);
  assert.ok(countLines('src/data/mock-videos-extra.ts') < 400);
  assert.ok(countLines('src/components/OpenSummaryWindowsLayer.tsx') < 450);
  assert.ok(countLines('src/components/summary-window/open-windows-layer-types.ts') < 280);
  assert.ok(countLines('src/components/summary-window/open-windows-callbacks.ts') < 220);
  assert.ok(countLines('src/components/FloatingSummaryWindow.tsx') < 620);
  assert.ok(countLines('src/components/summary-window/SummaryImageLightbox.tsx') < 160);
  assert.ok(countLines('src/components/summary-window/resize-handles.ts') < 90);
  assert.ok(countLines('src/components/summary-window/chapter-jump.ts') < 120);
  assert.ok(countLines('src/components/HistoryDialogModal.tsx') < 560);
  assert.ok(countLines('src/components/history-dialog/HistoryFilterToolbar.tsx') < 250);
  assert.ok(countLines('src/components/history-dialog/HistoryBatchBar.tsx') < 100);
  assert.ok(countLines('src/components/HistoryDialogCard.tsx') < 250);
  assert.ok(countLines('src/components/AiChatDrawer.tsx') < 560);
  assert.ok(countLines('src/hooks/chat-drawer/useChatDrawerShortcuts.ts') < 220);
  assert.ok(countLines('src/hooks/chat-drawer/useChatDrawerNavigation.ts') < 220);
  assert.ok(countLines('src/components/PodcastStudioPanel.tsx') < 500);
  assert.ok(countLines('src/components/podcast-studio/PodcastSetupCard.tsx') < 260);
  assert.ok(countLines('src/components/podcast-studio/PodcastDialogueList.tsx') < 220);
  assert.ok(countLines('src/components/chat-drawer/ChatDrawerHeader.tsx') < 280);
  assert.ok(countLines('src/components/SettingsModal.tsx') < 630);
  assert.ok(countLines('src/components/settings/settings-modal-types.ts') < 190);
  assert.ok(countLines('src/components/settings/settings-transfer.ts') < 100);
  assert.ok(countLines('src/components/settings/settings-row-filter.ts') < 180);

  // Helper splits
  assert.ok(countLines('src/utils/helpers/podcast.ts') < 20);
  assert.ok(countLines('src/utils/helpers/podcast/script-and-hosts.ts') < 500);
  assert.ok(countLines('src/utils/helpers/podcast/parts-and-interactions.ts') < 500);
  assert.ok(countLines('src/utils/helpers/podcast/waveforms-filter-and-export.ts') < 520);
  assert.ok(countLines('src/utils/helpers/alt-titles.ts') < 10);
  assert.ok(countLines('src/utils/helpers/alt-titles/mode-and-rules.ts') < 300);
  assert.ok(countLines('src/utils/helpers/alt-titles/transcript-synthesis.ts') < 380);
  assert.ok(countLines('src/utils/helpers/alt-titles/models-and-metadata.ts') < 350);
  assert.ok(countLines('src/utils/helpers/storage-retention.ts') < 20);
  assert.ok(countLines('src/utils/helpers/storage-retention/classification-and-sizing.ts') < 340);
  assert.ok(countLines('src/utils/helpers/storage-retention/eviction-and-compaction.ts') < 220);
  assert.ok(countLines('src/utils/helpers/storage-retention/reconcile-and-migration.ts') < 300);

  // Newly split test suites & hooks stay under 450 lines
  for (const tf of [
    'src/utils/tests/transcript-actions-and-splits.test.ts',
    'src/utils/tests/modular-splits-parity.test.ts',
    'src/utils/tests/userscript-chapters-scrubber-and-podcast-export.test.ts',
    'src/utils/tests/userscript-podcast-export-and-filter.test.ts',
    'src/utils/tests/userscript-followup-branches-and-stars.test.ts',
    'src/utils/tests/userscript-followup-search-and-starred-io.test.ts',
    'src/utils/helpers/video-frames.ts',
    'src/utils/helpers/video-frames/heatmap-and-candidates.ts',
    'src/utils/helpers/video-frames/decision-and-resolve.ts',
    'src/utils/helpers/command-palette.ts',
    'src/utils/helpers/command-palette/core-and-shortcuts.ts',
    'src/utils/helpers/command-palette/prefs-and-settings-search.ts',
    'src/utils/storage/podcast-chat-and-migration.ts',
    'src/utils/storage/storage-migration.ts',
    'userscript/src/05d2-url-security-media-and-settings-io.js',
    'userscript/src/05d2b-voice-prefs-and-settings-io.js',
    'userscript/src/04a1-frames-and-themes.js',
    'userscript/src/04a1b-frame-decision-and-themes.js',
    'userscript/src/07b2b-window-tts-seek-waveform-and-ui.js',
    'userscript/src/07b2b2-window-tts-waveform-and-controls.js',
    'userscript/src/05e2-dearrow-decisions-and-gemini-raw.js',
    'userscript/src/05e2b-gemini-raw-api.js',
    'userscript/src/05d1-tts-playback-and-voice-helpers.js',
    'userscript/src/05d1b-voice-shortcuts-and-offsets.js',
    'userscript/src/05e1-async-abort-models-and-decisions.js',
    'userscript/src/05e1b-decision-coordinator-and-raw.js',
    'userscript/src/05b1-transcript-extract-and-title-heuristics.js',
    'userscript/src/05b1b-title-scoring-and-heuristics.js',
    'userscript/src/02a1-dom-helpers-and-icons.js',
    'userscript/src/02a1b-icons-extended.js',
    'userscript/src/03b2b-followup-branches-stars-and-search.js',
    'userscript/src/03b2b2-translate-live-and-decision-builders.js',
    'userscript/src/05a-settings-export-and-sanitization.js',
    'userscript/src/05a2-settings-io-and-chat-backup.js',
    'userscript/src/08a2a-settings-dialog-podcast-tts-and-history.js',
    'userscript/src/08a2a2-settings-dialog-voice-design-and-history.js',
    'userscript/src/07c2b-window-followup-turns-branches-and-translate.js',
    'userscript/src/07c2b2-window-followup-branches-stars-and-translate.js',
    'src/utils/helpers/followup-versions.ts',
    'src/utils/helpers/followup-versions/turns-and-branches.ts',
    'src/utils/helpers/followup-versions/starred-export-and-import.ts',
    'src/utils/helpers/settings-export/types-and-sanitizers.ts',
    'src/utils/helpers/settings-export/primitives-and-api-keys.ts',
    'src/components/HistoryDialogModal.tsx',
    'src/components/history-dialog/useHistoryDialogFocusAndKeys.ts',
    'src/utils/tests/harness-gate-and-e2e.test.ts',
    'src/utils/tests/harness-e2e-summary-validation.test.ts',
    'src/utils/tests/userscript-chapters-and-podcast.test.ts',
    'src/utils/tests/userscript-podcast-generation.test.ts',
    'src/utils/tests/userscript-live-ws-and-pdf-export.test.ts',
    'src/utils/tests/userscript-live-ws-cancel-and-pdf.test.ts',
    'userscript/src/09a2b-dearrow-dom-inspection-and-sync.js',
    'userscript/src/09a2b2-dearrow-thumbnail-overlays.js',
    'userscript/src/10a3b1-styles-toast-and-transcript-bar.js',
    'userscript/src/10a3b1b-styles-transcript-toolbar-buttons.js',
    'userscript/src/02b2a-pdf-speech-and-subtitles.js',
    'userscript/src/02b2a2-speech-cleaning-and-subtitles.js',
    'userscript/src/07c1b-window-composer-and-incremental-sync.js',
    'userscript/src/07c1b2-window-usage-meter-and-incremental-sync.js',
    'userscript/src/04a2b-watch-revert-and-thumbnails.js',
    'userscript/src/04a2b2-watch-title-toggle-and-thumbnails.js',
    'userscript/src/08a2b-settings-dialog-keys-and-transfer.js',
    'userscript/src/08a2b2-settings-dialog-import-and-reset.js',
    'src/components/TitleRuleSandbox.tsx',
    'src/components/title-comparison/TitleSandboxPresetsBar.tsx',
    'src/components/chat-drawer/ChatMessageItem.tsx',
    'src/components/chat-drawer/ChatMessageMetaRow.tsx',
    'src/hooks/useSimWindowLifecycle.ts',
    'src/hooks/sim-window-lifecycle-types.ts',
    'src/utils/tests/history-search.test.ts',
    'src/utils/tests/history-dialog-pinning-and-splits.test.ts',
    'src/utils/tests/command-palette.test.ts',
    'src/utils/tests/settings-quick-search-and-splits.test.ts',
    'src/utils/tests/userscript-storage-and-exports.test.ts',
    'src/utils/tests/userscript-live-setup-and-storage.test.ts',
    'userscript/src/08a1b0-settings-dialog-summaries-core.js',
    'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js',
    'userscript/src/07d2b-window-transcript-body-and-speech.js',
    'userscript/src/07d2b2-window-transcript-search-and-speech.js',
    'userscript/src/09a1a-alt-titles-helpers.js',
    'userscript/src/09a1-alt-titles-generation.js',
    'userscript/src/09b2b-feed-mutations-and-css.js',
    'userscript/src/09b2b2-feed-styles-and-injection.js',
    'userscript/src/07a2b-window-header-and-title-controls.js',
    'userscript/src/07a2b2-window-header-dom-and-progress.js',
    'userscript/src/07d2a2-window-transcript-actions-and-speed.js',
    'userscript/src/07d2a2b-window-transcript-font-progress-speed.js',
    'src/components/feed-simulator/FeedVideoCard.tsx',
    'src/components/feed-simulator/FeedVideoCardThumbnail.tsx',
    'src/components/chat-drawer/ChatMarkdownMessage.tsx',
    'src/components/chat-drawer/ChatMarkdownInline.tsx',
    'src/utils/helpers/podcast/script-and-hosts.ts',
    'src/utils/helpers/podcast/script-fallback.ts',
    'src/utils/tests/integration-contracts-transport.test.ts',
    'src/utils/tests/integration-contracts-route-and-drops.test.ts',
    'src/utils/tests/userscript-models-and-dearrow.test.ts',
    'src/utils/tests/userscript-dearrow-parity.test.ts',
    'src/utils/tests/history-sort-and-nav.test.ts',
    'src/utils/tests/history-keyboard-nav-and-splits.test.ts',
    'src/utils/tests/search-highlights-and-copy-all.test.ts',
    'userscript/src/04a2a-titles-personas-and-watch-title.js',
    'userscript/src/04a2a2-ai-made-and-watch-title-helpers.js',
    'userscript/src/04c-history-search-and-tags.js',
    'userscript/src/04c2-history-pins-sort-and-nav.js',
    'userscript/src/04d-command-palette-and-shortcuts.js',
    'userscript/src/04d2-template-commands-and-settings-search.js',
    'userscript/src/05g2-youtube-ask-provider.js',
    'userscript/src/05g2b-youtube-ask-runner.js',
    'userscript/src/07e1a2-window-podcast-script-and-turns.js',
    'userscript/src/07e1a2b-window-podcast-cards-and-export.js',
    'userscript/src/09b1a-feed-cards-and-rules.js',
    'userscript/src/09b1a2-feed-title-text-and-revert.js',
    'src/utils/tests/userscript-settings-and-frames.test.ts',
    'src/utils/tests/userscript-dearrow-decision-comparison.test.ts',
    'src/utils/userscript-helpers.test.ts',
    'src/utils/tests/userscript-tts-rates-and-math.test.ts',
    'src/utils/tests/userscript-audio-seek-and-progress.test.ts',
    'src/utils/tests/userscript-translated-progress-and-minimize.test.ts',
    'src/components/summary-window/FollowUpThreadSearchBar.tsx',
    'src/components/summary-window/FollowUpThreadSection.tsx',
    'userscript/src/04b2a2-cache-clear-and-listings.js',
    'userscript/src/06b1b-ai-images-generation.js',
    'userscript/src/07f2b-window-readability-content.js',
    'userscript/src/08b2b-lightbox-and-confirm.js',
    'userscript/src/08c1b-command-palette-dialog.js',
    'userscript/src/09a2a2-card-channel-and-dearrow-dom.js',
    'userscript/src/10b1a2-styles-markdown-visuals-and-lightbox.js',
    'userscript/src/10c1b-styles-exports-and-popovers.js',
    'userscript/src/10c1b2-styles-export-menu-and-shortcuts.js',
    'src/utils/tests/userscript-themes-and-overview-titles.test.ts',
    'src/utils/tests/userscript-overview-title-rotation-and-parity.test.ts',
    'src/utils/tests/userscript-audio-playback-and-voice.test.ts',
    'src/utils/tests/userscript-audio-exclusivity-and-sentences.test.ts',
    'src/utils/tests/transcript-progress-shortcuts-and-harness.test.ts',
    'src/utils/tests/transcript-shortcuts-popover-and-splits.test.ts',
    'src/utils/tests/userscript-models-visuals-and-followup-parity.test.ts',
    'src/utils/tests/userscript-visual-markers-and-followup-versions.test.ts',
    'src/utils/tests/integration-contracts-concurrency-and-storage.test.ts',
    'src/utils/tests/integration-contracts-podcast-concurrency.test.ts'
  ]) {
    assert.ok(countLines(tf) < 450, `${tf} (${countLines(tf)} lines) stays < 450 lines`);
  }

  assert.ok(countLines('src/hooks/useSimWindowLifecycle.ts') < 500);
  assert.ok(countLines('src/hooks/sim-history-actions.ts') < 220);
  assert.ok(countLines('src/hooks/sim-window-layout.ts') < 140);
  assert.ok(countLines('src/hooks/useSimVoiceAndPodcastGen.ts') < 420);
  assert.ok(countLines('src/hooks/useSimPodcastGen.ts') < 400);
  assert.ok(countLines('src/hooks/useSimFollowUpAndTranslate.ts') < 560);
  assert.ok(countLines('src/hooks/useSimTranslate.ts') < 200);

  for (const mod400 of [
    'userscript/src/02a2-math-formatting-and-editorial.js',
    'userscript/src/02a2b-editorial-and-export-formatting.js',
    'userscript/src/02b2b-followup-metrics-and-batch-export.js',
    'userscript/src/02b2c-batch-summary-export.js',
    'userscript/src/07b1b-window-tts-controls-and-voices.js',
    'userscript/src/07b1b2-window-tts-setters-and-voices.js',
    'userscript/src/07e2b-window-podcast-waveform-and-search.js',
    'userscript/src/07e2c-window-podcast-search-controls.js',
    'userscript/src/08b1b-history-dialog-list-and-cards.js',
    'userscript/src/08b1b2-history-dialog-renderer.js',
    'userscript/src/10b1b-styles-confirm-factcheck-and-thread.js',
    'userscript/src/10b1b2-styles-branch-and-templates.js',
    'userscript/src/10c1b-styles-exports-and-popovers.js',
    'userscript/src/10c1b2-styles-export-menu-and-shortcuts.js',
    'src/components/summary-window/TranscriptTabSection.tsx',
    'src/components/summary-window/useTranscriptTabController.ts',
    'src/utils/helpers/long-video-chapters.ts',
    'src/utils/helpers/long-video-chapter-scrubber.ts',
    'src/components/summary-window/FollowUpThreadSection.tsx',
    'src/components/summary-window/FollowUpTurnCard.tsx',
    'src/components/chat-drawer/ChatThreadBar.tsx',
    'src/components/chat-drawer/ChatThreadMatchList.tsx',
    'src/utils/tests/userscript-security-and-sinks.test.ts',
    'src/utils/tests/userscript-security-vm-and-guardrails.test.ts',
    'src/utils/tests/userscript-alttitles-cancellation-and-limiter.test.ts',
    'src/utils/tests/userscript-alttitles-race-and-limiter-queue.test.ts',
    'src/utils/tests/transcript-playback-sync.test.ts',
    'src/utils/tests/transcript-density-scroll-and-fontsize.test.ts',
    'src/utils/tests/userscript-audio-exclusivity-and-tts.test.ts',
    'src/utils/tests/userscript-voice-lifecycle-and-tts-helpers.test.ts',
    'src/utils/tests/ux-upgrades-readability-podcast-transcript-chat.test.ts'
  ]) {
    assert.equal(
      mod400.startsWith('userscript/src/') ? names.includes(mod400) : fs.existsSync(path.join(root, mod400)),
      true,
      `${mod400} exists`
    );
    assert.ok(countLines(mod400) < 400, `${mod400} (${countLines(mod400)} lines) stays < 400 lines`);
  }
});
