import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  prepareChatMessageForSpeech,
  isMessageTtsActive,
  resolveMessageTtsAriaLabel,
  resolveMessageTtsButtonTitle,
  createSpeechUtterance
} from './chat-message-tts';

test('prepareChatMessageForSpeech cleans markdown, math, and links for natural speech', () => {
  const input = `### Reducing Tail Latency

Here are the key takeaways:
- Cache **transcript** at $100^\\circ\\text{C}$ to $87^\\circ\\text{C}$
- Visit https://example.com/docs for details

| Method | Latency |
| --- | --- |
| Edge | 42ms |
| Origin | 310ms |

> Note: Perceived latency improves dramatically.`;

  const spoken = prepareChatMessageForSpeech(input);

  assert.ok(!spoken.includes('###'));
  assert.ok(!spoken.includes('**'));
  assert.ok(!spoken.includes('https://'));
  assert.ok(!spoken.includes('| --- |'));
  assert.ok(spoken.includes('Reducing Tail Latency'));
  assert.ok(spoken.includes('100°C to 87°C'));
  assert.ok(spoken.includes('Edge, 42ms'));
  assert.ok(spoken.includes('Perceived latency improves'));
});

test('prepareChatMessageForSpeech handles short snippets and multi-line code blocks gracefully', () => {
  const shortCode = 'Check this:\n```ts\nconst x = 42;\n```';
  const spokenShort = prepareChatMessageForSpeech(shortCode);
  assert.ok(spokenShort.includes('ts snippet: const x = 42;'));

  const longCode = 'Here is the worker:\n```javascript\nfunction work() {\n  const a = 1;\n  const b = 2;\n  return a + b;\n}\n```';
  const spokenLong = prepareChatMessageForSpeech(longCode);
  assert.ok(spokenLong.includes('javascript block with 5 lines.'));
});

test('prepareChatMessageForSpeech respects maxChars limit without throwing', () => {
  const longText = 'Word '.repeat(200);
  const spoken = prepareChatMessageForSpeech(longText, { maxChars: 50 });
  assert.ok(spoken.length <= 50);
});

test('isMessageTtsActive returns true only for matching active message', () => {
  assert.equal(isMessageTtsActive('msg-1', 'playing', 'msg-1'), true);
  assert.equal(isMessageTtsActive('msg-1', 'paused', 'msg-1'), true);
  assert.equal(isMessageTtsActive('msg-1', 'idle', 'msg-1'), false);
  assert.equal(isMessageTtsActive('msg-1', 'playing', 'msg-2'), false);
  assert.equal(isMessageTtsActive(null, 'playing', 'msg-1'), false);
  assert.equal(isMessageTtsActive(undefined, 'playing', 'msg-1'), false);
});

test('resolveMessageTtsAriaLabel and resolveMessageTtsButtonTitle reflect playback state and role', () => {
  assert.equal(resolveMessageTtsAriaLabel(false, 'model'), 'Read reply aloud (TTS)');
  assert.equal(resolveMessageTtsAriaLabel(true, 'model'), 'Stop reading reply aloud');
  assert.equal(resolveMessageTtsAriaLabel(false, 'user'), 'Read prompt aloud (TTS)');
  assert.equal(resolveMessageTtsAriaLabel(true, 'user'), 'Stop reading prompt aloud');

  assert.equal(resolveMessageTtsButtonTitle(false, 'model'), 'Read reply aloud');
  assert.equal(resolveMessageTtsButtonTitle(true, 'model'), 'Stop reading aloud');
  assert.equal(resolveMessageTtsButtonTitle(false, 'user'), 'Read prompt aloud');
  assert.equal(resolveMessageTtsButtonTitle(true, 'user'), 'Stop reading aloud');
});

test('createSpeechUtterance creates and bounds utterance parameters', () => {
  // Mock window SpeechSynthesisUtterance if not in browser
  class MockUtterance {
    text: string;
    rate = 1.0;
    pitch = 1.0;
    volume = 1.0;
    voice: any = null;
    constructor(t: string) {
      this.text = t;
    }
  }

  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {
    SpeechSynthesisUtterance: MockUtterance
  };

  try {
    const utt = createSpeechUtterance('Test utterance', { rate: 1.5, pitch: 1.2, volume: 0.8 });
    assert.ok(utt);
    assert.equal(utt.text, 'Test utterance');
    assert.equal(utt.rate, 1.5);
    assert.equal(utt.pitch, 1.2);
    assert.equal(utt.volume, 0.8);

    // Empty text returns null
    assert.equal(createSpeechUtterance('   '), null);

    // Bounds rate (0.5 to 2.5) and pitch (0.5 to 2.0)
    const clamped = createSpeechUtterance('Clamped text', { rate: 10, pitch: 0.1 });
    assert.equal(clamped.rate, 2.5);
    assert.equal(clamped.pitch, 0.5);
  } finally {
    (globalThis as any).window = prevWindow;
  }
});
