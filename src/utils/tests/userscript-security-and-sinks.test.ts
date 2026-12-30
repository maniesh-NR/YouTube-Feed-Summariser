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
import { loadUserscriptVmHarness, wrapAuthorizedUserscriptSource } from './vm-harness';


test('116. H-01 external URL validation, watch ID sanitization, and opener-isolated window opening', () => {
  // Valid HTTP/HTTPS normalization
  assert.equal(safeExternalUrl('  HTTPS://Example.COM/path?q=1#frag  '), 'https://example.com/path?q=1#frag');
  assert.equal(safeExternalUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
  assert.equal(isSafeHttpUrl('https://commons.wikimedia.org/wiki/File:Test.svg'), true);

  // Dangerous / unsupported schemes rejected
  for (const bad of [
    '',
    '   ',
    null,
    undefined,
    123 as any,
    'javascript:alert(1)',
    'JavaScript:void(0)',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'data:text/html,<script>alert(1)</script>',
    'data:image/png;base64,iVBORw0KGgo=',
    'blob:https://www.youtube.com/abc-123',
    'about:blank',
    '//evil.example.com/phish',
    '\\\\evil.example.com\\share',
    '/watch?v=dQw4w9WgXcQ',
    'example.com/no-scheme'
  ]) {
    assert.equal(safeExternalUrl(bad), null, `Expected rejection for: ${String(bad)}`);
    assert.equal(isSafeHttpUrl(bad), false, `Expected isSafeHttpUrl=false for: ${String(bad)}`);
  }

  // Control characters rejected outright (not stripped and accepted)
  assert.equal(safeExternalUrl('https://example.com/a\x00b'), null);
  assert.equal(safeExternalUrl('https://example.com/a\nb'), null);
  assert.equal(safeExternalUrl('https://example.com/a\rb'), null);
  assert.equal(safeExternalUrl('jav\nascript:alert(1)'), null);

  // Embedded credentials rejected by default; explicit opt-in supported
  assert.equal(safeExternalUrl('https://user:pass@evil.example.com/login'), null);
  assert.equal(safeExternalUrl('https://admin@evil.example.com'), null);
  assert.equal(safeExternalUrl('https://@evil.example.com'), null);
  assert.equal(
    safeExternalUrl('https://user:pass@example.com/path', { allowEmbeddedCredentials: true }),
    'https://user:pass@example.com/path'
  );

  // Relative /watch opt-in validates v parameter
  assert.equal(safeExternalUrl('/watch?v=dQw4w9WgXcQ&t=42s', { allowRelativeWatchPath: true }), '/watch?v=dQw4w9WgXcQ&t=42s');
  assert.equal(safeExternalUrl('/watch?v=../evil', { allowRelativeWatchPath: true }), null);

  // Video ID & safe watch URLs
  assert.equal(sanitizeYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(sanitizeYouTubeVideoId('  D_quantum_101  '), 'D_quantum_101');
  for (const badId of ['', '   ', '../secret', 'v1?foo=bar', 'v1&t=5', 'v1#frag', 'a/b', 'a\\b', 'v1\x00x', 'id with space']) {
    assert.equal(sanitizeYouTubeVideoId(badId), null, `Expected invalid ID: ${badId}`);
    assert.equal(safeWatchUrl(badId), null, `Expected null watch URL for ID: ${badId}`);
    assert.equal(getVideoThumbnailFallbackUrl(badId, 30, 120), '', `Expected empty thumb fallback for ID: ${badId}`);
  }
  assert.equal(safeWatchUrl('D_quantum_101'), 'https://www.youtube.com/watch?v=D_quantum_101');
  assert.equal(safeWatchUrl('D_quantum_101', { tSec: 85.9 }), 'https://www.youtube.com/watch?v=D_quantum_101&t=85s');

  // openSafeExternalWindow isolation
  const openedCalls: any[] = [];
  const fakePopup = { opener: { dangerous: true } as any };
  const fakeWin = {
    open: (url: string, target?: string, features?: string) => {
      openedCalls.push({ url, target, features });
      return fakePopup;
    }
  };
  const okOpen = openSafeExternalWindow(fakeWin, 'https://example.org/ref');
  assert.equal(okOpen.opened, true);
  assert.equal(okOpen.url, 'https://example.org/ref');
  assert.equal(fakePopup.opener, null, 'Clears popup.opener to null');
  assert.deepEqual(openedCalls[0], {
    url: 'https://example.org/ref',
    target: '_blank',
    features: 'noopener,noreferrer'
  });

  const blockedOpen = openSafeExternalWindow(fakeWin, 'javascript:alert(1)');
  assert.equal(blockedOpen.opened, false);
  assert.equal(blockedOpen.reason, 'invalid-url');
  assert.equal(openedCalls.length, 1, 'Never invokes window.open for unsafe URLs');
});

test('117. H-01 generated image preview validation, SVG gating, and Wikimedia Commons fallback resolution', () => {
  // Valid raster data URIs & HTTPS URLs
  for (const goodImg of [
    'data:image/png;base64,iVBORw0KGgo=',
    'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    'data:image/jpg;base64,/9j/4AAQ',
    'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'https://cdn.example.com/diagrams/arch.png'
  ]) {
    assert.equal(isSafeGeneratedImageUrl(goodImg), true, `Expected valid image URL: ${goodImg}`);
    const prev = resolveImagePreviewState(goodImg, { caption: 'Diagram' });
    assert.equal(prev.valid, true);
    assert.equal(prev.canOpenLightbox, true);
  }

  // Unsafe payloads must fail default isSafeGeneratedImageUrl (including raw SVG!)
  for (const badImg of [
    '',
    'data:text/html,<script>alert(1)</script>',
    'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIj48L3N2Zz4=',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E%3C%2Fsvg%3E',
    'data:image/png;base64,not*valid!chars',
    'javascript:alert(1)',
    'blob:https://youtube.com/123',
    'https://user:pass@cdn.example.com/a.png',
    'https://cdn.example.com/a.png\x00'
  ]) {
    assert.equal(isSafeGeneratedImageUrl(badImg), false, `Expected unsafe image rejection: ${badImg}`);
    const prev = resolveImagePreviewState(badImg, { caption: 'Blocked' });
    assert.equal(prev.valid, false);
    assert.equal(prev.canOpenLightbox, false);
  }

  // Local schematic SVG option allows benign self-generated SVG while blocking active SVG attacks
  const cleanSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50"/></svg>');
  const xssOnloadSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
  const xssScriptSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const xssForeignSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/></svg>');

  assert.equal(isSafeGeneratedImageUrl(cleanSvg), false, 'Default rejects all SVG data URIs');
  assert.equal(isSafeLocalSchematicDataUri(cleanSvg), true);
  assert.equal(isSafeGeneratedImageUrl(cleanSvg, { allowSafeSvgDiagram: true }), true);
  assert.equal(isSafeLocalSchematicDataUri(xssOnloadSvg), false);
  assert.equal(isSafeLocalSchematicDataUri(xssScriptSvg), false);
  assert.equal(isSafeLocalSchematicDataUri(xssForeignSvg), false);

  // Wikimedia Commons fallback mechanics
  const searchExpected = buildCommonsSearchUrl('tokamak plasma');
  assert.equal(
    searchExpected,
    'https://commons.wikimedia.org/w/index.php?search=tokamak%20plasma&title=Special:MediaSearch&type=image'
  );

  // Unsafe thumbUrl forces schematic fallback
  const badThumbAsset = resolveCommonsVisualAsset(
    { thumbUrl: 'javascript:alert(1)', fileUrl: 'https://commons.wikimedia.org/wiki/File:A.png', artist: 'Ada' },
    'tokamak plasma'
  );
  assert.equal(badThumbAsset.ok, false);
  assert.equal(badThumbAsset.useFallback, true);
  assert.equal(badThumbAsset.thumbUrl, null);
  assert.equal(badThumbAsset.fileUrl, searchExpected);

  // Valid thumbUrl + unsafe fileUrl preserves preview and falls back link target to encoded search URL
  const badFileUrlAsset = resolveCommonsVisualAsset(
    {
      thumbUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Diagram.png',
      fileUrl: 'javascript:alert(1)',
      artist: 'Research Lab',
      license: 'CC BY 4.0'
    },
    'tokamak plasma'
  );
  assert.equal(badFileUrlAsset.ok, true);
  assert.equal(badFileUrlAsset.useFallback, false);
  assert.equal(badFileUrlAsset.thumbUrl, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Diagram.png');
  assert.equal(badFileUrlAsset.fileUrl, searchExpected);
  assert.equal(badFileUrlAsset.artist, 'Research Lab');
});

test('118. H-01 export builders sanitize citation/source/image URIs and bad video IDs', () => {
  const jsonExport = JSON.parse(
    formatSummaryExportJson({
      videoId: '../evil?x=1',
      videoTitle: 'Poisoned ID Video',
      text: 'Body'
    })
  );
  assert.equal(jsonExport.metadata.videoUrl, '');

  const mdExport = formatSummaryExportMarkdown({
    videoId: 'SAFE_VID_42',
    videoTitle: 'Clean Export',
    text: 'Key point at [01:10].',
    citations: [
      { uri: 'https://arxiv.org/abs/2501.00001', title: 'ArXiv Paper' },
      { uri: 'javascript:alert(1)', title: 'Malicious Link' },
      { uri: 'https://user:pass@evil.org', title: 'Cred Leak' }
    ],
    followUpQuestions: [
      {
        question: 'Show image',
        answer: 'Done [00:20].',
        imageUri: 'data:text/html,<script>alert(1)</script>',
        sources: [
          { uri: 'https://example.org/safe', title: 'Safe Ref' },
          { uri: 'vbscript:msgbox(1)', title: 'Bad Ref' }
        ]
      }
    ]
  });

  assert.ok(mdExport.includes('https://www.youtube.com/watch?v=SAFE_VID_42&t=70s'));
  assert.ok(mdExport.includes('[ArXiv Paper](https://arxiv.org/abs/2501.00001)'));
  assert.ok(!mdExport.includes('javascript:alert(1)'));
  assert.ok(!mdExport.includes('user:pass@evil.org'));
  assert.ok(!mdExport.includes('vbscript:msgbox'));
  assert.ok(!mdExport.includes('data:text/html'));
  assert.ok(mdExport.includes('- Malicious Link'));
  assert.ok(mdExport.includes('- Cred Leak'));
  assert.ok(mdExport.includes('[Safe Ref](https://example.org/safe)'));
  assert.ok(mdExport.includes('- Bad Ref'));
});

test('119. H-01 Userscript VM parity, DOM link/fallback sinks, in-shadow image lightbox, and blob exports', async () => {
  const commonsMode: { kind: 'unsafe_thumb' | 'unsafe_file' } = { kind: 'unsafe_thumb' };
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      textRich: true
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      setTimeout(() => {
        if (url.includes('commons.wikimedia.org')) {
          const payload =
            commonsMode.kind === 'unsafe_thumb'
              ? {
                  query: {
                    pages: {
                      '1': {
                        title: 'File:Unsafe.png',
                        imageinfo: [{ thumburl: 'javascript:alert(1)', descriptionurl: 'javascript:evil()', width: 400 }]
                      }
                    }
                  }
                }
              : {
                  query: {
                    pages: {
                      '2': {
                        title: 'File:SafeThumb.png',
                        imageinfo: [
                          {
                            thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Safe.png',
                            descriptionurl: 'https://user:pass@evil.com/page',
                            width: 400,
                            extmetadata: { Artist: { value: '<b>Lab</b>' }, LicenseShortName: { value: 'CC0' } }
                          }
                        ]
                      }
                    }
                  }
                };
          opts.onload?.({ status: 200, responseText: JSON.stringify(payload) });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => {} };
    }
  });
  const { u, ctx, windowOpenCalls } = vmEnv;

  // 1. AUD-08 Helper Parity against TypeScript module
  const urlProbes = [
    'https://example.com/a?x=1',
    '  HTTPS://Example.org  ',
    'javascript:alert(1)',
    'https://user:pass@evil.com',
    'https://example.com/\x00null',
    '//evil.com/proto',
    'data:text/html,<script>',
    '/watch?v=v1'
  ];
  for (const probe of urlProbes) {
    assert.equal(u.safeExternalUrl(probe), safeExternalUrl(probe), `safeExternalUrl parity for ${probe}`);
    assert.equal(u.isSafeHttpUrl(probe), isSafeHttpUrl(probe), `isSafeHttpUrl parity for ${probe}`);
  }
  for (const vidProbe of ['dQw4w9WgXcQ', 'V1', '../bad', 'a?b=c', 'x\x00y']) {
    assert.equal(u.sanitizeYouTubeVideoId(vidProbe), sanitizeYouTubeVideoId(vidProbe));
    assert.equal(u.safeWatchUrl(vidProbe, { tSec: 42 }), safeWatchUrl(vidProbe, { tSec: 42 }));
  }
  const cleanSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
  const badSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg onload="alert(1)"></svg>');
  for (const imgProbe of [
    'data:image/png;base64,iVBORw0KGgo=',
    'https://cdn.example.com/p.webp',
    cleanSvg,
    badSvg,
    'javascript:alert(1)'
  ]) {
    assert.equal(u.isSafeGeneratedImageUrl(imgProbe), isSafeGeneratedImageUrl(imgProbe));
    assert.equal(u.isSafeLocalSchematicDataUri(imgProbe), isSafeLocalSchematicDataUri(imgProbe));
    assert.deepEqual(
      JSON.parse(JSON.stringify(u.resolveImagePreviewState(imgProbe, { caption: 'Cap' }))),
      resolveImagePreviewState(imgProbe, { caption: 'Cap' })
    );
  }
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveCommonsVisualAsset({ thumbUrl: 'https://upload.wikimedia.org/a.png', fileUrl: 'javascript:evil()' }, 'fusion'))),
    resolveCommonsVisualAsset({ thumbUrl: 'https://upload.wikimedia.org/a.png', fileUrl: 'javascript:evil()' }, 'fusion')
  );

  // 2. domToMarkdown & renderMarkdownToDom link sanitization
  const safeRedirectA = ctx.document.createElement('a');
  safeRedirectA.setAttribute('href', 'https://www.youtube.com/redirect?q=https%3A%2F%2Fdocs.example.org%2Fspec');
  safeRedirectA.textContent = 'Spec Link';
  assert.equal(u.domToMarkdown(safeRedirectA), '[Spec Link](https://docs.example.org/spec)');

  const badRedirectA = ctx.document.createElement('a');
  badRedirectA.setAttribute('href', 'https://www.youtube.com/redirect?q=javascript%3Aalert(1)');
  badRedirectA.textContent = 'Trap Link';
  assert.equal(u.domToMarkdown(badRedirectA), 'Trap Link');

  const mdWin = {
    videoId: 'VID_SAFE_1',
    opts: { img: true, gen: true },
    images: {
      i1: { url: 'data:text/html,<script>alert(1)</script>', model: 'gemini-3.1-flash-lite-image', prompt: 'Unsafe' },
      i2: { url: 'data:image/png;base64,iVBORw0KGgo=', model: 'gemini-3.1-flash-lite-image', prompt: 'Valid PNG' }
    }
  };
  const mdText = [
    'Check [Safe](https://example.org/ok) and [Creds](https://u:p@evil.com) and [JS](javascript:alert(1)).',
    '[[IMG tokamak schematic | Tokamak Diagram]]',
    '[[IMAGE 1 | Unsafe AI Image]]',
    '[[IMAGE 2 | Safe AI Image]]'
  ].join('\n');

  const rendered = u.renderMarkdownToDom(mdText, mdWin, () => {});
  const anchors = rendered.querySelectorAll('a');
  const blockedSpans = rendered.querySelectorAll('.yt-ext-link-disabled');
  assert.ok(anchors.some((a: any) => a.href === 'https://example.org/ok' && a.attrs?.rel === 'noopener noreferrer'));
  assert.ok(!anchors.some((a: any) => String(a.href).includes('evil.com') || String(a.href).includes('javascript:')));
  assert.equal(blockedSpans.length, 2, 'Both credentialed and javascript markdown links degrade to disabled spans');

  // Unsafe AI image i1 -> fallback notice without <img>
  const aiCards = rendered.querySelectorAll('.yt-ai-image-card');
  assert.equal(aiCards.length, 2);
  const unsafeFallback = aiCards[0].querySelector('.yt-ai-image-fallback');
  assert.ok(unsafeFallback, 'Unsafe AI image renders fallback block');
  assert.equal(aiCards[0].querySelector('img'), null, 'Unsafe AI image does not mount an <img> element');

  // Safe AI image i2 -> mounts .yt-ai-img, opens in-shadow lightbox on click (no window.open!), closes on Escape / closeImageLightbox
  const safeAiImg = aiCards[1].querySelector('img.yt-ai-img');
  assert.ok(safeAiImg);
  assert.equal(safeAiImg.src, 'data:image/png;base64,iVBORw0KGgo=');
  safeAiImg.click();
  assert.equal(windowOpenCalls.length, 0, 'Clicking generated image opens lightbox instead of window.open');

  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  const lightboxScrim = shadow?.querySelector('.yt-image-lightbox-scrim');
  assert.ok(lightboxScrim, 'In-shadow image lightbox scrim mounted');
  assert.equal(lightboxScrim.querySelector('.yt-image-lightbox-img')?.src, 'data:image/png;base64,iVBORw0KGgo=');

  // Trigger Escape closes lightbox and image error handler on card falls back cleanly
  const hostEl = ctx.document.getElementById('yt-ai-summary-host');
  vmEnv.win.dispatchEvent({
    type: 'keydown',
    key: 'Escape',
    isTrusted: true,
    composedPath: () => (hostEl ? [hostEl] : []),
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  assert.equal(shadow?.querySelector('.yt-image-lightbox-scrim'), null, 'Escape key closes image lightbox cleanly');
  assert.equal(u.closeImageLightbox(), false, 'Subsequent closeImageLightbox returns false when already closed');
  safeAiImg.dispatchEvent({ type: 'error', target: safeAiImg });
  assert.ok(aiCards[1].querySelector('.yt-ai-image-fallback'), 'Broken image triggers error fallback notice');

  // 3. Wikimedia async fallback (unsafe thumb -> schematic SVG) & valid thumb with unsafe fileUrl -> safe search URL
  const waitForSelector = async (root: any, sel: string, timeoutMs = 500) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const found = root?.querySelector(sel);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 15));
    }
    return root?.querySelector(sel) || null;
  };
  const commonsCard = await waitForSelector(rendered, '.yt-commons-card');
  const commonsFallback = await waitForSelector(commonsCard, '.yt-commons-fallback');
  assert.ok(commonsFallback, 'Unsafe Commons thumbUrl falls back to schematic SVG');

  commonsMode.kind = 'unsafe_file';
  const rendered2 = u.renderMarkdownToDom('[[IMG clean tokamak | Safe Thumb]]', { videoId: 'VID_SAFE_2', opts: { img: true } }, () => {});
  const commonsCard2 = await waitForSelector(rendered2, '.yt-commons-card');
  const commonsImg2 = await waitForSelector(commonsCard2, 'img.yt-commons-img');
  assert.ok(commonsImg2, 'Valid Commons thumb mounts image even if fileUrl was malicious');
  assert.equal(commonsImg2.src, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Safe.png');
  const commonsLink2 = commonsCard2?.querySelector('a.yt-ext-link');
  assert.ok(commonsLink2?.href.startsWith('https://commons.wikimedia.org/w/index.php?search='), 'Unsafe Commons fileUrl falls back to searchPageUrl');
  commonsImg2.click();
  assert.equal(windowOpenCalls.length, 1);
  assert.ok(String(windowOpenCalls[0].url).startsWith('https://commons.wikimedia.org/w/index.php?search='));
  assert.equal(windowOpenCalls[0].features, 'noopener,noreferrer');
  // Simulate image network load failure -> restores schematic SVG fallback
  commonsImg2.dispatchEvent({ type: 'error', target: commonsImg2 });
  assert.ok(commonsCard2?.querySelector('.yt-commons-fallback'), 'Commons image error restores schematic SVG fallback');

  // 4. Header SummaryWindow watch links reject poisoned videoIds cleanly
  const badWin = new u.SummaryWindow('../bad?x=1', 'Unsafe ID Video');
  const badRes = u.openSafeExternalWindow(vmEnv.win, u.safeWatchUrl(badWin.videoId));
  assert.equal(badRes.opened, false);
  assert.equal(windowOpenCalls.length, 1, 'Poisoned videoId never reaches window.open');

  // 5. Internal blob: download export still works cleanly
  const sumWin = new u.SummaryWindow('VID_BLOB_OK', 'Blob Export');
  sumWin.text = 'Summary text';
  let blobClickHref = '';
  const origCreateEl = ctx.document.createElement.bind(ctx.document);
  ctx.document.createElement = (tag: string) => {
    const node = origCreateEl(tag);
    if (tag === 'a') {
      node.click = () => {
        blobClickHref = node.href;
      };
    }
    return node;
  };
  sumWin.exportAsTxt();
  assert.ok(blobClickHref.startsWith('blob:'), 'Legitimate internal blob: export continues working cleanly');
});

test('120. H-01 source-to-sink guardrails hold across Userscript and Simulator without version drift', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const summaryWindowDir = path.resolve(process.cwd(), 'src/components/summary-window');
  const summaryWindowFiles = fs.existsSync(summaryWindowDir)
    ? fs.readdirSync(summaryWindowDir).map((f) => fs.readFileSync(path.join(summaryWindowDir, f), 'utf8')).join('\n')
    : '';
  const floatingWin = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') + '\n' + summaryWindowFiles;
  const historyDock =
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDock.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDialogModal.tsx'), 'utf8');
  const readability = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ReadabilityModal.tsx'), 'utf8');

  assert.equal(pkg.version, '2.13.0');
  assert.ok(userscript.includes('// @version      2.13.0'));

  // Zero bare window.open(imgData.url...) or window.open(..., '_blank') without noopener
  assert.equal(/window\.open\(\s*imgData\.url/.test(userscript), false, 'No direct window.open(imgData.url)');
  assert.equal(/window\.open\([^)]*'_blank'\s*\)/.test(userscript), false, 'No window.open without noopener,noreferrer');

  // Simulator components use safeWatchUrl / safeExternalUrl / resolveImagePreviewState and no bare rel="noreferrer"
  assert.equal(floatingWin.includes('rel="noreferrer"'), false, 'FloatingSummaryWindow uses rel="noopener noreferrer"');
  assert.ok(floatingWin.includes('resolveImagePreviewState'));
  assert.ok(floatingWin.includes('safeExternalUrl'));
  assert.ok(floatingWin.includes('safeWatchUrl'));
  assert.ok(historyDock.includes('safeWatchUrl'));
  assert.ok(readability.includes('safeExternalUrl'));
});

test('121. H-02 redactSensitiveLogText, sanitizeLogArg & buildSafeAskSendTimeoutDiagnostic scrub secrets and DOM dumps + AUD-08 parity', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;

  const urlSecret = 'Request failed at wss://generativelanguage.googleapis.com/ws?key=AIzaSyDummySecretValue1234567890&foo=bar';
  const hRedacted = redactSensitiveLogText(urlSecret);
  const uRedacted = u.redactSensitiveLogText(urlSecret);
  assert.equal(hRedacted, uRedacted, 'AUD-08 parity for URL secret redaction');
  assert.equal(hRedacted.includes('AIzaSyDummySecretValue'), false);
  assert.ok(hRedacted.includes('?key=[REDACTED]'));

  const headerSecret = 'Authorization: Bearer AIzaSyAnotherFakeToken987654321 x-goog-api-key=secretToken123';
  const hHeader = redactSensitiveLogText(headerSecret);
  assert.equal(hHeader, u.redactSensitiveLogText(headerSecret));
  assert.equal(hHeader.includes('AIzaSyAnotherFakeToken'), false);
  assert.equal(hHeader.includes('secretToken123'), false);

  const sanitized = sanitizeLogArg({
    tried: 'chips',
    outerHTML: '<div>secret dom</div>',
    htmlSnippet: '<button>chat</button>',
    apiKey: 'AIzaSySecretKey99999999999999',
    nested: { url: 'https://example.com/a?token=abc123xyz&ok=1' }
  }) as any;
  assert.deepEqual(JSON.parse(JSON.stringify(u.sanitizeLogArg({
    tried: 'chips',
    outerHTML: '<div>secret dom</div>',
    htmlSnippet: '<button>chat</button>',
    apiKey: 'AIzaSySecretKey99999999999999',
    nested: { url: 'https://example.com/a?token=abc123xyz&ok=1' }
  }))), sanitized);
  assert.equal(sanitized.outerHTML, '[OMITTED_HTML]');
  assert.equal(sanitized.htmlSnippet, '[OMITTED_HTML]');
  assert.equal(sanitized.apiKey, '[REDACTED]');
  assert.equal(sanitized.nested.url, 'https://example.com/a?token=[REDACTED]&ok=1');

  const diag = buildSafeAskSendTimeoutDiagnostic({
    tried: 'submit',
    textareaChars: 42.9,
    sendDisabled: false,
    sendAriaDisabled: 'false',
    formFound: true
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildSafeAskSendTimeoutDiagnostic({
      tried: 'submit',
      textareaChars: 42.9,
      sendDisabled: false,
      sendAriaDisabled: 'false',
      formFound: true
    }))),
    diag
  );
  assert.equal(diag.domDumpSuppressed, true);
  assert.equal('htmlSnippet' in diag, false);
});

test('122. H-02 unbootstrapped userscript refuses window/query test hooks, defaults debug=false, and gates debugWarn cleanly', () => {
  const vmDefault = loadUserscriptVmHarness();
  assert.equal(vmDefault.u.CONFIG.debug, false, 'Production CONFIG.debug defaults to false');
  assert.equal(vmDefault.u.isDebugLoggingEnabled(), false, 'Debug logging disabled by default');

  // debugWarn suppressed when debug=false and emits redacted log when debug=true
  vmDefault.consoleWarns.length = 0;
  vmDefault.u.debugWarn('suppressed secret key=AIzaSySecret1234567890');
  assert.equal(vmDefault.consoleWarns.length, 0, 'debugWarn suppressed when debug=false');
  vmDefault.u.CONFIG.debug = true;
  vmDefault.u.debugWarn('allowed key=AIzaSySecret1234567890', { outerHTML: '<div>x</div>' });
  assert.equal(vmDefault.consoleWarns.length, 1);
  assert.equal(String(vmDefault.consoleWarns[0][0]).includes('AIzaSySecret'), false);
  assert.equal(vmDefault.consoleWarns[0][1]?.outerHTML, '[OMITTED_HTML]');
  vmDefault.u.CONFIG.debug = false;

  // Unbootstrapped VM load with attacker trying page globals + query param
  const vmAttacker = loadUserscriptVmHarness({
    authorizeTestHarness: false,
    locationHref: 'https://www.youtube.com/watch?v=testVid&yt_test=1&debug=true',
    windowOverrides: {
      __yt_summariser_test_bootstrap: { heartbeatMs: 100, debug: true },
      __yt_summariser_test_hook: true,
      __YTAIS_TEST_HARNESS_CAPABILITY__: { authorized: true, bootstrapConfig: { heartbeatMs: 100 } }
    }
  });
  assert.equal(vmAttacker.u, undefined, 'Page-poisoned capability/hooks never expose __yt_summariser_test');
  assert.equal('__yt_summariser_test_bootstrap' in vmAttacker.win, false, 'Untrusted __yt_summariser_test_bootstrap deleted');
  assert.equal('__yt_summariser_test_hook' in vmAttacker.win, false, 'Untrusted __yt_summariser_test_hook deleted');
});

test('123. H-02 source check verifies zero raw outerHTML timeout dumps and gated debugWarn coverage', () => {
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  assert.equal(/htmlSnippet\s*:.*outerHTML/.test(userscript), false, 'Ask timeout diagnostic no longer dumps outerHTML');
  assert.equal(userscript.includes('Details were written to the browser console.'), false, 'Error message no longer instructs end users to inspect browser console dumps');
  assert.ok(userscript.includes('hasGenuineHarnessBinding'), 'Test harness export uses lexical capability gate');
  assert.equal(/\bif\s*\(\s*CONFIG\.debug\s*\)\s*console\.warn/.test(userscript), false, 'All CONFIG.debug console.warn paths routed through debugWarn');
});

