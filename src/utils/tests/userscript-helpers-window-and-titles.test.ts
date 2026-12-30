import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clampWindowBounds,
  computeDefaultWindowBounds,
  classifyWindowSizeTier,
  getAdaptiveWindowFlags,
  normalizeAltTitlesEnabled,
  resolveFeedCardTitleMode,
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
  resolveSummaryPersonaPromptSuffix
} from '../userscript-helpers';

test('window bounds clamping, cascading defaults, and adaptive size tiers behave consistently', () => {
  const clamped = clampWindowBounds({ left: -50, top: 2000, width: 120, height: 1500 }, { width: 1280, height: 800 });
  assert.equal(clamped.width, 340, 'Enforces minWidth 340');
  assert.equal(clamped.height, 736, 'Clamps height to viewport - 64');
  assert.equal(clamped.left, 12, 'Clamps negative left inside viewport margin');
  assert.ok(clamped.top <= 800 - clamped.height - 52, 'Keeps window above bottom dock');

  const win0 = computeDefaultWindowBounds({ width: 1440, height: 900 }, 0);
  const win1 = computeDefaultWindowBounds({ width: 1440, height: 900 }, 1);
  assert.notEqual(win0.left, win1.left, 'Cascades consecutive windows horizontally');
  assert.notEqual(win0.top, win1.top, 'Cascades consecutive windows vertically');

  assert.equal(classifyWindowSizeTier(420), 'compact');
  assert.equal(classifyWindowSizeTier(539), 'compact');
  assert.equal(classifyWindowSizeTier(540), 'medium');
  assert.equal(classifyWindowSizeTier(779), 'medium');
  assert.equal(classifyWindowSizeTier(780), 'wide');

  const compactFlags = getAdaptiveWindowFlags(460, 420);
  assert.equal(compactFlags.tier, 'compact');
  assert.equal(compactFlags.useOverflowHeaderMenu, true);
  assert.equal(compactFlags.collapseOptionsRow, true);
  assert.equal(compactFlags.isShort, true);
  assert.equal(compactFlags.singleColumnAdvPanel, true);

  const wideFlags = getAdaptiveWindowFlags(900, 720);
  assert.equal(wideFlags.tier, 'wide');
  assert.equal(wideFlags.useOverflowHeaderMenu, false);
  assert.equal(wideFlags.collapseOptionsRow, false);
  assert.equal(wideFlags.compactTtsBar, false);
  assert.equal(wideFlags.isShort, false);
});

test('auto-title replacement defaults to enabled, respects settings off, and yields to DeArrow', () => {
  assert.equal(normalizeAltTitlesEnabled(undefined), true);
  assert.equal(normalizeAltTitlesEnabled(null), true);
  assert.equal(normalizeAltTitlesEnabled(true), true);
  assert.equal(normalizeAltTitlesEnabled(false), false);
  assert.equal(normalizeAltTitlesEnabled('false'), false);

  // Enabled by default on normal non-DeArrow cards
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: false, altTitlesEnabled: true }),
    'ai'
  );
  // Disabled in settings keeps original title on non-DeArrow cards
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: false, altTitlesEnabled: false }),
    'original'
  );
  // DeArrow always takes precedence when present on a card
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: true, altTitlesEnabled: true }),
    'dearrow'
  );
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: true, altTitlesEnabled: false }),
    'dearrow'
  );
  // Music videos remain exempt regardless of setting
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: true, hasDeArrowTitle: true, altTitlesEnabled: true }),
    'music'
  );

  // Title sanitization strips quotes/markdown and caps at 150 chars
  assert.equal(sanitizeGeneratedAltTitle('**"Clean Title Here"**'), 'Clean Title Here');
  const overlong = 'A'.repeat(180);
  const capped = sanitizeGeneratedAltTitle(overlong);
  assert.equal(capped.length, 150);
  assert.ok(capped.endsWith('...'));
});

test('shouldCacheGeneratedAltTitle blocks clickbait self-caching on empty/fallback titles', () => {
  assert.equal(
    shouldCacheGeneratedAltTitle('THIS CHANGES EVERYTHING!', 'THIS CHANGES EVERYTHING!', false),
    false
  );
  assert.equal(
    shouldCacheGeneratedAltTitle('THIS CHANGES EVERYTHING!', 'this changes everything!', true),
    false
  );
  assert.equal(shouldCacheGeneratedAltTitle('Too', 'Original Title', true), false);
  assert.equal(
    shouldCacheGeneratedAltTitle(
      'Benchmark comparison of 3nm ARM cores vs x86 efficiency',
      'THIS CHANGES EVERYTHING!',
      true
    ),
    true
  );
});

test('normalizeCompactOptionsMap validates stored compact options disclosure preferences', () => {
  assert.deepEqual(normalizeCompactOptionsMap(null), {});
  assert.deepEqual(normalizeCompactOptionsMap(['bad']), {});
  assert.deepEqual(
    normalizeCompactOptionsMap({ vid1: true, vid2: false, vid3: 'yes', '': true }),
    { vid1: true, vid2: false }
  );
  const polluted = JSON.parse('{"__proto__":true,"constructor":true,"vid1":true}');
  assert.deepEqual(normalizeCompactOptionsMap(polluted), { vid1: true });
});

test('extractVideoIdFromHref parses /watch?v=, /shorts/, and /live/ video IDs cleanly', () => {
  assert.equal(extractVideoIdFromHref('/watch?v=dQw4w9WgXcQ&t=15s'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoIdFromHref('https://www.youtube.com/shorts/S_shortVid_01?feature=share'), 'S_shortVid_01');
  assert.equal(extractVideoIdFromHref('/live/LiveStream_9988'), 'LiveStream_9988');
  assert.equal(extractVideoIdFromHref('/channel/UC12345'), null);
});

test('pruneTimestampIndex evicts oldest unprotected entries cleanly while preserving protected IDs', () => {
  const input = { a: 10, b: 20, c: 30, d: 40, e: 50 };
  const protectedIds = new Set(['a', 'b']);
  const { kept, evicted } = pruneTimestampIndex(input, 3, protectedIds);
  assert.deepEqual(evicted, ['c', 'd']);
  assert.deepEqual(Object.keys(kept).sort(), ['a', 'b', 'e']);
});

test('computeDecorrelatedJitterDelay honors bounds and Retry-After cooldowns', () => {
  assert.equal(computeDecorrelatedJitterDelay(2000, 2000, 60000, 0, 0), 2000);
  assert.equal(computeDecorrelatedJitterDelay(4000, 2000, 60000, 0, 1), 12000);
  assert.equal(computeDecorrelatedJitterDelay(4000, 2000, 60000, 25000, 0), 25000);
  assert.equal(computeDecorrelatedJitterDelay(40000, 2000, 60000, 90000, 1), 60000);
});

test('isRelevantMutationSignal filters player/live-chat noise while passing card & DeArrow updates', () => {
  assert.equal(
    isRelevantMutationSignal({ type: 'characterData', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'childList', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false, hasFeedOrDeArrowNodes: false }),
    false
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'characterData', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', inNoiseSubtree: false, inTitleOrDeArrowSubtree: false, attributeName: 'data-dearrow-title' }),
    true
  );
});

test('userscript contains zero Trusted-Types-unsafe innerHTML/outerHTML/insertAdjacentHTML/write sinks', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const unsafeMatch = source.match(/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|\b(?:doc|document)\.(?:write|writeln|open)\s*\(|\.srcdoc\s*=/g);
  assert.equal(unsafeMatch, null, `Found unsafe DOM sink(s) in userscript: ${unsafeMatch?.join(', ')}`);

  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appSource = fs.readFileSync(appPath, 'utf8');
  const unsafeAppMatch = appSource.match(/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|\b(?:doc|document)\.(?:write|writeln|open)\s*\(|\.srcdoc\s*=/g);
  assert.equal(unsafeAppMatch, null, `Found unsafe DOM sink(s) in App.tsx: ${unsafeAppMatch?.join(', ')}`);
});

test('applyKeyboardWindowAdjustment handles move, north/corner resize, shift boost, and mobile <400px clamping', () => {
  const desktop = { width: 1440, height: 900 };
  const initial = { left: 200, top: 150, width: 640, height: 500 };

  // Move right & Shift+Down
  const movedRight = applyKeyboardWindowAdjustment(initial, 'move', null, 'ArrowRight', false, desktop);
  assert.equal(movedRight.handled, true);
  assert.equal(movedRight.bounds.left, 216);
  assert.equal(movedRight.bounds.top, 150);

  const movedFastDown = applyKeyboardWindowAdjustment(initial, 'move', null, 'ArrowDown', true, desktop);
  assert.equal(movedFastDown.bounds.top, 198);

  // North resize upward grows height and moves top up, keeping bottom edge fixed
  const resizedNorth = applyKeyboardWindowAdjustment(initial, 'resize', 'n', 'ArrowUp', true, desktop);
  assert.equal(resizedNorth.bounds.top, 102);
  assert.equal(resizedNorth.bounds.height, 548);
  assert.equal(resizedNorth.bounds.top + resizedNorth.bounds.height, initial.top + initial.height);

  // North-West corner resize upward & left
  const nwUp = applyKeyboardWindowAdjustment(initial, 'resize', 'nw', 'ArrowUp', false, desktop);
  assert.equal(nwUp.bounds.top, 134);
  assert.equal(nwUp.bounds.height, 516);
  const nwLeft = applyKeyboardWindowAdjustment(nwUp.bounds, 'resize', 'nw', 'ArrowLeft', true, desktop);
  assert.equal(nwLeft.bounds.left, 152);
  assert.equal(nwLeft.bounds.width, 688);

  // North-East corner resize right
  const neRight = applyKeyboardWindowAdjustment(initial, 'resize', 'ne', 'ArrowRight', false, desktop);
  assert.equal(neRight.bounds.left, 200);
  assert.equal(neRight.bounds.width, 656);

  // Non-arrow key returns handled=false
  const ignored = applyKeyboardWindowAdjustment(initial, 'resize', 'se', 'Enter', false, desktop);
  assert.equal(ignored.handled, false);
  assert.deepEqual(ignored.bounds, initial);

  // Mobile narrow viewports (<400px) clamp width inside viewport with marginX = 8
  const mobile375 = clampWindowBounds({ left: -20, top: 10, width: 520, height: 600 }, { width: 375, height: 812 });
  assert.ok(mobile375.left >= 8 && mobile375.left + mobile375.width <= 375 - 8, '375px viewport fits without horizontal overflow');

  const ultraNarrow320 = clampWindowBounds({ left: 0, top: 0, width: 420, height: 500 }, { width: 320, height: 568 });
  assert.equal(ultraNarrow320.left, 8);
  assert.equal(ultraNarrow320.width, 304, '320px viewport adapts effective minWidth cleanly without overflowing 320px');
});

test('AUD-07: userscript contains zero blocking alert() dialogs', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const blockingAlerts = source.match(/\b(?:window\.)?alert\s*\(/g);
  assert.equal(blockingAlerts, null, `Found blocking alert() call(s): ${blockingAlerts?.join(', ')}`);
});

test('FEAT-01: findTranscriptCueIndexForSeconds maps seek seconds to nearest preceding cue', () => {
  const cues = [
    { startSec: 0 },
    { startSec: 75 },
    { startSec: 260 },
    { startSec: 585 }
  ];
  assert.equal(findTranscriptCueIndexForSeconds([], 120), -1);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 0), 0);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 70), 0);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 75), 1);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 300), 2);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 999), 3);
});

test('FEAT-02: per-channel auto-title rule normalization, updates, and priority precedence', () => {
  assert.equal(normalizeChannelRuleKey('  Tech   Frontier '), 'tech frontier');
  assert.equal(normalizeChannelRuleKey('__proto__'), '');
  assert.deepEqual(
    normalizeChannelTitleRules({ ' Tech Frontier ': 'exempt', 'Veritasium': 'force_ai', bad: 'other', constructor: 'exempt' }),
    { 'tech frontier': 'exempt', veritasium: 'force_ai' }
  );

  let rules = setChannelTitleRuleInMap({}, 'Tech Frontier', 'exempt');
  assert.deepEqual(rules, { 'tech frontier': 'exempt' });
  rules = setChannelTitleRuleInMap(rules, 'Astro Science', 'force_ai');
  assert.deepEqual(rules, { 'tech frontier': 'exempt', 'astro science': 'force_ai' });
  rules = setChannelTitleRuleInMap(rules, 'Tech Frontier', 'default');
  assert.deepEqual(rules, { 'astro science': 'force_ai' });

  // Exempt channel skips AI title and prefers DeArrow or original
  const exemptRes = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    isMusic: false,
    hasDeArrowTitle: false,
    channelName: 'Tech Frontier',
    channelRules: { 'tech frontier': 'exempt' }
  });
  assert.equal(exemptRes.mode, 'original');
  assert.equal(exemptRes.shouldAutoFetchAi, false);

  // force_ai overrides DeArrow when global auto-titles enabled
  const forceAiRes = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Astro Science',
    channelRules: { 'astro science': 'force_ai' }
  });
  assert.equal(forceAiRes.mode, 'ai');
  assert.equal(forceAiRes.shouldAutoFetchAi, true);

  // Global kill switch altTitlesEnabled=false always disables AI auto-titles even for force_ai
  const disabledGlobal = resolveAutoTitleDecision({
    altTitlesEnabled: false,
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Astro Science',
    channelRules: { 'astro science': 'force_ai' }
  });
  assert.equal(disabledGlobal.mode, 'dearrow');
  assert.equal(disabledGlobal.shouldAutoFetchAi, false);
});

test('FEAT-03: summary persona presets normalize and shape instructions & prompt suffixes', () => {
  assert.equal(normalizeSummaryPersona('technical'), 'technical');
  assert.equal(normalizeSummaryPersona('quiz'), 'quiz');
  assert.equal(normalizeSummaryPersona('chronological'), 'chronological');
  assert.equal(normalizeSummaryPersona('unknown-preset'), 'executive');

  const execFast = resolveSummaryPersonaInstruction('executive', 'fast');
  const techFast = resolveSummaryPersonaInstruction('technical', 'fast');
  const quizDeep = resolveSummaryPersonaInstruction('quiz', 'deep');
  assert.ok(!execFast.includes('Principal Systems Engineer'));
  assert.ok(techFast.includes('Principal Systems Engineer'));
  assert.ok(quizDeep.includes('exhaustive, deep') && quizDeep.includes('Interactive Tutor'));
  assert.equal(resolveSummaryPersonaPromptSuffix('executive'), '');
  assert.ok(resolveSummaryPersonaPromptSuffix('chronological').includes('[MM:SS]'));
});

