import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendFollowUpTurnVersion,
  buildFactCheckModelCandidates,
  computeStoryboardFrameInfo,
  ensureFallbackVisualMarkers,
  getActiveFollowUpVersion,
  getVideoThumbnailFallbackUrl,
  normalizeAutoFactCheckSetting,
  normalizeFollowUpTurn,
  normalizeFollowUpTurnsList,
  parseStoryboardSpecString,
  parseVisualMarkerFromLine,
  parseVisualMarkerToken,
  resolveSummaryWindowDisplayTitle,
  stepFollowUpTurnVersion,
  tokenizeSummaryTextWithVisuals
} from '../userscript-helpers';

test('51. Visual marker parser, tokenizer, storyboard geometry & fact-check ladder behave accurately', () => {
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

  const cfg = parseStoryboardSpecString(
    'https://i.ytimg.com/sb/ABC/storyboard3_L$L/$N.jpg?sqp=1\\u0026rs=2|80#45#100#10#10#1000#default#s0|160#90#50#5#5#2000#M$M#sig99'
  );
  assert.ok(cfg);
  assert.equal(cfg.level.levelIdx, 1);
  assert.equal(cfg.level.w, 160);
  const frame = computeStoryboardFrameInfo(cfg, 14);
  assert.ok(frame.url.includes('storyboard3_L1/M0.jpg'));
  assert.ok(frame.url.includes('&rs=2'));
  assert.ok(frame.url.includes('sigh=sig99'));
  assert.equal(frame.col, 2);
  assert.equal(frame.row, 1);
  assert.equal(frame.bgSize, '500% 500%');
  assert.equal(frame.bgPosX, '50%');
  assert.equal(frame.bgPosY, '25%');

  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 10, 100), 'https://i.ytimg.com/vi/VID_1/hq1.jpg');
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 50, 100), 'https://i.ytimg.com/vi/VID_1/hq2.jpg');
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 90, 100), 'https://i.ytimg.com/vi/VID_1/hq3.jpg');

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

  const injected = ensureFallbackVisualMarkers('## TL;DR\nClaim A [00:20].\n### [01:30] Section B\nParagraph B.\n- Point C [03:00].', 3);
  assert.ok(injected.includes('[[FRAME 00:20 |'));
  assert.ok(injected.includes('[[FRAME 01:30 |'));
  assert.ok(injected.includes('[[FRAME 03:00 |'));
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
