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
  resolveVoiceResultLifecycle,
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
import {
  loadUserscriptVmHarness
} from './vm-harness';

test('106. 3C-AUD-01: Podcast AI-audio requests use reference-counted AbortController cancellation across stop, pause, close, mode change, and regenerate', async () => {
  const ttsXhrCalls: Array<{ text: string; abortCount: number; resolve: (b64: string) => void }> = [];
  const audioInstances: any[] = [];
  const spokenFallback: any[] = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  class MockPodAudio {
    src: string;
    preload = '';
    playbackRate = 1;
    volume = 1;
    currentTime = 0;
    paused = true;
    pauseCalls = 0;
    onended: (() => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    constructor(src = '') {
      this.src = src;
      audioInstances.push(this);
    }
    play() {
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
      podcast_synthesis_mode: 'gemini_tts'
    },
    audioCtor: MockPodAudio,
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spokenFallback.push(utt),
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
        const body = JSON.parse(String(opts.data || '{}'));
        const reqText = body?.contents?.[0]?.parts?.[0]?.text || '';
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
        ttsXhrCalls.push(item);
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
  const keyObj = { id: 'k1', name: 'Test Key', key: 'AIzaTestKey' };
  const hosts = [{ id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Kore', pitch: 1.0, color: '#8ab4f8' }];

  // A) Unshared generatePodcastTurnAudio aborts immediately
  const acSingle = new AbortController();
  const pSingle = u.generatePodcastTurnAudio(
    { speaker: 'Alex', text: 'Unshared podcast cancellation turn.', pitch: 1.0 },
    hosts,
    keyObj,
    { signal: acSingle.signal }
  );
  for (let i = 0; i < 40 && ttsXhrCalls.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsXhrCalls.length, 1);
  acSingle.abort();
  await assert.rejects(() => pSingle, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[0].abortCount, 1, 'Aborting unshared generatePodcastTurnAudio aborts underlying XHR');
  assert.equal(u.podcastTurnAudioInFlight.size, 0);

  // B) Reference-counted shared waiters: aborting 1 of 2 keeps XHR alive for survivor
  const acWaiter1 = new AbortController();
  const acWaiter2 = new AbortController();
  const sharedTurn = { speaker: 'Alex', text: 'Shared waiter podcast turn text.', pitch: 1.0 };
  const pWait1 = u.generatePodcastTurnAudio(sharedTurn, hosts, keyObj, { signal: acWaiter1.signal });
  const pWait2 = u.generatePodcastTurnAudio(sharedTurn, hosts, keyObj, { signal: acWaiter2.signal });
  for (let i = 0; i < 40 && ttsXhrCalls.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsXhrCalls.length, 2, 'Concurrent identical podcast turn audio requests coalesce to one XHR');

  acWaiter1.abort();
  await assert.rejects(() => pWait1, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[1].abortCount, 0, 'Aborting first of two waiters must NOT abort shared XHR');

  ttsXhrCalls[1].resolve(fakeWav);
  const survivedDataUrl = await pWait2;
  assert.ok(String(survivedDataUrl).startsWith('data:audio/'));
  assert.equal(u.podcastTurnAudioInFlight.size, 0);

  // C) Aborting ALL shared waiters aborts underlying XHR
  const acAll1 = new AbortController();
  const acAll2 = new AbortController();
  const allTurn = { speaker: 'Alex', text: 'All waiters aborted turn text.', pitch: 1.0 };
  const pAll1 = u.generatePodcastTurnAudio(allTurn, hosts, keyObj, { signal: acAll1.signal });
  const pAll2 = u.generatePodcastTurnAudio(allTurn, hosts, keyObj, { signal: acAll2.signal });
  for (let i = 0; i < 40 && ttsXhrCalls.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  acAll1.abort();
  await assert.rejects(() => pAll1, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[2].abortCount, 0);
  acAll2.abort();
  await assert.rejects(() => pAll2, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[2].abortCount, 1, 'Aborting final waiter aborts underlying podcast XHR');
  assert.equal(u.podcastTurnAudioInFlight.size, 0);

  // D) SummaryWindow lifecycle teardown aborts pending prefetch + active playback WITHOUT Web Speech fallback
  const winP = new u.SummaryWindow('vid_pod_cancel', 'Podcast Cancel Test');
  winP.status = 'done';
  winP.text = 'Podcast summary body.';
  winP.podcastHosts = hosts;
  winP.podcastEpisode = {
    title: 'Cancel Show',
    hosts,
    turns: [
      { speaker: 'Alex', text: 'Turn alpha pending XHR.', pitch: 1.0 },
      { speaker: 'Alex', text: 'Turn beta prefetched XHR.', pitch: 1.0 }
    ]
  };

  const countBeforeStart = ttsXhrCalls.length;
  winP.playPodcastFromTurn(0);
  for (let i = 0; i < 40 && ttsXhrCalls.length < countBeforeStart + 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ttsXhrCalls.length >= countBeforeStart + 2, 'playPodcastFromTurn launches turn + lookahead prefetch XHRs');

  // pausePodcastPlayback must abort pending XHRs without triggering Web Speech fallback or creating Audio
  winP.pausePodcastPlayback();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(winP.podcastStatus, 'paused');
  for (let i = countBeforeStart; i < ttsXhrCalls.length; i++) {
    assert.equal(ttsXhrCalls[i].abortCount, 1, `pausePodcastPlayback must abort pending podcast XHR #${i}`);
  }
  assert.equal(spokenFallback.length, 0, 'Intentional abort must NOT trigger Web Speech fallback');
  assert.equal(audioInstances.length, 0);

  // Start again and test close() abort + cleanup
  const countBeforeClose = ttsXhrCalls.length;
  winP.playPodcastFromTurn(0);
  for (let i = 0; i < 40 && ttsXhrCalls.length < countBeforeClose + 2; i++) await new Promise((r) => setTimeout(r, 10));
  winP.close();
  await new Promise((r) => setTimeout(r, 20));
  for (let i = countBeforeClose; i < ttsXhrCalls.length; i++) {
    assert.equal(ttsXhrCalls[i].abortCount, 1, `close() must abort pending podcast XHR #${i}`);
  }
  assert.equal(spokenFallback.length, 0);
  assert.equal(winP.podcastAudioEl, null);
  assert.equal(winP.podcastUtterance, null);
  assert.equal(u.podcastTurnAudioInFlight.size, 0);
});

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

  // 1) Composer mic with continuous=false and NO onend callback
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

  // Late duplicate onresult on old instance must be ignored
  savedResult1?.({ results: [[{ transcript: 'Duplicate late capture' }]] });
  assert.equal(ta.value, 'First capture');

  // Clicking mic again immediately starts a fresh session (does not get stuck stopping a dead session)
  win.toggleVoiceInput(micBtn, ta);
  assert.equal(win._isListening, true);
  assert.equal(recInstances.length, 2, 'Next mic click starts a new session cleanly');
  const rec2 = recInstances[1];
  // Simulate continuous=true session stays active onresult until onend fires
  rec2.continuous = true;
  rec2.onresult?.({ results: [[{ transcript: 'Continued' }]] });
  assert.equal(win._isListening, true, 'continuous=true must stay listening after intermediate onresult');
  rec2.onend?.();
  assert.equal(win._isListening, false, 'continuous=true finalizes on onend');

  // 2) Podcast mic with continuous=false and NO onend callback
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
  // 1. resolveTtsSpeechErrorDisplay (3C-AUD-03)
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

  // 2. isPodcastPrefetchEntryInFlight / hasInFlightPodcastPrefetch / hasActiveWindowPodcastMedia (3C-R1-AUD-01)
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

  // 3. shouldPausePodcastForVoiceInput (3C-R1-AUD-02)
  assert.equal(shouldPausePodcastForVoiceInput('idle'), false);
  assert.equal(shouldPausePodcastForVoiceInput('paused'), false);
  assert.equal(shouldPausePodcastForVoiceInput('playing'), true);

  // 4. resolveWindowKeyboardShortcut (3C-R1-AUD-03)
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

  // 5. resolveActiveTtsSourceText & offsets (3C-R1-AUD-04)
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

  // 6. AUD-08 parity against userscript VM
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

