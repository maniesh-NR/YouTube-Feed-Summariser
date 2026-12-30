import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  loadUserscriptVmHarness
} from './vm-harness';

test('88. F-07: generateAlternativeTitle bypassCache keeps newer altTitleInFlight entry and blocks stale cache overwrite', async () => {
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

  const { u, win } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_f07_alt: '[00:05] Deep dive into lithium-sulfur batteries and cycle stability improvements.'
  };

  const pSlow = u.generateAlternativeTitle('vid_f07_alt', 'Crazy Battery Secret!', { bypassCache: false });
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(genResolvers.length, 1);

  const pNew = u.generateAlternativeTitle('vid_f07_alt', 'Crazy Battery Secret!', { bypassCache: true, variantIndex: 1 });
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(genResolvers.length, 2);
  const newInFlightRef = u.altTitleInFlight.get('vid_f07_alt');
  assert.ok(newInFlightRef, 'New bypassCache request registered in altTitleInFlight');

  // Settle older request FIRST -> must NOT delete newer altTitleInFlight entry and must NOT write stale title
  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Slow Old Title' }] } }] })
  });
  await pSlow;

  assert.equal(
    u.altTitleInFlight.get('vid_f07_alt'),
    newInFlightRef,
    'Older finally must NOT delete newer bypassCache altTitleInFlight entry'
  );
  assert.equal(u.getCachedAltTitle('vid_f07_alt'), null, 'Superseded older request must NOT populate alt title cache');

  // Settle newer request -> writes fresh title and cleans up altTitleInFlight
  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Regenerated Battery Title' }] } }] })
  });
  const resNew = await pNew;
  assert.equal(resNew, 'Fresh Regenerated Battery Title');
  assert.equal(u.getCachedAltTitle('vid_f07_alt'), 'Fresh Regenerated Battery Title');
  assert.equal(u.altTitleInFlight.has('vid_f07_alt'), false);
});

test('89. F-07: selectBestThumbnailFrame guards inflight map ownership and invalidateFrameSelectionCacheForVideo clears variants cleanly', async () => {
  const decisionResolvers: Array<(payload: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        decisionResolvers.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_f07_thumb: 'https://i.ytimg.com/sb/vid_f07_thumb/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_other: 'https://i.ytimg.com/sb/vid_other/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_f07_thumb: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_other: [{ startMillis: '45000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_f07_thumb: '[00:10] Frame 0 intro\n[00:45] Frame 1 diagram\n[01:20] Frame 2 bench',
    vid_other: '[00:15] Other video diagram'
  };

  // Start slow request on cacheKey='vid_f07_thumb', then bypassCache request on same cacheKey
  const fSlow = u.selectBestThumbnailFrame('vid_f07_thumb', 'Orig', 'AI', { durationSeconds: 180 });
  for (let i = 0; i < 30 && decisionResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const fFast = u.selectBestThumbnailFrame('vid_f07_thumb', 'Orig', 'AI', { durationSeconds: 180, bypassCache: true });
  for (let i = 0; i < 30 && decisionResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const latestInflight = u.frameSelectionInflight.get('vid_f07_thumb');
  assert.ok(latestInflight);

  // Settle older slow call first (picking frame_0) -> must NOT delete newer inflight or cache stale frame_0
  decisionResolvers[0]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  const chosenSlow = await fSlow;
  assert.equal(u.frameSelectionInflight.get('vid_f07_thumb'), latestInflight);
  assert.equal(u.frameSelectionCache.has('vid_f07_thumb'), false, 'Stale frame selection must not write cache');

  // Settle newer call (picking frame_1) -> writes cache cleanly with distinct candidate from frame_0
  decisionResolvers[1]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_1' } } }) });
  const chosenFast = await fFast;
  assert.ok(chosenFast.tsStr && chosenFast.tsStr !== chosenSlow.tsStr, 'frame_1 should resolve to a distinct timestamp from frame_0');
  assert.equal(u.frameSelectionCache.get('vid_f07_thumb')?.tsStr, chosenFast.tsStr);

  // Add variant keys & unrelated video key, verify targeted invalidation
  u.frameSelectionCache.set('vid_f07_thumb:v2', chosenFast);
  u.frameSelectionCache.set('vid_other', { tsStr: '00:15', usedCoordinator: true });
  u.invalidateFrameSelectionCacheForVideo('vid_f07_thumb');
  assert.equal(u.frameSelectionCache.has('vid_f07_thumb'), false);
  assert.equal(u.frameSelectionCache.has('vid_f07_thumb:v2'), false);
  assert.equal(u.frameSelectionCache.has('vid_other'), true, 'Invalidation must preserve other videos');
});

test('90. F-07: Feed card regeneration, revert, detach, and recycling prevent stale AI title/thumbnail or loading clobber', async () => {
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
      if (url.includes('/decisions')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'cand_0' } } })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, doc, win, makeStub } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_card_A: '[00:10] Video A technical breakdown',
    vid_card_B: '[00:10] Video B completely different topic'
  };

  const makeCard = (videoId: string, origTitle: string) => {
    const card = makeStub('ytd-rich-item-renderer');
    card.dataset.ytaisVideoId = videoId;
    card._originalTitle = origTitle;
    const link = makeStub('a');
    link.id = 'video-title';
    link.href = `/watch?v=${videoId}`;
    link.textContent = origTitle;
    const switchBtn = makeStub('button');
    switchBtn.className = 'yt-alt-title-btn';
    const regenBtn = makeStub('button');
    regenBtn.className = 'yt-regen-title-btn';
    card.appendChild(link);
    card.appendChild(switchBtn);
    card.appendChild(regenBtn);
    doc.body.appendChild(card);
    return { card, link, switchBtn, regenBtn };
  };

  // Case 1: Slow apply superseded by regenerateCardTitle -> older completion must not clear newer loading or overwrite title
  const c1 = makeCard('vid_card_A', 'Original Card A');
  const slowApplyP = u.applyAiTitleToCard(c1.card, true);
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(c1.switchBtn.classList.contains('loading'), true);

  const regenP = u.regenerateCardTitle(c1.card);
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(c1.switchBtn.classList.contains('loading'), true);

  // Finish slow first call while second regeneration is still loading
  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Card Title A' }] } }] })
  });
  const slowApplyRes = await slowApplyP;
  assert.equal(slowApplyRes, null, 'Superseded card apply must return null');
  assert.equal(c1.switchBtn.classList.contains('loading'), true, 'Superseded card finally must NOT strip loading from newer regeneration');
  assert.equal(c1.link.textContent, 'Original Card A');

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Regenerated Card A' }] } }] })
  });
  const regenRes = await regenP;
  assert.equal(regenRes, 'Fresh Regenerated Card A');
  assert.equal(c1.link.textContent, 'Fresh Regenerated Card A');
  assert.equal(c1.switchBtn.classList.contains('loading'), false);

  // Case 2: Slow apply superseded by revertCardToNonAiTitle OR recycled to vid_card_B
  u.deleteCachedAltTitle('vid_card_A');
  const openWinA = new u.SummaryWindow('vid_card_A', 'Original Card A');
  u.activeWindows.set('vid_card_A', openWinA);

  const c2 = makeCard('vid_card_A', 'Original Card A');
  const slowBeforeRecycleP = u.applyAiTitleToCard(c2.card, true);
  for (let i = 0; i < 30 && genResolvers.length < 3; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  // Revert then recycle card to vid_card_B while genResolvers[2] is still pending
  u.revertCardToNonAiTitle(c2.card);
  assert.equal(c2.switchBtn.classList.contains('loading'), false);
  u.resetRecycledFeedCardState(c2.card);
  c2.card.dataset.ytaisVideoId = 'vid_card_B';
  c2.card._originalTitle = 'Original Card B';
  c2.link.textContent = 'Original Card B';

  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Ghost Stale A After Recycle' }] } }] })
  });
  await slowBeforeRecycleP;
  assert.equal(c2.card.dataset.ytaisVideoId, 'vid_card_B');
  assert.equal(c2.link.textContent, 'Original Card B', 'Recycled card must ignore stale video A completion');
  assert.equal(c2.card._aiTitle, undefined);
  openWinA.close();
});

test('91. F-07: Watch page regeneration, revert, and SPA navigation guard against stale title/thumbnail mutations', async () => {
  const genResolvers: Array<(payload: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_watch_1',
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

  const { u, doc, win, makeStub } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_watch_1: '[00:05] Watch video 1 transcript details',
    vid_watch_2: '[00:05] Watch video 2 transcript details'
  };

  const watchMeta = makeStub('ytd-watch-metadata');
  const titleScope = makeStub('div');
  titleScope.id = 'title';
  titleScope.dataset.ytaisWatchVideoId = 'vid_watch_1';
  titleScope._originalTitle = 'Watch Video One Original';
  const h1 = makeStub('h1');
  h1.textContent = 'Watch Video One Original';
  const switchBtn = makeStub('button');
  switchBtn.className = 'yt-alt-title-btn';
  const regenBtn = makeStub('button');
  regenBtn.className = 'yt-regen-title-btn';
  titleScope.appendChild(h1);
  titleScope.appendChild(switchBtn);
  titleScope.appendChild(regenBtn);
  watchMeta.appendChild(titleScope);
  doc.body.appendChild(watchMeta);

  // Start slow apply, supersede with regenerateWatchPageTitle
  const pSlow = u.applyAiTitleToWatchPage(titleScope, true);
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const pRegen = u.regenerateWatchPageTitle(titleScope);
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Watch Title 1' }] } }] })
  });
  await pSlow;
  assert.equal(switchBtn.classList.contains('loading'), true, 'Superseded watch apply must keep loading active for newer regen');

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Watch Title 1' }] } }] })
  });
  const regenWatchRes = await pRegen;
  assert.equal(regenWatchRes, 'Fresh Watch Title 1');
  assert.equal(titleScope._aiTitle, 'Fresh Watch Title 1');
  assert.equal(switchBtn.classList.contains('loading'), false);

  // Navigate to vid_watch_2 while a third request for vid_watch_1 is in-flight -> stale must not overwrite vid_watch_2
  u.deleteCachedAltTitle('vid_watch_1');
  const pBeforeNav = u.regenerateWatchPageTitle(titleScope);
  for (let i = 0; i < 30 && genResolvers.length < 3; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  win.location.href = 'https://www.youtube.com/watch?v=vid_watch_2';
  win.location.search = '?v=vid_watch_2';
  h1.textContent = 'Watch Video Two Original';
  u.syncWatchPageTitle();
  assert.equal(titleScope.dataset.ytaisWatchVideoId, 'vid_watch_2');

  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Vid 1 After SPA Nav' }] } }] })
  });
  const resAfterNav = await pBeforeNav;
  assert.equal(resAfterNav, null);
  assert.equal(titleScope.dataset.ytaisWatchVideoId, 'vid_watch_2');
  assert.notEqual(h1.textContent, 'Stale Vid 1 After SPA Nav');
});

