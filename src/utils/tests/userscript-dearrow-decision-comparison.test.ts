import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAutoTitleDecision,
  DECISION_COORDINATOR_MODEL,
  DEARROW_COMPARISON_CHOICES,
  normalizeTitleForComparison,
  isDeArrowTitleSameAsOriginal,
  buildDeArrowComparisonDecisionBody,
  parseDeArrowComparisonChoice
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';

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

  const { u } = loadUserscriptVmHarness();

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
