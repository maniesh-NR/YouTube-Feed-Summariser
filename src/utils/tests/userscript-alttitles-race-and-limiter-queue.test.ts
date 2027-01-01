import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadUserscriptVmHarness
} from './vm-harness';

test('96. F-07: Bypass-cache failure/success race blocks failure-reason clobber, and recycled feed card drops stale thumbnail mutations', async () => {
  const genResolvers: Array<(p: any) => void> = [];
  const decResolvers: Array<(p: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          4
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((p: any) => opts.onload?.(p));
        return { abort: () => {} };
      }
      if (url.includes('/decisions')) {
        decResolvers.push((p: any) => opts.onload?.(p));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, doc, win, makeStub } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_race_fail: '[00:05] Short text',
    vid_thumb_A: '[00:10] Frame zero A\n[00:45] Frame one A',
    vid_thumb_B: '[00:10] Frame zero B'
  };
  win.__yt_mock_storyboards = {
    vid_thumb_A: 'https://i.ytimg.com/sb/vid_thumb_A/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_thumb_B: 'https://i.ytimg.com/sb/vid_thumb_B/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_thumb_A: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_thumb_B: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };

  delete win.__yt_mock_transcripts.vid_race_fail;
  const pOrd = u.generateAlternativeTitle('vid_race_fail', 'Orig Race', { bypassCache: false });
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) await new Promise((r) => setTimeout(r, 10));

  const pRegen = u.generateAlternativeTitle('vid_race_fail', 'Orig Race', { bypassCache: true, variantIndex: 1 });
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  const newerInflightRef = u.altTitleInFlight.get('vid_race_fail');
  assert.ok(newerInflightRef);

  genResolvers[0]({ status: 500, responseText: JSON.stringify({ error: { message: 'Old 500' } }) });
  const ordRes = await pOrd;
  assert.equal(ordRes, null);
  assert.equal(u.altTitleInFlight.get('vid_race_fail'), newerInflightRef);
  assert.equal(u.altTitleFailureReasons.get('vid_race_fail'), undefined, 'Superseded failing call must not poison failure reasons');

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Valid Newer Title' }] } }] })
  });
  const regenRes = await pRegen;
  assert.equal(regenRes, 'Valid Newer Title');
  assert.equal(u.getCachedAltTitle('vid_race_fail'), 'Valid Newer Title');
  assert.equal(u.altTitleFailureReasons.has('vid_race_fail'), false);

  const card = makeStub('ytd-rich-item-renderer');
  card.dataset.ytaisVideoId = 'vid_thumb_A';
  card._originalTitle = 'Orig A';
  card._currentTitleMode = 'ai';
  const thumbAnchor = makeStub('a');
  thumbAnchor.id = 'thumbnail';
  thumbAnchor.href = '/watch?v=vid_thumb_A';
  card.appendChild(thumbAnchor);
  doc.body.appendChild(card);

  const pThumbA = u.applyPairedAiThumbnailForCard(card, 'vid_thumb_A', 'Orig A', 'AI A');
  for (let i = 0; i < 30 && decResolvers.length < 1; i++) await new Promise((r) => setTimeout(r, 10));

  u.resetRecycledFeedCardState(card);
  card.dataset.ytaisVideoId = 'vid_thumb_B';
  card._originalTitle = 'Orig B';
  card._currentTitleMode = 'original';
  thumbAnchor.href = '/watch?v=vid_thumb_B';

  decResolvers[0]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  await pThumbA;
  assert.equal(card.dataset.ytaisVideoId, 'vid_thumb_B');
  assert.equal(card.dataset.ytaisThumbMode, undefined, 'Recycled card must ignore stale video A thumbnail mutation');
  assert.equal(card.querySelectorAll('.yt-ai-frame-thumb-overlay').length, 0);
});

test('97. F-07: AskSemaphore and altTitleLimiter support cancellation-aware queue removal while keeping slot accounting and fairness intact', async () => {
  const genResolvers: Array<(p: any) => void> = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          4
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((p: any) => opts.onload?.(p));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_lim_1: '[00:05] Video 1 transcript',
    vid_lim_2: '[00:05] Video 2 transcript',
    vid_lim_3: '[00:05] Video 3 transcript',
    vid_lim_4: '[00:05] Video 4 transcript'
  };

  assert.equal(u.altTitleLimiter.max, 2);
  assert.equal(u.altTitleLimiter.current, 0);
  const p1 = u.generateAlternativeTitle('vid_lim_1', 'Orig 1');
  const p2 = u.generateAlternativeTitle('vid_lim_2', 'Orig 2');
  for (let i = 0; i < 40 && genResolvers.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(u.altTitleLimiter.current, 2);
  assert.equal(u.altTitleLimiter.queue.length, 0);

  const ac3 = new AbortController();
  const ac4 = new AbortController();
  const p3 = u.generateAlternativeTitle('vid_lim_3', 'Orig 3', { signal: ac3.signal });
  const p4 = u.generateAlternativeTitle('vid_lim_4', 'Orig 4', { signal: ac4.signal });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(u.altTitleLimiter.queue.length, 2, 'Both vid_lim_3 and vid_lim_4 must be queued');
  assert.equal(genResolvers.length, 2, 'Queued jobs must not dispatch XHR before acquiring slot');

  ac3.abort();
  await assert.rejects(() => p3, (err: any) => u.isAbortError(err));
  assert.equal(u.altTitleLimiter.queue.length, 1, 'Aborted queued job must be removed from limiter queue immediately');
  assert.equal(u.altTitleLimiter.current, 2, 'Active count must stay 2 while slots 1 & 2 remain held');
  assert.equal(u.altTitleInFlight.has('vid_lim_3'), false, 'Inflight entry for aborted queued job must be cleaned up');
  assert.equal(genResolvers.length, 2);

  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Title Lim 1' }] } }] })
  });
  assert.equal(await p1, 'Title Lim 1');
  for (let i = 0; i < 40 && genResolvers.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(genResolvers.length, 3, 'Queued vid_lim_4 must proceed normally after cancelled vid_lim_3 removal');
  assert.equal(u.altTitleLimiter.queue.length, 0);
  assert.equal(u.altTitleLimiter.current, 2);

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Title Lim 2' }] } }] })
  });
  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Title Lim 4' }] } }] })
  });
  assert.equal(await p2, 'Title Lim 2');
  assert.equal(await p4, 'Title Lim 4');
  assert.equal(u.altTitleLimiter.current, 0);
  assert.equal(u.altTitleLimiter.queue.length, 0);
});
