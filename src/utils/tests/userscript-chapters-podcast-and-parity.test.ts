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
  MAX_FOLLOWUP_DRAFT_CHARS,
  resolveFollowUpModelBudgetTokens,
  estimateFollowUpPromptTokens,
  computeFollowUpUsageMetrics,
  findFollowUpThreadMatches,
  stepFollowUpMatchIndex,
  resolveFollowUpSearchSummary,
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


test('35. FEAT-04 parseVideoChaptersFromDescription & extractSummaryChapters extract sorted timestamps cleanly', () => {
  const desc = [
    'Lecture Notes:',
    '14:20 - Leader Election & Split Votes',
    '00:00 Course Intro',
    '31:10: Safety Proofs & Invariants',
    '1:02:15 Production Chaos'
  ].join('\n');
  const chaps = parseVideoChaptersFromDescription(desc, 4000);
  assert.equal(chaps.length, 4);
  assert.equal(chaps[0].tsStr, '[00:00]');
  assert.equal(chaps[0].endSec, 860);
  assert.equal(chaps[1].title, 'Leader Election & Split Votes');
  assert.equal(chaps[3].startSec, 3735);
  assert.equal(chaps[3].endSec, 4000);

  const fromSummary = extractSummaryChapters(
    '## TL;DR\nSummary.\n### [00:00] Intro\nA\n### [14:20] Raft\nB\n### [31:10] Proofs\nC',
    [],
    3500
  );
  assert.equal(fromSummary.length, 3);
  assert.equal(fromSummary[1].tsStr, '[14:20]');
});

test('36. FEAT-04 buildLongVideoTranscriptChunks skips chunking <=45m and partitions >45m by chapter or 20m fallback', () => {
  const shortTx = '[00:00] Start\n[15:00] Middle\n[30:00] End';
  const shortPlan = buildLongVideoTranscriptChunks(shortTx, { totalDurationSec: 1850 });
  assert.equal(shortPlan.isLongVideoChunked, false);
  assert.equal(shortPlan.chunks.length, 1);

  const longTx = '[00:00] Intro\n[14:20] Election\n[31:10] Safety\n[48:05] ReadIndex\n[56:00] Wrap up';
  const chapters = parseVideoChaptersFromDescription('00:00 Intro\n14:20 Election\n31:10 Safety\n48:05 ReadIndex', 3500);
  const chapterPlan = buildLongVideoTranscriptChunks(longTx, { chapters, totalDurationSec: 3500 });
  assert.equal(chapterPlan.isLongVideoChunked, true);
  assert.equal(chapterPlan.chunks.length, 4);
  assert.ok(chapterPlan.chunks[2].text.includes('[31:10] Safety'));

  const windowFallbackPlan = buildLongVideoTranscriptChunks(longTx, { totalDurationSec: 3500 });
  assert.equal(windowFallbackPlan.isLongVideoChunked, true);
  assert.ok(windowFallbackPlan.chunks.length >= 2);
});

test('37. FEAT-06 formatSummaryExportMarkdown creates self-contained Obsidian bundle with frontmatter, math, deep links, Q&A and ratings', () => {
  const md = formatSummaryExportMarkdown({
    videoId: 'OBS_TEST_01',
    videoTitle: 'Raft Consensus Proof',
    channel: 'Systems Engineering Lab',
    duration: '58:30',
    mode: 'summary',
    processingMode: 'deep',
    persona: 'technical',
    model: 'gemini-3.8-flash',
    text: '## TL;DR\nRack burns at $100^\\circ\\text{C}$ [14:20]. Node cost $0.30/kg.',
    chapters: [
      { index: 0, title: 'Intro', startSec: 0, endSec: 860, tsStr: '[00:00]' },
      { index: 1, title: 'Leader Election', startSec: 860, endSec: 3510, tsStr: '[14:20]' }
    ],
    factCheck: 'Verified against Ongaro thesis [14:20].',
    citations: [{ uri: 'https://raft.github.io', title: 'Raft Paper' }],
    followUpQuestions: [
      {
        question: 'Draw state diagram?',
        answer: 'See state flow [48:05].',
        model: 'gemma-4-31b-it',
        imageUri: 'data:image/svg+xml;charset=utf-8,mock',
        sources: [{ uri: 'https://example.org/raft', title: 'Raft Ref' }]
      }
    ],
    ratings: {
      main: { videoId: 'OBS_TEST_01', targetType: 'summary', targetId: 'main', rating: 'up', updatedAt: 1700000000000, note: 'Strong invariant walkthrough' },
      followUps: {
        turn_0: { videoId: 'OBS_TEST_01', targetType: 'followup', targetId: 'turn_0', rating: 'down', updatedAt: 1700000001000, note: 'Add split-vote timeout bound' }
      }
    },
    exportedAt: '2026-11-17T12:00:00.000Z'
  });

  assert.ok(md.startsWith('---\n'), 'Starts with YAML frontmatter');
  assert.ok(md.includes('persona: "technical"'), 'Frontmatter records persona');
  assert.ok(md.includes('  - youtube-summary'), 'Frontmatter records Obsidian tags');
  assert.ok(md.includes('## Chapters'), 'Includes ## Chapters index');
  assert.ok(md.includes('[14:20](https://www.youtube.com/watch?v=OBS_TEST_01&t=860s)'), 'Links timestamps deeply to YouTube seconds');
  assert.ok(md.includes('100°C') && md.includes('$0.30/kg'), 'Formats LaTeX math to Unicode while preserving currency');
  assert.ok(md.includes('## Fact-Check & Verification'), 'Includes fact-check section');
  assert.ok(md.includes('## Follow-Up Q&A') && md.includes('![Generated Diagram]'), 'Includes follow-up Q&A and diagrams');
  assert.ok(md.includes('## Quality Ratings & Notes') && md.includes('Strong invariant walkthrough') && md.includes('Add split-vote timeout bound'), 'Preserves ratings & notes');
});

test('38. Backup CLI --diff and --restore --file verify snapshots and block path traversal', () => {
  const scriptPath = path.resolve(process.cwd(), 'scripts/sandbox-backup.mjs');
  const tmpBackupRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-backup-cli-ci-'));

  try {
    fs.copyFileSync(path.resolve(process.cwd(), 'package.json'), path.join(tmpBackupRepo, 'package.json'));
    fs.writeFileSync(path.join(tmpBackupRepo, 'README.md'), '# Isolated Backup Fixture\nversion=2.12.0\n', 'utf8');
    fs.mkdirSync(path.join(tmpBackupRepo, 'sandbox-storage', 'memory'), { recursive: true });
    fs.copyFileSync(
      path.resolve(process.cwd(), 'sandbox-storage', 'memory', 'workflow-policy.json'),
      path.join(tmpBackupRepo, 'sandbox-storage', 'memory', 'workflow-policy.json')
    );

    // 1. Backup creation inside isolated fixture (independent of workspace latest.json)
    const createRaw = execFileSync(
      'node',
      [scriptPath, '--stage=stage-5-offline-export-bundle', '--label=ci-fixture'],
      { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' }
    );
    const created = JSON.parse(createRaw);
    assert.ok(created.id.startsWith('snap-'), 'Backup creation produces snapshot ID');
    assert.equal(created.verified, true, 'Created backup archive verifies entry count');
    assert.ok(/^[0-9a-f]{64}$/.test(created.archiveSha256), 'Backup produces SHA-256 digest');

    // 2. SHA-256 verification
    const verifyRaw = execFileSync('node', [scriptPath, '--verify', 'latest'], {
      cwd: tmpBackupRepo,
      encoding: 'utf8',
      stdio: 'pipe'
    });
    const verifyJson = JSON.parse(verifyRaw);
    assert.equal(verifyJson.verified, true);
    assert.equal(verifyJson.archiveSha256, created.archiveSha256);

    // 3. Snapshot-to-workspace diff (clean, then modified)
    const diffCleanRaw = execFileSync('node', [scriptPath, '--diff', 'latest'], {
      cwd: tmpBackupRepo,
      encoding: 'utf8',
      stdio: 'pipe'
    });
    const diffCleanJson = JSON.parse(diffCleanRaw);
    assert.equal(diffCleanJson.mode, 'snapshot-to-workspace');
    assert.equal(diffCleanJson.baseSnapshot, created.id);
    assert.ok(typeof diffCleanJson.summary?.unchanged === 'number' && diffCleanJson.totalCompared > 0);
    assert.equal(diffCleanJson.summary.modified, 0);

    fs.writeFileSync(path.join(tmpBackupRepo, 'README.md'), '# Modified Fixture\nchanged=true\n', 'utf8');
    const diffDirtyJson = JSON.parse(
      execFileSync('node', [scriptPath, '--diff', 'latest'], { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' })
    );
    assert.equal(diffDirtyJson.summary.modified, 1);

    // 4. Selective dry-run restoration
    const dryRestoreRaw = execFileSync(
      'node',
      [scriptPath, '--restore', 'latest', '--file=package.json', '--dry-run'],
      { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' }
    );
    const dryRestoreJson = JSON.parse(dryRestoreRaw);
    assert.equal(dryRestoreJson.dryRun, true);
    assert.equal(dryRestoreJson.selectiveRestore, true);
    assert.equal(dryRestoreJson.file, 'package.json');

    // 5. Path traversal rejection
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--restore', 'latest', '--file=../../etc/passwd', '--dry-run'], {
          cwd: tmpBackupRepo,
          stdio: 'pipe'
        }),
      /Path traversal segment rejected|Command failed/,
      'Rejects parent directory traversal in --file'
    );

    // 6. Missing archive handling (metadata present, .tar.gz absent — CI checkout layout)
    const absArchive = path.join(tmpBackupRepo, created.archivePath);
    fs.unlinkSync(absArchive);
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--diff', 'latest'], {
          cwd: tmpBackupRepo,
          encoding: 'utf8',
          stdio: 'pipe'
        }),
      /Archive missing/,
      'Missing referenced archive fails cleanly with explicit error'
    );

    // 7. Corrupted archive rejection
    fs.writeFileSync(absArchive, 'corrupted-not-a-valid-gzip-tar-archive', 'utf8');
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--verify', 'latest'], {
          cwd: tmpBackupRepo,
          encoding: 'utf8',
          stdio: 'pipe'
        }),
      /Checksum mismatch/,
      'Corrupted archive fails SHA-256 verification'
    );
  } finally {
    fs.rmSync(tmpBackupRepo, { recursive: true, force: true });
  }
});

test('39. Media silencer blocks background watch autoplay & viewport resize/adaptive TTS parity holds', async () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');

  assert.ok(source.includes('allowIframeFallback: false'), 'Feed card alt-title generation disables hidden /watch iframe fallback');
  assert.ok(source.includes('if (!this.windowBox || !this.isOpen) return;'), 'Viewport resize handler guards on active this.windowBox and this.isOpen');
  assert.ok(source.includes('if (stopSilencer)'), 'runYouTubeAsk & Route B clean up media silencer intervals');

  const compactFlags = getAdaptiveWindowFlags(420, 620);
  const mediumFlags = getAdaptiveWindowFlags(640, 620);
  const wideFlags = getAdaptiveWindowFlags(900, 620);
  assert.equal(compactFlags.compactTtsBar, true);
  assert.equal(mediumFlags.compactTtsBar, true);
  assert.equal(wideFlags.compactTtsBar, false);

  // Exercise silenceWatchDocumentMedia in isolated VM against mock <video autoplay> and #movie_player
  let playProtoCalled = false;
  let pausedCalled = false;
  let playerMuted = false;
  let playerPaused = false;
  const attachedEvents: string[] = [];

  const mockVideo: any = {
    tagName: 'VIDEO',
    autoplay: true,
    defaultMuted: false,
    muted: false,
    volume: 0.9,
    paused: false,
    removeAttributeCalled: false,
    removeAttribute(name: string) {
      if (name === 'autoplay') this.removeAttributeCalled = true;
    },
    pause() {
      this.paused = true;
      pausedCalled = true;
    }
  };
  const mockPlayer = {
    mute() { playerMuted = true; },
    pauseVideo() { playerPaused = true; }
  };

  function FakeMediaElement() {}
  FakeMediaElement.prototype.play = function () {
    playProtoCalled = true;
    return Promise.resolve();
  };

  const listeners = new Map<string, Array<(ev: any) => void>>();
  const mockIframeWin: any = {
    HTMLMediaElement: FakeMediaElement
  };
  const mockIframeDoc: any = {
    addEventListener(evt: string, fn: (ev: any) => void) {
      attachedEvents.push(evt);
      const arr = listeners.get(evt) || [];
      arr.push(fn);
      listeners.set(evt, arr);
    },
    querySelectorAll: (sel: string) => (sel === 'video, audio' ? [mockVideo] : []),
    getElementById: (id: string) => (id === 'movie_player' ? mockPlayer : null),
    querySelector: () => null
  };

  const makeMockEl = (tag: string): any => {
    const attrs: Record<string, string> = {};
    const children: any[] = [];
    const el: any = {
      tagName: String(tag || 'div').toUpperCase(),
      style: {},
      dataset: {},
      className: '',
      textContent: '',
      children,
      childNodes: children,
      isConnected: true,
      classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); },
      getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
      hasAttribute: (k: string) => k in attrs,
      removeAttribute: (k: string) => { delete attrs[k]; },
      appendChild: (c: any) => { children.push(c); return c; },
      insertBefore: (c: any) => { children.unshift(c); return c; },
      remove: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      attachShadow: () => {
        const sr = makeMockEl('shadow-root');
        el.shadowRoot = sr;
        return sr;
      }
    };
    return el;
  };
  const mockDocument: any = {
    readyState: 'complete',
    documentElement: makeMockEl('html'),
    head: makeMockEl('head'),
    body: makeMockEl('body'),
    createElement: (tag: string) => makeMockEl(tag),
    createElementNS: (_ns: string, tag: string) => makeMockEl(tag),
    createTextNode: (txt: string) => ({ nodeType: 3, textContent: String(txt || '') }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const mockWindow: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm', clipboard: { writeText: async () => {} } },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: mockDocument
  };
  mockWindow.window = mockWindow;
  const ctx: Record<string, any> = {
    window: mockWindow,
    self: mockWindow,
    globalThis: mockWindow,
    document: mockDocument,
    navigator: mockWindow.navigator,
    location: mockWindow.location,
    localStorage: mockWindow.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setTimeout(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setInterval(fn, ms, ...rest);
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
    CSS: { escape: (s: string) => String(s) },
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
  const u = mockWindow.__yt_summariser_test;

  u.silenceWatchDocumentMedia(mockIframeWin, mockIframeDoc);

  assert.equal(mockVideo.autoplay, false);
  assert.equal(mockVideo.defaultMuted, true);
  assert.equal(mockVideo.muted, true);
  assert.equal(mockVideo.volume, 0);
  assert.equal(mockVideo.removeAttributeCalled, true);
  assert.equal(pausedCalled, true);
  assert.equal(playerMuted, true);
  assert.equal(playerPaused, true);
  assert.ok(attachedEvents.includes('play') && attachedEvents.includes('volumechange'));

  // Subsequent play() attempt on overridden prototype must not run original play and must re-mute/pause
  mockVideo.paused = false;
  mockVideo.muted = false;
  mockVideo.volume = 0.8;
  await FakeMediaElement.prototype.play.call(mockVideo);
  assert.equal(playProtoCalled, false, 'Original HTMLMediaElement.prototype.play is blocked inside hidden watch frame');
  assert.equal(mockVideo.muted, true);
  assert.equal(mockVideo.volume, 0);
  assert.equal(mockVideo.paused, true);
});

test('40. FEAT-07 Podcast host configuration clamps 2..6 hosts and builds distinct multi-host rosters', () => {
  assert.equal(normalizePodcastHostCount(0), 2);
  assert.equal(normalizePodcastHostCount(1), 2);
  assert.equal(normalizePodcastHostCount(2), 2);
  assert.equal(normalizePodcastHostCount(4), 4);
  assert.equal(normalizePodcastHostCount(9), 6);
  assert.equal(normalizePodcastHostCount('abc'), 2);

  const fourHosts = buildDefaultPodcastHosts(4, [
    { name: 'Elena', voiceName: 'Zephyr' },
    { name: 'Marcus', voiceName: 'Fenrir' }
  ]);
  assert.equal(fourHosts.length, 4);
  assert.equal(fourHosts[0].name, 'Elena');
  assert.equal(fourHosts[0].voiceName, 'Zephyr');
  assert.equal(fourHosts[1].name, 'Marcus');
  assert.equal(fourHosts[1].voiceName, 'Fenrir');
  assert.equal(fourHosts[2].name, 'Maya');
  assert.equal(fourHosts[3].name, 'Jordan');
});

test('41. FEAT-07 Podcast episode generation, script parsing & mid-episode Q&A splicing work across 2-5 hosts', () => {
  const hosts5 = buildDefaultPodcastHosts(5);
  const summaryText = [
    '## TL;DR',
    'Custom 128-core RISC-V server silicon doubles performance per watt [02:15].',
    '## Key takeaways',
    '- Out-of-order vector pipelines execute native FP8 matrix ops [08:45].',
    '- Open ISA avoids proprietary licensing fees and deployment lock-in.'
  ].join('\n');

  const ep = buildDeterministicPodcastEpisode({
    videoTitle: '128-Core RISC-V Deep Dive',
    summaryText,
    hosts: hosts5
  });
  assert.equal(ep.hostCount, 5);
  assert.equal(ep.hosts.length, 5);
  assert.ok(ep.turns.length >= 6);
  const participatingSpeakers = new Set(ep.turns.map((t) => t.speaker));
  for (const h of hosts5) {
    assert.ok(participatingSpeakers.has(h.name), `Expected all 5 hosts including ${h.name} to speak`);
  }

  const prompt = buildPodcastScriptPrompt({ videoTitle: 'RISC-V', summaryText, hosts: hosts5 });
  assert.ok(prompt.includes('ALL 5 hosts'));
  assert.ok(prompt.includes(hosts5[4].name));

  // Script parser handles both fenced JSON and markdown Speaker: dialogue fallback
  const colonScript = '**Alex**: Welcome listeners [00:05]!\nMaya: Notice the FP8 vector speedup [08:45].';
  const parsedColon = parsePodcastScriptResponse(colonScript, hosts5, { episodeTitle: 'Custom Pod' });
  assert.equal(parsedColon.title, 'Custom Pod');
  assert.equal(parsedColon.turns.length, 2);
  assert.equal(parsedColon.turns[0].speaker, 'Alex');
  assert.equal(parsedColon.turns[1].speaker, 'Maya');
  assert.equal(parsedColon.turns[1].timestampSec, 525);

  // Interactive voice/text listener interruption splices after paused turn index
  const qaPrompt = buildPodcastInteractionPrompt({
    videoTitle: 'RISC-V',
    summaryText,
    hosts: hosts5,
    recentTurns: ep.turns.slice(0, 2),
    listenerQuery: 'Does FP8 vector support work well?',
    isVoice: true
  });
  assert.ok(qaPrompt.includes('VOICE'));

  const qa = buildDeterministicPodcastInteractionResponse({
    videoTitle: '128-Core RISC-V Deep Dive',
    summaryText,
    hosts: hosts5,
    listenerQuery: 'How do the vector pipelines help FP8?',
    isVoice: true
  });
  assert.equal(qa.userTurn.isUser, true);
  assert.equal(qa.userTurn.isVoiceInput, true);
  assert.ok(qa.responseTurns.length >= 2);
  assert.ok(qa.responseTurns[0].text.toLowerCase().includes('fp8') || qa.responseTurns[0].text.toLowerCase().includes('vector'));

  const spliced = splicePodcastInteractionTurns(ep.turns, 1, qa.userTurn, qa.responseTurns);
  assert.equal(spliced.firstResponseIndex, 3);
  assert.equal(spliced.nextTurns[2].isUser, true);
  assert.equal(spliced.nextTurns[3].isResponse, true);
  assert.equal(spliced.nextTurns.length, ep.turns.length + 1 + qa.responseTurns.length);

  // Multi-speaker TTS body builds valid 2-speaker speechConfig for Gemini Audio
  const ttsBody: any = buildGeminiMultiSpeakerTtsBody(ep.turns.slice(0, 3), hosts5);
  assert.deepEqual(ttsBody.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(ttsBody.generationConfig.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs.length, 2);
});

test('42. Page-load performance helpers count unique cached videos fast & defer offscreen background fetches', () => {
  assert.equal(extractVideoIdFromCacheKey('sum:dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoIdFromCacheKey('sut:technical:dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoIdFromCacheKey('trn:chronological:abc_123'), 'abc_123');
  assert.equal(extractVideoIdFromCacheKey('trt:quiz:xyz999'), 'xyz999');
  assert.equal(extractVideoIdFromCacheKey('win:dQw4w9WgXcQ'), '');
  assert.equal(extractVideoIdFromCacheKey('pod:dQw4w9WgXcQ'), '');

  const count = countUniqueCachedVideoIds(
    ['sum:vid1', 'trn:vid1', 'sut:technical:vid1', 'sum:quiz:vid2', 'win:vid99', 'keys', 'pod:vid88'],
    ['trt:vid3', 'sum:vid2']
  );
  assert.equal(count, 3);

  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, isIntersectingViewport: true }).action,
    'defer_until_load'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: true, isIntersectingViewport: false }).action,
    'observe_visibility'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: true, isIntersectingViewport: true }).action,
    'fetch_now'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, hasCachedAltTitle: true, isIntersectingViewport: false }).action,
    'fetch_now'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, hasTranscriptInMemoryOrMock: true, isIntersectingViewport: false }).action,
    'fetch_now'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, isExplicitCall: true, isIntersectingViewport: false }).action,
    'fetch_now'
  );
});

test('43. Caption track fallback parsers, duplicate title collapse & menu poll guard behave accurately', () => {
  const html = `
    <html><script>
      var ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[
        {"baseUrl":"https://www.youtube.com/api/timedtext?v=VID1\\u0026lang=fr","languageCode":"fr","kind":"asr"},
        {"baseUrl":"https://www.youtube.com/api/timedtext?v=VID1\\u0026lang=en\\u0026kind=asr","languageCode":"en","kind":"asr"},
        {"baseUrl":"https://www.youtube.com/api/timedtext?v=VID1\\u0026lang=en","languageCode":"en"}
      ]}}};
    </script></html>`;
  const tracks = extractCaptionTracksFromHtml(html);
  assert.equal(tracks.length, 3);
  assert.equal(tracks[0].languageCode, 'en');
  assert.equal(tracks[0].kind, '');
  assert.ok(tracks[0].baseUrl.includes('&lang=en'), 'Unescapes \\u0026 in timedtext baseUrl');
  assert.equal(tracks[1].kind, 'asr');

  const jsonSegs = parseJson3TranscriptEvents({
    events: [
      { tStartMs: 0, segs: [{ utf8: '   ' }] },
      { tStartMs: 4200, segs: [{ utf8: 'How lithium ' }, { utf8: 'dendrites form.' }] }
    ]
  });
  assert.deepEqual(jsonSegs, [{ startMs: 4200, text: 'How lithium dendrites form.' }]);

  const xmlSegs = parseXmlTranscriptEvents(
    '<transcript><text start="1.25" dur="2.0">Battery &amp; thermal runaway&#39;s root cause.</text><text start="5.0" dur="1.0">   </text></transcript>'
  );
  assert.deepEqual(xmlSegs, [{ startMs: 1250, text: "Battery & thermal runaway's root cause." }]);

  // Duplicate contiguous title collapsing preserves genuine short titles while fixing doubled titles
  assert.equal(
    dedupeAdjacentTitleDuplicate('Building a Custom CPU From Scratch Building a Custom CPU From Scratch'),
    'Building a Custom CPU From Scratch'
  );
  assert.equal(
    dedupeAdjacentTitleDuplicate('Building a Custom CPU From ScratchBuilding a Custom CPU From Scratch'),
    'Building a Custom CPU From Scratch'
  );
  assert.equal(dedupeAdjacentTitleDuplicate('Ha Ha'), 'Ha Ha');
  assert.equal(dedupeAdjacentTitleDuplicate('Short Distinct Title'), 'Short Distinct Title');

  // Menu poll guard blocks own controls and sidebar navigation
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: true, inGuideSidebar: false, isMenuButton: true, hasVideoId: true }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: true, isMenuButton: true, hasVideoId: true }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: false, isMenuButton: false, hasVideoId: true }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: false, isMenuButton: true, hasVideoId: false }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: false, isMenuButton: true, hasVideoId: true }), true);
  assert.equal(dedupeAdjacentTitleDuplicate('Test Clip Demo Test Clip Demo'), 'Test Clip Demo');
});

test('44. buildAltTitleModelCandidates filters unavailable models, walks fallbackLadder down, and discovers live Free Flash/Text models', () => {
  const factPreferred = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
  const fallbackLadder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemma-4-31b-it'
  ];
  const textModels = ['gemini-3.8-flash', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it'];

  // 1. Offline / unknown availableModels -> full ordered ladder
  const fullOrder = buildAltTitleModelCandidates({
    factPreferred,
    fallbackLadder,
    textModels,
    availableModels: null
  });
  assert.deepEqual(fullOrder.slice(0, 6), [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest'
  ]);
  assert.ok(fullOrder.includes('gemma-4-31b-it'));

  // 2. Key lacks 3.8/3.5-flash-lite -> steps down to 3.1-flash-lite while excluding tts/image/transcribe
  const steppedDown = buildAltTitleModelCandidates({
    factPreferred,
    fallbackLadder,
    textModels,
    availableModels: [
      'gemini-3.1-flash-lite',
      'gemini-3-flash-preview',
      'gemini-3.5-transcribe',
      'gemini-3.8-flash-tts',
      'gemini-3.1-flash-lite-image'
    ]
  });
  assert.deepEqual(steppedDown, ['gemini-3.1-flash-lite', 'gemini-3-flash-preview']);

  // 3. Key returning live free aliases when newer flash-lite is absent
  const realKeyModels = buildAltTitleModelCandidates({
    factPreferred,
    fallbackLadder,
    textModels,
    availableModels: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3-flash-preview', 'gemini-embedding-001']
  });
  assert.deepEqual(realKeyModels, ['gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-flash-lite-latest']);
});

test('45. Watch metadata extractors, meaningful description filter, and Gemini non-thought extractor behave safely', () => {
  // Stub / empty HTML (like NO_CAP_02) yields empty metadata
  const stubMeta = extractWatchMetadataFromHtml('<html><body>No captions</body></html>');
  assert.equal(stubMeta.title, '');
  assert.equal(stubMeta.shortDescription, '');
  assert.equal(stubMeta.author, '');
  assert.equal(isMeaningfulDescriptionForTitle(stubMeta.shortDescription), false);

  // Full watch HTML extracts videoDetails + InnerTube config cleanly even with nested JSON braces
  const richHtml = `
    <html>
      <script>
        ytcfg.set({"VISITOR_DATA":"CgtVisitor99","INNERTUBE_API_KEY":"AIzaInnertube","INNERTUBE_CONTEXT_CLIENT_VERSION":"2.20260501.00.00"});
        var ytInitialPlayerResponse = {
          "videoDetails": {
            "videoId": "VID_META_01",
            "title": "Benchmarks: Rust &amp; Zig Async Runtimes",
            "author": "Systems Deep Dive",
            "keywords": ["rust", "zig", "async"],
            "shortDescription": "Measuring epoll vs io_uring tail latency across 64-core EPYC servers.\\nhttps://example.com/repo #rust #systems",
            "thumbnail": { "thumbnails": [{ "url": "https://i.ytimg.com/vi/a/default.jpg" }] }
          }
        };
      </script>
    </html>
  `;
  const parsedRich = extractWatchMetadataFromHtml(richHtml);
  assert.equal(parsedRich.visitorData, 'CgtVisitor99');
  assert.equal(parsedRich.innertubeApiKey, 'AIzaInnertube');
  assert.equal(parsedRich.clientVersion, '2.20260501.00.00');
  assert.equal(parsedRich.title, 'Benchmarks: Rust & Zig Async Runtimes');
  assert.equal(parsedRich.author, 'Systems Deep Dive');
  assert.deepEqual(parsedRich.keywords, ['rust', 'zig', 'async']);
  assert.ok(parsedRich.shortDescription.includes('Measuring epoll vs io_uring tail latency'));
  assert.equal(isMeaningfulDescriptionForTitle(parsedRich.shortDescription), true);

  // Link-only spam description is rejected as non-meaningful
  assert.equal(isMeaningfulDescriptionForTitle('https://patreon.com/foo #shorts #viral Follow me!'), false);

  // InnerTube player JSON extractor handles both videoDetails and microformat fallback
  const playerMeta = extractWatchMetadataFromPlayerData({
    microformat: {
      playerMicroformatRenderer: {
        title: { simpleText: 'Solar Microinverter Teardown' },
        description: { simpleText: 'Examining GaN FET efficiency and thermal dissipation inside grid-tied microinverters.' },
        ownerChannelName: 'Power Electronics Lab'
      }
    }
  });
  assert.equal(playerMeta.title, 'Solar Microinverter Teardown');
  assert.equal(playerMeta.author, 'Power Electronics Lab');
  assert.ok(playerMeta.shortDescription.includes('GaN FET efficiency'));

  // Non-thought Gemini part extractor NEVER leaks thought: true text when final output is missing
  assert.equal(
    extractGeminiNonThoughtText([
      { thought: true, text: 'Let me think step by step about the video transcript...' }
    ]),
    ''
  );
  assert.equal(
    extractGeminiNonThoughtText([
      { thought: true, text: 'Internal reasoning' },
      { text: 'GaN FET Grid-Tied Microinverter Efficiency Teardown' }
    ]),
    'GaN FET Grid-Tied Microinverter Efficiency Teardown'
  );
});

test('46. Material You AppThemeMode normalization and effective light/dark resolution', () => {
  assert.equal(normalizeAppThemeMode('system'), 'system');
  assert.equal(normalizeAppThemeMode('LIGHT'), 'light');
  assert.equal(normalizeAppThemeMode(' dark '), 'dark');
  assert.equal(normalizeAppThemeMode('sepia'), 'system');
  assert.equal(normalizeAppThemeMode(null), 'system');

  assert.equal(resolveEffectiveAppTheme('light', true), 'light');
  assert.equal(resolveEffectiveAppTheme('light', false), 'light');
  assert.equal(resolveEffectiveAppTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveAppTheme('dark', true), 'dark');
  assert.equal(resolveEffectiveAppTheme('system', true), 'dark');
  assert.equal(resolveEffectiveAppTheme('system', false), 'light');
  assert.equal(resolveEffectiveAppTheme('unknown', true), 'dark');
  assert.equal(resolveEffectiveAppTheme('unknown', false), 'light');
});

test('47. Sponsor and self-promotion filter excludes sponsored reads, merch plugs, and Patreon copy from alt-title extraction', () => {
  assert.equal(isSponsorOrPromoLine('This video is sponsored by NordVPN — use code TECH20 for 20% off.'), true);
  assert.equal(isSponsorOrPromoLine('Check out my merch store and support us on Patreon!'), true);
  assert.equal(isSponsorOrPromoLine('Paid collaboration with Squarespace included below.'), true);
  assert.equal(isSponsorOrPromoLine('[02:15] Benchmarking 128-core RISC-V memory bandwidth under FP8 loads.'), false);

  const rawTranscript = [
    '[00:00] This video is brought to you by Surfshark — use promo code SAVE for 80% off.',
    '[00:45] Support us on Patreon and check out our new merch drop.',
    '[01:10] Today we measure 3nm RISC-V vector extensions versus x86 servers.',
    '[02:30] Sparse neural inference shows 2.1x lower watts per token.'
  ].join('\n');
  const extracted = extractDescriptiveTitleFromTranscript(rawTranscript);
  assert.ok(!/Surfshark|Patreon|merch|promo/i.test(extracted), 'Excluded sponsor/merch sentences from transcript title extraction');
  assert.ok(extracted.includes('RISC-V vector extensions'), 'Retained factual technical topic for alt title');

  const sponsorOnlyDesc = 'This video is sponsored by Brilliant.org.\nUse code SCI30 for 30% off.\nCheck out my merch at teespring.com/foo\nhttps://patreon.com/creator';
  assert.equal(isMeaningfulDescriptionForTitle(sponsorOnlyDesc), false, 'Rejects description containing only sponsor/merch/Patreon copy');

  const mixedDesc = 'Sponsored by Skillshare — click the link in description.\nFull teardown of solid-state sodium electrolyte cells and dendrite resistance at 4C.';
  assert.equal(isMeaningfulDescriptionForTitle(mixedDesc), true, 'Accepts description with substantive technical topic after sponsor removal');
  const cleanedDesc = stripSponsorAndPromoFromText(mixedDesc);
  assert.ok(!/Skillshare/i.test(cleanedDesc) && cleanedDesc.includes('sodium electrolyte'));
});

test('48. UI and Generated Text formatting normalizers clamp ranges and generate live CSS variables', () => {
  const uiDefault = normalizeUiFormattingPrefs(null);
  assert.deepEqual(uiDefault, { fontFamily: 'system', fontSizePx: 14, density: 'comfortable' });

  const uiCustom = normalizeUiFormattingPrefs({ fontFamily: 'serif', fontSizePx: 99, density: 'relaxed' });
  assert.equal(uiCustom.fontFamily, 'serif');
  assert.equal(uiCustom.fontSizePx, 18);
  assert.equal(uiCustom.density, 'relaxed');

  const genCustom = normalizeGeneratedTextPrefs({
    fontFamily: 'mono',
    fontSizePx: 4,
    lineHeight: 1.85,
    paragraphSpacing: 'compact',
    richFormatting: false
  });
  assert.equal(genCustom.fontFamily, 'mono');
  assert.equal(genCustom.fontSizePx, 12);
  assert.equal(genCustom.lineHeight, 1.85);
  assert.equal(genCustom.paragraphSpacing, 'compact');
  assert.equal(genCustom.richFormatting, false);

  const resolved = resolveFormattingCssVars(uiCustom, genCustom);
  assert.ok(resolved.vars['--yt-ui-font'].includes('Georgia'));
  assert.equal(resolved.vars['--yt-ui-font-size'], '18px');
  assert.equal(resolved.vars['--yt-ui-density-pad'], '16px');
  assert.ok(resolved.vars['--yt-gen-font'].includes('JetBrains Mono'));
  assert.equal(resolved.vars['--yt-gen-font-size'], '12px');
  assert.equal(resolved.vars['--yt-gen-line-height'], '1.85');
  assert.equal(resolved.vars['--yt-gen-para-gap'], '6px');
});

test('49. buildFollowUpModelCandidates walks down free fallback ladder from selected follow-up model', () => {
  const ladder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemma-4-31b-it'
  ];

  // Selecting mid-ladder model includes it first then walks down lower rungs only
  const from35Lite = buildFollowUpModelCandidates({
    selectedModel: 'gemini-3.5-flash-lite',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']
  });
  assert.deepEqual(from35Lite, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']);

  // Selecting custom/off-ladder model tries it first then falls down full available ladder
  const fromGemma = buildFollowUpModelCandidates({
    selectedModel: 'gemma-4-26b-a4b-it',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromGemma, ['gemma-4-26b-a4b-it', 'gemini-3.8-flash', 'gemini-3-flash-preview']);

  // Selecting Ask falls down full available ladder if Ask fails
  const fromAsk = buildFollowUpModelCandidates({
    selectedModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromAsk, ['YouTube Ask (Gemini in the page)', 'gemini-3.8-flash', 'gemini-3-flash-preview']);

  // Selecting bottom rung wraps around to available earlier rungs so users never dead-end
  const fromBottom = buildFollowUpModelCandidates({
    selectedModel: 'gemma-4-31b-it',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromBottom, ['gemma-4-31b-it', 'gemini-3.8-flash', 'gemini-3-flash-preview']);
});

test('50. AUD-08 VM Parity: sponsor/promo stripping, UI/generated formatting CSS vars, and follow-up model ladder match userscript', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');

  const makeMockEl = (tag: string): any => {
    const attrs: Record<string, string> = {};
    const children: any[] = [];
    const el: any = {
      tagName: String(tag || 'div').toUpperCase(),
      style: {},
      dataset: {},
      className: '',
      textContent: '',
      children,
      childNodes: children,
      isConnected: true,
      classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); },
      getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
      hasAttribute: (k: string) => k in attrs,
      removeAttribute: (k: string) => { delete attrs[k]; },
      appendChild: (c: any) => { children.push(c); return c; },
      insertBefore: (c: any) => { children.unshift(c); return c; },
      remove: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      attachShadow: () => {
        const sr = makeMockEl('shadow-root');
        el.shadowRoot = sr;
        return sr;
      }
    };
    return el;
  };
  const mockDocument: any = {
    readyState: 'complete',
    documentElement: makeMockEl('html'),
    head: makeMockEl('head'),
    body: makeMockEl('body'),
    createElement: (tag: string) => makeMockEl(tag),
    createElementNS: (_ns: string, tag: string) => makeMockEl(tag),
    createTextNode: (txt: string) => ({ nodeType: 3, textContent: String(txt || '') }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const gmStore = new Map<string, any>();
  const mockWindow: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm', clipboard: { writeText: async () => {} } },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: mockDocument
  };
  mockWindow.window = mockWindow;
  const context: Record<string, any> = {
    window: mockWindow,
    self: mockWindow,
    globalThis: mockWindow,
    document: mockDocument,
    navigator: mockWindow.navigator,
    location: mockWindow.location,
    localStorage: mockWindow.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setTimeout(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setInterval(fn, ms, ...rest);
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
    CSS: { escape: (s: string) => String(s) },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (k: string, d: any) => (gmStore.has(k) ? gmStore.get(k) : d),
    GM_setValue: (k: string, v: any) => { gmStore.set(k, v); },
    GM_deleteValue: (k: string) => { gmStore.delete(k); },
    GM_listValues: () => Array.from(gmStore.keys()),
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(context);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), context, { filename: 'youtube-feed-summariser.user.js' });
  const u = mockWindow.__yt_summariser_test;

  const promoSample = 'This video is sponsored by NordVPN — use code SAVE20!\nSolid-state sodium battery separator cuts dendrite shorting.';
  assert.equal(u.isSponsorOrPromoLine('Check out my merch store and Patreon!'), isSponsorOrPromoLine('Check out my merch store and Patreon!'));
  assert.equal(u.stripSponsorAndPromoFromText(promoSample), stripSponsorAndPromoFromText(promoSample));
  assert.equal(
    u.extractDescriptiveTitleFromTranscript('[00:05] Sponsored by Brilliant.\n[00:45] Solid-state sodium battery separator cuts dendrite shorting.'),
    extractDescriptiveTitleFromTranscript('[00:05] Sponsored by Brilliant.\n[00:45] Solid-state sodium battery separator cuts dendrite shorting.')
  );
  assert.equal(
    u.isMeaningfulDescriptionForTitle('Support us on Patreon & merch at teespring.com/foo'),
    isMeaningfulDescriptionForTitle('Support us on Patreon & merch at teespring.com/foo')
  );

  const uiPref = { fontFamily: 'serif', fontSizePx: 16, density: 'relaxed' };
  const genPref = { fontFamily: 'mono', fontSizePx: 18, lineHeight: 1.8, paragraphSpacing: 'compact', richFormatting: false };
  assert.deepEqual(JSON.parse(JSON.stringify(u.normalizeUiFormattingPrefs(uiPref))), normalizeUiFormattingPrefs(uiPref));
  assert.deepEqual(JSON.parse(JSON.stringify(u.normalizeGeneratedTextPrefs(genPref))), normalizeGeneratedTextPrefs(genPref));
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveFormattingCssVars(uiPref, genPref).vars)),
    resolveFormattingCssVars(uiPref, genPref).vars
  );

  const fArgs = {
    selectedModel: 'gemini-3.8-flash',
    fallbackLadder: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
    availableModels: ['gemini-3.5-flash-lite', 'gemma-4-31b-it']
  };
  assert.deepEqual(JSON.parse(JSON.stringify(u.buildFollowUpModelCandidates(fArgs))), buildFollowUpModelCandidates(fArgs));

  // Follow-up composer token & character usage metrics AUD-08 parity
  const usageSampleOpts = {
    draftText: 'Compare battery density vs sodium cycle stability [02:15].',
    summaryText: '## Takeaways\nSodium-ion cells drop raw cost by 28% with 3,000 cycles.',
    turns: [{ q: 'Initial question?', a: 'Initial answer covering separator thickness.' }],
    historyLimit: 6,
    modelId: 'gemini-3.5-flash-lite'
  };
  assert.equal(u.MAX_FOLLOWUP_DRAFT_CHARS, MAX_FOLLOWUP_DRAFT_CHARS);
  assert.equal(u.resolveFollowUpModelBudgetTokens('gemini-3.5-flash-lite'), resolveFollowUpModelBudgetTokens('gemini-3.5-flash-lite'));
  assert.equal(u.estimateFollowUpPromptTokens('日本語テスト mixed latency'), estimateFollowUpPromptTokens('日本語テスト mixed latency'));
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.computeFollowUpUsageMetrics(usageSampleOpts))),
    computeFollowUpUsageMetrics(usageSampleOpts)
  );

  // Follow-up thread message search & jump navigation AUD-08 parity
  const threadSearchTurns = [
    { q: 'What is sodium separator thickness?', a: 'Around 18um separator limits sodium dendrite growth.' },
    { q: 'Check Sodium cycle life?', a: 'Reaches 3,000 cycles cleanly.' }
  ];
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.findFollowUpThreadMatches(threadSearchTurns, 'sodium'))),
    findFollowUpThreadMatches(threadSearchTurns, 'sodium')
  );
  assert.equal(u.stepFollowUpMatchIndex(0, 3, -1), stepFollowUpMatchIndex(0, 3, -1));
  assert.equal(u.stepFollowUpMatchIndex(2, 3, 1), stepFollowUpMatchIndex(2, 3, 1));
  assert.equal(u.resolveFollowUpSearchSummary(1, 3, 'sodium'), resolveFollowUpSearchSummary(1, 3, 'sodium'));
  assert.equal(u.resolveFollowUpSearchSummary(0, 0, 'missing'), resolveFollowUpSearchSummary(0, 0, 'missing'));

  // Visuals & Fact-Check AUD-08 Parity
  const fcArgs = {
    explicitModel: 'gemma-4-26b-a4b-it',
    factModel: 'gemini-3.8-flash',
    primaryModel: 'YouTube Ask (Gemini in the page)',
    defaultModel: 'gemini-3.8-flash',
    factPreferred: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    fallbackLadder: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
    textModels: ['gemini-3.8-flash', 'gemma-4-31b-it'],
    availableModels: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']
  };
  assert.deepEqual(JSON.parse(JSON.stringify(u.buildFactCheckModelCandidates(fcArgs))), buildFactCheckModelCandidates(fcArgs));

  const sbSpec = 'https://i.ytimg.com/sb/VID99/storyboard3_L$L/$N.jpg?sqp=1\\u0026rs=2|48#27#100#10#10#1000#default#abc|160#90#25#5#5#2000#M$M#xyz';
  const uSb = JSON.parse(JSON.stringify(u.parseStoryboardSpecString(sbSpec)));
  const hSb = parseStoryboardSpecString(sbSpec);
  assert.deepEqual(uSb, hSb);
  if (hSb) {
    assert.deepEqual(
      JSON.parse(JSON.stringify(u.computeStoryboardFrameInfo(uSb, 14))),
      computeStoryboardFrameInfo(hSb, 14)
    );
  }
  assert.equal(u.getVideoThumbnailFallbackUrl('VID99', 14, 120), getVideoThumbnailFallbackUrl('VID99', 14, 120));

  const markerSample = '## Overview\n- **[[FRAME 01:15 | Solid-state cell test]]**\nIntro paragraph [[IMG Ion transport diagram | Solid-state ion diffusion]] tail.';
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.tokenizeSummaryTextWithVisuals(markerSample))),
    tokenizeSummaryTextWithVisuals(markerSample)
  );
  const noMarkerSummary = '## TL;DR\nKey test at [00:45].\n### [02:30] Next step\nDetails follow.';
  assert.equal(u.ensureFallbackVisualMarkers(noMarkerSummary, 3), ensureFallbackVisualMarkers(noMarkerSummary, 3));

  // New helpers AUD-08 parity: title-switch, autoFactCheck, follow-up versioning, podcast sanitizer & multi-part splitter
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveSummaryWindowDisplayTitle({ mode: 'original', aiTitle: 'AI Breakdown', originalTitle: 'Orig Vid' }))),
    resolveSummaryWindowDisplayTitle({ mode: 'original', aiTitle: 'AI Breakdown', originalTitle: 'Orig Vid' })
  );
  assert.equal(u.normalizeAutoFactCheckSetting(undefined), normalizeAutoFactCheckSetting(undefined));
  assert.equal(u.normalizeAutoFactCheckSetting(false), normalizeAutoFactCheckSetting(false));

  const baseFu = { q: 'Old Q', a: 'Old A', model: 'gemini-3.8-flash' };
  const appendedFu = u.appendFollowUpTurnVersion(baseFu, { question: 'New Q', answer: 'New A', model: 'gemini-3.5-flash-lite', createdAt: 1000 });
  const steppedFu = u.stepFollowUpTurnVersion(appendedFu, -1);
  assert.deepEqual(
    JSON.parse(JSON.stringify(steppedFu)),
    stepFollowUpTurnVersion(
      appendFollowUpTurnVersion(baseFu, { question: 'New Q', answer: 'New A', model: 'gemini-3.5-flash-lite', createdAt: 1000 }),
      -1
    )
  );

  assert.equal(
    u.sanitizeSpokenTurnText('Alex here, welcome back to the breakdown.', ['Alex', 'Sam']),
    sanitizeSpokenTurnText('Alex here, welcome back to the breakdown.', ['Alex', 'Sam'])
  );
  const longSecText = Array.from({ length: 8 }, (_, idx) => `## Section ${idx + 1}\n- Detailed insight number ${idx + 1} covering memory latency and cache coherency tradeoffs across workloads [0${idx}:15].`).join('\n\n');
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.splitSummaryIntoPodcastSections(longSecText, 550))),
    splitSummaryIntoPodcastSections(longSecText, 550)
  );

  // Minimized audio & Material You accent color AUD-08 parity
  assert.equal(u.normalizeContinueAudioOnMinimize(undefined), normalizeContinueAudioOnMinimize(undefined));
  assert.equal(u.normalizeContinueAudioOnMinimize(false), normalizeContinueAudioOnMinimize(false));
  assert.equal(u.shouldStopPlaybackOnMinimize(true, false), shouldStopPlaybackOnMinimize(true, false));
  assert.equal(u.shouldStopPlaybackOnMinimize(false, false), shouldStopPlaybackOnMinimize(false, false));
  assert.equal(u.shouldStopPlaybackOnMinimize(true, true), shouldStopPlaybackOnMinimize(true, true));
  assert.equal(u.normalizeAccentColorHex('#a5b4fc'), normalizeAccentColorHex('#a5b4fc'));
  assert.equal(u.colorWheelPointToHex(0.7, -0.35), colorWheelPointToHex(0.7, -0.35));
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.hexToColorWheelPoint('#FDA4AF'))),
    hexToColorWheelPoint('#FDA4AF')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAccentCssVars('#FDA4AF', 'light'))),
    resolveAccentCssVars('#FDA4AF', 'light')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAccentCssVars('#FDA4AF', 'dark'))),
    resolveAccentCssVars('#FDA4AF', 'dark')
  );

  // Overview title sampling/extraction & legacy [AI made] stripping AUD-08 parity
  assert.equal(
    u.applyAiMadePrefix('[AI made] Procedural urban simulation', true),
    applyAiMadePrefix('[AI made] Procedural urban simulation', true)
  );
  assert.equal(
    u.sanitizeGeneratedAltTitle('"Title: [AI made] Urban fluid solver walkthrough"', '', { isAiGenerated: true }),
    sanitizeGeneratedAltTitle('"Title: [AI made] Urban fluid solver walkthrough"', '', { isAiGenerated: true })
  );
  const dialogueTranscriptParity = [
    '[00:00] Hey guys welcome back to the channel!',
    '[00:15] Today we measure 3nm RISC-V vector extensions under sparse matrix load.',
    '[03:20] The L2 mesh interconnect eliminates memory stalls across 64 cores.',
    '[06:40] Wait let me know in the comments below if you saw that glitch.',
    '[09:50] In conclusion, open-standard server silicon halves datacenter rack power.',
    '[11:10] Thanks for watching and see you next week!'
  ].join('\n');
  assert.equal(
    u.extractDescriptiveTitleFromTranscript(dialogueTranscriptParity),
    extractDescriptiveTitleFromTranscript(dialogueTranscriptParity)
  );
  assert.equal(
    u.sampleTranscriptForOverview('A '.repeat(6000) + '\n[05:00] Midpoint thermal graph.\n' + 'B '.repeat(6000) + '\n[18:00] Final efficiency conclusion.', 5000),
    sampleTranscriptForOverview('A '.repeat(6000) + '\n[05:00] Midpoint thermal graph.\n' + 'B '.repeat(6000) + '\n[18:00] Final efficiency conclusion.', 5000)
  );
  assert.equal(
    u.isWatchHtmlTaggedAiGenerated('{"containsSyntheticMedia":true}'),
    isWatchHtmlTaggedAiGenerated('{"containsSyntheticMedia":true}')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.extractWatchMetadataFromPlayerData({ videoDetails: { title: 'Test', shortDescription: 'Desc' }, microformat: { playerMicroformatRenderer: { containsSyntheticMedia: true } } }))),
    extractWatchMetadataFromPlayerData({ videoDetails: { title: 'Test', shortDescription: 'Desc' }, microformat: { playerMicroformatRenderer: { containsSyntheticMedia: true } } })
  );
});

test('51. Visual marker parser, tokenizer, storyboard geometry & fact-check ladder behave accurately', () => {
  // Fact-check model ladder excludes non-text models (Ask, TTS, Image, Transcribe) and prioritizes available flash/pro
  const ladder = buildFactCheckModelCandidates({
    explicitModel: '',
    factModel: 'gemini-3.8-flash-tts',
    primaryModel: 'YouTube Ask (Gemini in the page)',
    defaultModel: 'gemini-3.8-flash',
    factPreferred: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    fallbackLadder: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
    availableModels: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-transcribe', 'gemini-3.1-flash-lite-image']
  });
  assert.ok(!ladder.some((m) => /Ask|tts|transcribe|image/i.test(m)), 'Excludes non-text models from fact-check candidates');
  assert.equal(ladder[0], 'gemini-3.5-flash-lite', 'Selects top available factPreferred model');
  assert.ok(ladder.includes('gemini-3.1-flash-lite'));

  // Storyboard spec parsing with escaped \\u0026 & coordinate math
  const cfg = parseStoryboardSpecString(
    'https://i.ytimg.com/sb/ABC/storyboard3_L$L/$N.jpg?sqp=1\\u0026rs=2|80#45#100#10#10#1000#default#s0|160#90#50#5#5#2000#M$M#sig99'
  );
  assert.ok(cfg);
  assert.equal(cfg.level.levelIdx, 1);
  assert.equal(cfg.level.w, 160);
  const frame = computeStoryboardFrameInfo(cfg, 14); // idx = floor(14000/2000)=7 -> col=2, row=1, M0
  assert.ok(frame.url.includes('storyboard3_L1/M0.jpg'));
  assert.ok(frame.url.includes('&rs=2'));
  assert.ok(frame.url.includes('sigh=sig99'));
  assert.equal(frame.col, 2);
  assert.equal(frame.row, 1);
  assert.equal(frame.bgSize, '500% 500%');
  assert.equal(frame.bgPosX, '50%');
  assert.equal(frame.bgPosY, '25%');

  // Public thumbnail fallback varies by timestamp/duration ratio
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 10, 100), 'https://i.ytimg.com/vi/VID_1/hq1.jpg');
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 50, 100), 'https://i.ytimg.com/vi/VID_1/hq2.jpg');
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 90, 100), 'https://i.ytimg.com/vi/VID_1/hq3.jpg');

  // Marker token & bullet/bold/inline handling
  assert.deepEqual(parseVisualMarkerToken('[[FRAME [01:15] | Lab setup]]'), {
    kind: 'frame',
    tsStr: '01:15',
    seconds: 75,
    caption: 'Lab setup'
  });
  assert.deepEqual(parseVisualMarkerFromLine('- **[[IMG Tokamak Reactor | Tokamak cross section]].**'), {
    kind: 'img',
    terms: 'Tokamak Reactor',
    caption: 'Tokamak cross section'
  });

  const tokenized = tokenizeSummaryTextWithVisuals(
    '## TL;DR\nIntro line [[FRAME 00:42 | Key slide]] tail.\nAfter frame paragraph.\n- [[IMG Battery Cell | Cathode layer]]'
  );
  assert.equal(tokenized.length, 4);
  assert.equal(tokenized[0].kind, 'markdown');
  assert.equal(tokenized[1].kind, 'frame');
  assert.equal(tokenized[2].kind, 'markdown');
  assert.equal(tokenized[3].kind, 'img');

  // Fallback marker injection when model omitted [[FRAME]] / [[IMG]] tags
  const injected = ensureFallbackVisualMarkers('## TL;DR\nClaim A [00:20].\n### [01:30] Section B\nParagraph B.\n- Point C [03:00].', 3);
  assert.ok(injected.includes('[[FRAME 00:20 |'));
  assert.ok(injected.includes('[[FRAME 01:30 |'));
  assert.ok(injected.includes('[[FRAME 03:00 |'));
  // Heading timestamp places frame after its following paragraph rather than inside heading gap
  assert.ok(injected.indexOf('Paragraph B.') < injected.indexOf('[[FRAME 01:30 |'));
});

test('52. Summary window title switch, autoFactCheck default & follow-up turn version pager', () => {
  const aiFirst = resolveSummaryWindowDisplayTitle({ mode: 'ai', aiTitle: 'AI: Solid-State Sodium Batteries', originalTitle: 'BATTERY HYPE 2026!!' });
  assert.equal(aiFirst.mode, 'ai');
  assert.equal(aiFirst.displayTitle, 'AI: Solid-State Sodium Batteries');

  const flipped = resolveSummaryWindowDisplayTitle({ mode: 'original', aiTitle: 'AI: Solid-State Sodium Batteries', originalTitle: 'BATTERY HYPE 2026!!' });
  assert.equal(flipped.mode, 'original');
  assert.equal(flipped.displayTitle, 'BATTERY HYPE 2026!!');

  const noAiFallback = resolveSummaryWindowDisplayTitle({ mode: 'ai', aiTitle: '', originalTitle: 'Original Video Title' });
  assert.equal(noAiFallback.mode, 'original');
  assert.equal(noAiFallback.displayTitle, 'Original Video Title');

  assert.equal(normalizeAutoFactCheckSetting(undefined), true);
  assert.equal(normalizeAutoFactCheckSetting(true), true);
  assert.equal(normalizeAutoFactCheckSetting(false), false);

  const v1 = normalizeFollowUpTurn({ q: 'What is the cycle life?', a: 'Around 2,500 cycles.', model: 'gemini-3.8-flash' });
  assert.equal(v1.versions.length, 1);
  assert.equal(v1.activeVersionIndex, 0);

  const v2 = appendFollowUpTurnVersion(v1, {
    question: 'What is the cycle life at 45C?',
    answer: 'Retains 84% capacity after 1,800 cycles [08:12].',
    model: 'gemini-3.5-flash-lite',
    fallbackFrom: 'gemini-3.8-flash'
  });
  assert.equal(v2.versions.length, 2);
  assert.equal(v2.activeVersionIndex, 1);
  assert.equal(v2.q, 'What is the cycle life at 45C?');
  assert.equal(v2.model, 'gemini-3.5-flash-lite');

  const backToFirst = stepFollowUpTurnVersion(v2, -1);
  assert.equal(backToFirst.activeVersionIndex, 0);
  assert.equal(backToFirst.a, 'Around 2,500 cycles.');
  assert.equal(getActiveFollowUpVersion(backToFirst).model, 'gemini-3.8-flash');

  const normalizedList = normalizeFollowUpTurnsList([backToFirst]);
  assert.equal(normalizedList[0].versions.length, 2);
});

test('53. Podcast strips spoken speaker self-names and splits & appends long multi-part episodes across whole summary', () => {
  const hosts = buildDefaultPodcastHosts(3);
  const hostNames = hosts.map((h) => h.name);

  assert.equal(sanitizeSpokenTurnText('Alex: Welcome to the episode.', hostNames), 'Welcome to the episode.');
  assert.equal(sanitizeSpokenTurnText("Hey, I'm Maya — let us look closely at the latency graph.", hostNames), 'let us look closely at the latency graph.');
  assert.equal(sanitizeSpokenTurnText('Sam here: the benchmark excludes warmup runs.', hostNames), 'the benchmark excludes warmup runs.');
  assert.equal(sanitizeSpokenTurnText("This is Alex, jumping straight into the architecture.", hostNames), 'jumping straight into the architecture.');

  const parsedNoNames = parsePodcastScriptResponse(
    JSON.stringify({
      title: 'Deep Dive',
      turns: [
        { speaker: 'Alex', text: 'Alex: Alex here, first takeaway at [01:00].' },
        { speaker: 'Maya', text: "Hi, I'm Maya: testing the edge case at [05:30]." }
      ]
    }),
    hosts
  );
  assert.ok(!/^alex\b/i.test(parsedNoNames.turns[0].text));
  assert.ok(!/\bi['’]?m maya\b/i.test(parsedNoNames.turns[1].text));

  const multiSectionSummary = Array.from({ length: 12 }, (_, idx) =>
    `## Part ${idx + 1}: Architecture Milestone ${idx + 1}\n- Detailed finding ${idx + 1} covering memory bandwidth, cache line utilization, and thermal throttling thresholds [${String(idx * 2).padStart(2, '0')}:10].\n- Second concrete measurement for section ${idx + 1} proving linear scaling up to 64 cores.`
  ).join('\n\n');

  const sections = splitSummaryIntoPodcastSections(multiSectionSummary, 600);
  assert.ok(sections.length >= 3, `Expected multi-part split into >=3 sections, got ${sections.length}`);

  const promptP1 = buildPodcastScriptPartPrompt({
    videoTitle: 'Scale Test',
    sectionText: sections[0],
    partIndex: 0,
    totalParts: sections.length,
    hosts
  });
  assert.match(promptP1, /PART 1 of/i);
  assert.match(promptP1, /NEVER say or announce their own names/i);

  const part1 = buildDeterministicPodcastEpisodePart({
    videoTitle: 'Scale Test',
    sectionText: sections[0],
    partIndex: 0,
    totalParts: sections.length,
    hosts
  });
  let episode: ReturnType<typeof appendPodcastEpisodeTurns> = {
    title: part1.title,
    hostCount: hosts.length,
    hosts,
    turns: part1.turns,
    createdAt: Date.now(),
    isComplete: false,
    generatedParts: 1,
    totalParts: sections.length
  };
  for (let p = 1; p < sections.length; p++) {
    const contPrompt = buildPodcastContinuationPrompt({
      videoTitle: 'Scale Test',
      sectionText: sections[p],
      partIndex: p,
      totalParts: sections.length,
      hosts,
      previousTurns: episode.turns
    });
    assert.match(contPrompt, /NEVER announce or say their own names/i);
    const nextPart = buildDeterministicPodcastEpisodePart({
      videoTitle: 'Scale Test',
      sectionText: sections[p],
      partIndex: p,
      totalParts: sections.length,
      hosts,
      startTurnNumber: episode.turns.length + 1
    });
    episode = appendPodcastEpisodeTurns(episode, nextPart.turns, {
      generatedParts: p + 1,
      totalParts: sections.length
    });
  }
  assert.equal(episode.isComplete, true);
  assert.equal(episode.generatedParts, sections.length);
  assert.ok(episode.turns.length >= 20, `Expected full multi-part episode to cover all sections (>=20 turns), got ${episode.turns.length}`);
  assert.ok(episode.turns.some((t) => t.text.includes('finding 12')));
});

test('54. Follow-up composer usage metrics track char limit, model budgets, and over-limit guard', () => {
  assert.equal(resolveFollowUpModelBudgetTokens('YouTube Ask (Gemini in the page)'), 8000);
  assert.equal(resolveFollowUpModelBudgetTokens('gemini-3.5-flash-lite'), 10000);
  assert.equal(resolveFollowUpModelBudgetTokens('gemini-3.8-flash'), 16000);

  const ready = computeFollowUpUsageMetrics({
    draftText: 'What did the speaker say about thermal runaway?',
    summaryText: 'Quick battery overview.',
    turns: [],
    modelId: 'gemini-3.8-flash'
  });
  assert.equal(ready.draftOverLimit, false);
  assert.equal(ready.level, 'normal');
  assert.equal(ready.statusLabel, 'Ready');

  const over = computeFollowUpUsageMetrics({
    draftText: 'a'.repeat(MAX_FOLLOWUP_DRAFT_CHARS + 5),
    summaryText: '',
    turns: [],
    modelId: 'gemini-3.8-flash'
  });
  assert.equal(over.draftOverLimit, true);
  assert.equal(over.level, 'critical');
  assert.equal(over.statusLabel, 'Over limit');
});

test('55. Follow-up thread search helpers scan active versions and wrap match navigation cyclically', () => {
  const turns = [
    {
      q: 'Compare RISC-V vector length?',
      a: 'Supports flexible vector registers up to 1024 bits.',
      versions: [
        { question: 'Old draft?', answer: 'Ignore stale answer text', createdAt: 10 },
        { question: 'Compare RISC-V vector length?', answer: 'Vector registers scale with vector width.', createdAt: 20 }
      ],
      activeVersionIndex: 1
    },
    { q: 'Power budget?', a: 'Under 3W for vector workloads.' }
  ];

  const empty = findFollowUpThreadMatches(turns, '   ');
  assert.equal(empty.totalMatches, 0);

  const res = findFollowUpThreadMatches(turns, 'vector');
  assert.equal(res.totalMatches, 4);
  assert.deepEqual(
    res.matches.map((m) => `${m.turnIndex}:${m.field}:${m.globalIndex}`),
    ['0:question:0', '0:answer:1', '0:answer:2', '1:answer:3']
  );

  assert.equal(stepFollowUpMatchIndex(0, 4, 1), 1);
  assert.equal(stepFollowUpMatchIndex(3, 4, 1), 0);
  assert.equal(stepFollowUpMatchIndex(0, 4, -1), 3);
  assert.equal(stepFollowUpMatchIndex(0, 0, 1), -1);

  assert.equal(resolveFollowUpSearchSummary(0, 0, ''), '');
  assert.equal(resolveFollowUpSearchSummary(0, 0, 'vector'), 'No matches');
  assert.equal(resolveFollowUpSearchSummary(1, 4, 'vector'), '2 of 4');
});


