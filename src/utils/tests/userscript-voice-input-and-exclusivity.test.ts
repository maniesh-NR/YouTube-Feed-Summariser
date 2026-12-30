import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  resolveExclusiveMediaStopTargets,
  splitTextIntoTtsSentences,
  computeSteppedTtsSentenceIndex,
  recalculateTtsProgressOnRateChange,
  resolveVoiceResultLifecycle
} from '../userscript-helpers';
import {
  loadUserscriptVmHarness
} from './vm-harness';

test('102. F-06: Truthful Voice Input rejects Gemini/unsupported/denied/error states with zero fabricated text and cleans up on Close and Mode changes', () => {
  const recInstances: any[] = [];
  let throwOnStart = false;

  class MockSpeechRecognition {
    continuous = false;
    interimResults = false;
    lang = '';
    aborted = false;
    stopped = false;
    onresult: ((e: any) => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    onend: (() => void) | null = null;
    constructor() {
      recInstances.push(this);
    }
    start() {
      if (throwOnStart) {
        throw new Error('not-allowed');
      }
    }
    abort() {
      this.aborted = true;
    }
    stop() {
      this.stopped = true;
    }
  }

  const vmEnv = loadUserscriptVmHarness({
    speechRecognitionCtor: MockSpeechRecognition
  });
  const { u, win: browserWin, makeStub } = vmEnv;
  const sumWin = new u.SummaryWindow('vid_f06', 'Voice Truth Test');
  sumWin.status = 'done';
  sumWin.text = 'Summary content for podcast and follow-up voice tests.';
  const ta = makeStub('textarea');
  const micBtn = makeStub('button');
  const podInput = makeStub('input');
  const podMicBtn = makeStub('button');
  const submittedQueries: any[] = [];
  sumWin.submitPodcastInteraction = (q: string, opts: any) => {
    submittedQueries.push({ q, opts });
  };

  // 1. Gemini engine: never inserts sample text or submits podcast question
  u.setVoiceInputEngine('gemini');
  sumWin.toggleVoiceInput(micBtn, ta);
  assert.equal(ta.value, '', 'Gemini mode must not insert fabricated composer text');
  assert.equal(sumWin._isListening, false);
  assert.equal(micBtn.getAttribute('data-voice-reason'), 'gemini_not_implemented');
  assert.equal(micBtn.getAttribute('aria-disabled'), 'true');
  assert.equal(recInstances.length, 0, 'Gemini mode must not start SpeechRecognition');

  sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
  assert.equal(podInput.value, '', 'Gemini mode must not populate podcast draft');
  assert.equal(submittedQueries.length, 0, 'Gemini mode must not auto-submit podcast interaction');

  // 2. Unsupported browser (no SpeechRecognition)
  u.setVoiceInputEngine('browser');
  const savedRec = browserWin.SpeechRecognition;
  delete browserWin.SpeechRecognition;
  sumWin.toggleVoiceInput(micBtn, ta);
  assert.equal(ta.value, '', 'Unsupported browser must not insert fabricated text');
  assert.equal(micBtn.getAttribute('data-voice-reason'), 'speech_recognition_unsupported');
  sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
  assert.equal(submittedQueries.length, 0, 'Unsupported browser must not auto-submit podcast interaction');
  browserWin.SpeechRecognition = savedRec;

  // 3. Permission denial & hardware errors (not-allowed, audio-capture, no-speech, network, start() throw)
  for (const errCode of ['not-allowed', 'audio-capture', 'no-speech', 'network']) {
    sumWin.toggleVoiceInput(micBtn, ta);
    assert.equal(sumWin._isListening, true);
    const rec = recInstances[recInstances.length - 1];
    rec.onerror({ error: errCode });
    assert.equal(sumWin._isListening, false);
    assert.equal(ta.value, '', `Error "${errCode}" must not insert fabricated composer text`);

    sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
    const podRec = recInstances[recInstances.length - 1];
    podRec.onerror({ error: errCode });
    assert.equal(sumWin._podcastListening, false);
    assert.equal(submittedQueries.length, 0, `Podcast error "${errCode}" must not auto-submit`);
  }

  throwOnStart = true;
  sumWin.toggleVoiceInput(micBtn, ta);
  assert.equal(sumWin._isListening, false);
  assert.equal(ta.value, '', 'Synchronous start() throw must not insert fabricated text');
  throwOnStart = false;

  // 4. Stale recognition callbacks after Stop / Mode switch / Close are ignored
  sumWin.toggleVoiceInput(micBtn, ta);
  const abortedRec = recInstances[recInstances.length - 1];
  sumWin.onModeOrSourceChanged();
  assert.equal(abortedRec.aborted, true, 'Mode change must abort active recognition');
  assert.equal(sumWin._isListening, false);
  abortedRec.onresult?.({ results: [[{ transcript: 'Stale transcript after mode switch' }]] });
  assert.equal(ta.value, '', 'Stale recognition result after abort must be ignored');

  // 5. Real Web Speech Recognition inserts ONLY trimmed transcript (composer & podcast)
  sumWin.toggleVoiceInput(micBtn, ta);
  const liveRec = recInstances[recInstances.length - 1];
  liveRec.onresult?.({ results: [[{ transcript: '   Real spoken question about sodium ions   ' }]] });
  liveRec.onend?.();
  assert.equal(ta.value, 'Real spoken question about sodium ions');
  assert.equal(sumWin._isListening, false);

  sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
  const livePodRec = recInstances[recInstances.length - 1];
  livePodRec.onresult?.({ results: [[{ transcript: '  Why use solid electrolytes?  ' }]] });
  livePodRec.onend?.();
  assert.equal(podInput.value, 'Why use solid electrolytes?');
  assert.equal(submittedQueries.length, 1);
  assert.equal(submittedQueries[0].q, 'Why use solid electrolytes?');
  assert.equal(submittedQueries[0].opts?.isVoice, true);

  // Close aborts active recording
  sumWin.toggleVoiceInput(micBtn, ta);
  const closeRec = recInstances[recInstances.length - 1];
  sumWin.close();
  assert.equal(closeRec.aborted, true, 'Window close must abort active recognition');
});

test('103. F-06 & F-08 contract checks: zero __yt_mock_voice_text fallback in production files and truthful Settings labels', () => {
  const userscriptSrc = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const simAudioDir = path.resolve(process.cwd(), 'src/hooks/sim-audio');
  const simAudioFiles = fs.existsSync(simAudioDir)
    ? fs.readdirSync(simAudioDir).map((f) => fs.readFileSync(path.join(simAudioDir, f), 'utf8')).join('\n')
    : '';
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimTtsAndPodcastAudio.ts'), 'utf8') +
    '\n' +
    simAudioFiles;
  const settingsDir = path.resolve(process.cwd(), 'src/components/settings');
  const settingsFiles = fs.existsSync(settingsDir)
    ? fs.readdirSync(settingsDir).map((f) => fs.readFileSync(path.join(settingsDir, f), 'utf8')).join('\n')
    : '';
  const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8') + '\n' + settingsFiles;
  const summaryWindowDir = path.resolve(process.cwd(), 'src/components/summary-window');
  const summaryWindowFiles = fs.existsSync(summaryWindowDir)
    ? fs.readdirSync(summaryWindowDir).map((f) => fs.readFileSync(path.join(summaryWindowDir, f), 'utf8')).join('\n')
    : '';
  const floatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') + '\n' + summaryWindowFiles;
  const podSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PodcastStudioPanel.tsx'), 'utf8');

  assert.equal(userscriptSrc.includes('__yt_mock_voice_text'), false, 'Userscript must not read __yt_mock_voice_text');
  assert.equal(appSrc.includes('__yt_mock_voice_text'), false, 'Simulator App.tsx must not read __yt_mock_voice_text');
  assert.equal(userscriptSrc.includes('Voice transcribed with gemini-3.5-transcribe'), false, 'Userscript must not fake Gemini transcription toasts');
  assert.equal(appSrc.includes('Voice transcribed with gemini-3.5-transcribe'), false, 'Simulator must not fake Gemini transcription toasts');
  assert.equal(userscriptSrc.includes('Gemini Audio Transcribe (Not yet implemented)'), true, 'Userscript settings clearly label Gemini voice option as not yet implemented');
  assert.equal(settingsSrc.includes('Gemini Audio Transcribe (Not yet implemented)'), true, 'Simulator SettingsModal clearly labels Gemini voice option as not yet implemented');
  assert.equal(floatSrc.includes('data-voice-reason'), true, 'Simulator composer mic button exposes truthful voice capability metadata');
  assert.equal(podSrc.includes('data-voice-reason'), true, 'Simulator podcast mic button exposes truthful voice capability metadata');
  assert.equal(appSrc.includes('ttsRunSeqRef') && appSrc.includes('ttsDelayTimerRef'), true, 'Simulator App.tsx guards delayed TTS timers and session tokens');
});

test('104. 3C-R1 pure helpers validate exclusive media targets, sentence stepping, rate recalculation, and voice lifecycle + AUD-08 parity', () => {
  // 1. resolveExclusiveMediaStopTargets
  const winSnap = [
    { id: 'w1', hasActiveTts: true, hasActivePodcast: true },
    { id: 'w2', hasActiveTts: true, hasActivePodcast: false },
    { id: 'w3', hasActiveTts: false, hasActivePodcast: true },
    { id: 'w4', hasActiveTts: false, hasActivePodcast: false }
  ];
  assert.deepEqual(resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'tts', windows: winSnap }), {
    stopSelfTts: false,
    stopSelfPodcast: true,
    stopOtherTtsIds: ['w2'],
    stopOtherPodcastIds: ['w3']
  });
  assert.deepEqual(resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'podcast', windows: winSnap }), {
    stopSelfTts: true,
    stopSelfPodcast: false,
    stopOtherTtsIds: ['w2'],
    stopOtherPodcastIds: ['w3']
  });

  // 2. splitTextIntoTtsSentences
  assert.deepEqual(splitTextIntoTtsSentences(''), []);
  assert.deepEqual(splitTextIntoTtsSentences('   \n '), []);
  assert.deepEqual(
    splitTextIntoTtsSentences('First claim here. Is second real? Yes! Final fragment'),
    ['First claim here.', 'Is second real?', 'Yes!', 'Final fragment']
  );

  // 3. computeSteppedTtsSentenceIndex
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 0, currentIndex: 2, delta: 1 }), { valid: false, targetIndex: 0 });
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 4, currentIndex: 0, delta: -1 }), { valid: true, targetIndex: 0 });
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 4, currentIndex: 1, delta: 1 }), { valid: true, targetIndex: 2 });
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 4, currentIndex: 3, delta: 1 }), { valid: true, targetIndex: 3 });

  // 4. recalculateTtsProgressOnRateChange (playing vs paused + clamping)
  const playingRecalc = recalculateTtsProgressOnRateChange({
    totalChars: 1400, // 100s at 1x = 100000ms
    previousRate: 1.0,
    nextRate: 2.0,
    elapsedBeforePauseMs: 25000,
    segmentStartedAt: 10000,
    nowMs: 35000, // +25000ms = 50000ms elapsed = 50% of 100000ms
    isPlaying: true
  });
  assert.equal(playingRecalc.previousRate, 1.0);
  assert.equal(playingRecalc.nextRate, 2.0);
  assert.ok(Math.abs(playingRecalc.progressFraction - 0.5) < 0.001);
  assert.equal(playingRecalc.estMs, 50000);
  assert.ok(Math.abs(playingRecalc.elapsedBeforePauseMs - 25000) < 1);
  assert.equal(playingRecalc.segmentStartedAt, 35000);

  const pausedRecalc = recalculateTtsProgressOnRateChange({
    totalChars: 1400,
    previousRate: 2.0,
    nextRate: 1.0,
    elapsedBeforePauseMs: 25000, // 50% of 50000ms
    segmentStartedAt: 0,
    nowMs: 99999,
    isPlaying: false
  });
  assert.ok(Math.abs(pausedRecalc.progressFraction - 0.5) < 0.001);
  assert.equal(pausedRecalc.estMs, 100000);
  assert.ok(Math.abs(pausedRecalc.elapsedBeforePauseMs - 50000) < 1);
  assert.equal(pausedRecalc.segmentStartedAt, 0);

  // 5. resolveVoiceResultLifecycle
  assert.deepEqual(resolveVoiceResultLifecycle({ continuous: false, transcript: '  Hello AI  ' }), {
    transcript: 'Hello AI',
    hasTranscript: true,
    shouldFinalizeListening: true
  });
  assert.deepEqual(resolveVoiceResultLifecycle({ continuous: true, transcript: '  Interim  ' }), {
    transcript: 'Interim',
    hasTranscript: true,
    shouldFinalizeListening: false
  });
  assert.deepEqual(resolveVoiceResultLifecycle({ continuous: false, transcript: '   ' }), {
    transcript: '',
    hasTranscript: false,
    shouldFinalizeListening: true
  });

  // 6. AUD-08 parity against userscript VM exports
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'tts', windows: winSnap }))),
    resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'tts', windows: winSnap })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.splitTextIntoTtsSentences('One. Two! Three?'))),
    splitTextIntoTtsSentences('One. Two! Three?')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.computeSteppedTtsSentenceIndex({ sentenceCount: 5, currentIndex: 2, delta: -1 }))),
    computeSteppedTtsSentenceIndex({ sentenceCount: 5, currentIndex: 2, delta: -1 })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.recalculateTtsProgressOnRateChange({
      totalChars: 1400,
      previousRate: 1.0,
      nextRate: 1.5,
      elapsedBeforePauseMs: 10000,
      segmentStartedAt: 0,
      nowMs: 20000,
      isPlaying: false
    }))),
    recalculateTtsProgressOnRateChange({
      totalChars: 1400,
      previousRate: 1.0,
      nextRate: 1.5,
      elapsedBeforePauseMs: 10000,
      segmentStartedAt: 0,
      nowMs: 20000,
      isPlaying: false
    })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveVoiceResultLifecycle({ continuous: false, transcript: '  Test  ' }))),
    resolveVoiceResultLifecycle({ continuous: false, transcript: '  Test  ' })
  );
});

test('105. 3C-AUD-01: Userscript enforces single-active-audio exclusivity across TTS and Podcast in same and sibling windows', async () => {
  const spokenUtterances: any[] = [];
  let cancelCount = 0;

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      podcast_synthesis_mode: 'webspeech',
      tts_voice: 'browser:Google US English'
    },
    speechSynthesis: {
      getVoices: () => [
        { name: 'Google US English', lang: 'en-US', localService: false },
        { name: 'Google UK English Male', lang: 'en-GB', localService: false }
      ],
      speak: (utt: any) => {
        spokenUtterances.push(utt);
      },
      cancel: () => {
        cancelCount += 1;
      },
      pause: () => {},
      resume: () => {}
    }
  });

  const { u } = vmEnv;
  const win1 = new u.SummaryWindow('vid_3c_w1', 'Window One');
  const win2 = new u.SummaryWindow('vid_3c_w2', 'Window Two');
  win1.status = 'done';
  win1.mode = 'transcript';
  win1.text = '[00:05] Sentence one in window one.\n[00:15] Sentence two in window one.';
  win2.status = 'done';
  win2.text = 'Sentence one in window two. Sentence two in window two.';

  const makeEp = (tag: string) => ({
    title: `Podcast ${tag}`,
    hosts: [
      { id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Kore', pitch: 1.0, color: '#8ab4f8' },
      { id: 'h2', name: 'Sam', role: 'Co-Host', voiceName: 'Puck', pitch: 0.95, color: '#81c995' }
    ],
    turns: [
      { speaker: 'Alex', text: `Opening turn from ${tag}.`, pitch: 1.0 },
      { speaker: 'Sam', text: `Second turn from ${tag}.`, pitch: 0.95 }
    ]
  });
  win1.podcastEpisode = makeEp('One');
  win2.podcastEpisode = makeEp('Two');

  // 1) Start TTS in win1 -> start Podcast in win2 -> stops win1 TTS
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  const firstTtsUtt = win1.ttsUtterance;
  assert.ok(firstTtsUtt);

  await win2.playPodcastFromTurn(0);
  assert.equal(win2.podcastStatus, 'playing');
  assert.equal(win1.ttsState, 'idle', 'Starting sibling Podcast must stop active TTS in win1');
  assert.equal(win1.ttsUtterance, null);
  assert.equal(firstTtsUtt.onend, null, 'Stopped win1 utterance must detach handlers');

  // 2) Start Podcast in win1 -> stops sibling Podcast in win2 and detaches win2 podcastUtterance
  const win2PodUtt = win2.podcastUtterance;
  assert.ok(win2PodUtt);
  await win1.playPodcastFromTurn(0);
  assert.equal(win1.podcastStatus, 'playing');
  assert.equal(win2.podcastStatus, 'idle', 'Starting Podcast in win1 must stop sibling Podcast in win2');
  assert.equal(win2.podcastUtterance, null);
  assert.equal(win2PodUtt.onend, null);

  // 3) Start TTS in same window (win1) -> stops win1's own Podcast cleanly
  const win1PodUtt = win1.podcastUtterance;
  assert.ok(win1PodUtt);
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  assert.equal(win1.podcastStatus, 'idle', 'Starting TTS in same window must stop active Podcast');
  assert.equal(win1.podcastUtterance, null);
  assert.equal(win1PodUtt.onend, null);

  // 4) Pause TTS -> check startedAt zeroed -> resume TTS while win2 plays Podcast stops win2 Podcast
  win1.pauseTts();
  assert.equal(win1.ttsState, 'paused');
  assert.equal(win1._ttsProgressState.startedAt, 0, 'pauseTts must zero _ttsProgressState.startedAt');
  await win2.playPodcastFromTurn(0);
  assert.equal(win2.podcastStatus, 'playing');
  assert.equal(win1.ttsState, 'idle', 'Starting win2 Podcast must stop paused TTS in win1');

  // 5) speakFromSentence in win1 stops win2 Podcast
  await win1.speakFromSentence(['Sentence A.', 'Sentence B.'], 1);
  assert.equal(win1.ttsState, 'playing');
  assert.equal(win2.podcastStatus, 'idle', 'speakFromSentence must stop sibling Podcast');

  // 6) Mode change stops podcast & TTS
  await win1.playPodcastFromTurn(0);
  assert.equal(win1.podcastStatus, 'playing');
  win1.mode = 'summary';
  win1.onModeOrSourceChanged();
  assert.equal(win1.podcastStatus, 'idle');
  assert.equal(win1.podcastUtterance, null);
  assert.ok(cancelCount > 0);
  win1.close();
  win2.close();
});

