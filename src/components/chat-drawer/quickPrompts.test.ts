import assert from 'node:assert/strict';
import test from 'node:test';
import { getChatQuickPromptChips } from './quickPrompts.ts';

test('getChatQuickPromptChips returns video-specific prompts when context is active', () => {
  const chips = getChatQuickPromptChips(true);
  assert.equal(chips.length, 4);
  assert.ok(chips.some((c) => /summary|video/i.test(c.prompt)));
  const ids = new Set(chips.map((c) => c.id));
  assert.equal(ids.size, chips.length);
});

test('getChatQuickPromptChips returns general prompts when no video context is attached', () => {
  const chips = getChatQuickPromptChips(false);
  assert.equal(chips.length, 4);
  assert.ok(chips.every((c) => c.label.length > 0 && c.prompt.length > 10));
  assert.notEqual(chips[0].id, getChatQuickPromptChips(true)[0].id);
});
