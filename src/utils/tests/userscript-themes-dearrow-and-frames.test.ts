import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import {
  formatSecondsToTimestamp,
  parseTimestampToSeconds,
  getCacheKeyPrefix,
  resolveNextModelDown,
  resolveAskFallbackPlan,
  cleanTextForSpeech,
  parseTranscriptCues,
  findActiveCueByCharIndex,
  findActiveCueByTime,
  detectYouTubeTheme,
  resolveReaderTheme,
  BoundedMemoryCache,
  getDraftStorageKey,
  getGranularTtsRates,
  getSpeedIndicatorType,
  clampPitch,
  formatSummaryExportJson,
  computeWaveformAmplitudes,
  normalizeHistoryTabVisibility,
  shouldShowHistoryTab,
  normalizeResponseRating,
  buildResponseRatingKey,
  applyResponseRating,
  formatMathSymbolsInText,
  clampWindowBounds,
  computeDefaultWindowBounds,
  classifyWindowSizeTier,
  getAdaptiveWindowFlags,
  computeSnapWindowBounds,
  computeTiledWindowLayouts,
  formatBatchSummaryExportMarkdown,
  formatBatchSummaryExportJson,
  normalizeAltTitlesEnabled,
  resolveFeedCardTitleMode,
  resolveNextFeedCardTitleModeOnToggle,
  resolveDeArrowButtonClickResult,
  sanitizeGeneratedAltTitle,
  shouldCacheGeneratedAltTitle,
  normalizeCompactOptionsMap,
  extractVideoIdFromHref,
  pruneTimestampIndex,
  computeDecorrelatedJitterDelay,
  isRelevantMutationSignal,
  applyKeyboardWindowAdjustment,
  findTranscriptCueIndexForSeconds,
  normalizeChannelRuleKey,
  normalizeChannelTitleRules,
  setChannelTitleRuleInMap,
  resolveAutoTitleDecision,
  normalizeSummaryPersona,
  resolveSummaryPersonaInstruction,
  resolveSummaryPersonaPromptSuffix,
  parseVideoChaptersFromDescription,
  extractSummaryChapters,
  buildLongVideoTranscriptChunks,
  buildChunkMapPrompt,
  buildChunkReducePrompt,
  formatSummaryExportMarkdown,
  normalizePodcastHostCount,
  buildDefaultPodcastHosts,
  buildPodcastScriptPrompt,
  buildPodcastInteractionPrompt,
  parsePodcastScriptResponse,
  buildDeterministicPodcastEpisode,
  buildDeterministicPodcastInteractionResponse,
  splicePodcastInteractionTurns,
  buildGeminiMultiSpeakerTtsBody,
  extractVideoIdFromCacheKey,
  countUniqueCachedVideoIds,
  shouldDeferBackgroundAltTitleFetch,
  decodeBasicEntities,
  extractCaptionTracksFromHtml,
  parseJson3TranscriptEvents,
  parseXmlTranscriptEvents,
  extractDescriptiveTitleFromTranscript,
  dedupeAdjacentTitleDuplicate,
  shouldTriggerFeedCardMenuPoll,
  buildAltTitleModelCandidates,
  extractWatchMetadataFromHtml,
  extractWatchMetadataFromPlayerData,
  isMeaningfulDescriptionForTitle,
  extractGeminiNonThoughtText,
  normalizeAppThemeMode,
  resolveEffectiveAppTheme,
  isSponsorOrPromoLine,
  stripSponsorAndPromoFromText,
  normalizeUiFormattingPrefs,
  normalizeGeneratedTextPrefs,
  resolveFormattingCssVars,
  buildFollowUpModelCandidates,
  buildFactCheckModelCandidates,
  parseStoryboardSpecString,
  computeStoryboardFrameInfo,
  getVideoThumbnailFallbackUrl,
  parseVisualMarkerToken,
  parseVisualMarkerFromLine,
  tokenizeSummaryTextWithVisuals,
  ensureFallbackVisualMarkers,
  sanitizeSpokenTurnText,
  splitSummaryIntoPodcastSections,
  buildPodcastScriptPartPrompt,
  buildPodcastContinuationPrompt,
  buildDeterministicPodcastEpisodePart,
  appendPodcastEpisodeTurns,
  resolveSummaryWindowDisplayTitle,
  normalizeAutoFactCheckSetting,
  normalizeFollowUpTurn,
  normalizeFollowUpTurnsList,
  getActiveFollowUpVersion,
  appendFollowUpTurnVersion,
  stepFollowUpTurnVersion,
  normalizeContinueAudioOnMinimize,
  shouldStopPlaybackOnMinimize,
  PASTEL_ACCENT_PRESETS,
  ACCENT_CSS_VAR_KEYS,
  normalizeAccentColorHex,
  getContrastRatio,
  colorWheelPointToHex,
  hexToColorWheelPoint,
  resolveMaterialAccentPalette,
  resolveAccentCssVars,
  isPageInFullscreen,
  applyAiMadePrefix,
  sampleTranscriptForOverview,
  isWatchHtmlTaggedAiGenerated,
  hasAiMadeBadgeInRoot,
  FREE_TEXT_MODELS,
  FREE_FACT_CHECK_MODELS,
  FREE_TRANSCRIBE_MODELS,
  FREE_IMAGE_MODELS,
  IMAGE_MODEL_DISPLAY_NAMES,
  FREE_TTS_MODELS,
  FREE_TRANSLATE_MODELS,
  FREE_LIVE_MODELS,
  DECISION_COORDINATOR_MODEL,
  TRANSLATE_TARGET_LANGUAGES,
  classifyGeminiApiError,
  parsePcmSampleRate,
  ensurePlayableWavBase64,
  extractAudioPartFromGeminiResponse,
  buildTtsRequestBody,
  rankBrowserSpeechVoices,
  normalizeCustomVoiceProfiles,
  deleteFollowUpTurnAtIndex,
  clearFollowUpTurns,
  buildTranslatePrompt,
  buildTranslatedTranscriptPrompt,
  buildLiveTranslateSetupPayload,
  buildLiveFollowUpSetupPayload,
  buildDecisionRequestBody,
  parseDecisionChoice,
  cleanDeArrowEmojis,
  cleanDeArrowUnformattedTitle,
  cleanDeArrowPunctuation,
  formatDeArrowTitle,
  classifyDeArrowDomState,
  SETTINGS_EXPORT_FORMAT,
  SETTINGS_EXPORT_VERSION,
  normalizeExportedApiKeys,
  buildSettingsExportPayload,
  parseSettingsImportPayload,
  mergeImportedApiKeys,
  DEARROW_COMPARISON_CHOICES,
  normalizeTitleForComparison,
  isDeArrowTitleSameAsOriginal,
  buildDeArrowComparisonDecisionBody,
  parseDeArrowComparisonChoice,
  NO_BEST_FRAME_CHOICE,
  parseYouTubeHeatmapFromHtmlOrData,
  findMostReplayedHeatmapTimestamp,
  extractCandidateVideoFrames,
  buildBestFrameDecisionBody,
  parseBestFrameDecisionChoice,
  resolveRepresentativeVideoFrame,
  validateSentencePlaybackInput,
  isTtsPlaybackSessionCurrent,
  classifySpeechSynthesisError,
  resolveVoiceInputCapability,
  classifyVoiceRecognitionError,
  resolveExclusiveMediaStopTargets,
  splitTextIntoTtsSentences,
  computeSteppedTtsSentenceIndex,
  recalculateTtsProgressOnRateChange,
  resolveVoiceResultLifecycle,
  resolveTtsSpeechErrorDisplay,
  isPodcastPrefetchEntryInFlight,
  hasInFlightPodcastPrefetch,
  hasActiveWindowPodcastMedia,
  shouldPausePodcastForVoiceInput,
  resolveWindowKeyboardShortcut,
  resolveActiveTtsSourceText,
  computeTtsSentenceOffsets,
  findSentenceIndexForCharOffset,
  computeTranslatedTranscriptTtsProgress,
  sanitizeYouTubeVideoId,
  safeWatchUrl,
  safeExternalUrl,
  isSafeHttpUrl,
  isSafeLocalSchematicDataUri,
  isSafeGeneratedImageUrl,
  buildCommonsSearchUrl,
  resolveCommonsVisualAsset,
  resolveImagePreviewState,
  openSafeExternalWindow,
  redactSensitiveLogText,
  sanitizeLogArg,
  buildSafeAskSendTimeoutDiagnostic,
  createPodcastEpisodeId,
  isAsyncContextMatch,
  shouldSuppressAsyncWorkflowError,
  canPodcastInteractionPlayOnCompletion,
  DIALOG_Z_INDEX_TIERS,
  computeTieredOverlayZIndex,
  getOverlayTierPriority,
  resolveOverlayAriaAttrs,
  sortOverlayStackByPriority,
  getTopmostConnectedOverlay,
  resolveEscapeDismissTarget,
  resolveFocusTrapStep,
  resolveRenderAllAction,
  resolvePreserveBodyScrollTop,
  STORAGE_SCHEMA_VERSION,
  CACHE_MAX_BYTES,
  MAX_CACHE_ENTRY_BYTES,
  MAX_PODCAST_CACHE,
  PODCAST_MAX_BYTES,
  MAX_PODCAST_ENTRY_BYTES,
  MAX_AI_MADE_CACHE,
  MAX_MODELS_CACHE_KEYS,
  classifyStorageNamespace,
  estimateSerializedBytes,
  normalizeIndexMap,
  hasPodcastUserInteractions,
  classifyPodcastRetention,
  normalizeLegacyPodcastEpisode,
  isActiveWindowRecordForProtection,
  compactOversizedCacheEntry,
  planBoundedEviction,
  reconcileCacheIndexSnapshot,
  planCacheClear,
  pruneModelsCacheMap,
  evaluateStorageMigrationState,
  computeMultiSpeakerWaveformAmplitudes
} from '../userscript-helpers';
import {
  SIM_STORAGE_SCHEMA_KEY,
  SIM_CACHE_DATA_KEY,
  SIM_CACHE_INDEX_KEY,
  SIM_CACHE_META_KEY,
  SIM_POD_PREFIX,
  SIM_POD_INDEX_KEY,
  SIM_CHAT_PREFIX,
  SIM_CHAT_INDEX_KEY,
  SIM_DRAFT_PREFIX,
  SIM_DRAFT_INDEX_KEY,
  SIM_AI_MADE_INDEX_KEY,
  MAX_SIM_SUMMARY_CACHE,
  runSimStorageMigration,
  loadSimClosedSummaries,
  saveSimClosedSummary,
  deleteSimCachedVideo,
  clearSimHistoryCache,
  loadSimPodcastEpisode,
  loadAllSimPodcasts,
  saveSimPodcastEpisode,
  saveSimChatTurns,
  saveSimDraft,
  recordSimAiMadeVideo,
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  safeSimSetString,
  safeSimRemove,
  type SimStorageLike
} from '../simulator-storage';
import { wrapAuthorizedUserscriptSource } from './vm-harness';


test('54. Minimized audio setting gating, 12 pastel presets, color wheel math & WCAG contrast across Light/Dark themes', () => {
  // 1. Minimized audio gating (default ON, close always stops)
  assert.equal(normalizeContinueAudioOnMinimize(undefined), true);
  assert.equal(normalizeContinueAudioOnMinimize('false'), false);
  assert.equal(normalizeContinueAudioOnMinimize(true), true);
  assert.equal(shouldStopPlaybackOnMinimize(true, false), false, 'Minimizing keeps playback when setting is ON');
  assert.equal(shouldStopPlaybackOnMinimize(false, false), true, 'Minimizing stops playback when setting is OFF');
  assert.equal(shouldStopPlaybackOnMinimize(true, true), true, 'Closing (skipCommit=true) always stops playback');

  // 2. 12 curated pastel presets + WCAG AA contrast guarantee in both light & dark modes
  assert.equal(PASTEL_ACCENT_PRESETS.length, 12);
  const uniqueHexes = new Set(PASTEL_ACCENT_PRESETS.map((p) => p.hex));
  assert.equal(uniqueHexes.size, 12);

  for (const preset of PASTEL_ACCENT_PRESETS) {
    assert.equal(normalizeAccentColorHex(preset.hex.toLowerCase()), preset.hex);
    for (const mode of ['light', 'dark'] as const) {
      const palette = resolveMaterialAccentPalette(preset.hex, mode);
      assert.ok(palette, `Expected palette for ${preset.name} (${mode})`);
      const onPrimaryContrast = getContrastRatio(palette.primary, palette.onPrimary);
      const containerContrast = getContrastRatio(palette.primaryContainer, palette.onPrimaryContainer);
      assert.ok(
        onPrimaryContrast >= 4.5,
        `Primary/onPrimary contrast for ${preset.name} (${mode}) was ${onPrimaryContrast.toFixed(2)}`
      );
      assert.ok(
        containerContrast >= 5.5,
        `Container contrast for ${preset.name} (${mode}) was ${containerContrast.toFixed(2)}`
      );
      if (mode === 'light') {
        assert.ok(
          getContrastRatio(palette.primary, '#FFFFFF') >= 4.5,
          `Light primary vs white contrast failed for ${preset.name}`
        );
      } else {
        assert.ok(
          getContrastRatio(palette.primary, '#282A31') >= 4.5,
          `Dark primary vs container contrast failed for ${preset.name}`
        );
      }
      const vars = resolveAccentCssVars(preset.hex, mode);
      assert.equal(Object.keys(vars).length, ACCENT_CSS_VAR_KEYS.length);
    }
  }

  // 3. Default accent clears overrides
  assert.equal(normalizeAccentColorHex(''), '');
  assert.equal(resolveMaterialAccentPalette('', 'dark'), null);
  assert.deepEqual(resolveAccentCssVars('', 'light'), {});

  // 4. Interactive color wheel coordinate <-> hex mapping
  const wheelRed = colorWheelPointToHex(1, 0, 76);
  assert.equal(wheelRed, hslToHexExpect(0, 100, 76));
  const wheelYellow = colorWheelPointToHex(0.5, Math.sqrt(3) / 2, 76);
  const redPt = hexToColorWheelPoint(wheelRed);
  assert.ok(redPt.nx > 0.9 && Math.abs(redPt.ny) < 0.1, `Expected red point near +X axis, got ${JSON.stringify(redPt)}`);
  const yellowPt = hexToColorWheelPoint(wheelYellow);
  assert.ok(yellowPt.nx > 0.3 && yellowPt.ny > 0.6, `Expected yellow point in +X/+Y quadrant, got ${JSON.stringify(yellowPt)}`);
});

function hslToHexExpect(h: number, s: number, l: number): string {
  const hex = colorWheelPointToHex(
    (s / 100) * Math.cos((h * Math.PI) / 180),
    (s / 100) * Math.sin((h * Math.PI) / 180),
    l
  );
  return hex;
}

test('55. isPageInFullscreen detects native & YouTube fullscreen states and shouldShowHistoryTab hides history tab in fullscreen', () => {
  const nonFsDoc = {
    fullscreenElement: null,
    webkitFullscreenElement: null,
    mozFullScreenElement: null,
    msFullscreenElement: null,
    fullscreen: false,
    webkitIsFullScreen: false,
    querySelector: () => null
  } as unknown as Document;
  assert.equal(isPageInFullscreen(nonFsDoc), false);

  assert.equal(isPageInFullscreen({ fullscreenElement: {} } as unknown as Document), true);
  assert.equal(isPageInFullscreen({ webkitFullscreenElement: {} } as unknown as Document), true);
  assert.equal(isPageInFullscreen({ fullscreen: true } as unknown as Document), true);

  const matchedSelectors: string[] = [];
  const domFsDoc = {
    fullscreenElement: null,
    querySelector: (sel: string) => {
      matchedSelectors.push(sel);
      return sel.includes('ytp-fullscreen') ? ({ className: 'ytp-fullscreen' } as Element) : null;
    }
  } as unknown as Document;
  assert.equal(isPageInFullscreen(domFsDoc), true);
  assert.ok(matchedSelectors[0]?.includes('ytd-watch-flexy:not([hidden])[fullscreen]'));

  assert.equal(
    shouldShowHistoryTab({
      visibility: 'always',
      cachedCount: 4,
      activeTabCount: 2,
      showHistoryBottomTab: true,
      pageScope: 'all',
      currentPage: '/watch?v=abc',
      isFullscreen: true
    }),
    false
  );
  assert.equal(
    shouldShowHistoryTab({
      visibility: 'always',
      cachedCount: 4,
      activeTabCount: 2,
      showHistoryBottomTab: true,
      pageScope: 'all',
      currentPage: '/watch?v=abc',
      isFullscreen: false
    }),
    true
  );
});

test('56. Whole-video overview title extraction, 4-window sampling, and YouTube AI synthetic media detection', () => {
  // 1. applyAiMadePrefix strips legacy [AI made] prefixes instead of adding them to titles
  assert.equal(
    applyAiMadePrefix('Procedural urban simulation benchmarks', true),
    'Procedural urban simulation benchmarks'
  );
  assert.equal(
    applyAiMadePrefix('[AI made] [AI MADE] Procedural urban simulation benchmarks', true),
    'Procedural urban simulation benchmarks'
  );
  assert.equal(
    applyAiMadePrefix('Standard documentary film', false),
    'Standard documentary film'
  );
  const longTagged = sanitizeGeneratedAltTitle(
    'Headline: [AI made] ' + 'Very detailed technical breakdown of GPU terrain erosion and neural radiance rendering '.repeat(3),
    '',
    { isAiGenerated: true }
  );
  assert.equal(longTagged.startsWith('[AI made]'), false);
  assert.ok(longTagged.length <= 150);

  // 2. sampleTranscriptForOverview preserves opening, early-mid, late-mid, and conclusion segments
  const blocks: string[] = [];
  for (let i = 0; i < 60; i++) {
    blocks.push(`[${String(i).padStart(2, '0')}:00] Segment ${i} analyzing catalyst chemistry and electrode coatings across thermal cycles.`);
  }
  blocks[0] = '[00:00] Opening overview of solid-state cathode synthesis.';
  blocks[20] = '[20:00] Midpoint EIS impedance spectroscopy measurements.';
  blocks[59] = '[59:00] Final conclusion confirming 4,500-cycle durability target.';
  const sampled = sampleTranscriptForOverview(blocks.join('\n'), 2200);
  assert.ok(sampled.includes('[OPENING]'));
  assert.ok(sampled.includes('[CONCLUSION]'));
  assert.ok(sampled.includes('Opening overview of solid-state cathode synthesis'));
  assert.ok(sampled.includes('Final conclusion confirming 4,500-cycle durability target'));

  // 3. extractDescriptiveTitleFromTranscript skips conversational greetings/banter & uses whole-video overview
  const banterHeavyTranscript = [
    '[00:00] Hey guys welcome back to the channel!',
    '[00:08] Wait hold on let me fix my mic here, smash that subscribe button!',
    '[00:25] In this breakdown we compare aerogel thermal insulation tiles against standard vacuum panels.',
    '[03:40] Laboratory hot-plate tests hold a 420 Celsius delta across a 12 millimeter silica aerogel sheet.',
    '[07:15] Oh man look at that glow, what do you think about that?',
    '[10:50] Overall results confirm ultralight silica aerogel outperforms glass wool in aerospace fairings.',
    '[11:45] Thanks for watching everyone, see you next video!'
  ].join('\n');
  const overviewTitle = extractDescriptiveTitleFromTranscript(banterHeavyTranscript);
  assert.ok(!/^Hey guys|^Wait hold on/i.test(overviewTitle), `Expected greeting/banter skipped, got: ${overviewTitle}`);
  assert.ok(/aerogel|silica/i.test(overviewTitle), `Expected core technical topic captured, got: ${overviewTitle}`);
  assert.ok(/overall|aerospace|thermal|outperforms/i.test(overviewTitle), `Expected late-video takeaway synthesized, got: ${overviewTitle}`);

  // Structured summary prefers TL;DR / Key takeaways over raw intro banter
  const structuredSummary = `## TL;DR
Testing monolithic silica aerogel insulation under extreme 420C thermal gradients. [[FRAME 03:40 | Test rig]]

## Key takeaways
- Outperforms fiberglass in aerospace fairings by 4x weight reduction.`;
  const summaryTitle = extractDescriptiveTitleFromTranscript(structuredSummary);
  assert.ok(summaryTitle.includes('monolithic silica aerogel'));
  assert.ok(!summaryTitle.includes('[[FRAME'));

  // 4. Watch HTML & InnerTube synthetic media detection
  assert.equal(isWatchHtmlTaggedAiGenerated('{"containsSyntheticMedia":true}'), true);
  assert.equal(isWatchHtmlTaggedAiGenerated('Altered or synthetic content badge rendered'), true);
  assert.equal(isWatchHtmlTaggedAiGenerated('Normal documentary watch page HTML'), false);
  const metaAi = extractWatchMetadataFromHtml(
    '<script>var ytInitialPlayerResponse = {"videoDetails":{"title":"Demo","shortDescription":"Long clean description of the entire documentary topic."},"microformat":{"playerMicroformatRenderer":{"containsSyntheticMedia":true}}};</script>'
  );
  assert.equal(metaAi.isAiGenerated, true);

  // 5. Inspect-element AI badge DOM detection
  const badgeShapeAi = {
    tagName: 'BADGE-SHAPE',
    classList: { contains: (c: string) => c === 'ytBadgeShapeHost' },
    getAttribute: (n: string) => (n === 'aria-label' ? 'AI: Content was made with AI' : null),
    closest: () => null,
    querySelector: (sel: string) =>
      sel.includes('.ytBadgeShapeText') ? { textContent: 'AI' } : null,
    querySelectorAll: () => []
  };
  const rootWithAiBadge = {
    querySelectorAll: (sel: string) =>
      sel.includes('aria-label*="Content was made with AI"') || sel.includes('badge-shape')
        ? [badgeShapeAi]
        : [],
    querySelector: () => null
  } as unknown as ParentNode;
  assert.equal(hasAiMadeBadgeInRoot(rootWithAiBadge), true);

  const badge4kOnly = {
    tagName: 'BADGE-SHAPE',
    classList: { contains: (c: string) => c === 'ytBadgeShapeHost' },
    getAttribute: () => '4K Ultra HD',
    closest: () => null,
    querySelector: (sel: string) => (sel.includes('.ytBadgeShapeText') ? { textContent: '4K' } : null),
    querySelectorAll: () => []
  };
  const rootWith4kOnly = {
    querySelectorAll: () => [badge4kOnly],
    querySelector: () => null
  } as unknown as ParentNode;
  assert.equal(hasAiMadeBadgeInRoot(rootWith4kOnly), false);
});

test('57. Large-window >16k char representative title synthesis ranks corpus TF-salience over tangents & matches userscript VM', () => {
  const fillers: string[] = [];
  for (let i = 0; i < 240; i++) {
    fillers.push(`[${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}] Quick camera check and ambient background narration number ${i}.`);
  }
  const largeNoisyTranscript = [
    '[00:00] Hey guys welcome back, wait look at how crazy my desk setup looks today!',
    '[00:15] Oh man did you see that random cat outside the window just now?',
    ...fillers.slice(0, 80),
    '[04:20] First we train diffusion facade textures with normal maps for procedural cityscapes.',
    ...fillers.slice(80, 160),
    '[08:40] Next the WebGPU crowd solver computes 25,000 pedestrians and diffusion textures at 60 FPS.',
    ...fillers.slice(160),
    '[14:10] Overall results confirm diffusion facade textures and WebGPU crowd solvers hit 60 FPS.'
  ].join('\n');

  assert.ok(largeNoisyTranscript.length > 16000, 'Fixture exceeds 16,000 chars to exercise large-window overview');
  const title = extractDescriptiveTitleFromTranscript(largeNoisyTranscript, { maxChars: 138 });
  assert.ok(title.length <= 138 && title.length >= 25, `Expected bounded title, got length ${title.length}: ${title}`);
  assert.ok(!/desk setup|cat outside|camera check/i.test(title), `Skipped banter and ambient filler: ${title}`);
  assert.ok(/diffusion|crowd solver/i.test(title), `Selected high-TF-salience representative segment: ${title}`);
  assert.ok(/60 FPS/i.test(title), `Captured late-video conclusion metric beyond initial cues: ${title}`);

  // Check Jaccard near-duplicate deduplication across complementary segments
  const nearDupTranscript = [
    '[00:20] Solid-state sodium battery separator prevents dendrite shorting across 4,500 cycles.',
    '[02:10] Solid-state sodium battery separator stops dendrite shorting across 4,500 cycles cleanly.',
    '[05:30] Pilot manufacturing lines adapt existing roll-to-roll coating equipment with minimal tooling changes.',
    '[08:40] Battery-grade sodium costs remain dramatically lower than refined lithium carbonate.'
  ].join('\n');
  const deduped = extractDescriptiveTitleFromTranscript(nearDupTranscript, { maxChars: 145 });
  const separatorOccurrences = (deduped.match(/dendrite shorting/gi) || []).length;
  assert.equal(separatorOccurrences, 1, `Jaccard dedupe keeps only 1 near-duplicate separator clause: ${deduped}`);
});

test('58. DeArrow/Original/AI three-way title transitions, transcript variant rotation & AUD-08 parity', () => {
  // 1. manualOverride === 'original' stays 'original' even when DeArrow is present
  assert.equal(
    resolveFeedCardTitleMode({ altTitlesEnabled: true, isMusic: false, hasDeArrowTitle: true, manualOverride: 'original' }),
    'original'
  );
  const manualOrigDecision = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Tech Channel',
    channelRules: {},
    manualOverride: 'original'
  });
  assert.equal(manualOrigDecision.mode, 'original');
  assert.equal(manualOrigDecision.shouldAutoFetchAi, false);

  // 2. Card toggle button switches AI <-> DeArrow (or Original if no DeArrow)
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'ai', hasDeArrowTitle: true }), 'dearrow');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'ai', hasDeArrowTitle: false }), 'original');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'dearrow', hasDeArrowTitle: true }), 'ai');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'original', hasDeArrowTitle: true }), 'ai');

  // 3. DeArrow button click in AI mode jumps directly to DeArrow, and toggles DeArrow <-> Original otherwise
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'ai', dearrowToggledOriginal: false, hasDeArrowTitle: true }),
    { nextMode: 'dearrow', nextDearrowToggledOriginal: false }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'dearrow', dearrowToggledOriginal: false, hasDeArrowTitle: true }),
    { nextMode: 'original', nextDearrowToggledOriginal: true }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'original', dearrowToggledOriginal: true, hasDeArrowTitle: true }),
    { nextMode: 'dearrow', nextDearrowToggledOriginal: false }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'ai', dearrowToggledOriginal: false, hasDeArrowTitle: false }),
    { nextMode: 'original', nextDearrowToggledOriginal: false }
  );

  // 4. extractDescriptiveTitleFromTranscript rotates representative facets when variantIndex > 0
  const multiFacetTranscript = [
    '[00:15] First we synthesize seamless tileable brick facade textures using latent diffusion models.',
    '[02:15] Each facade texture pipeline runs normal estimation across 400 city blocks without seams.',
    '[04:10] Next the WebGPU crowd solver uses spatial hashing to route 25,000 pedestrians and 4,200 vehicles at 60 FPS.',
    '[05:30] Traffic signal state machines balance intersection throughput dynamically inside our crowd solver.',
    '[09:45] Finally a volumetric rain shader composites surface reflections across downtown intersections.',
    '[11:30] Overall benchmark results confirm diffusion facade textures and GPU crowd solvers render urban simulations at 60 FPS.'
  ].join('\n');
  const v0 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 0 });
  const v1 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 1 });
  const v2 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 2 });
  assert.ok(v0.length > 20 && v1.length > 20 && v2.length > 20);
  assert.notEqual(v1, v0, `variantIndex=1 produces distinct regenerated angle (${v1} vs ${v0})`);
  assert.notEqual(v2, v1, `variantIndex=2 rotates further (${v2} vs ${v1})`);

  // 5. Structured summary & short 3-line transcript rotation
  const structured = `## TL;DR\nSuperconducting transmon decoherence limits current NISQ processors [00:15].\n\n## Key takeaways\n- Non-Abelian anyon braiding encodes protected topological quantum gates [04:20].\n- Dilution cryostat interferometry confirms Majorana zero-mode phase shifts [09:45].`;
  const sv0 = extractDescriptiveTitleFromTranscript(structured, { maxChars: 138, variantIndex: 0 });
  const sv1 = extractDescriptiveTitleFromTranscript(structured, { maxChars: 138, variantIndex: 1 });
  assert.notEqual(sv1, sv0, 'Structured summary facet rotates on variantIndex=1');

  // 6. AUD-08 VM Parity check against userscript for manual original + variantIndex
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    childNodes: [],
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAutoTitleDecision({ altTitlesEnabled: true, altTitleMode: 'on', isMusic: false, hasDeArrowTitle: true, channelName: 'Tech Channel', channelRules: {}, manualOverride: 'original' }))),
    manualOrigDecision
  );
  assert.equal(
    u.extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 1 }),
    v1
  );
});

test('60. Canonical free model lists exclude paid models, classify errors accurately, wrap raw PCM to RIFF/WAVE WAV, rank voices, and build Translate/Live/Decision payloads + AUD-08 parity', () => {
  // 1. Canonical free model lists & paid-model purge check
  const removedPaid = [
    'gemini-4-argon',
    'gemini-3.1-pro-preview',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3-pro-image',
    'gemini-nano-banana-2.1',
    'gemini-3.1-flash-image',
    'gemini-3.8-flash-lite-tts'
  ];
  const allFree = [
    ...FREE_TEXT_MODELS,
    ...FREE_FACT_CHECK_MODELS,
    ...FREE_TRANSCRIBE_MODELS,
    ...FREE_IMAGE_MODELS,
    ...FREE_TTS_MODELS,
    ...FREE_TRANSLATE_MODELS,
    ...FREE_LIVE_MODELS
  ];
  for (const paid of removedPaid) {
    assert.equal(allFree.includes(paid as any), false, `Paid/removed model "${paid}" must not appear in free model constants`);
  }
  assert.deepEqual([...FREE_IMAGE_MODELS], ['gemini-3.1-flash-lite-image']);
  assert.equal(IMAGE_MODEL_DISPLAY_NAMES['gemini-3.1-flash-lite-image'], 'Nano Banana 2 Lite');
  assert.deepEqual([...FREE_TRANSCRIBE_MODELS], [
    'gemini-3.5-transcribe',
    'gemini-3.5-transcribe-live',
    'gemini-3.5-live-translate-preview'
  ]);
  assert.deepEqual([...FREE_TTS_MODELS], [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-tts-preview',
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts'
  ]);
  assert.deepEqual([...FREE_LIVE_MODELS], ['gemini-3.8-live', 'gemini-3.8-live-extended-thinking']);
  assert.equal(DECISION_COORDINATOR_MODEL, 'gemini-decision-1');
  assert.ok(TRANSLATE_TARGET_LANGUAGES.includes('Spanish') && TRANSLATE_TARGET_LANGUAGES.includes('Japanese'));

  // 2. Smart Gemini error classification prevents false "quota used up" lockdowns
  const transient429 = classifyGeminiApiError(429, 'Rate limit reached: requests per minute exceeded', );
  assert.equal(transient429.kind, 'RATE_LIMIT');
  assert.ok(/rate limit/i.test(transient429.userFriendlyMessage));

  const groundingToolErr = classifyGeminiApiError(429, 'SearchGroundingToolQuota exceeded for google_search');
  assert.equal(groundingToolErr.kind, 'TOOL_LIMIT');
  assert.equal(groundingToolErr.shouldDropTools, true);
  assert.equal(groundingToolErr.shouldCooldownModel, false);

  const videoHoursErr = classifyGeminiApiError(429, 'YouTubeVideoInputHoursQuota daily 8 hour video input limit reached');
  assert.equal(videoHoursErr.kind, 'VIDEO_LIMIT');
  assert.equal(videoHoursErr.shouldDropFileData, true);
  assert.equal(videoHoursErr.shouldCooldownModel, false);

  const speechMetaErr = classifyGeminiApiError(400, 'Invalid argument: Unknown name "speechMetadata" at contents[0]');
  assert.equal(speechMetaErr.kind, 'UNSUPPORTED_FEATURE');
  assert.equal(speechMetaErr.shouldCooldownModel, false);

  const hardDailyErr = classifyGeminiApiError({
    status: 429,
    message: 'Insufficient quota: daily limit exceeded',
    retryMs: 3600000
  });
  assert.equal(hardDailyErr.kind, 'QUOTA_EXHAUSTED');
  assert.equal(hardDailyErr.shouldCooldownModel, true);

  // 3. Raw PCM to WAV 44-byte RIFF/WAVE header conversion & TTS request body builder
  assert.equal(parsePcmSampleRate('audio/L16;codec=pcm;rate=24000'), 24000);
  assert.equal(parsePcmSampleRate('audio/pcm;rate=16000'), 16000);
  const rawPcmBytes = new Uint8Array([0x00, 0x00, 0x10, 0x00, 0x20, 0x00, 0x30, 0x00]);
  const rawPcmB64 = Buffer.from(rawPcmBytes).toString('base64');
  const wrapped = ensurePlayableWavBase64(rawPcmB64, 'audio/L16;codec=pcm;rate=24000');
  assert.equal(wrapped.mimeType, 'audio/wav');
  assert.ok(wrapped.base64.startsWith('UklGR'), 'Headerless L16 PCM receives RIFF/WAVE header');
  const wavBuf = Buffer.from(wrapped.base64, 'base64');
  assert.equal(wavBuf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wavBuf.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(wavBuf.readUInt32LE(24), 24000);
  assert.equal(wavBuf.readUInt32LE(40), rawPcmBytes.length);

  const extractedAudio = extractAudioPartFromGeminiResponse({
    candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: rawPcmB64 } }] } }]
  });
  assert.deepEqual(extractedAudio, { data: rawPcmB64, mimeType: 'audio/L16;codec=pcm;rate=24000' });

  const ttsBody38 = buildTtsRequestBody('gemini-3.8-flash-tts', 'Hello world', { voiceName: 'Zephyr', stylePrompt: 'Warm documentary' });
  assert.equal(ttsBody38.contents[0].parts[0].speechMetadata.style, 'Warm documentary');
  const ttsBody25 = buildTtsRequestBody('gemini-2.5-flash-preview-tts', 'Hello world', { voiceName: 'Kore', stylePrompt: 'Calm analyst' });
  assert.equal(ttsBody25.contents[0].parts[0].speechMetadata, undefined);
  assert.ok(ttsBody25.contents[0].parts[0].text.includes('[Voice direction: Calm analyst]'));

  // 4. Browser voice ranking demotes robotic Microsoft Desktop voices below Natural/Google voices
  const ranked = rankBrowserSpeechVoices([
    { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true },
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false }
  ]);
  assert.ok(ranked[0].name.includes('Natural'));
  assert.ok(ranked[ranked.length - 1].name.includes('Microsoft David Desktop'));

  const profiles = normalizeCustomVoiceProfiles([
    { name: 'Tech Brianna', baseVoiceName: 'Zephyr', stylePrompt: 'Crisp studio narrator' },
    { name: 'Invalid', baseVoiceName: 'Kore', stylePrompt: '' }
  ]);
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].id, 'design:tech-brianna');

  // 5. Follow-up deletion & clearing + Translate / Live / Decision builders
  const twoTurns = [
    { q: 'Q1', a: 'A1', model: 'gemini-3.8-flash' },
    { q: 'Q2', a: 'A2', model: 'gemini-3.5-flash-lite' }
  ];
  const afterSingleDel = deleteFollowUpTurnAtIndex(twoTurns, 0);
  assert.equal(afterSingleDel.length, 1);
  assert.equal(afterSingleDel[0].q, 'Q2');
  assert.deepEqual(clearFollowUpTurns(), []);

  const txPrompt = buildTranslatedTranscriptPrompt('[00:05] Hello world.', 'Spanish');
  assert.ok(txPrompt.includes('Spanish') && txPrompt.includes('TRANSCRIPT TO TRANSLATE:'));
  const trPrompt = buildTranslatePrompt('## TL;DR\nSodium battery [[FRAME 00:15 | cell]]', 'Japanese');
  assert.ok(trPrompt.includes('Japanese') && trPrompt.includes('TEXT TO TRANSLATE:'));

  const liveTrSetup = buildLiveTranslateSetupPayload('French');
  assert.equal(liveTrSetup.setup.model, 'models/gemini-3.5-live-translate-preview');
  const liveExtSetup = buildLiveFollowUpSetupPayload('gemini-3.8-live-extended-thinking', { thinkingLevel: 'high' });
  assert.equal(liveExtSetup.setup.model, 'models/gemini-3.8-live-extended-thinking');
  assert.equal(liveExtSetup.setup.generationConfig.thinkingConfig.thinkingLevel, 'high');

  const decBody = buildDecisionRequestBody('translation', [...FREE_TRANSLATE_MODELS], { z_key: 1, a_key: 'Spanish' });
  assert.equal(decBody.model, 'gemini-decision-1');
  assert.deepEqual(Object.keys(decBody.questions.route.criteria), ['a_key', 'z_key']);
  assert.equal(parseDecisionChoice({ answers: { route: { choice: 'gemini-3.8-flash' } } }, [...FREE_TRANSLATE_MODELS]), 'gemini-3.8-flash');

  // 6. AUD-08 VM Parity check against youtube-feed-summariser.user.js
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    childNodes: [],
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Uint8Array,
    DataView,
    Buffer,
    atob,
    btoa,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TEXT_MODELS)), [...FREE_TEXT_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TRANSCRIBE_MODELS)), [...FREE_TRANSCRIBE_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_IMAGE_MODELS)), [...FREE_IMAGE_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TTS_MODELS)), [...FREE_TTS_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TRANSLATE_MODELS)), [...FREE_TRANSLATE_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_LIVE_MODELS)), [...FREE_LIVE_MODELS]);
  assert.equal(u.DECISION_COORDINATOR_MODEL, DECISION_COORDINATOR_MODEL);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifyGeminiApiError(429, 'Rate limit exceeded'))),
    classifyGeminiApiError(429, 'Rate limit exceeded')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.ensurePlayableWavBase64(rawPcmB64, 'audio/L16;codec=pcm;rate=24000'))),
    wrapped
  );
  assert.equal(u.buildTranslatePrompt('Hello', 'Spanish'), buildTranslatePrompt('Hello', 'Spanish'));
  assert.equal(u.buildTranslatedTranscriptPrompt('[00:05] Hi', 'German'), buildTranslatedTranscriptPrompt('[00:05] Hi', 'German'));
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildLiveFollowUpSetupPayload('gemini-3.8-live-extended-thinking', { thinkingLevel: 'high' }))),
    liveExtSetup
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildDecisionRequestBody('translation', [...FREE_TRANSLATE_MODELS], { z_key: 1, a_key: 'Spanish' }))),
    decBody
  );
});

test('DeArrow formatting helpers & DOM state classifier handle real DeArrow states + AUD-08 VM parity', () => {
  // 1. Formatting & cleaning
  assert.equal(cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'), 'New RISC-V Chip');
  assert.equal(cleanDeArrowUnformattedTitle('>New >Title'), 'New Title');
  assert.equal(cleanDeArrowPunctuation('What changed?!'), 'What changed?');
  assert.equal(cleanDeArrowPunctuation('WAIT FOR U.S.'), 'WAIT FOR U.S.');
  assert.equal(
    formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' }),
    'Insane RISC-V CPU benchmark results'
  );
  assert.equal(
    formatDeArrowTitle('New RISC-V 128-Core Server Processor Announced', { formatMode: 'clean' }),
    'New RISC-V 128-Core Server Processor Announced'
  );

  // 2. DOM classification states
  const activeCustom = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: 'Clean Community Title',
    cbCustomTitleHidden: false,
    originalTitleText: 'SHOCKING CLICKBAIT!',
    originalTitleHidden: true,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: false
  });
  assert.equal(activeCustom.hasDeArrowTitle, true);
  assert.equal(activeCustom.reason, 'custom_title_active');
  assert.equal(activeCustom.detectedDeArrowTitle, 'Clean Community Title');
  assert.equal(activeCustom.detectedOriginalTitle, 'SHOCKING CLICKBAIT!');

  const toggledOriginal = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: 'Clean Community Title',
    cbCustomTitleHidden: true,
    originalTitleText: 'SHOCKING CLICKBAIT!',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show DeArrow Title'
  });
  assert.equal(toggledOriginal.hasDeArrowTitle, true);
  assert.equal(toggledOriginal.reason, 'custom_title_toggled_original');
  assert.equal(toggledOriginal.isShowingOriginalOverlay, true);

  const thumbOnlyEmpty = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: '',
    cbCustomTitleHidden: true,
    originalTitleText: 'Battery Breakthrough Review',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show Formatted'
  });
  assert.equal(thumbOnlyEmpty.hasDeArrowTitle, false);
  assert.equal(thumbOnlyEmpty.reason, 'thumbnail_only_empty_custom');

  const thumbOnlyMarker = classifyDeArrowDomState({
    hasCbCustomTitle: false,
    cbCustomTitleText: '',
    cbCustomTitleHidden: false,
    originalTitleText: 'Battery Breakthrough Review',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show Formatted'
  });
  assert.equal(thumbOnlyMarker.hasDeArrowTitle, false);
  assert.equal(thumbOnlyMarker.reason, 'thumbnail_only_formatted_marker');

  // 3. style/class mutation signal filtering
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'class', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );

  // 4. AUD-08 VM Parity check
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    childNodes: [],
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  assert.equal(u.cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'), cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'));
  assert.equal(u.cleanDeArrowPunctuation('What changed?!'), cleanDeArrowPunctuation('What changed?!'));
  assert.equal(
    u.formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' }),
    formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifyDeArrowDomState({
      hasCbCustomTitle: true,
      cbCustomTitleText: 'Clean Community Title',
      cbCustomTitleHidden: false,
      originalTitleText: 'SHOCKING CLICKBAIT!',
      originalTitleHidden: true,
      hasTitleButtonContainer: true,
      hasShowOriginalButton: true,
      hasOriginalShownClass: false
    }))),
    activeCustom
  );
  assert.equal(
    u.isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    u.isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
});

test('66. Export/Import settings defaults exclude API keys, support optional key export, sanitize imports, and match userscript parity', () => {
  const sampleKeys = [
    { id: 'k_1', name: 'Primary', key: 'AIzaTestKeyPrimary1234567890' },
    { id: 'k_1', name: 'Dup Secret', key: 'AIzaTestKeyPrimary1234567890' },
    { id: 'k_2', name: 'Backup', key: 'AIzaTestKeyBackup0987654321' },
    { id: 'bad', name: 'Empty', key: '   ' }
  ];
  const normalizedKeys = normalizeExportedApiKeys(sampleKeys);
  assert.equal(normalizedKeys.length, 2);

  const snapshotInput = {
    appThemeMode: 'light' as const,
    uiAccentColor: '#a78bfa',
    summaryPersona: 'technical' as const,
    outputLanguage: 'Japanese',
    defaultSummaryModel: 'gemini-3-flash-preview',
    defaultSummarySource: 'text' as const,
    altTitleMode: 'manual' as const,
    selectedTtsModel: 'gemini-3.8-flash-tts',
    transcribeModel: 'gemini-3.5-transcribe',
    translateModel: 'gemini-3.5-live-translate-preview',
    translateTargetLang: 'French',
    liveFollowUpModel: 'gemini-3.8-live',
    decisionCoordinatorEnabled: false,
    showHistoryBottomTab: true,
    historyTabVisibility: 'always' as const,
    customModels: ['custom-gemini-test'],
    apiKeys: sampleKeys,
    lastKeyId: 'k_2'
  };

  // Default export MUST exclude API keys
  const exportNoKeys = buildSettingsExportPayload(snapshotInput);
  assert.equal(exportNoKeys.format, SETTINGS_EXPORT_FORMAT);
  assert.equal(exportNoKeys.version, SETTINGS_EXPORT_VERSION);
  assert.equal(exportNoKeys.includesApiKeys, false);
  assert.equal('apiKeys' in exportNoKeys, false);
  assert.equal('lastKeyId' in exportNoKeys, false);
  assert.equal(exportNoKeys.settings.uiAccentColor, '#A78BFA');
  assert.equal(exportNoKeys.settings.summaryPersona, 'technical');

  // Optional toggle ON includes deduplicated API keys
  const exportWithKeys = buildSettingsExportPayload(snapshotInput, { includeApiKeys: true });
  assert.equal(exportWithKeys.includesApiKeys, true);
  assert.equal(exportWithKeys.apiKeys?.length, 2);
  assert.equal(exportWithKeys.lastKeyId, 'k_2');

  // Parse round-trip without keys
  const parsedNoKeys = parseSettingsImportPayload(JSON.stringify(exportNoKeys));
  assert.equal(parsedNoKeys.ok, true);
  assert.equal(parsedNoKeys.hasApiKeys, false);
  assert.equal(parsedNoKeys.settings?.outputLanguage, 'Japanese');
  assert.equal(parsedNoKeys.settings?.altTitleMode, 'manual');

  // Parse round-trip with keys + prototype pollution & invalid value clamping
  const tamperedJson = JSON.stringify({
    format: SETTINGS_EXPORT_FORMAT,
    version: 1,
    includesApiKeys: true,
    __proto__: { polluted: true },
    settings: {
      __proto__: { evil: true },
      appThemeMode: 'dark',
      uiAccentColor: '#f472b6',
      defaultSummaryModel: 'gemini-2.5-pro-paid-invalid',
      uiFormatting: { fontSizePx: 99, density: 'relaxed' },
      genFormatting: { lineHeight: 9.5, fontSizePx: 4 },
      defaultTtsRate: 8.5,
      defaultTtsPitch: -5,
      customModels: ['my-custom-ok', 123]
    },
    apiKeys: [
      { id: 'k_imp', name: 'Imported Key', key: 'AIzaImportedSecretValue111' }
    ],
    lastKeyId: 'k_imp'
  });

  const parsedTampered = parseSettingsImportPayload(tamperedJson);
  assert.equal(parsedTampered.ok, true);
  assert.equal((parsedTampered.settings as any)?.evil, undefined);
  assert.equal(parsedTampered.settings?.defaultSummaryModel, 'gemini-3.8-flash');
  assert.equal(parsedTampered.settings?.uiFormatting?.fontSizePx, 18);
  assert.equal(parsedTampered.settings?.genFormatting?.lineHeight, 2);
  assert.equal(parsedTampered.settings?.defaultTtsRate, 2);
  assert.equal(parsedTampered.settings?.defaultTtsPitch, 0.5);
  assert.deepEqual(parsedTampered.settings?.customModels, ['my-custom-ok']);
  assert.equal(parsedTampered.hasApiKeys, true);
  assert.equal(parsedTampered.apiKeys?.length, 1);

  // Merge imported API keys safely preserves existing secrets & avoids duplicates
  const merged = mergeImportedApiKeys(
    [
      { id: 'k_1', name: 'Existing Key', key: 'AIzaExistingSecret000' },
      { id: 'k_dup', name: 'Key 2', key: 'AIzaImportedSecretValue111' }
    ],
    [
      { id: 'k_1', name: 'Colliding ID New Secret', key: 'AIzaBrandNewSecret222' },
      { id: 'k_other', name: 'Renamed Custom', key: 'AIzaImportedSecretValue111' }
    ]
  );
  assert.equal(merged.length, 3);
  assert.equal(merged[1].name, 'Renamed Custom');
  assert.notEqual(merged[2].id, 'k_1');
  assert.equal(merged[2].key, 'AIzaBrandNewSecret222');

  // Reject malformed / wrong-format / empty / future-version payloads
  assert.equal(parseSettingsImportPayload('').ok, false);
  assert.equal(parseSettingsImportPayload('{not json').ok, false);
  assert.equal(parseSettingsImportPayload(JSON.stringify({ format: 'other-app', version: 1 })).ok, false);
  assert.equal(parseSettingsImportPayload(JSON.stringify({ format: SETTINGS_EXPORT_FORMAT, version: 99 })).ok, false);

  // AUD-08 VM parity check with youtube-feed-summariser.user.js
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    className: '',
    textContent: '',
    innerText: '',
    value: '',
    checked: false,
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  const uExportNoKeys = JSON.parse(JSON.stringify(u.buildSettingsExportPayload(snapshotInput)));
  assert.equal(uExportNoKeys.includesApiKeys, false);
  assert.equal('apiKeys' in uExportNoKeys, false);
  assert.equal(uExportNoKeys.settings.summaryPersona, exportNoKeys.settings.summaryPersona);

  const uExportKeys = JSON.parse(JSON.stringify(u.buildSettingsExportPayload(snapshotInput, { includeApiKeys: true })));
  assert.equal(uExportKeys.includesApiKeys, true);
  assert.equal(uExportKeys.apiKeys.length, 2);

  const uParsed = JSON.parse(JSON.stringify(u.parseSettingsImportPayload(JSON.stringify(uExportKeys))));
  assert.equal(uParsed.ok, true);
  assert.equal(uParsed.hasApiKeys, true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.mergeImportedApiKeys(sampleKeys.slice(0, 1), [{ id: 'k_9', name: 'Nine', key: 'AIzaNewNine' }]))).length,
    2
  );
});

test('67. gemini-decision-1 DeArrow vs Original title comparison detects formatting-only copies, yields to distinct DeArrow titles, and preserves AUD-08 VM parity', () => {
  // Formatting-only copies (all caps, clickbait punctuation, emoji, casing, > markers)
  assert.equal(
    isDeArrowTitleSameAsOriginal(
      'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!! 😱',
      'Why this aerogel insulation is impossible to melt'
    ),
    true
  );
  assert.equal(
    isDeArrowTitleSameAsOriginal(
      'TOP 10 LINUX DISTROS FOR 2026?!',
      '>Top 10 Linux Distros for 2026'
    ),
    true
  );
  // Genuinely distinct factual DeArrow replacement
  assert.equal(
    isDeArrowTitleSameAsOriginal(
      'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED! 😱',
      'New RISC-V 128-Core Server Processor Announced'
    ),
    false
  );
  assert.equal(
    normalizeTitleForComparison('WHY THIS CHIP MATTERS!! 😱'),
    'why this chip matters'
  );

  // Decisions API body shape & sorted criteria keys
  const body = buildDeArrowComparisonDecisionBody(
    'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!!',
    'Why this aerogel insulation is impossible to melt'
  );
  assert.equal(body.model, DECISION_COORDINATOR_MODEL);
  assert.deepEqual(body.questions.dearrow_comparison.choices, DEARROW_COMPARISON_CHOICES);
  const criteriaKeys = Object.keys(body.questions.dearrow_comparison.criteria);
  assert.deepEqual(criteriaKeys, [...criteriaKeys].sort());
  assert.equal(body.questions.dearrow_comparison.criteria.normalized_match, 'true');

  // Parse Decisions API choices + deterministic fallback
  assert.equal(
    parseDeArrowComparisonChoice(
      { answers: { dearrow_comparison: { choice: 'SAME_FORMATTED_COPY' } } },
      'Title A',
      'Title B'
    ),
    'SAME_FORMATTED_COPY'
  );
  assert.equal(
    parseDeArrowComparisonChoice(
      { answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } },
      'ORIG!',
      'Orig'
    ),
    'DISTINCT_DEARROW_TITLE'
  );
  assert.equal(
    parseDeArrowComparisonChoice({}, 'ORIG TITLE!!', 'Orig title'),
    'SAME_FORMATTED_COPY'
  );
  assert.equal(
    parseDeArrowComparisonChoice({}, 'CLICKBAIT!!', 'Actual factual explanation'),
    'DISTINCT_DEARROW_TITLE'
  );

  // resolveAutoTitleDecision: format-only copy triggers auto-AI on load, while manualOverride='dearrow' stays accessible
  const autoAiOnFormatCopy = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    hasDeArrowTitle: true,
    dearrowSameAsOriginal: true,
    channelName: 'Materials Breakdown'
  });
  assert.equal(autoAiOnFormatCopy.mode, 'ai');
  assert.equal(autoAiOnFormatCopy.shouldAutoFetchAi, true);

  const manualDearrowAccess = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    hasDeArrowTitle: true,
    dearrowSameAsOriginal: true,
    channelName: 'Materials Breakdown',
    manualOverride: 'dearrow'
  });
  assert.equal(manualDearrowAccess.mode, 'dearrow');
  assert.equal(manualDearrowAccess.shouldAutoFetchAi, false);

  const distinctDearrowYields = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    hasDeArrowTitle: true,
    dearrowSameAsOriginal: false,
    channelName: 'Tech Frontier'
  });
  assert.equal(distinctDearrowYields.mode, 'dearrow');
  assert.equal(distinctDearrowYields.shouldAutoFetchAi, false);

  // AUD-08 VM parity check with youtube-feed-summariser.user.js
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    className: '',
    textContent: '',
    innerText: '',
    value: '',
    checked: false,
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  assert.equal(
    u.isDeArrowTitleSameAsOriginal(
      'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!! 😱',
      'Why this aerogel insulation is impossible to melt'
    ),
    true
  );
  assert.equal(
    u.isDeArrowTitleSameAsOriginal(
      'THIS CHANGES EVERYTHING!',
      'New RISC-V 128-Core Server Processor Announced'
    ),
    false
  );
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        u.resolveAutoTitleDecision({
          altTitlesEnabled: true,
          altTitleMode: 'on',
          hasDeArrowTitle: true,
          dearrowSameAsOriginal: true,
          channelName: 'Materials Breakdown'
        })
      )
    ),
    autoAiOnFormatCopy
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildDeArrowComparisonDecisionBody('A!!', 'a'))),
    buildDeArrowComparisonDecisionBody('A!!', 'a')
  );
});

test('68. Representative video frame selection via gemini-decision-1 and YouTube heatmap most-replayed fallback preserves AUD-08 VM parity', () => {
  // 1. Parse heatmap markers from YouTube macroMarkersListEntity HTML snippet
  const mockHtml = `
    <script>
      var ytInitialData = {"frameworkUpdates":{"entityBatchUpdate":{"mutations":[{"payload":{"macroMarkersListEntity":{"markersList":{"markerType":"MARKER_TYPE_HEATMAP","markers":[{"startMillis":"0","durationMillis":"30000","intensityScoreNormalized":0.95},{"startMillis":"150000","durationMillis":"30000","intensityScoreNormalized":0.95},{"startMillis":"210000","durationMillis":"30000","intensityScoreNormalized":0.40}]}}}}]}}};
    </script>
  `;
  const parsedMarkers = parseYouTubeHeatmapFromHtmlOrData(mockHtml);
  assert.equal(parsedMarkers.length, 3);
  assert.equal(parsedMarkers[1].startMs, 150000);

  // Tie at 0:00 breaks toward real mid-video peak (150s = 02:30)
  const heatmapPeak = findMostReplayedHeatmapTimestamp(parsedMarkers, 240);
  assert.ok(heatmapPeak);
  assert.equal(heatmapPeak.seconds, 150);
  assert.equal(heatmapPeak.tsStr, '02:30');
  assert.equal(heatmapPeak.source, 'most_replayed');

  // 2. Extract candidate frames from summary markers + transcript cues
  const candidates = extractCandidateVideoFrames({
    summary: '## TL;DR\nSummary\n[[FRAME 01:15 | Thermal chamber test]]\n### [03:10] Cryogenic Bench\nDetails.',
    transcript: '[00:05] Intro welcome back subscribe\n[00:45] Solid-state ceramic electrolyte separator setup\n[02:30] Blowtorch peak thermal test at 1200C',
    durationSeconds: 240
  });
  assert.ok(candidates.length >= 3);
  const summaryCandidate = candidates.find((c) => c.kind === 'summary_frame');
  assert.ok(summaryCandidate);
  assert.equal(summaryCandidate.tsStr, '01:15');

  // 3. Build gemini-decision-1 thumbnail_frame request body with sorted criteria keys + NO_BEST_FRAME choice
  const sbConfig = parseStoryboardSpecString(
    'https://i.ytimg.com/sb/$L/$N.jpg|48#27#100#10#10#1000#M$M#sigh1|80#45#100#10#10#1000#M$M#sigh2'
  );
  const decisionBody = buildBestFrameDecisionBody({
    videoTitle: 'INSANE AEROGEL TEST!!',
    aiTitle: 'Silica aerogel thermal insulation test',
    candidates,
    heatmapPeak,
    durationSeconds: 240,
    hasStoryboard: Boolean(sbConfig)
  });
  assert.equal(decisionBody.model, DECISION_COORDINATOR_MODEL);
  assert.ok(decisionBody.questions.thumbnail_frame.choices.includes(NO_BEST_FRAME_CHOICE));
  const critKeys = Object.keys(decisionBody.questions.thumbnail_frame.criteria);
  assert.deepEqual(critKeys, [...critKeys].sort());

  // 4. Direct parseBestFrameDecisionChoice + resolveRepresentativeVideoFrame standout frame
  const directById = parseBestFrameDecisionChoice({ answers: { thumbnail_frame: { choice: summaryCandidate.id } } }, candidates);
  assert.equal(directById.isNoBestFrame, false);
  assert.equal(directById.candidate?.id, summaryCandidate.id);

  const directByTs = parseBestFrameDecisionChoice({ answers: { thumbnail_frame: { choice: summaryCandidate.tsStr } } }, candidates);
  assert.equal(directByTs.isNoBestFrame, false);
  assert.equal(directByTs.candidate?.tsStr, summaryCandidate.tsStr);

  const directNoBest = parseBestFrameDecisionChoice({ answers: { thumbnail_frame: { choice: NO_BEST_FRAME_CHOICE } } }, candidates);
  assert.equal(directNoBest.isNoBestFrame, true);
  assert.equal(directNoBest.candidate, null);

  const pickedFrame = resolveRepresentativeVideoFrame({
    videoId: 'vidFrame1',
    aiTitle: 'Silica aerogel thermal insulation test',
    decisionResult: { answers: { thumbnail_frame: { choice: summaryCandidate.id } } },
    candidates,
    heatmapMarkers: parsedMarkers,
    durationSeconds: 240,
    storyboardConfig: sbConfig
  });
  assert.equal(pickedFrame.source, 'decision_model');
  assert.equal(pickedFrame.tsStr, '01:15');
  assert.ok(pickedFrame.storyboardFrame?.url?.includes('sigh'));

  // 5. gemini-decision-1 returns NO_BEST_FRAME -> falls back to YouTube "most replayed" heatmap peak (02:30)
  const fallbackMostReplayed = resolveRepresentativeVideoFrame({
    videoId: 'vidFrame2',
    aiTitle: 'Uniform lecture commentary',
    decisionResult: { answers: { thumbnail_frame: { choice: NO_BEST_FRAME_CHOICE } } },
    candidates,
    heatmapMarkers: parsedMarkers,
    durationSeconds: 240,
    storyboardConfig: sbConfig
  });
  assert.equal(fallbackMostReplayed.source, 'most_replayed');
  assert.equal(fallbackMostReplayed.seconds, 150);
  assert.equal(fallbackMostReplayed.tsStr, '02:30');
  assert.ok(fallbackMostReplayed.reason.toLowerCase().includes('most replayed'));

  // 6. Decision coordinator unavailable (null decisionResult) with NO heatmap -> candidate_fallback
  const noHeatmapFallback = resolveRepresentativeVideoFrame({
    videoId: 'vidFrame3',
    aiTitle: 'No heatmap video',
    decisionResult: null,
    candidates,
    heatmapMarkers: [],
    durationSeconds: 240,
    storyboardConfig: sbConfig
  });
  assert.equal(noHeatmapFallback.source, 'candidate_fallback');

  // 7. AUD-08 VM Parity check against youtube-feed-summariser.user.js
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: { setProperty: () => {}, removeProperty: () => {} },
    dataset: {},
    className: '',
    textContent: '',
    innerText: '',
    value: '',
    checked: false,
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  const uMarkers = JSON.parse(JSON.stringify(u.parseYouTubeHeatmapFromHtmlOrData(mockHtml)));
  assert.deepEqual(uMarkers, parsedMarkers);

  const uPeak = JSON.parse(JSON.stringify(u.findMostReplayedHeatmapTimestamp(parsedMarkers, 240)));
  assert.deepEqual(uPeak, heatmapPeak);

  const uCandidates = JSON.parse(
    JSON.stringify(
      u.extractCandidateVideoFrames({
        summary: '## TL;DR\nSummary\n[[FRAME 01:15 | Thermal chamber test]]\n### [03:10] Cryogenic Bench\nDetails.',
        transcript: '[00:05] Intro welcome back subscribe\n[00:45] Solid-state ceramic electrolyte separator setup\n[02:30] Blowtorch peak thermal test at 1200C',
        durationSeconds: 240
      })
    )
  );
  assert.deepEqual(uCandidates, candidates);

  const uResolved = JSON.parse(
    JSON.stringify(
      u.resolveRepresentativeVideoFrame({
        videoId: 'vidFrame2',
        aiTitle: 'Uniform lecture commentary',
        decisionResult: { answers: { thumbnail_frame: { choice: NO_BEST_FRAME_CHOICE } } },
        candidates,
        heatmapMarkers: parsedMarkers,
        durationSeconds: 240,
        storyboardConfig: sbConfig
      })
    )
  );
  assert.deepEqual(uResolved, fallbackMostReplayed);
});
