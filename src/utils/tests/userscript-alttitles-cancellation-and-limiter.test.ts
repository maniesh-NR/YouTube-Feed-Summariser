import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadUserscriptVmHarness
} from './vm-harness';

test('92. F-07: SummaryWindow header regenerateHeaderTitle supersedes cleanly and respects toggle-to-original and close()', async () => {
  const genResolvers: Array<(payload: any) => void> = [];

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
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win, gmSetCalls } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_hdr_1: '[00:05] Header video transcript content for regeneration checks.'
  };

  // Overlapping regenerateHeaderTitle calls: only second wins
  const sumWin = new u.SummaryWindow('vid_hdr_1', 'Original Header Video');
  const pRegen1 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(sumWin.titleSwitching, true);

  const pRegen2 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Header Title 1' }] } }] })
  });
  await pRegen1;
  assert.equal(sumWin.titleSwitching, true, 'Stale header regen must not clear titleSwitching of newer regen');
  assert.equal(sumWin.aiTitle, '');

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Header Title 2' }] } }] })
  });
  await pRegen2;
  assert.equal(sumWin.aiTitle, 'Fresh Header Title 2');
  assert.equal(sumWin.titleDisplayMode, 'ai');
  assert.equal(sumWin.titleSwitching, false);

  // User switches back to original while a 3rd regenerateHeaderTitle is pending -> mode remains original
  u.deleteCachedAltTitle('vid_hdr_1');
  const pRegen3 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 3; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  sumWin.titleDisplayMode = 'ai';
  sumWin.aiTitle = 'Old AI';
  await sumWin.toggleHeaderTitleMode(); // switches to 'original' & bumps _headerTitleOpSeq
  assert.equal(sumWin.titleDisplayMode, 'original');
  assert.equal(sumWin.titleSwitching, false);

  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Late Regen Over Original' }] } }] })
  });
  await pRegen3;
  assert.equal(sumWin.titleDisplayMode, 'original', 'Late regen must not switch header back from original');

  // close() during pending header generation blocks all post-close mutations & commits
  u.deleteCachedAltTitle('vid_hdr_1');
  sumWin.aiTitle = '';
  const pRegen4 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 4; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const commitsBeforeClose = gmSetCalls.filter((c) => c.key === 'win:vid_hdr_1').length;
  sumWin.close();
  genResolvers[3]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Post-Close Ghost Header Title' }] } }] })
  });
  await pRegen4;
  const commitsAfterClose = gmSetCalls.filter((c) => c.key === 'win:vid_hdr_1').length;
  assert.equal(commitsAfterClose, commitsBeforeClose, 'Closed window must not commit post-close header regeneration');
  assert.equal(sumWin.aiTitle, '');
});

test('95. F-07: Shared in-flight cancellation aborts underlying request only when all waiters abort for both generateAlternativeTitle and selectBestThumbnailFrame', async () => {
  const genCalls: Array<{ abortCount: number; resolve: (p: any) => void }> = [];
  const decCalls: Array<{ abortCount: number; resolve: (p: any) => void }> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [
                  { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
                  { name: 'models/gemini-decision-1', supportedGenerationMethods: ['decisions'] }
                ]
              })
            }),
          4
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        const item = { abortCount: 0, resolve: (p: any) => opts.onload?.(p) };
        genCalls.push(item);
        return {
          abort: () => {
            item.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      if (url.includes('/decisions')) {
        const item = { abortCount: 0, resolve: (p: any) => opts.onload?.(p) };
        decCalls.push(item);
        return {
          abort: () => {
            item.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_share_title: '[00:05] Shared title transcript content for cancellation test',
    vid_share_thumb: '[00:10] Frame zero\n[00:40] Frame one'
  };
  win.__yt_mock_storyboards = {
    vid_share_thumb: 'https://i.ytimg.com/sb/vid_share_thumb/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_share_thumb: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };

  // A) generateAlternativeTitle shared callers
  const acT1 = new AbortController();
  const acT2 = new AbortController();
  const pT1 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT1.signal });
  const pT2 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT2.signal });
  for (let i = 0; i < 40 && genCalls.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(genCalls.length, 1, 'Shared callers must coalesce into one generateContent call');

  acT1.abort();
  await assert.rejects(() => pT1, (err: any) => u.isAbortError(err));
  assert.equal(genCalls[0].abortCount, 0, 'Aborting first waiter must NOT abort underlying request needed by second waiter');
  assert.equal(u.altTitleInFlight.has('vid_share_title'), true);

  genCalls[0].resolve({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Shared Survivor Title' }] } }] })
  });
  assert.equal(await pT2, 'Shared Survivor Title');
  assert.equal(u.altTitleInFlight.has('vid_share_title'), false);

  // Both waiters abort -> underlying generateContent request is aborted & inflight removed
  u.deleteCachedAltTitle('vid_share_title');
  const acT3 = new AbortController();
  const acT4 = new AbortController();
  const pT3 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT3.signal });
  const pT4 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT4.signal });
  for (let i = 0; i < 40 && genCalls.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  acT3.abort();
  await assert.rejects(() => pT3, (err: any) => u.isAbortError(err));
  assert.equal(genCalls[1].abortCount, 0);
  acT4.abort();
  await assert.rejects(() => pT4, (err: any) => u.isAbortError(err));
  assert.equal(genCalls[1].abortCount, 1, 'Aborting final waiter must abort underlying generateContent XHR');
  assert.equal(u.altTitleInFlight.has('vid_share_title'), false);

  // B) selectBestThumbnailFrame shared callers
  const acF1 = new AbortController();
  const acF2 = new AbortController();
  const pF1 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF1.signal });
  const pF2 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF2.signal });
  for (let i = 0; i < 40 && decCalls.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(decCalls.length, 1);

  acF1.abort();
  await assert.rejects(() => pF1, (err: any) => u.isAbortError(err));
  assert.equal(decCalls[0].abortCount, 0, 'Aborting first thumbnail waiter must NOT abort active XHR');

  decCalls[0].resolve({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  const thumbSurvivor = await pF2;
  assert.equal(thumbSurvivor.usedCoordinator, true);
  assert.equal(u.frameSelectionInflight.has('vid_share_thumb'), false);

  // Both thumbnail waiters abort
  u.invalidateFrameSelectionCacheForVideo('vid_share_thumb');
  const acF3 = new AbortController();
  const acF4 = new AbortController();
  const pF3 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF3.signal });
  const pF4 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF4.signal });
  for (let i = 0; i < 40 && decCalls.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  acF3.abort();
  await assert.rejects(() => pF3, (err: any) => u.isAbortError(err));
  assert.equal(decCalls[1].abortCount, 0);
  acF4.abort();
  await assert.rejects(() => pF4, (err: any) => u.isAbortError(err));
  assert.equal(decCalls[1].abortCount, 1, 'Aborting final thumbnail waiter must abort underlying decision XHR');
  assert.equal(u.frameSelectionInflight.has('vid_share_thumb'), false);
});

