import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVmHarness } from './vm-harness';

test('85. F-01: Decision coordinator classifies model-specific vs unrelated 404, auth/403/429/5xx/network/timeout/malformed JSON, and recovers cleanly', async () => {
  let behavior:
    | '503'
    | '429'
    | 'network'
    | 'timeout'
    | 'bad_json'
    | 'endpoint_404'
    | '401'
    | '403'
    | 'model_404'
    | 'ok' = '503';
  let decisionHits = 0;

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          decisionHits += 1;
          if (behavior === '503') {
            opts.onload?.({ status: 503, responseText: JSON.stringify({ error: { message: 'Overloaded' } }) });
          } else if (behavior === '429') {
            opts.onload?.({ status: 429, responseText: JSON.stringify({ error: { message: 'Quota exceeded' } }) });
          } else if (behavior === 'network') {
            opts.onerror?.({ error: 'connection reset' });
          } else if (behavior === 'timeout') {
            opts.ontimeout?.();
          } else if (behavior === 'bad_json') {
            opts.onload?.({ status: 200, responseText: 'not-valid-json' });
          } else if (behavior === 'endpoint_404') {
            opts.onload?.({
              status: 404,
              responseText: JSON.stringify({ error: { message: 'The requested URL /v1beta/decisions was not found on this server.' } })
            });
          } else if (behavior === '401') {
            opts.onload?.({ status: 401, responseText: JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }) });
          } else if (behavior === '403') {
            opts.onload?.({ status: 403, responseText: JSON.stringify({ error: { message: 'Permission denied' } }) });
          } else if (behavior === 'model_404') {
            opts.onload?.({
              status: 404,
              responseText: JSON.stringify({
                error: { message: 'models/gemini-decision-1 is not found for API version v1beta, or is not supported for decisions' }
              })
            });
          } else {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.5-flash-lite' } } })
            });
          }
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;

  assert.deepEqual(
    {
      p: u.classifyDecisionCoordinatorError({ status: 404, message: 'models/gemini-decision-1 is not found for API version v1beta, or is not supported for decisions' }).permanent,
      k: u.classifyDecisionCoordinatorError({ status: 404, message: 'models/gemini-decision-1 is not found for API version v1beta, or is not supported for decisions' }).kind
    },
    { p: true, k: 'UNSUPPORTED_MODEL' }
  );
  assert.deepEqual(
    {
      p: u.classifyDecisionCoordinatorError({ status: 404, message: 'Model not found' }).permanent,
      k: u.classifyDecisionCoordinatorError({ status: 404, message: 'Model not found' }).kind
    },
    { p: true, k: 'UNSUPPORTED_MODEL' }
  );
  assert.deepEqual(
    {
      p: u.classifyDecisionCoordinatorError({ status: 404, message: 'The requested URL /v1beta/decisions was not found on this server.' }).permanent,
      k: u.classifyDecisionCoordinatorError({ status: 404, message: 'The requested URL /v1beta/decisions was not found on this server.' }).kind
    },
    { p: false, k: 'HTTP_404_TRANSIENT' }
  );
  assert.equal(u.classifyDecisionCoordinatorError({ status: 404, message: 'Not found' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 404, message: '' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 401, message: 'Unauthorized' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ message: 'API key not valid' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 403, message: 'Permission denied' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ code: 'NO_KEY', message: 'Missing key' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 429, message: 'Rate limited' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 503, message: 'Unavailable' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Gemini network error: reset')).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Gemini request timed out')).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Invalid JSON from Decisions API')).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Unexpected unclassified error')).permanent, false);

  for (const transientCase of ['503', '429', 'network', 'timeout', 'bad_json', 'endpoint_404'] as const) {
    behavior = transientCase;
    const resFail = await u.coordinateWithDecisionModel(
      'route_test',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(resFail.revertedToLadder, true);
    assert.equal(resFail.transientFailure, true);
    assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false, `${transientCase} must not permanently latch session`);
  }

  behavior = 'ok';
  const hitsBeforeRecover = decisionHits;
  const resRecover = await u.coordinateWithDecisionModel(
    'route_test',
    ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    { key: 'AIzaTestKey' }
  );
  assert.equal(decisionHits, hitsBeforeRecover + 1, 'Coordinator must re-attempt call after transient failures');
  assert.equal(resRecover.usedCoordinator, true);
  assert.equal(resRecover.chosenModel, 'gemini-3.5-flash-lite');
  assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, 0);

  for (const permCase of ['401', '403', 'model_404'] as const) {
    u.resetDecisionCoordinatorSession();
    behavior = permCase;
    const resPerm = await u.coordinateWithDecisionModel(
      'route_test',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(resPerm.revertedToLadder, true);
    assert.equal(resPerm.transientFailure, false);
    assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, true, `${permCase} must disable coordinator for session`);

    const skippedHits = decisionHits;
    const resWhileBlocked = await u.coordinateWithDecisionModel(
      'route_test',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(decisionHits, skippedHits, 'Blocked session must not fire further coordinator XHR calls');
    assert.equal(resWhileBlocked.revertedToLadder, true);
    assert.ok(String(resWhileBlocked.revertedReason || '').length > 0);
  }

  behavior = 'ok';
  u.resetDecisionCoordinatorSession();
  assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false);
  const resAfterReset = await u.coordinateWithDecisionModel(
    'route_test',
    ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    { key: 'AIzaTestKey' }
  );
  assert.equal(resAfterReset.usedCoordinator, true);
});

test('86. F-01: compareDeArrowWithDecisionModel and selectBestThumbnailFrame do not poison caches on transient fallback and recover automatically', async () => {
  let failDecisions = true;
  let decisionCalls = 0;

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          decisionCalls += 1;
          if (failDecisions) {
            opts.onload?.({ status: 503, responseText: JSON.stringify({ error: { message: 'Temporary 503' } }) });
            return;
          }
          const bodyStr = String(opts.data || '');
          if (bodyStr.includes('thumbnail_frame')) {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } })
            });
          } else {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'SAME_FORMATTED_COPY' } } })
            });
          }
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_f01_thumb: 'https://i.ytimg.com/sb/vid_f01_thumb/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_f01_thumb: [{ startMillis: '120000', durationMillis: '6000', intensityScoreNormalized: 0.95 }]
  };
  win.__yt_mock_transcripts = {
    vid_f01_thumb: '[00:15] Architecture walkthrough\n[01:00] Benchmark comparison charts'
  };

  const daFallback = await u.compareDeArrowWithDecisionModel(
    'Why Rust Took Over Systems',
    'How Rust Dominates Systems Coding',
    { key: 'AIzaTestKey' }
  );
  assert.equal(daFallback.usedCoordinator, false);
  assert.equal(u.dearrowDecisionCache.size, 0, 'Transient fallback must not write into dearrowDecisionCache');

  const thumbFallback = await u.selectBestThumbnailFrame(
    'vid_f01_thumb',
    'Original Title',
    'AI Summary Title',
    { durationSeconds: 200 }
  );
  assert.equal(thumbFallback.source, 'most_replayed');
  assert.equal(thumbFallback.usedCoordinator, false);
  assert.equal(u.frameSelectionCache.has('vid_f01_thumb'), false, 'Transient fallback must not poison frameSelectionCache');

  failDecisions = false;
  const callsBeforeRecover = decisionCalls;
  const daRecovered = await u.compareDeArrowWithDecisionModel(
    'Why Rust Took Over Systems',
    'How Rust Dominates Systems Coding',
    { key: 'AIzaTestKey' }
  );
  assert.equal(daRecovered.usedCoordinator, true);
  assert.equal(daRecovered.sameAsOriginal, true);
  assert.equal(u.dearrowDecisionCache.size, 1);

  const thumbRecovered = await u.selectBestThumbnailFrame(
    'vid_f01_thumb',
    'Original Title',
    'AI Summary Title',
    { durationSeconds: 200 }
  );
  assert.equal(thumbRecovered.usedCoordinator, true);
  assert.equal(thumbRecovered.source, 'decision_model');
  assert.equal(u.frameSelectionCache.get('vid_f01_thumb')?.usedCoordinator, true);
  assert.ok(decisionCalls >= callsBeforeRecover + 2);
});
