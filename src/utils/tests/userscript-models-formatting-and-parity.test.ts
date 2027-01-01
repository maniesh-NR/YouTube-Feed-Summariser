import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_FOLLOWUP_DRAFT_CHARS,
  buildAltTitleModelCandidates,
  buildFollowUpModelCandidates,
  computeFollowUpUsageMetrics,
  countUniqueCachedVideoIds,
  dedupeAdjacentTitleDuplicate,
  extractCaptionTracksFromHtml,
  extractDescriptiveTitleFromTranscript,
  extractGeminiNonThoughtText,
  extractVideoIdFromCacheKey,
  extractWatchMetadataFromHtml,
  extractWatchMetadataFromPlayerData,
  findFollowUpThreadMatches,
  isMeaningfulDescriptionForTitle,
  isSponsorOrPromoLine,
  normalizeAppThemeMode,
  normalizeGeneratedTextPrefs,
  normalizeUiFormattingPrefs,
  parseJson3TranscriptEvents,
  parseXmlTranscriptEvents,
  resolveEffectiveAppTheme,
  resolveFollowUpModelBudgetTokens,
  resolveFollowUpSearchSummary,
  resolveFormattingCssVars,
  shouldDeferBackgroundAltTitleFetch,
  shouldTriggerFeedCardMenuPoll,
  stepFollowUpMatchIndex,
  stripSponsorAndPromoFromText
} from '../userscript-helpers';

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

  const realKeyModels = buildAltTitleModelCandidates({
    factPreferred,
    fallbackLadder,
    textModels,
    availableModels: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3-flash-preview', 'gemini-embedding-001']
  });
  assert.deepEqual(realKeyModels, ['gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-flash-lite-latest']);
});

test('45. Watch metadata extractors, meaningful description filter, and Gemini non-thought extractor behave safely', () => {
  const stubMeta = extractWatchMetadataFromHtml('<html><body>No captions</body></html>');
  assert.equal(stubMeta.title, '');
  assert.equal(stubMeta.shortDescription, '');
  assert.equal(stubMeta.author, '');
  assert.equal(isMeaningfulDescriptionForTitle(stubMeta.shortDescription), false);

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

  assert.equal(isMeaningfulDescriptionForTitle('https://patreon.com/foo #shorts #viral Follow me!'), false);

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

  const from35Lite = buildFollowUpModelCandidates({
    selectedModel: 'gemini-3.5-flash-lite',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']
  });
  assert.deepEqual(from35Lite, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']);

  const fromGemma = buildFollowUpModelCandidates({
    selectedModel: 'gemma-4-26b-a4b-it',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromGemma, ['gemma-4-26b-a4b-it', 'gemini-3.8-flash', 'gemini-3-flash-preview']);

  const fromAsk = buildFollowUpModelCandidates({
    selectedModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromAsk, ['YouTube Ask (Gemini in the page)', 'gemini-3.8-flash', 'gemini-3-flash-preview']);

  const fromBottom = buildFollowUpModelCandidates({
    selectedModel: 'gemma-4-31b-it',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromBottom, ['gemma-4-31b-it', 'gemini-3.8-flash', 'gemini-3-flash-preview']);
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
