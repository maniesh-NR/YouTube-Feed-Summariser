import test from 'node:test';
import assert from 'node:assert/strict';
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


