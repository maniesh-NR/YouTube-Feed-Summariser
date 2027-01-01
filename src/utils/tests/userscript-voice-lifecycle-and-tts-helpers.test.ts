import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveTtsSpeechErrorDisplay,
  isPodcastPrefetchEntryInFlight,
  hasInFlightPodcastPrefetch,
  hasActiveWindowPodcastMedia,
  shouldPausePodcastForVoiceInput,
  resolveWindowKeyboardShortcut,
  resolveActiveTtsSourceText,
  computeTtsSentenceOffsets,
  findSentenceIndexForCharOffset
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';

test('107. 3C-AUD-04: Non-continuous SpeechRecognition finalizes listening onresult even if onend never fires, deduplicates results, and preserves continuous=true', () => {
  const recInstances: any[] = [];

  class HangingEndSpeechRecognition {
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
    start() {}
    abort() {
      this.aborted = true;
    }
    stop() {
      this.stopped = true;
    }
  }

  const vmEnv = loadUserscriptVmHarness({
    speechRecognitionCtor: HangingEndSpeechRecognition
  });
  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_3c_aud04', 'Voice Lifecycle');
  win.status = 'done';
  win.text = 'Voice test summary.';
  const ta = makeStub('textarea');
  const micBtn = makeStub('button');
  const podInput = makeStub('input');
  const podMicBtn = makeStub('button');
  const submitted: any[] = [];
  win.submitPodcastInteraction = (q: string, opts: any) => submitted.push({ q, opts });

  win.toggleVoiceInput(micBtn, ta);
  assert.equal(win._isListening, true);
  const rec1 = recInstances[0];
  assert.equal(rec1.continuous, false);
  const savedResult1 = rec1.onresult;

  savedResult1?.({ results: [[{ transcript: 'First capture' }]] });
  assert.equal(win._isListening, false, 'Non-continuous onresult must immediately finalize _isListening without waiting for onend');
  assert.equal(win._speechRecInstance, null);
  assert.equal(ta.value, 'First capture');
  assert.equal(rec1.onresult, null, 'Handlers must be detached on non-continuous finalization');

  savedResult1?.({ results: [[{ transcript: 'Duplicate late capture' }]] });
  assert.equal(ta.value, 'First capture');

  win.toggleVoiceInput(micBtn, ta);
  assert.equal(win._isListening, true);
  assert.equal(recInstances.length, 2, 'Next mic click starts a new session cleanly');
  const rec2 = recInstances[1];
  rec2.continuous = true;
  rec2.onresult?.({ results: [[{ transcript: 'Continued' }]] });
  assert.equal(win._isListening, true, 'continuous=true must stay listening after intermediate onresult');
  rec2.onend?.();
  assert.equal(win._isListening, false, 'continuous=true finalizes on onend');

  win.togglePodcastVoiceInput(podMicBtn, podInput);
  const podRec = recInstances[2];
  assert.equal(win._podcastListening, true);
  podRec.onresult?.({ results: [[{ transcript: 'Podcast voice question' }]] });
  assert.equal(win._podcastListening, false, 'Podcast mic must immediately clear _podcastListening onresult without onend');
  assert.equal(win._podcastSpeechRec, null);
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].q, 'Podcast voice question');

  win.close();
});

test('108. 3C-AUD-02: Simulator App.tsx integrates exclusivity, delay timers, rate recalculation, sentence stepping, utterance ownership, and unmount cleanup', () => {
  const simAudioDir = path.resolve(process.cwd(), 'src/hooks/sim-audio');
  const simAudioFiles = fs.existsSync(simAudioDir)
    ? fs.readdirSync(simAudioDir).map((f) => fs.readFileSync(path.join(simAudioDir, f), 'utf8')).join('\n')
    : '';
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimTtsAndPodcastAudio.ts'), 'utf8') +
    '\n' +
    simAudioFiles +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimVoiceAndPodcastGen.ts'), 'utf8');
  for (const symbol of [
    'resolveExclusiveMediaStopTargets',
    'splitTextIntoTtsSentences',
    'computeSteppedTtsSentenceIndex',
    'recalculateTtsProgressOnRateChange',
    'resolveVoiceResultLifecycle',
    'enforceExclusiveAudioStart',
    'isSimulatorTtsOwnedBy',
    'cancelSimulatorSpeechKeepPaused',
    'scheduleTtsRestart',
    'stepTtsSentence',
    'ttsDelayTimerRef',
    'ttsPendingRestartRef',
    'activePodcastUtteranceRef'
  ]) {
    assert.equal(appSrc.includes(symbol), true, `src/App.tsx must integrate ${symbol}`);
  }
});

test('109. Execution 3E pure helpers: TTS error policy, prefetch ownership, idle mic guard, podcast keyboard isolation, translated offsets + AUD-08 parity', () => {
  const canceledDisp = resolveTtsSpeechErrorDisplay({ errorOrEvent: { error: 'canceled' }, isCurrentSession: true });
  assert.equal(canceledDisp.shouldSurface, false);
  assert.equal(canceledDisp.isCancellation, true);

  const staleDisp = resolveTtsSpeechErrorDisplay({
    errorOrEvent: { error: 'synthesis-unavailable' },
    isCurrentSession: false
  });
  assert.equal(staleDisp.shouldSurface, false);

  const activeUnavailableDisp = resolveTtsSpeechErrorDisplay({
    errorOrEvent: { error: 'synthesis-unavailable' },
    isCurrentSession: true
  });
  assert.equal(activeUnavailableDisp.shouldSurface, true);
  assert.match(activeUnavailableDisp.toastMessage, /unavailable/i);

  const activeFailedDisp = resolveTtsSpeechErrorDisplay({
    errorOrEvent: { error: 'synthesis-failed' },
    isCurrentSession: true
  });
  assert.equal(activeFailedDisp.shouldSurface, true);

  const settledCache = new Map<string, any>([
    ['k1', { controller: { abort() {} }, waiters: 0, inFlight: false, settled: true, promise: Promise.resolve('data:audio/wav;base64,AA==') }]
  ]);
  assert.equal(isPodcastPrefetchEntryInFlight(settledCache.get('k1')), false);
  assert.equal(hasInFlightPodcastPrefetch(settledCache), false);
  assert.equal(
    hasActiveWindowPodcastMedia({
      podcastStatus: 'idle',
      audioWaitersCount: 0,
      podcastAudioPrefetch: settledCache
    }),
    false
  );

  const activeCache = new Map<string, any>([
    ['k1', { controller: { abort() {} }, waiters: 0, inFlight: true, settled: false, promise: Promise.resolve('data:audio/wav;base64,AA==') }]
  ]);
  assert.equal(isPodcastPrefetchEntryInFlight(activeCache.get('k1')), true);
  assert.equal(hasInFlightPodcastPrefetch(activeCache), true);
  assert.equal(
    hasActiveWindowPodcastMedia({
      podcastStatus: 'idle',
      audioWaitersCount: 0,
      podcastAudioPrefetch: activeCache
    }),
    true
  );

  assert.equal(shouldPausePodcastForVoiceInput('idle'), false);
  assert.equal(shouldPausePodcastForVoiceInput('paused'), false);
  assert.equal(shouldPausePodcastForVoiceInput('playing'), true);

  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'summary', key: ' ', code: 'Space' }),
    { target: 'tts', action: 'toggle', preventDefault: true }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: ' ', code: 'Space', hasPodcastEpisode: false }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowLeft', hasPodcastEpisode: true }),
    { target: 'podcast', action: 'step_turn', delta: -1, preventDefault: true }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowUp', hasPodcastEpisode: true }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: ']', hasPodcastEpisode: true }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'summary', key: ' ', code: 'Space', hasOpenDialog: true }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'summary', key: 'm', ctrlKey: true }),
    { target: 'none', preventDefault: false }
  );

  assert.equal(
    resolveActiveTtsSourceText({ text: 'Orig', translatedText: 'Trans', translationActive: true }),
    'Trans'
  );
  assert.equal(
    resolveActiveTtsSourceText({ text: 'Orig', translatedText: 'Trans', translationActive: false }),
    'Orig'
  );
  const full = 'Alpha one. Beta two. Gamma three.';
  const sents = ['Alpha one.', 'Beta two.', 'Gamma three.'];
  const offsets = computeTtsSentenceOffsets(full, sents);
  assert.deepEqual(offsets, [0, 11, 21]);
  assert.equal(findSentenceIndexForCharOffset(offsets, 0), 0);
  assert.equal(findSentenceIndexForCharOffset(offsets, 14), 1);
  assert.equal(findSentenceIndexForCharOffset(offsets, 25), 2);

  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveTtsSpeechErrorDisplay({ errorOrEvent: { error: 'synthesis-unavailable' }, isCurrentSession: true }))),
    activeUnavailableDisp
  );
  assert.equal(u.isPodcastPrefetchEntryInFlight({ inFlight: false, settled: true, waiters: 0 }), false);
  assert.equal(u.hasActiveWindowPodcastMedia({ podcastStatus: 'idle', audioWaitersCount: 0, podcastAudioPrefetch: settledCache }), false);
  assert.equal(u.shouldPausePodcastForVoiceInput('idle'), false);
  assert.equal(u.shouldPausePodcastForVoiceInput('playing'), true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowRight', hasPodcastEpisode: true }))),
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowRight', hasPodcastEpisode: true })
  );
  assert.equal(
    u.resolveActiveTtsSourceText({ text: 'Orig', translatedText: 'Trans', translationActive: true }),
    'Trans'
  );
  assert.deepEqual(JSON.parse(JSON.stringify(u.computeTtsSentenceOffsets(full, sents))), offsets);
  assert.equal(u.findSentenceIndexForCharOffset(offsets, 14), 1);
});
