import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAT_MODEL_OPTIONS,
  DEFAULT_CHAT_MODEL_ID,
  MAX_CHAT_HISTORY_TURNS,
  MAX_CHAT_SERVER_MESSAGE_CHARS,
  computeChatUsageMetrics,
  estimateTextTokens,
  getChatModelOption,
  normalizeChatModelId
} from './chat-models-and-usage';

test('normalizeChatModelId and getChatModelOption validate selectable models cleanly', () => {
  assert.equal(normalizeChatModelId(undefined), DEFAULT_CHAT_MODEL_ID);
  assert.equal(normalizeChatModelId('  gemini-3.5-flash-lite  '), 'gemini-3.5-flash-lite');
  assert.equal(normalizeChatModelId('gemini-3.8-flash'), 'gemini-3.8-flash');
  assert.equal(normalizeChatModelId('deprecated-or-unknown'), DEFAULT_CHAT_MODEL_ID);

  assert.equal(CHAT_MODEL_OPTIONS.length, 3);
  const lite = getChatModelOption('gemini-3.5-flash-lite');
  assert.equal(lite.id, 'gemini-3.5-flash-lite');
  assert.equal(lite.requestBudgetTokens, 10000);
  const balanced = getChatModelOption('gemini-3.8-flash');
  assert.equal(balanced.requestBudgetTokens, 16000);
});

test('estimateTextTokens returns 0 for empty input and handles Latin & CJK text', () => {
  assert.equal(estimateTextTokens(''), 0);
  assert.equal(estimateTextTokens('   \n\t '), 0);
  assert.equal(estimateTextTokens(null), 0);
  assert.equal(estimateTextTokens('Hi'), 1);
  // 16 ASCII chars -> ceil(16 / 4) = 4
  assert.equal(estimateTextTokens('Hello world test'), 4);
  // 4 CJK chars -> 4 tokens
  assert.equal(estimateTextTokens('你好世界'), 4);
  // Mixed CJK + ASCII
  assert.equal(estimateTextTokens('你好 world'), 4);
});

test('computeChatUsageMetrics measures draft, history window cap, optional video context, and warning levels', () => {
  const emptyMetrics = computeChatUsageMetrics({
    draftText: '',
    systemInstruction: 'You are concise.',
    historyMessages: [],
    includeVideoContext: false,
    videoContext: null,
    modelId: 'gemini-helium'
  });

  assert.equal(emptyMetrics.draftChars, 0);
  assert.equal(emptyMetrics.draftTokens, 0);
  assert.equal(emptyMetrics.draftOverLimit, false);
  assert.equal(emptyMetrics.contextChars, 0);
  assert.equal(emptyMetrics.contextTokens, 0);
  assert.equal(emptyMetrics.historyTurnsIncluded, 0);
  assert.equal(emptyMetrics.level, 'normal');
  assert.equal(emptyMetrics.statusLabel, 'Ready');

  // With video context + mixed valid/error history (>24 turns trimmed to latest 24)
  const history = Array.from({ length: MAX_CHAT_HISTORY_TURNS + 6 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'model') as 'user' | 'model',
    content: 'A'.repeat(400),
    error: i === 29 // one error message excluded
  }));
  const withContext = computeChatUsageMetrics({
    draftText: 'Explain key tradeoffs cleanly.',
    systemInstruction: 'Be helpful.',
    historyMessages: history,
    includeVideoContext: true,
    videoContext: {
      title: 'RISC-V Architecture',
      channel: 'Tech Frontier',
      summary: 'S'.repeat(4000)
    },
    modelId: 'gemini-3.5-flash-lite'
  });

  assert.equal(withContext.historyTurnsIncluded, MAX_CHAT_HISTORY_TURNS);
  assert.equal(withContext.draftChars, 'Explain key tradeoffs cleanly.'.length);
  assert.ok(withContext.contextTokens > 900);
  assert.ok(withContext.totalPromptTokens > 3000);
  assert.equal(withContext.budgetTokens, 10000);

  // Toggling includeVideoContext off zeroes context chars/tokens immediately
  const withoutContext = computeChatUsageMetrics({
    draftText: 'Explain key tradeoffs cleanly.',
    systemInstruction: 'Be helpful.',
    historyMessages: history,
    includeVideoContext: false,
    videoContext: {
      title: 'RISC-V Architecture',
      channel: 'Tech Frontier',
      summary: 'S'.repeat(4000)
    },
    modelId: 'gemini-3.5-flash-lite'
  });
  assert.equal(withoutContext.contextChars, 0);
  assert.equal(withoutContext.contextTokens, 0);
  assert.ok(withoutContext.totalPromptTokens < withContext.totalPromptTokens);

  // Draft exceeding server limit sets critical + Over limit cleanly
  const overLimit = computeChatUsageMetrics({
    draftText: 'X'.repeat(MAX_CHAT_SERVER_MESSAGE_CHARS + 50),
    modelId: 'gemini-3.8-flash'
  });
  assert.equal(overLimit.draftOverLimit, true);
  assert.equal(overLimit.draftPct, 100);
  assert.equal(overLimit.level, 'critical');
  assert.equal(overLimit.statusLabel, 'Over limit');
});
