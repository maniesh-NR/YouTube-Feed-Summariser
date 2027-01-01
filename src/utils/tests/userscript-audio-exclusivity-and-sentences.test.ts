import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVmHarness } from './vm-harness';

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
