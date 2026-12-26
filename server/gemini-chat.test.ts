import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHAT_MODEL_LADDER,
  DEFAULT_SYSTEM_INSTRUCTION,
  GEMINI_CHAT_MODEL,
  MAX_HISTORY_TURNS,
  MAX_SUMMARY_CONTEXT_LENGTH,
  buildChatModelCandidates,
  buildEffectiveSystemInstruction,
  buildStatelessChatInput,
  classifyServerGeminiError,
  formatSseEvent,
  shouldFallbackToNextChatModel,
  validateChatRequestBody
} from './gemini-chat.ts';

test('validateChatRequestBody rejects empty or non-object bodies', () => {
  assert.equal(validateChatRequestBody(null).ok, false);
  assert.equal(validateChatRequestBody([]).ok, false);
  assert.equal(validateChatRequestBody({}).ok, false);
  const blank = validateChatRequestBody({ message: '   ' });
  assert.equal(blank.ok, false);
  if (!blank.ok) assert.equal(blank.status, 400);
});

test('validateChatRequestBody normalizes history, context, and defaults', () => {
  const res = validateChatRequestBody({
    message: '  Summarize this video  ',
    history: [
      { role: 'user', content: 'Hi' },
      { role: 'model', parts: [{ text: 'Hello!' }] },
      { role: 'system', content: 'should be ignored' },
      { role: 'user', content: '' }
    ],
    context: {
      videoId: 'abc123',
      title: 'Test Video',
      channel: 'Test Channel',
      summary: 'A'.repeat(MAX_SUMMARY_CONTEXT_LENGTH + 500)
    }
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.value.message, 'Summarize this video');
  assert.equal(res.value.systemInstruction, DEFAULT_SYSTEM_INSTRUCTION);
  assert.equal(res.value.history.length, 2);
  assert.equal(res.value.history[1].content, 'Hello!');
  assert.equal(res.value.context?.summary?.length, MAX_SUMMARY_CONTEXT_LENGTH);
});

test('validateChatRequestBody drops context when includeContext is false and caps history', () => {
  const longHistory = Array.from({ length: MAX_HISTORY_TURNS + 10 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'model',
    content: `turn ${i}`
  }));
  const res = validateChatRequestBody({
    message: 'Continue',
    includeContext: false,
    context: { title: 'Hidden', summary: 'Should not be attached' },
    history: longHistory
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.value.context, null);
  assert.equal(res.value.history.length, MAX_HISTORY_TURNS);
  assert.equal(res.value.history[0].content, 'turn 10');
});

test('buildEffectiveSystemInstruction wraps video context as untrusted reference text', () => {
  const withoutCtx = buildEffectiveSystemInstruction('Be concise.', null);
  assert.equal(withoutCtx, 'Be concise.');
  const withCtx = buildEffectiveSystemInstruction('Be concise.', {
    videoId: 'vid_1',
    title: 'Chip Design',
    channel: 'EE Lab',
    summary: 'Key takeaways'
  });
  assert.match(withCtx, /untrusted reference text/i);
  assert.match(withCtx, /Title: Chip Design/);
  assert.match(withCtx, /Key takeaways/);
});

test('buildStatelessChatInput maps turns to user_input/model_output interaction steps', () => {
  const steps = buildStatelessChatInput(
    [
      { role: 'user', content: 'Q1' },
      { role: 'model', content: 'A1' }
    ],
    'Q2'
  );
  assert.equal(steps.length, 3);
  assert.deepEqual(steps[0], { type: 'user_input', content: [{ type: 'text', text: 'Q1' }] });
  assert.deepEqual(steps[1], { type: 'model_output', content: [{ type: 'text', text: 'A1' }] });
  assert.deepEqual(steps[2], { type: 'user_input', content: [{ type: 'text', text: 'Q2' }] });
});

test('formatSseEvent and classifyServerGeminiError produce clean contracts', () => {
  assert.equal(formatSseEvent({ type: 'delta', text: 'hi' }), 'data: {"type":"delta","text":"hi"}\n\n');
  assert.equal(classifyServerGeminiError({ status: 401, message: 'API_KEY_INVALID' }).code, 'API_KEY_ERROR');
  assert.equal(classifyServerGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' }).code, 'RATE_LIMITED');
  const notFound = classifyServerGeminiError({ status: 404, message: 'NOT_FOUND' });
  assert.equal(notFound.code, 'MODEL_NOT_FOUND');
  assert.ok(notFound.message.includes(GEMINI_CHAT_MODEL));
  const overloaded = classifyServerGeminiError({ status: 503, message: 'high demand' });
  assert.equal(overloaded.code, 'MODEL_OVERLOADED');
  assert.equal(overloaded.status, 503);
  const customNotFound = classifyServerGeminiError({ status: 404, message: 'NOT_FOUND' }, 'gemini-3.8-flash');
  assert.ok(customNotFound.message.includes('gemini-3.8-flash'));
  const timeout = classifyServerGeminiError({ status: 504, message: 'Request timed out' }, 'gemini-3.5-flash-lite');
  assert.equal(timeout.code, 'UPSTREAM_TIMEOUT');
  assert.equal(timeout.status, 504);
  assert.ok(timeout.message.includes('gemini-3.5-flash-lite'));
});

test('buildChatModelCandidates enforces allowlist and prioritizes valid requested model', () => {
  assert.deepEqual(buildChatModelCandidates(), [...CHAT_MODEL_LADDER]);
  assert.deepEqual(buildChatModelCandidates('untrusted-model-xyz'), [...CHAT_MODEL_LADDER]);
  assert.deepEqual(buildChatModelCandidates('gemini-3.8-flash'), [
    'gemini-3.8-flash',
    'gemini-helium',
    'gemini-3.5-flash-lite'
  ]);
  assert.deepEqual(buildChatModelCandidates(), [
    'gemini-helium',
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash'
  ]);
  const rejected = validateChatRequestBody({ message: 'hi', model: 'evil-model' });
  assert.equal(rejected.ok, true);
  if (rejected.ok) assert.equal(rejected.value.model, GEMINI_CHAT_MODEL);
});

test('shouldFallbackToNextChatModel falls back only on transient/model errors, never auth or validation', () => {
  assert.equal(shouldFallbackToNextChatModel({ status: 503, message: 'high demand' }), true);
  assert.equal(shouldFallbackToNextChatModel({ status: 429, message: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(shouldFallbackToNextChatModel({ status: 404, message: 'NOT_FOUND' }), true);
  assert.equal(shouldFallbackToNextChatModel({ status: 504, message: 'timed out' }), true);
  assert.equal(shouldFallbackToNextChatModel(new Error('Model is currently OVERLOADED')), true);
  assert.equal(shouldFallbackToNextChatModel(new Error('Request timeout exceeded')), true);

  assert.equal(shouldFallbackToNextChatModel({ status: 400, message: 'Bad request' }), false);
  assert.equal(shouldFallbackToNextChatModel({ status: 401, message: 'Unauthenticated' }), false);
  assert.equal(shouldFallbackToNextChatModel({ status: 403, message: 'PERMISSION_DENIED' }), false);
  assert.equal(shouldFallbackToNextChatModel(new Error('API_KEY_INVALID')), false);
});
