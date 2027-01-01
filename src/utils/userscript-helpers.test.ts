import test from 'node:test';
import assert from 'node:assert/strict';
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
  formatMathSymbolsInText
} from './userscript-helpers';

test('formatSecondsToTimestamp formats correctly below and above 1 hour', () => {
  assert.equal(formatSecondsToTimestamp(5), '00:05');
  assert.equal(formatSecondsToTimestamp(75), '01:15');
  assert.equal(formatSecondsToTimestamp(3665), '1:01:05');
});

test('parseTimestampToSeconds parses standard and hour-long timestamps', () => {
  assert.equal(parseTimestampToSeconds('00:05'), 5);
  assert.equal(parseTimestampToSeconds('01:15'), 75);
  assert.equal(parseTimestampToSeconds('1:01:05'), 3665);
});

test('getCacheKeyPrefix selects the four designated cache slots', () => {
  assert.equal(getCacheKeyPrefix('summary', 'video'), 'sum:');
  assert.equal(getCacheKeyPrefix('transcript', 'video'), 'trn:');
  assert.equal(getCacheKeyPrefix('summary', 'text'), 'sut:');
  assert.equal(getCacheKeyPrefix('transcript', 'text'), 'trt:');
});

test('resolveNextModelDown traverses fallback ladder and respects key availability', () => {
  const ladder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it'
  ];
  const available = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemma-4-31b-it'];

  const next = resolveNextModelDown('gemini-3.8-flash', ladder, available);
  assert.equal(next, 'gemini-3.1-flash-lite', 'Skips 3.5-flash-lite because key lacks it and picks 3.1-flash-lite');

  // When Ask fails, starts from index 0 of the fallback ladder
  assert.equal(
    resolveNextModelDown('YouTube Ask (Gemini in the page)', ladder, available),
    'gemini-3.8-flash',
    'Selects top eligible ladder model (gemini-3.8-flash) when Ask fails'
  );
  assert.equal(
    resolveNextModelDown('YouTube Ask (Gemini in the page)', ladder, ['gemini-3.1-flash-lite', 'gemma-4-31b-it']),
    'gemini-3.1-flash-lite',
    'Selects first available ladder model when top rung is absent'
  );
  assert.equal(
    resolveNextModelDown('Ask', ladder, []),
    'gemini-3.8-flash',
    'Selects first model on ladder when availableModels list is empty'
  );
});

test('resolveAskFallbackPlan handles cancelled jobs, missing keys, and eligible ladder fallback', () => {
  const ladder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview'
  ];

  const cancelledPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash'],
    hasApiKey: true,
    cancelled: true,
    errorMessage: 'Ask job was cancelled'
  });
  assert.equal(cancelledPlan.shouldFallback, false);
  assert.equal(cancelledPlan.reason, 'cancelled');

  const noKeyPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: [],
    hasApiKey: false,
    errorMessage: "YouTube's Ask button didn't appear"
  });
  assert.equal(noKeyPlan.shouldFallback, false);
  assert.equal(noKeyPlan.reason, 'no_key');

  const firstRungPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    hasApiKey: true,
    errorMessage: "YouTube's Ask button didn't appear\nExtra details"
  });
  assert.equal(firstRungPlan.shouldFallback, true);
  assert.equal(firstRungPlan.reason, 'ladder_fallback');
  assert.equal(firstRungPlan.nextModel, 'gemini-3.8-flash');
  assert.ok(firstRungPlan.note?.includes('Automatically proceeding with gemini-3.8-flash'));

  const secondaryKeyPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    hasApiKey: true,
    errorMessage: 'Ask answer generation timed out'
  });
  assert.equal(secondaryKeyPlan.shouldFallback, true);
  assert.equal(secondaryKeyPlan.nextModel, 'gemini-3.5-flash-lite');

  const exhaustedPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['unrelated-model-only'],
    hasApiKey: true,
    errorMessage: 'Ask failed'
  });
  assert.equal(exhaustedPlan.shouldFallback, false);
  assert.equal(exhaustedPlan.reason, 'no_eligible_model');
});

test('cleanTextForSpeech strips visual markers and prepares natural spoken text', () => {
  const rawMarkdown = `## TL;DR
**Sodium batteries** achieve *great* results!
### [01:15] Cell Chemistry
[[FRAME 01:15 | diagram of cathode]]
Researchers found 90% retention at [1:05:30].
<script>alert("test")</script>
- Point 1: Read [Research Paper](https://example.com/paper).`;

  const spoken = cleanTextForSpeech(rawMarkdown);
  assert.ok(!spoken.includes('FRAME'), 'Visual markers stripped');
  assert.ok(!spoken.includes('script'), 'Script tags stripped');
  assert.ok(!spoken.includes('##'), 'Markdown heading hashes stripped');
  assert.ok(!spoken.includes('**'), 'Markdown bold asterisks stripped');
  assert.ok(!spoken.includes('https://'), 'URLs stripped');
  assert.ok(spoken.includes('at 1 minute 15 seconds'), 'Timestamp converted to spoken words');
  assert.ok(spoken.includes('at 1 hour 5 minutes 30 seconds'), 'Hour timestamp converted to spoken words');
});

test('parseTranscriptCues extracts cues, offsets, and spoken text correctly', () => {
  const sampleTranscript = `## Transcript (YouTube captions)

[00:00] First segment introduction.
[01:15] Second segment discussing architecture.
[05:30] Third segment covering benchmarks.`;

  const { cues, fullSpokenText } = parseTranscriptCues(sampleTranscript);
  assert.equal(cues.length, 3, 'Found 3 timestamped cues');
  assert.equal(cues[0].tsStr, '[00:00]');
  assert.equal(cues[0].startSec, 0);
  assert.equal(cues[1].tsStr, '[01:15]');
  assert.equal(cues[1].startSec, 75);
  assert.equal(cues[2].tsStr, '[05:30]');
  assert.equal(cues[2].startSec, 330);

  assert.ok(fullSpokenText.includes('First segment introduction'), 'Includes first segment text');
  assert.ok(fullSpokenText.includes('Second segment discussing architecture'), 'Includes second segment text');

  // Test character lookup
  const midFirst = cues[0].charStart + 5;
  const active1 = findActiveCueByCharIndex(cues, midFirst);
  assert.equal(active1?.tsStr, '[00:00]', 'Char index in cue 0 returns cue 0');

  const midSecond = cues[1].charStart + 10;
  const active2 = findActiveCueByCharIndex(cues, midSecond);
  assert.equal(active2?.tsStr, '[01:15]', 'Char index in cue 1 returns cue 1');

  // Test time lookup
  const timeActiveEarly = findActiveCueByTime(cues, 1, 100);
  assert.equal(timeActiveEarly?.tsStr, '[00:00]', 'Early progress maps to cue 0');

  const timeActiveMid = findActiveCueByTime(cues, 50, 100);
  assert.ok(timeActiveMid?.tsStr === '[01:15]' || timeActiveMid?.tsStr === '[05:30]', 'Mid progress maps to cue 1 or 2');
});

test('detectYouTubeTheme detects dark and light mode from DOM hierarchy', () => {
  // Test 1: html[dark] attribute present
  const mockDocDarkHtml = {
    documentElement: {
      hasAttribute: (attr: string) => attr === 'dark',
      getAttribute: (attr: string) => (attr === 'dark' ? '' : null),
      classList: { contains: () => false }
    },
    querySelector: () => null
  };
  assert.equal(detectYouTubeTheme(mockDocDarkHtml), 'dark', 'HTML element with dark attribute detected as dark');

  // Test 2: ytd-app[dark] present
  const mockDocDarkYtd = {
    documentElement: {
      hasAttribute: () => false,
      getAttribute: () => null,
      classList: { contains: () => false }
    },
    querySelector: (sel: string) => (sel === 'ytd-app[dark]' ? {} : null)
  };
  assert.equal(detectYouTubeTheme(mockDocDarkYtd), 'dark', 'ytd-app with dark attribute detected as dark');

  // Test 3: Standard light mode (no dark attributes)
  const mockDocLight = {
    documentElement: {
      hasAttribute: () => false,
      getAttribute: () => null,
      classList: { contains: () => false }
    },
    querySelector: () => null,
    body: { hasAttribute: () => false }
  };
  assert.equal(detectYouTubeTheme(mockDocLight), 'light', 'Document without dark attributes detected as light');
});

test('resolveReaderTheme respects sync toggle and manual fallback', () => {
  // When sync is ON, always matches detected YouTube theme
  assert.equal(resolveReaderTheme('sepia', true, 'dark'), 'dark', 'Sync ON overrides manual sepia with dark');
  assert.equal(resolveReaderTheme('sepia', true, 'light'), 'light', 'Sync ON overrides manual sepia with light');
  assert.equal(resolveReaderTheme('system', true, 'dark'), 'dark', 'Sync ON matches dark');

  // When sync is OFF, retains user manual choice
  assert.equal(resolveReaderTheme('sepia', false, 'dark'), 'sepia', 'Sync OFF retains sepia');
  assert.equal(resolveReaderTheme('light', false, 'dark'), 'light', 'Sync OFF retains light even if YouTube is dark');
  assert.equal(resolveReaderTheme('dark', false, 'light'), 'dark', 'Sync OFF retains dark even if YouTube is light');
});

test('BoundedMemoryCache respects capacity limit and evicts least-recently-used items', () => {
  const cache = new BoundedMemoryCache<string, string>(3);
  cache.set('a', 'alpha');
  cache.set('b', 'beta');
  cache.set('c', 'gamma');
  assert.equal(cache.size, 3);

  // Access 'a' to make it recently used: order is now b, c, a
  assert.equal(cache.get('a'), 'alpha');

  // Insert 'd': capacity 3 exceeded, 'b' is evicted
  cache.set('d', 'delta');
  assert.equal(cache.size, 3);
  assert.equal(cache.has('b'), false, 'Key "b" was evicted as LRU');
  assert.equal(cache.has('a'), true, 'Key "a" retained because it was accessed');
  assert.equal(cache.has('c'), true, 'Key "c" retained');
  assert.equal(cache.has('d'), true, 'Key "d" added');

  // Verify iteration and keys
  const keys = Array.from(cache.keys());
  assert.deepEqual(keys, ['c', 'a', 'd'], 'Keys preserve LRU-to-MRU iteration order');
  const values = Array.from(cache.values());
  assert.deepEqual(values, ['gamma', 'alpha', 'delta'], 'Values preserve iteration order');

  const iterated: string[] = [];
  cache.forEach((v, k) => {
    iterated.push(`${k}:${v}`);
  });
  assert.deepEqual(iterated, ['c:gamma', 'a:alpha', 'd:delta']);
});

test('getDraftStorageKey returns consistent namespaced draft key', () => {
  assert.equal(getDraftStorageKey('vid_123'), 'draft:vid_123');
  assert.equal(getDraftStorageKey('abc'), 'draft:abc');
});

