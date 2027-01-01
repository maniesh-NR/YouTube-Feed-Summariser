import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVm } from './integration-vm-harness.ts';

/**
 * Integration & Orchestration Contract Suite — Part 2B (Podcast Async Concurrency).
 * Covers F-10D.5 and F-10D.6.
 */
test('F-10D.5: H-04 generatePodcastFromSummary, continuePodcastGeneration, and prefetchPodcastTurnAudio enforce episodeId/genToken cancellation', async () => {
  const genCalls: Array<{
    idx: number;
    aborted: boolean;
    resolve: (text: string) => void;
    rejectStatus: (status: number, msg: string) => void;
  }> = [];
  const audioPrefetchCalls: Array<{ idx: number; aborted: boolean }> = [];

  const env = loadUserscriptVm({
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      const bodyStr = String(opts.data || '');
      if (url.includes('/v1beta/decisions')) {
        setTimeout(() => opts.onload?.({ status: 404, responseText: '{}' }), 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        if (url.includes('-tts') || bodyStr.includes('"AUDIO"')) {
          const idx = audioPrefetchCalls.length + 1;
          const aEntry = { idx, aborted: false };
          audioPrefetchCalls.push(aEntry);
          return {
            abort: () => {
              aEntry.aborted = true;
              opts.onabort?.();
            }
          };
        }
        const idx = genCalls.length + 1;
        const entry = {
          idx,
          aborted: false,
          resolve: (text: string) => {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })
            });
          },
          rejectStatus: (status: number, message: string) => {
            opts.onload?.({
              status,
              responseText: JSON.stringify({ error: { message } })
            });
          }
        };
        genCalls.push(entry);
        return {
          abort: () => {
            entry.aborted = true;
            opts.onabort?.();
          }
        };
      }
      return { abort: () => {} };
    }
  });
  const { u, gmStore } = env;
  gmStore.set('keys', [{ id: 'k_pod', name: 'Pod Key', key: 'AIzaTestKey12345' }]);

  const flush = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  const winClosePart1 = new u.SummaryWindow('vid_pod_close1', 'Pod Close Part 1');
  winClosePart1.mode = 'podcast';
  winClosePart1.status = 'done';
  winClosePart1.text = 'Section one summary.\n\nSection two details.';
  winClosePart1.podcastSummaryText = winClosePart1.text;
  const pClose1 = winClosePart1.generatePodcastFromSummary();
  await flush();
  assert.equal(genCalls.length, 1);
  winClosePart1.close();
  await pClose1;
  assert.equal(genCalls[0].aborted, true, 'Part 1 request aborted on close');
  assert.equal(winClosePart1.podcastEpisode, null, 'Closed window must not create deterministic fallback episode');
  assert.equal(gmStore.has('pod:vid_pod_close1'), false, 'Closed window must not persist podcast episode');

  const winMulti = new u.SummaryWindow('vid_pod_multi', 'Pod Multi-Part');
  winMulti.mode = 'podcast';
  winMulti.status = 'done';
  winMulti.text = `${'First part explains distributed consensus. '.repeat(25)}\n\n${'Second part explains Raft log replication. '.repeat(25)}`;
  winMulti.podcastSummaryText = winMulti.text;
  const pMulti = winMulti.generatePodcastFromSummary();
  await flush();
  assert.equal(genCalls.length, 2);
  genCalls[1].resolve('TITLE: Consensus Show\nHOST_1 (Maya): Welcome to Part 1.\nHOST_2 (Leo): Glad to discuss consensus.');
  await pMulti;
  await flush();

  const ep1Id = winMulti.podcastEpisode?.episodeId;
  assert.ok(ep1Id && ep1Id.startsWith('pod_ep_'), 'Part 1 stamped with explicit episodeId');
  assert.equal(winMulti.podcastGeneratingMore, true, 'Continuation started for Part 2');
  assert.equal(genCalls.length, 3, 'Part 2 continuation script request in flight');
  assert.ok(audioPrefetchCalls.length >= 2, 'Upcoming turns prefetch started real audio XHRs');

  const fakeCtrl = new AbortController();
  winMulti._podcastAudioWaiters.add(fakeCtrl);

  const pRegen = winMulti.generatePodcastFromSummary();
  await flush();
  assert.equal(genCalls[2].aborted, true, 'Part 2 continuation aborted when episode regenerated');
  assert.equal(fakeCtrl.signal.aborted, true, 'Pending podcast audio waiter aborted on regeneration');
  assert.equal(audioPrefetchCalls.every((c) => c.aborted), true, 'All in-flight TTS prefetch XHRs aborted on regeneration');
  assert.equal(winMulti.podcastAudioPrefetch.size, 0, 'Podcast audio prefetch cache cleared on regeneration');
  assert.equal(genCalls.length, 4);

  winMulti.close();
  await pRegen;
  assert.equal(genCalls[3].aborted, true);
});

test('F-10D.6: H-04 submitPodcastInteraction enforces opSeq/episodeId/mode ownership, suppresses fallback on abort, and respects continueAudioOnMinimize', async () => {
  const qaCalls: Array<{
    idx: number;
    aborted: boolean;
    resolve: (text: string) => void;
  }> = [];
  let audioPlayCalls = 0;

  const env = loadUserscriptVm({
    onAudioPlay: async () => {
      audioPlayCalls += 1;
    },
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      if (url.includes('/v1beta/decisions')) {
        setTimeout(() => opts.onload?.({ status: 404, responseText: '{}' }), 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        const idx = qaCalls.length + 1;
        const entry = {
          idx,
          aborted: false,
          resolve: (text: string) => {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })
            });
          }
        };
        qaCalls.push(entry);
        return {
          abort: () => {
            entry.aborted = true;
            opts.onabort?.();
          }
        };
      }
      return { abort: () => {} };
    }
  });
  const { u, gmStore } = env;
  gmStore.set('keys', [{ id: 'k_qa', name: 'QA Key', key: 'AIzaTestKey12345' }]);

  const flush = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  const makeReadyPodcastWin = (videoId: string) => {
    const w = new u.SummaryWindow(videoId, `Pod ${videoId}`);
    w.mode = 'podcast';
    w.status = 'done';
    w.text = 'Podcast source summary text.';
    w.podcastSummaryText = w.text;
    w.podcastHosts = [
      { name: 'Maya', voiceName: 'Kore', pitch: 1.0, role: 'Host' },
      { name: 'Leo', voiceName: 'Puck', pitch: 1.0, role: 'Analyst' }
    ];
    w.podcastEpisode = {
      episodeId: u.createPodcastEpisodeId(w.podcastGenToken, Date.now()),
      title: 'Test Episode',
      hostCount: 2,
      hosts: w.podcastHosts,
      turns: [
        { id: 't1', speaker: 'Maya', role: 'Host', voiceName: 'Kore', pitch: 1.0, text: 'Hello everyone.' },
        { id: 't2', speaker: 'Leo', role: 'Analyst', voiceName: 'Puck', pitch: 1.0, text: 'Let us dive in.' }
      ],
      createdAt: Date.now(),
      isComplete: true,
      generatedParts: 1,
      totalParts: 1
    };
    return w;
  };

  const wMode = makeReadyPodcastWin('vid_qa_mode');
  const pModeQa = wMode.submitPodcastInteraction('Why did this happen?');
  await flush();
  assert.equal(qaCalls.length, 1);
  assert.equal(wMode.podcastInteracting, true);
  wMode.mode = 'summary';
  wMode.onModeOrSourceChanged();
  await pModeQa;
  assert.equal(qaCalls[0].aborted, true, 'Switching away from podcast cancels in-flight listener Q&A');
  assert.equal(wMode.podcastInteracting, false);
  assert.equal(wMode.podcastEpisode.turns.length, 2, 'Stale/aborted Q&A must not fall back or splice turns');
  assert.equal(audioPlayCalls, 0);
  wMode.close();

  u.setContinueAudioOnMinimize(false);
  const wMinQuiet = makeReadyPodcastWin('vid_qa_quiet');
  wMinQuiet.minimize();
  let playedTurnIdx: number | null = null;
  wMinQuiet.playPodcastFromTurn = (idx: number) => {
    playedTurnIdx = idx;
  };
  const pMinQuiet = wMinQuiet.submitPodcastInteraction('Answer quietly while minimized');
  await flush();
  assert.equal(qaCalls.length, 2);
  qaCalls[1].resolve('HOST_1 (Maya): Here is the quiet minimized answer.');
  await pMinQuiet;
  assert.equal(wMinQuiet.podcastEpisode.turns.length, 4, 'User question + host response appended');
  assert.equal(playedTurnIdx, null, 'Minimized with continueAudioOnMinimize=false must NOT auto-play');
  wMinQuiet.close();

  u.setContinueAudioOnMinimize(true);
  const wMinPlay = makeReadyPodcastWin('vid_qa_play');
  wMinPlay.minimize();
  let playedMinIdx: number | null = null;
  wMinPlay.playPodcastFromTurn = (idx: number) => {
    playedMinIdx = idx;
  };
  const pMinPlay = wMinPlay.submitPodcastInteraction('Play answer while minimized');
  await flush();
  assert.equal(qaCalls.length, 3);
  qaCalls[2].resolve('HOST_1 (Maya): Playing your minimized answer now.');
  await pMinPlay;
  assert.ok(playedMinIdx !== null && playedMinIdx >= 2, 'Minimized with continueAudioOnMinimize=true plays spliced response');
  wMinPlay.close();
});
