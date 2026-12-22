import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeClickbaitSignals,
  computeTitleComparisonMetrics,
  computeTitleWordDiff,
  computeWordJaccardSimilarity,
  tokenizeComparisonWords,
  type TitleComparableVideo
} from './title-comparison';

const BASE_OPTS = {
  dearrowSimulated: true,
  altTitlesEnabled: true,
  altTitleMode: 'on' as const,
  channelRules: {} as Record<string, 'exempt' | 'force_ai'>,
  manualOverride: null as 'original' | 'dearrow' | 'ai' | null,
  dearrowToggledOriginal: false
};

const SUBSTANTIVE_DEARROW_VIDEO: TitleComparableVideo = {
  id: 'D_clickbait_chip',
  title: 'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED!',
  originalTitle: 'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED!',
  dearrowTitle: 'New RISC-V 128-Core Server Processor Announced',
  aiTitle: 'RISC-V 128-core server chip benchmark overview',
  channel: 'Tech Frontier'
};

const FORMAT_COPY_VIDEO: TitleComparableVideo = {
  id: 'D_dearrow_format_copy',
  title: 'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!!',
  originalTitle: 'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!!',
  dearrowTitle: 'Why this aerogel insulation is impossible to melt',
  aiTitle: 'Silica aerogel thermal barrier withstands 1,200C blowtorch with 0.015 W/mK conductivity',
  channel: 'Materials Breakdown'
};

const MUSIC_VIDEO: TitleComparableVideo = {
  id: 'D_music_exempt',
  title: 'Dua Lipa - Levitating (Official Music Video)',
  originalTitle: 'Dua Lipa - Levitating (Official Music Video)',
  aiTitle: 'Pop single featuring 1980s disco-inspired bassline',
  channel: 'Dua Lipa VEVO',
  isMusic: true
};

test('tokenizeComparisonWords removes punctuation and stop words while preserving hyphenated terms', () => {
  assert.deepEqual(
    tokenizeComparisonWords('The New RISC-V Processor in the Cloud!'),
    ['new', 'risc-v', 'processor', 'cloud']
  );
  assert.deepEqual(tokenizeComparisonWords('a the of'), []);
});

test('computeWordJaccardSimilarity scores identical, partial, and disjoint titles', () => {
  assert.equal(computeWordJaccardSimilarity('Hello world', 'hello world!'), 1);
  assert.equal(computeWordJaccardSimilarity('Alpha beta', 'Gamma delta'), 0);
  assert.equal(computeWordJaccardSimilarity('a the', 'of to'), 1);
  assert.equal(computeWordJaccardSimilarity('Alpha beta gamma', 'Alpha beta delta'), 0.5);
});

test('analyzeClickbaitSignals flags shouting/exclamations/emojis and ignores common tech acronyms', () => {
  const loud = analyzeClickbaitSignals('THIS IS INSANE!! SHOCKING! 😱');
  assert.equal(loud.label, 'Clickbait');
  assert.ok(loud.allCapsWords.includes('THIS'));
  assert.equal(loud.exclamationCount, 3);
  assert.equal(loud.emojiCount, 1);
  assert.ok(loud.score >= 40);

  const technical = analyzeClickbaitSignals('NASA JWST RISC SPEC NVME DRAM Benchmark Overview');
  assert.equal(technical.label, 'Clean');
  assert.deepEqual(technical.allCapsWords, []);
  assert.equal(technical.score, 0);
});

test('computeTitleComparisonMetrics yields to substantive DeArrow rewrite by default', () => {
  const m = computeTitleComparisonMetrics(SUBSTANTIVE_DEARROW_VIDEO, BASE_OPTS);
  assert.equal(m.hasDeArrow, true);
  assert.equal(m.dearrowSameAsOriginal, false);
  assert.equal(m.dearrowVerdict, 'substantive_rewrite');
  assert.equal(m.decisionMode, 'dearrow');
  assert.equal(m.effectiveDisplayMode, 'dearrow');
  assert.equal(m.aiWithinLimit, true);
  assert.match(m.decisionReason, /yields to DeArrow/i);
  assert.ok(m.origVsDearrowSimilarity !== null && m.origVsDearrowSimilarity < 0.5);
});

test('computeTitleComparisonMetrics detects format-only DeArrow copy and activates Auto-AI', () => {
  const m = computeTitleComparisonMetrics(FORMAT_COPY_VIDEO, BASE_OPTS);
  assert.equal(m.hasDeArrow, true);
  assert.equal(m.dearrowSameAsOriginal, true);
  assert.equal(m.dearrowVerdict, 'format_copy');
  assert.equal(m.decisionMode, 'ai');
  assert.equal(m.effectiveDisplayMode, 'ai');
  assert.equal(m.origVsDearrowSimilarity, 1);
  assert.match(m.decisionReason, /format-only copy/i);
});

test('computeTitleComparisonMetrics respects channel rules, manual overrides, dearrow toggle, and mode=off/manual', () => {
  const forceAi = computeTitleComparisonMetrics(SUBSTANTIVE_DEARROW_VIDEO, {
    ...BASE_OPTS,
    channelRules: { 'tech frontier': 'force_ai' }
  });
  assert.equal(forceAi.channelRule, 'force_ai');
  assert.equal(forceAi.effectiveDisplayMode, 'ai');
  assert.match(forceAi.decisionReason, /Always AI/i);

  const exempt = computeTitleComparisonMetrics(FORMAT_COPY_VIDEO, {
    ...BASE_OPTS,
    channelRules: { 'materials breakdown': 'exempt' }
  });
  assert.equal(exempt.channelRule, 'exempt');
  assert.equal(exempt.effectiveDisplayMode, 'dearrow');
  assert.match(exempt.decisionReason, /Exempt/i);

  const manualOrig = computeTitleComparisonMetrics(SUBSTANTIVE_DEARROW_VIDEO, {
    ...BASE_OPTS,
    manualOverride: 'original'
  });
  assert.equal(manualOrig.effectiveDisplayMode, 'original');
  assert.match(manualOrig.decisionReason, /Manual per-card override/i);

  const dearrowShownOrig = computeTitleComparisonMetrics(SUBSTANTIVE_DEARROW_VIDEO, {
    ...BASE_OPTS,
    dearrowToggledOriginal: true
  });
  assert.equal(dearrowShownOrig.effectiveDisplayMode, 'original');

  const offMode = computeTitleComparisonMetrics(SUBSTANTIVE_DEARROW_VIDEO, {
    ...BASE_OPTS,
    altTitlesEnabled: false,
    altTitleMode: 'off'
  });
  assert.equal(offMode.effectiveDisplayMode, 'dearrow');
  assert.match(offMode.decisionReason, /Off/i);

  const manualMode = computeTitleComparisonMetrics(SUBSTANTIVE_DEARROW_VIDEO, {
    ...BASE_OPTS,
    altTitleMode: 'manual'
  });
  assert.equal(manualMode.effectiveDisplayMode, 'dearrow');
  assert.match(manualMode.decisionReason, /Manual/i);
});

test('computeTitleComparisonMetrics handles music exemptions, AI prefix, missing DeArrow, and >150 char check', () => {
  const musicDefault = computeTitleComparisonMetrics(MUSIC_VIDEO, BASE_OPTS);
  assert.equal(musicDefault.dearrowVerdict, 'missing');
  assert.equal(musicDefault.effectiveDisplayMode, 'original');
  assert.match(musicDefault.decisionReason, /exempt/i);

  const musicManualAi = computeTitleComparisonMetrics(MUSIC_VIDEO, {
    ...BASE_OPTS,
    manualOverride: 'ai'
  });
  assert.equal(musicManualAi.effectiveDisplayMode, 'ai');
  assert.match(musicManualAi.decisionReason, /manually switched to AI/i);

  const overLimit = computeTitleComparisonMetrics(
    {
      ...SUBSTANTIVE_DEARROW_VIDEO,
      aiTitle: `[AI made]: ${'A'.repeat(165)}`,
      isAiGenerated: true
    },
    {
      ...BASE_OPTS,
      dearrowSimulated: false
    }
  );
  assert.equal(overLimit.hasDeArrow, false);
  assert.equal(overLimit.dearrowVerdict, 'missing');
  assert.equal(overLimit.aiWithinLimit, false);
  assert.equal(overLimit.aiTitleDisplay.startsWith('[AI made]'), false);
  assert.equal(overLimit.aiTitleDisplay.length, 150);
  assert.ok(overLimit.aiTitleDisplay.endsWith('...'));
});

test('computeTitleWordDiff tracks exact kept, removed, and added tokens including case/punctuation rewrites', () => {
  assert.deepEqual(computeTitleWordDiff('', ''), {
    tokens: [],
    stats: { same: 0, removed: 0, added: 0 }
  });

  const onlyAdded = computeTitleWordDiff('', 'New Title');
  assert.deepEqual(onlyAdded.stats, { same: 0, removed: 0, added: 2 });
  assert.equal(onlyAdded.tokens.every((t) => t.kind === 'added'), true);

  const onlyRemoved = computeTitleWordDiff('Old Title', '');
  assert.deepEqual(onlyRemoved.stats, { same: 0, removed: 2, added: 0 });
  assert.equal(onlyRemoved.tokens.every((t) => t.kind === 'removed'), true);

  const formatDiff = computeTitleWordDiff(
    'WHY THIS AEROGEL MELTS!!',
    'Why this aerogel melts'
  );
  assert.equal(formatDiff.stats.removed, 4);
  assert.equal(formatDiff.stats.added, 4);
  assert.equal(formatDiff.stats.same, 0);

  const partial = computeTitleWordDiff(
    'New RISC-V 64-Core Server Chip',
    'New RISC-V 128-Core Server Processor'
  );
  assert.deepEqual(partial.stats, { same: 3, removed: 2, added: 2 });
  assert.deepEqual(
    partial.tokens.filter((t) => t.kind === 'same').map((t) => t.text),
    ['New', 'RISC-V', 'Server']
  );
  assert.deepEqual(
    partial.tokens.filter((t) => t.kind === 'removed').map((t) => t.text),
    ['64-Core', 'Chip']
  );
  assert.deepEqual(
    partial.tokens.filter((t) => t.kind === 'added').map((t) => t.text),
    ['128-Core', 'Processor']
  );
});
