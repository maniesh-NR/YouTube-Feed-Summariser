import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVmHarness } from './vm-harness';

test('87. F-01: resetDecisionCoordinatorSession invalidates fallback caches while preserving coordinator entries, blocks stale epochs, and supports AbortSignal', async () => {
  let decisionStatus = 404;
  let pendingDecisionResolve: ((payload: any) => void) | null = null;
  const gmAborts: string[] = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        if (decisionStatus === 0) {
          pendingDecisionResolve = (payload: any) => opts.onload?.(payload);
          return { abort: () => gmAborts.push(url) };
        }
        const t = setTimeout(() => {
          if (decisionStatus === 200) {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                answers: {
                  dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' },
                  thumbnail_frame: { choice: 'frame_0' }
                }
              })
            });
          } else {
            opts.onload?.({ status: decisionStatus, responseText: JSON.stringify({ error: { message: 'Model models/gemini-decision-1 not found for decisions' } }) });
          }
        }, 5);
        return { abort: () => clearTimeout(t) };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_keep: 'https://i.ytimg.com/sb/vid_keep/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_drop: 'https://i.ytimg.com/sb/vid_drop/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_keep: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_drop: [{ startMillis: '45000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_keep: '[00:10] Kept segment',
    vid_drop: '[00:10] Dropped segment'
  };

  decisionStatus = 200;
  const daGood = await u.compareDeArrowWithDecisionModel('Orig Keep', 'DA Keep', { key: 'AIzaTestKey' });
  const thumbGood = await u.selectBestThumbnailFrame('vid_keep', 'Orig', 'AI', { durationSeconds: 120 });
  assert.equal(daGood.usedCoordinator, true);
  assert.equal(thumbGood.usedCoordinator, true);

  decisionStatus = 404;
  await u.compareDeArrowWithDecisionModel('Orig Drop', 'DA Drop', { key: 'AIzaTestKey' });
  await u.selectBestThumbnailFrame('vid_drop', 'Orig', 'AI', { durationSeconds: 120 });
  assert.equal(u.dearrowDecisionCache.size, 2);
  assert.equal(u.frameSelectionCache.has('vid_drop'), true);

  u.resetDecisionCoordinatorSession();
  assert.equal(u.dearrowDecisionCache.size, 1);
  assert.equal(u.frameSelectionCache.has('vid_keep'), true);
  assert.equal(u.frameSelectionCache.has('vid_drop'), false);

  decisionStatus = 0;
  const stalePromise = u.compareDeArrowWithDecisionModel('Orig Stale', 'DA Stale', { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && !pendingDecisionResolve; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(pendingDecisionResolve);
  u.resetDecisionCoordinatorSession();
  pendingDecisionResolve!({ status: 404, responseText: JSON.stringify({ error: { message: 'Model models/gemini-decision-1 not found' } }) });
  await stalePromise;
  assert.equal(u.dearrowDecisionCache.size, 1, 'Stale-epoch resolution must not poison dearrowDecisionCache');

  u.resetDecisionCoordinatorSession();
  pendingDecisionResolve = null;
  const ac1 = new AbortController();
  const abortDeArrowP = u.compareDeArrowWithDecisionModel('Orig Abort', 'DA Abort', { key: 'AIzaTestKey' }, { signal: ac1.signal });
  for (let i = 0; i < 30 && !pendingDecisionResolve; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  ac1.abort();
  await assert.rejects(() => abortDeArrowP, (err: any) => u.isAbortError(err));
  assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false, 'AbortError must not disable coordinator');

  const ac2 = new AbortController();
  pendingDecisionResolve = null;
  const abortThumbP = u.selectBestThumbnailFrame('vid_drop', 'Orig', 'AI', { durationSeconds: 120, signal: ac2.signal });
  for (let i = 0; i < 30 && !pendingDecisionResolve; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  ac2.abort();
  await assert.rejects(() => abortThumbP, (err: any) => u.isAbortError(err));
  assert.ok(gmAborts.length >= 2, 'Aborted decision requests must cancel underlying XHRs');
});

test('93. F-01: Coordinator HTTP 200 responses validate answers and reject malformed JSON, missing fields, and invalid choices before marking success or caching', async () => {
  let payloadText = '{}';
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          opts.onload?.({ status: 200, responseText: payloadText });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_val: 'https://i.ytimg.com/sb/vid_val/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_val: [{ startMillis: '60000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_val: '[00:15] Thermal test\n[01:00] Results chart'
  };

  const invalidRoutePayloads = [
    'not-valid-json{{{',
    '{}',
    JSON.stringify({ answers: {} }),
    JSON.stringify({ answers: { route: { choice: '' } } }),
    JSON.stringify({ answers: { route: { choice: 'nonexistent-model' } } })
  ];
  for (let idx = 0; idx < invalidRoutePayloads.length; idx++) {
    payloadText = invalidRoutePayloads[idx];
    const r = await u.coordinateWithDecisionModel(
      'route_val',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(r.usedCoordinator, false, `Invalid route payload #${idx} must fall back`);
    assert.equal(r.revertedToLadder, true);
    assert.equal(r.transientFailure, true);
    assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false);
    assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, idx + 1);
  }

  const invalidDaPayloads = [
    'bad-json',
    '{}',
    JSON.stringify({ answers: { dearrow_comparison: { choice: '' } } }),
    JSON.stringify({ answers: { dearrow_comparison: { choice: 'MAYBE_DIFFERENT' } } })
  ];
  let expectedFailures = invalidRoutePayloads.length;
  for (const rawP of invalidDaPayloads) {
    payloadText = rawP;
    const prevCount = u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures;
    const da = await u.compareDeArrowWithDecisionModel('Orig', 'DeArrow Distinct', { key: 'AIzaTestKey' });
    expectedFailures += 1;
    assert.equal(da.usedCoordinator, false);
    assert.equal(da.transientFailure, true);
    assert.equal(u.dearrowDecisionCache.size, 0, 'Invalid 200 payload must not cache DeArrow fallback');
    assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, prevCount + 1);
  }

  const invalidFramePayloads = [
    'bad-json',
    '{}',
    JSON.stringify({ answers: { thumbnail_frame: { choice: '' } } }),
    JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_999' } } })
  ];
  for (const rawP of invalidFramePayloads) {
    payloadText = rawP;
    const prevCount = u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures;
    const th = await u.selectBestThumbnailFrame('vid_val', 'Orig', 'AI Title', { durationSeconds: 150 });
    expectedFailures += 1;
    assert.equal(th.usedCoordinator, false);
    assert.equal(th.source, 'most_replayed');
    assert.equal(u.frameSelectionCache.has('vid_val'), false, 'Invalid 200 payload must not cache frame fallback');
    assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, prevCount + 1);
  }
  assert.ok(expectedFailures > 5);

  payloadText = JSON.stringify({ answers: { thumbnail_frame: { choice: 'NO_BEST_FRAME' } } });
  const thNoBest = await u.selectBestThumbnailFrame('vid_val', 'Orig', 'AI Title', { durationSeconds: 150 });
  assert.equal(thNoBest.usedCoordinator, true);
  assert.equal(thNoBest.source, 'most_replayed');
  assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, 0);

  payloadText = JSON.stringify({ answers: { route: { choice: 'gemini-3.5-flash-lite' } } });
  const routeOk = await u.coordinateWithDecisionModel(
    'route_val',
    ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    { key: 'AIzaTestKey' }
  );
  assert.equal(routeOk.usedCoordinator, true);
  assert.equal(routeOk.chosenModel, 'gemini-3.5-flash-lite');

  payloadText = JSON.stringify({ answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } });
  const daOk = await u.compareDeArrowWithDecisionModel('Orig', 'DeArrow Distinct', { key: 'AIzaTestKey' });
  assert.equal(daOk.usedCoordinator, true);
  assert.equal(u.dearrowDecisionCache.size, 1);

  u.invalidateFrameSelectionCacheForVideo('vid_val');
  payloadText = JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } });
  const thOk = await u.selectBestThumbnailFrame('vid_val', 'Orig', 'AI Title', { durationSeconds: 150 });
  assert.equal(thOk.usedCoordinator, true);
  assert.equal(thOk.source, 'decision_model');
  assert.equal(u.frameSelectionCache.get('vid_val')?.usedCoordinator, true);
});

test('94. F-01: Recovery invalidates stale fallback caches while keeping valid coordinator entries, and blocks old-epoch & superseded inflight writes', async () => {
  const decisionQueue: Array<(payload: any) => void> = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        decisionQueue.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_e1: 'https://i.ytimg.com/sb/vid_e1/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_e2: 'https://i.ytimg.com/sb/vid_e2/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_e1: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_e2: [{ startMillis: '45000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_e1: '[00:10] Intro\n[00:50] Middle',
    vid_e2: '[00:10] Segment B'
  };

  const pGood = u.compareDeArrowWithDecisionModel('Keep A', 'Keep B', { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  decisionQueue[0]({ status: 200, responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } }) });
  await pGood;

  u.dearrowDecisionCache.set('Stale A|||Stale B', { verdict: 'SAME_FORMATTED_COPY', sameAsOriginal: true, usedCoordinator: false });
  u.frameSelectionCache.set('vid_stale_fb', { tsStr: '00:10', usedCoordinator: false });
  u.frameSelectionCache.set('vid_stale_fb:v1', { tsStr: '00:20', usedCoordinator: false });
  u.frameSelectionCache.set('vid_e2', { tsStr: '00:45', usedCoordinator: true });

  const pTrans = u.coordinateWithDecisionModel('route_rec', ['gemini-3.8-flash', 'gemini-3.5-flash-lite'], { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  decisionQueue[1]({ status: 503, responseText: JSON.stringify({ error: { message: 'Temporary 503' } }) });
  await pTrans;

  const pRec = u.coordinateWithDecisionModel('route_rec', ['gemini-3.8-flash', 'gemini-3.5-flash-lite'], { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  decisionQueue[2]({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.5-flash-lite' } } }) });
  await pRec;

  assert.equal(u.dearrowDecisionCache.has('Stale A|||Stale B'), false, 'Recovery must evict stale DeArrow fallback entry');
  assert.equal(u.dearrowDecisionCache.has('Keep A|||Keep B'), true, 'Recovery must preserve valid coordinator DeArrow entry');
  assert.equal(u.frameSelectionCache.has('vid_stale_fb'), false, 'Recovery must evict stale frame fallback entry');
  assert.equal(u.frameSelectionCache.has('vid_stale_fb:v1'), false, 'Recovery must evict stale variant frame fallback entry');
  assert.equal(u.frameSelectionCache.has('vid_e2'), true, 'Recovery must preserve valid coordinator frame entry');

  const pOldEpoch = u.selectBestThumbnailFrame('vid_e1', 'Orig E1', 'AI E1', { durationSeconds: 180 });
  for (let i = 0; i < 30 && decisionQueue.length < 4; i++) await new Promise((r) => setTimeout(r, 10));
  const epochBefore = u.getDecisionCoordinatorSessionStatus().epoch;
  u.resetDecisionCoordinatorSession();
  assert.equal(u.getDecisionCoordinatorSessionStatus().epoch, epochBefore + 1);

  const pNewEpoch = u.selectBestThumbnailFrame('vid_e1', 'Orig E1', 'AI E1', { durationSeconds: 180 });
  for (let i = 0; i < 30 && decisionQueue.length < 5; i++) await new Promise((r) => setTimeout(r, 10));
  const newEpochInflight = u.frameSelectionInflight.get('vid_e1');
  assert.ok(newEpochInflight);

  decisionQueue[3]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  const resOldEpoch = await pOldEpoch;
  assert.equal(u.frameSelectionCache.has('vid_e1'), false, 'Old-epoch completion must not write frameSelectionCache after reset');
  assert.equal(u.frameSelectionInflight.get('vid_e1'), newEpochInflight, 'Old-epoch finally must not delete new-epoch inflight');

  decisionQueue[4]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_1' } } }) });
  const resNewEpoch = await pNewEpoch;
  assert.ok(resNewEpoch.tsStr && resNewEpoch.tsStr !== resOldEpoch.tsStr);
  assert.equal(u.frameSelectionCache.get('vid_e1')?.tsStr, resNewEpoch.tsStr);
  assert.equal(u.frameSelectionInflight.has('vid_e1'), false);

  const pDaSlow = u.compareDeArrowWithDecisionModel('Same Orig', 'Same DA', { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 6; i++) await new Promise((r) => setTimeout(r, 10));
  const pDaFast = u.compareDeArrowWithDecisionModel('Same Orig', 'Same DA', { key: 'AIzaTestKey' }, { bypassCache: true });
  for (let i = 0; i < 30 && decisionQueue.length < 7; i++) await new Promise((r) => setTimeout(r, 10));

  decisionQueue[6]({ status: 200, responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } }) });
  await pDaFast;
  decisionQueue[5]({ status: 200, responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'SAME_FORMATTED_COPY' } } }) });
  await pDaSlow;
  assert.equal(u.dearrowDecisionCache.get('Same Orig|||Same DA')?.verdict, 'DISTINCT_DEARROW_TITLE');
});
