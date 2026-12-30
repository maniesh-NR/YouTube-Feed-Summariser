import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  validateSentencePlaybackInput,
  isTtsPlaybackSessionCurrent,
  classifySpeechSynthesisError,
  resolveVoiceInputCapability,
  classifyVoiceRecognitionError
} from '../userscript-helpers';
import {
  loadUserscriptVmHarness
} from './vm-harness';

test('98. F-08 & F-06 pure helpers validate sentence bounds, session currency, error classification, and voice capability + AUD-08 parity', () => {
  // 1. validateSentencePlaybackInput
  assert.deepEqual(validateSentencePlaybackInput([], 0), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(null, 0), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['Hello.'], -1), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['Hello.'], 1), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['Hello.'], Number.NaN), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['   ', '\n'], 0), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(
    validateSentencePlaybackInput(['First.', ' Second. ', 'Third!'], 1),
    { valid: true, startIndex: 1, remainingText: 'Second. Third!' }
  );

  // 2. isTtsPlaybackSessionCurrent
  const uttA = { id: 'a' };
  const uttB = { id: 'b' };
  const audA = { id: 'audA' };
  const audB = { id: 'audB' };
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: false, utterance: uttA, activeUtterance: uttA }), true);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: true, utterance: uttA, activeUtterance: uttA }), false);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 2, activeSessionId: 3, closed: false, utterance: uttA, activeUtterance: uttA }), false);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: false, utterance: uttA, activeUtterance: uttB }), false);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: false, audioEl: audA, activeAudioEl: audB }), false);

  // 3. classifySpeechSynthesisError
  assert.equal(classifySpeechSynthesisError({ error: 'canceled' }).isCancellation, true);
  assert.equal(classifySpeechSynthesisError({ error: 'interrupted' }).isCancellation, true);
  const notAllowedSpeech = classifySpeechSynthesisError({ error: 'not-allowed' });
  assert.equal(notAllowedSpeech.isCancellation, false);
  assert.match(notAllowedSpeech.message, /autoplay policy/i);
  assert.match(classifySpeechSynthesisError({ error: 'synthesis-unavailable' }).message, /unavailable/i);

  // 4. resolveVoiceInputCapability
  const capGemini = resolveVoiceInputCapability({ engine: 'gemini', hasSpeechRecognition: true });
  assert.equal(capGemini.available, false);
  assert.equal(capGemini.reason, 'gemini_not_implemented');
  assert.match(capGemini.message, /not yet implemented/i);

  const capUnsupported = resolveVoiceInputCapability({ engine: 'browser', hasSpeechRecognition: false });
  assert.equal(capUnsupported.available, false);
  assert.equal(capUnsupported.reason, 'speech_recognition_unsupported');
  assert.match(capUnsupported.message, /does not support Web Speech Recognition/i);

  const capReady = resolveVoiceInputCapability({ engine: 'browser', hasSpeechRecognition: true });
  assert.equal(capReady.available, true);
  assert.equal(capReady.reason, 'browser_ready');

  // 5. classifyVoiceRecognitionError
  assert.equal(classifyVoiceRecognitionError({ error: 'not-allowed' }).code, 'permission_denied');
  assert.equal(classifyVoiceRecognitionError({ error: 'audio-capture' }).code, 'audio_capture');
  assert.equal(classifyVoiceRecognitionError({ error: 'no-speech' }).code, 'no_speech');
  assert.equal(classifyVoiceRecognitionError({ error: 'network' }).code, 'network');
  const abortedRec = classifyVoiceRecognitionError({ error: 'aborted' });
  assert.equal(abortedRec.code, 'aborted');
  assert.equal(abortedRec.isCancellation, true);

  // 6. AUD-08 parity against userscript VM
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.validateSentencePlaybackInput(['One.', 'Two.'], 1))),
    validateSentencePlaybackInput(['One.', 'Two.'], 1)
  );
  assert.equal(
    u.isTtsPlaybackSessionCurrent({ sessionId: 4, activeSessionId: 5, closed: false }),
    false
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifySpeechSynthesisError({ error: 'not-allowed' }))),
    notAllowedSpeech
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveVoiceInputCapability({ engine: 'gemini', hasSpeechRecognition: false }))),
    capGemini
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifyVoiceRecognitionError({ error: 'audio-capture' }))),
    classifyVoiceRecognitionError({ error: 'audio-capture' })
  );
});

test('99. F-08: AI TTS Play->Stop->Play & Double Play abort pending XHR and ignore stale completions and audio/utterance callbacks', async () => {
  const ttsRequests: Array<{ text: string; abortCount: number; resolve: (b64: string) => void }> = [];
  const audioInstances: any[] = [];
  const spokenUtterances: any[] = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  class MockAudio {
    src: string;
    playbackRate = 1;
    volume = 1;
    currentTime = 0;
    duration = 12;
    paused = true;
    playCalls = 0;
    pauseCalls = 0;
    onended: (() => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    ontimeupdate: (() => void) | null = null;
    constructor(src = '') {
      this.src = src;
      audioInstances.push(this);
    }
    play() {
      this.playCalls += 1;
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.pauseCalls += 1;
      this.paused = true;
    }
    load() {}
  }

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      tts_voice: 'ai:Kore'
    },
    audioCtor: MockAudio,
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => {
        spokenUtterances.push(utt);
      },
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        const t = setTimeout(
          () => opts.onload?.({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.8-flash-tts' } } }) }),
          2
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        const bodyObj = JSON.parse(String(opts.data || '{}'));
        const reqText = bodyObj?.contents?.[0]?.parts?.[0]?.text || '';
        const item = {
          text: reqText,
          abortCount: 0,
          resolve: (b64: string) =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: b64 } }] } }]
              })
            })
        };
        ttsRequests.push(item);
        return {
          abort: () => {
            item.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 2);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const winA = new u.SummaryWindow('vid_f08_race', 'Race Video');
  winA.status = 'done';
  winA.text = 'First speech generation text.';

  // 1) Play -> Stop -> Play (different text so cache does not short-circuit)
  const pPlay1 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsRequests.length, 1);
  assert.equal(winA.ttsState, 'loading');

  winA.stopTts();
  assert.equal(ttsRequests[0].abortCount, 1, 'Stop must abort pending AI TTS XHR');
  assert.equal(winA.ttsState, 'idle');

  winA.text = 'Second active speech generation text.';
  const pPlay2 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsRequests.length, 2);

  // Late resolution of first cancelled request must NOT spawn Audio or alter active session
  ttsRequests[0].resolve(fakeWav);
  await pPlay1;
  assert.equal(audioInstances.length, 0, 'Cancelled first TTS completion must not create or play audio');

  // Active second request resolves cleanly
  ttsRequests[1].resolve(Buffer.from([9, 8, 7, 6]).toString('base64'));
  await pPlay2;
  assert.equal(audioInstances.length, 1);
  assert.equal(winA.ttsState, 'playing');
  const activeAudio1 = audioInstances[0];
  assert.equal(activeAudio1.playCalls, 1);

  // 2) Double Play while loading: start new text twice quickly
  winA.stopTts();
  winA.text = 'Double click first request.';
  const pDbl1 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  winA.text = 'Double click second request.';
  const pDbl2 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 4; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsRequests[2].abortCount, 1, 'Second Play must abort first pending TTS request');

  ttsRequests[2].resolve(fakeWav);
  await pDbl1;
  ttsRequests[3].resolve(Buffer.from([5, 5, 5, 5]).toString('base64'));
  await pDbl2;
  assert.equal(audioInstances.length, 2);
  const activeAudio2 = audioInstances[1];
  assert.equal(winA.ttsAudioEl, activeAudio2);

  // 3) Stale audio.onended / onerror from old activeAudio1 must NOT reset current activeAudio2
  const origEnded1 = activeAudio1.onended;
  const origErr1 = activeAudio1.onerror;
  assert.equal(origEnded1, null, 'stopTts must detach old audio.onended handler');
  assert.equal(origErr1, null, 'stopTts must detach old audio.onerror handler');
  assert.equal(winA.ttsState, 'playing');

  // Now switch to Web Speech and verify stale utterance callbacks are ignored
  winA.stopTts();
  winA.getTtsVoice = () => 'browser:Google US English';
  winA.text = 'First browser utterance.';
  await winA.startTts();
  const utt1 = spokenUtterances[0];
  const savedOnEnd1 = utt1.onend;

  winA.text = 'Second browser utterance.';
  await winA.startTts();
  const utt2 = spokenUtterances[1];
  assert.equal(utt1.onend, null, 'Detaches previous utterance handlers on restart');
  // Even if something kept a reference and invoked savedOnEnd1, session guard protects utt2:
  savedOnEnd1?.();
  assert.equal(winA.ttsState, 'playing', 'Stale utterance onend cannot reset newer session');
  assert.equal(winA.ttsUtterance, utt2);
  utt2.onend?.();
  assert.equal(winA.ttsState, 'idle');
});

test('100. F-08: Cross-window exclusivity, mode/source stop, rejected audio.play(), pause/resume errors & cue timer resume preservation', async () => {
  let rejectNextPlay = false;
  let throwPause = false;
  let throwResume = false;
  let cancelCount = 0;
  const audioInstances: any[] = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  class ControllableAudio {
    src: string;
    playbackRate = 1;
    volume = 1;
    currentTime = 0;
    duration = 10;
    pauseCount = 0;
    onended: (() => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    ontimeupdate: (() => void) | null = null;
    constructor(src = '') {
      this.src = src;
      audioInstances.push(this);
    }
    play() {
      if (rejectNextPlay) {
        rejectNextPlay = false;
        return Promise.reject(new Error('NotAllowedError: play() failed'));
      }
      return Promise.resolve();
    }
    pause() {
      this.pauseCount += 1;
    }
    load() {}
  }

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      tts_voice: 'ai:Kore'
    },
    audioCtor: ControllableAudio,
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: () => {},
      cancel: () => {
        cancelCount += 1;
      },
      pause: () => {
        if (throwPause) throw new Error('pause failed');
      },
      resume: () => {
        if (throwResume) throw new Error('resume failed');
      }
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          opts.onload?.({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.8-flash-tts' } } }) });
          return;
        }
        if (url.includes(':generateContent')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: fakeWav } }] } }]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 2);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const win1 = new u.SummaryWindow('vid_f08_w1', 'Win 1');
  const win2 = new u.SummaryWindow('vid_f08_w2', 'Win 2');
  win1.status = 'done';
  win1.text = 'Window one unique AI audio sample.';
  win2.status = 'done';
  win2.text = 'Window two unique AI audio sample.';

  // 1) Cross-window AI audio exclusivity
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  const audio1 = win1.ttsAudioEl;
  assert.ok(audio1);

  await win2.startTts();
  assert.equal(win2.ttsState, 'playing');
  assert.equal(win1.ttsState, 'idle', 'Starting TTS in window 2 must stop window 1 TTS');
  assert.equal(win1.ttsAudioEl, null);
  assert.ok(audio1.pauseCount >= 1, 'Previous window audio element must be paused');

  // 2) Mode switch & source switch stop TTS cleanly
  win2.mode = 'transcript';
  win2.onModeOrSourceChanged();
  assert.equal(win2.ttsState, 'idle', 'Mode change must stop active TTS');

  // 3) Rejected audio.play() transitions to idle cleanly without dangling state
  win1.text = 'Rejected play unique text.';
  rejectNextPlay = true;
  await win1.startTts();
  assert.equal(win1.ttsState, 'idle', 'Rejected audio.play() must reset ttsState to idle');
  assert.equal(win1.ttsAudioEl, null, 'Rejected audio.play() must clear ttsAudioEl');

  // 4) Pause & resume failures handle exceptions cleanly
  win1.getTtsVoice = () => 'browser:Google US English';
  win1.mode = 'transcript';
  win1.text = '[00:05] First segment speech line.\n[00:40] Second segment speech line.\n[01:20] Final summary point.';
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  assert.ok(win1._ttsProgressState && win1._ttsProgressState.transcriptCues.length === 3);

  // Pause normally, wait briefly, resume and verify cue progress state & interval are restored
  win1.pauseTts();
  assert.equal(win1.ttsState, 'paused');
  assert.equal(win1.ttsProgressTimer, null, 'Pause clears progress interval');
  assert.ok(typeof win1._ttsProgressState.elapsedBeforePauseMs === 'number');
  win1._ttsProgressState.elapsedBeforePauseMs = 1800;
  win1.resumeTts();
  assert.equal(win1.ttsState, 'playing');
  assert.ok(win1.ttsProgressTimer !== null, 'Resume restores transcript cue progress timer');
  assert.equal(win1._ttsProgressState.elapsedBeforePauseMs, 1800, 'Resume preserves pre-pause elapsed progress');

  // Simulate speechSynthesis.pause throwing -> recovers safely to idle
  throwPause = true;
  win1.pauseTts();
  assert.equal(win1.ttsState, 'idle');
  assert.equal(win1.ttsProgressTimer, null);
  throwPause = false;

  // Simulate speechSynthesis.resume throwing -> recovers safely to idle
  await win1.startTts();
  win1.pauseTts();
  throwResume = true;
  win1.resumeTts();
  assert.equal(win1.ttsState, 'idle');
  assert.equal(win1.ttsProgressTimer, null);
  throwResume = false;
  assert.ok(cancelCount > 0);
});

test('101. F-08: speakFromSentence validates inputs, stops previous speech, ranks voices, guards callbacks, and cleans up timers', () => {
  const spoken: any[] = [];
  let cancelCalls = 0;

  const vmEnv = loadUserscriptVmHarness({
    speechSynthesis: {
      getVoices: () => [
        { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true },
        { name: 'Google US English', lang: 'en-US', localService: false }
      ],
      speak: (utt: any) => {
        spoken.push(utt);
      },
      cancel: () => {
        cancelCalls += 1;
      }
    }
  });

  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_f08_sfs', 'Sentence Playback');
  win.status = 'done';
  win.text = 'Sentence one. Sentence two.';

  // Invalid inputs must not speak
  win.speakFromSentence([], 0);
  win.speakFromSentence(['Valid.'], 5);
  win.speakFromSentence(['Valid.'], -1);
  win.speakFromSentence(['Valid.'], Number.NaN);
  win.speakFromSentence(['   '], 0);
  assert.equal(spoken.length, 0, 'Invalid sentence inputs must not invoke speechSynthesis.speak');
  assert.equal(win.ttsState, 'idle');

  // Valid invocation ranks Google voice above Microsoft Desktop
  win.speakFromSentence(['First sentence.', 'Second sentence.', 'Third sentence.'], 1);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'Second sentence. Third sentence.');
  assert.equal(spoken[0].voice.name, 'Google US English');
  assert.equal(win.ttsState, 'playing');

  // Closed window or error cleanup clears state & detaches handlers
  const activeUtt = spoken[0];
  activeUtt.onerror({ error: 'synthesis-failed' });
  assert.equal(win.ttsState, 'idle');
  assert.equal(win.ttsUtterance, null);
  assert.equal(activeUtt.onend, null);
  assert.equal(activeUtt.onerror, null);
  assert.ok(cancelCalls >= 1);
});

