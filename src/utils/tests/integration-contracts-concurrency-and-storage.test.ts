import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadUserscriptVm } from './integration-vm-harness.ts';

/**
 * Integration & Orchestration Contract Suite — Part 2 (Async Concurrency, Overlay, Cache & Storage Safety).
 * Covers F-10D.3 through F-10D.11.
 */
test('F-10D.3: H-04 SummaryWindow.runFactCheck aborts on close/startJob/modeSwitch, suppresses abort errors, and completes cleanly while minimized', async () => {
  const deferredFactChecks: Array<{
    resolve: (text: string) => void;
    rejectStatus: (status: number, msg: string) => void;
    aborted: boolean;
    signalSeen: boolean;
  }> = [];

  const env = loadUserscriptVm({
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        setTimeout(() => {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash' }] })
          });
        }, 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        const entry = {
          aborted: false,
          signalSeen: true,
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
        deferredFactChecks.push(entry);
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
  gmStore.set('keys', [{ id: 'k_fc', name: 'Fact Key', key: 'AIzaTestKey12345' }]);

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  // 1. Mode switch mid-flight aborts fact-check, avoids factStatus='error', and does not write stale cache
  const winMode = new u.SummaryWindow('vid_fc_mode', 'Fact Mode Video');
  winMode.opts = { ...winMode.opts, fallback: false, fc: true, src: false, factModel: 'gemini-2.5-flash' };
  winMode.status = 'done';
  winMode.mode = 'summary';
  winMode.source = 'transcript';
  winMode.text = 'Original summary text to fact check';
  const pMode = winMode.runFactCheck();
  await flushMicrotasks();
  assert.equal(deferredFactChecks.length, 1);
  assert.equal(winMode.factStatus, 'loading');

  winMode.mode = 'podcast';
  winMode.onModeOrSourceChanged();
  await pMode;
  assert.equal(deferredFactChecks[0].aborted, true, 'Switching away from summary aborts active fact-check XHR');
  assert.notEqual(winMode.factStatus, 'error', 'Aborting fact-check must not enter error state');
  deferredFactChecks[0].resolve('## Fact-check\nLate stale result');
  await flushMicrotasks();
  assert.equal(winMode.fact, null, 'Late fact-check response after mode switch is suppressed');
  winMode.close();

  // 2. Closing window mid-flight aborts & suppresses cache write
  const winClose = new u.SummaryWindow('vid_fc_close', 'Fact Close Video');
  winClose.opts = { ...winClose.opts, fallback: false, fc: true, src: false, factModel: 'gemini-2.5-flash' };
  winClose.status = 'done';
  winClose.mode = 'summary';
  winClose.source = 'transcript';
  winClose.text = 'Summary before close';
  const pClose = winClose.runFactCheck();
  await flushMicrotasks();
  assert.equal(deferredFactChecks.length, 2);
  winClose.close();
  await pClose;
  assert.equal(deferredFactChecks[1].aborted, true, 'Closing window aborts active fact-check');
  assert.equal(gmStore.has('sum:vid_fc_close:transcript'), false, 'Aborted fact-check must not write cache');

  // 3. Minimized completion still commits & persists using captured context
  const winMin = new u.SummaryWindow('vid_fc_min', 'Fact Minimized Video');
  winMin.opts = { ...winMin.opts, fallback: false, fc: true, src: false, factModel: 'gemini-2.5-flash' };
  winMin.status = 'done';
  winMin.mode = 'summary';
  winMin.source = 'transcript';
  winMin.text = 'Summary for minimized completion';
  const pMin = winMin.runFactCheck();
  await flushMicrotasks();
  assert.equal(deferredFactChecks.length, 3);
  winMin.minimize();
  assert.equal(winMin.isOpen, false);
  assert.equal(deferredFactChecks[2].aborted, false, 'Minimizing must not cancel active fact-check');
  deferredFactChecks[2].resolve('## Fact-check\nVerified while minimized');
  await pMin;
  assert.equal(winMin.factStatus, 'done');
  assert.ok(String(winMin.fact?.text || '').includes('Verified while minimized'));
  winMin.close();
});

test('F-10D.4: H-04 SummaryWindow.translateCurrentContent supersedes rapid language switch cleanly and cancels on modeSwitch/close', async () => {
  const translateCalls: Array<{
    idx: number;
    aborted: boolean;
    resolve: (text: string) => void;
    rejectAbort: () => void;
  }> = [];

  const env = loadUserscriptVm({
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        setTimeout(() => {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash' }] })
          });
        }, 0);
        return { abort: () => {} };
      }
      if (url.includes('/v1beta/decisions')) {
        setTimeout(() => {
          opts.onload?.({ status: 404, responseText: '{}' });
        }, 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        const idx = translateCalls.length + 1;
        const entry = {
          idx,
          aborted: false,
          resolve: (text: string) => {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })
            });
          },
          rejectAbort: () => opts.onabort?.()
        };
        translateCalls.push(entry);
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
  gmStore.set('keys', [{ id: 'k_tr', name: 'Translate Key', key: 'AIzaTestKey12345' }]);

  const flush = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  const win = new u.SummaryWindow('vid_tr_4c1', 'Translate Race');
  win.opts = { ...win.opts, fallback: false };
  win.status = 'done';
  win.mode = 'summary';
  win.source = 'transcript';
  win.text = 'Hello world summary';

  // Start Spanish translation, then immediately supersede with Japanese before Spanish resolves
  const pEs = win.translateCurrentContent('Spanish');
  await flush();
  assert.equal(translateCalls.length, 1);
  assert.equal(win.translating, true);
  assert.equal(win._translatingTargetLang, 'Spanish');

  const pJa = win.translateCurrentContent('Japanese');
  await flush();
  assert.equal(translateCalls[0].aborted, true, 'Request 1 (Spanish) aborted when Japanese is requested');
  assert.equal(translateCalls.length, 2);
  assert.equal(win._translatingTargetLang, 'Japanese');

  // Even if Spanish somehow tries to deliver late response after abort, Japanese stays untouched
  translateCalls[0].resolve('Hola mundo tarde');
  await pEs;
  assert.equal(win.translating, true, 'Spanish cleanup must not clear Japanese translating flag');

  translateCalls[1].resolve('Konnichiwa sekai');
  await pJa;
  assert.equal(win.translating, false);
  assert.equal(win.translatedLang, 'Japanese');
  assert.equal(win.translatedText, 'Konnichiwa sekai');
  assert.equal(win.translationActive, true);
  assert.equal(win.translateError, '');

  // Mode switch during a 3rd translation aborts cleanly without error state
  const pFr = win.translateCurrentContent('French');
  await flush();
  assert.equal(translateCalls.length, 3);
  win.mode = 'podcast';
  win.onModeOrSourceChanged();
  await pFr;
  assert.equal(translateCalls[2].aborted, true);
  assert.equal(win.translating, false);
  assert.equal(win.translateError, '');
  win.close();
});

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

  // 1. Closing during Part 1 generation aborts request and does NOT fall back to deterministic script or write storage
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

  // 2. Multi-part continuation + prefetch abortion when episode is regenerated mid-Part-2
  const winMulti = new u.SummaryWindow('vid_pod_multi', 'Pod Multi-Part');
  winMulti.mode = 'podcast';
  winMulti.status = 'done';
  // Construct > 1400 chars so splitSummaryIntoPodcastSections creates 2 parts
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

  // Seed a stale prefetch waiter alongside the active ones
  const fakeCtrl = new AbortController();
  winMulti._podcastAudioWaiters.add(fakeCtrl);

  // Regenerate triggers cancelPodcastGeneration -> aborts Part 2 and pending audio waiters
  const pRegen = winMulti.generatePodcastFromSummary();
  await flush();
  assert.equal(genCalls[2].aborted, true, 'Part 2 continuation aborted when episode regenerated');
  assert.equal(fakeCtrl.signal.aborted, true, 'Pending podcast audio waiter aborted on regeneration');
  assert.equal(audioPrefetchCalls.every((c) => c.aborted), true, 'All in-flight TTS prefetch XHRs aborted on regeneration');
  assert.equal(winMulti.podcastAudioPrefetch.size, 0, 'Podcast audio prefetch cache cleared on regeneration');
  assert.equal(genCalls.length, 4);

  // Close second generation cleanly too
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

  // 1. Mode switch away from podcast mid-interaction aborts, suppresses fallback turn splicing, and never plays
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

  // 2. Minimized completion with continueAudioOnMinimize=false persists turns WITHOUT auto-playing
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

  // 3. Minimized completion with continueAudioOnMinimize=true DOES play response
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

test('F-10D.7: H-03 / M-02 AUD-08 1:1 verbatim helper mirror and SummaryWindow incremental renderAll VM contract', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const helpersPath = path.resolve(process.cwd(), 'src/utils/userscript-helpers.ts');
  const overlayHelpersPath = path.resolve(process.cwd(), 'src/utils/helpers/overlay-dialogs.ts');
  const userscriptSrc = fs.readFileSync(userscriptPath, 'utf8');
  const helpersSrc =
    fs.readFileSync(helpersPath, 'utf8') + '\n' + fs.readFileSync(overlayHelpersPath, 'utf8');

  const requiredSymbols = [
    'DIALOG_Z_INDEX_TIERS',
    'computeTieredOverlayZIndex',
    'getOverlayTierPriority',
    'resolveOverlayAriaAttrs',
    'sortOverlayStackByPriority',
    'getTopmostConnectedOverlay',
    'resolveEscapeDismissTarget',
    'resolveFocusTrapStep',
    'resolveRenderAllAction',
    'resolvePreserveBodyScrollTop'
  ];
  for (const sym of requiredSymbols) {
    assert.ok(helpersSrc.includes(sym), `helpers exports ${sym}`);
    assert.ok(userscriptSrc.includes(sym), `userscript mirrors ${sym}`);
  }

  const env = loadUserscriptVm();
  const { u } = env;
  const win = new u.SummaryWindow('vid_f10d7', 'Incremental Render Contract');
  win.status = 'done';
  win.text = 'Initial summary v1';

  // When not yet open and not closed, renderAll stays dock-only unless showModal() mounted DOM
  assert.equal(
    u.resolveRenderAllAction({
      closed: win.closed,
      isOpen: win.isOpen,
      isMaximized: win.isOpen,
      hasMountedDom: Boolean(win.modalScrim && win.windowBox && win.modalScrim.isConnected)
    }),
    'dock_only'
  );
  win.showModal();
  const initialModal = win.modalScrim;
  const initialBox = win.windowBox;
  const initialComposer = win.composerWrapEl;
  assert.ok(initialModal && initialBox, 'showModal mounts modalScrim & windowBox');

  // Repeated renderAll calls update in place instead of tearing down scrim/window identity
  win.text = 'Updated summary v2';
  win.renderAll();
  win.translatedLang = 'Japanese';
  win.translatedText = 'Koushin sareta youyaku';
  win.renderAll();
  assert.equal(win.modalScrim, initialModal, 'renderAll preserves modalScrim instance');
  assert.equal(win.windowBox, initialBox, 'renderAll preserves floating windowBox instance');
  assert.equal(win.composerWrapEl, initialComposer, 'renderAll preserves composerWrapEl instance');

  // Closed windows skip renderAll and never resurrect
  win.close();
  assert.equal(win.closed, true);
  win.renderAll();
  assert.equal(win.isOpen, false);
  assert.equal(u.resolveRenderAllAction({ closed: win.closed, isOpen: true, isMaximized: true, hasMountedDom: true }), 'skip_closed');
});

test('F-10D.8: M-02 disconnected overlay stack pruning and idempotent close contract in userscript VM', () => {
  const env = loadUserscriptVm();
  const { u } = env;

  assert.equal(typeof u.getConnectedOverlayStackEntries, 'function', 'getConnectedOverlayStackEntries exposed on test harness');
  assert.equal(u.getConnectedOverlayStackEntries().length, 0);

  // Confirm dialog -> Cancel settles promise false once even if closed twice
  let resolvedVal: boolean | null = null;
  const confirmPromise = u.showShadowConfirmDialog({
    title: 'Reset?',
    message: 'Testing double-close idempotency.',
    confirmLabel: 'Reset',
    cancelLabel: 'Keep'
  }).then((v: boolean) => {
    resolvedVal = v;
    return v;
  });

  const entriesDuringConfirm = u.getConnectedOverlayStackEntries();
  assert.ok(entriesDuringConfirm.length >= 1);
  assert.equal(entriesDuringConfirm[entriesDuringConfirm.length - 1].tier, 'confirm_dialog');

  u.closeActiveConfirmDialog(false);
  u.closeActiveConfirmDialog(true);
  return confirmPromise.then((res: boolean) => {
    assert.equal(res, false);
    assert.equal(resolvedVal, false, 'Double close resolves once with first settlement');
    assert.equal(u.getConnectedOverlayStackEntries().length, 0, 'Overlay stack empty after close');
  });
});

test('F-10D.9: M-03 cache index reconciliation, zero-scan readCache/count, clearAllCache open/Class-A/Q&A preservation, and 4C-1 async epoch suppression in userscript VM', async () => {
  let listCalls = 0;
  let payloadReadsDuringCount = 0;
  let trackingCountReads = false;

  const initialGmData: Record<string, any> = {
    keys: [{ id: 'k1', name: 'Primary', key: 'AIzaTestPrimaryKey' }],
    response_ratings: { 'v_closed:summary': { rating: 'up', updatedAt: 123 } },
    'draft:v_closed': 'Saved user draft',
    'chat:v_closed': [{ role: 'user', text: 'Keep my chat' }],
    chat_index: { v_closed: 100 },
    'sum:v_closed': { videoId: 'v_closed', title: 'Closed', text: 'Closed summary', ts: 100 },
    'sum:v_orphan': { videoId: 'v_orphan', title: 'Orphan', text: 'Orphan summary', ts: 150 },
    'sum:v_open': { videoId: 'v_open', title: 'Open', text: 'Open summary', ts: 200 },
    'pod:v_pod_ai': { title: 'AI Pod', createdAt: 100, turns: [{ speaker: 'Host', text: 'Hi' }] },
    'pod:v_pod_qa': { title: 'QA Pod', createdAt: 200, turns: [{ speaker: 'You', text: 'Question?', isUser: true }] },
    cache_index: { 'sum:v_dangling': 500, 'sum:v_closed': 100, 'sum:v_open': 200 }
  };

  const env = loadUserscriptVm({
    initialGmData,
    onGmList: () => {
      listCalls++;
    },
    onGmGet: (k: string) => {
      if (trackingCountReads && (k.startsWith('sum:') || k.startsWith('sut:') || k.startsWith('trn:') || k.startsWith('trt:'))) {
        payloadReadsDuringCount++;
      }
    }
  });
  const { u, gmStore } = env;

  // Startup migration adopted v_orphan & pruned v_dangling
  const idxAfterBoot = u.getCacheIndex();
  assert.ok('sum:v_orphan' in idxAfterBoot, 'Startup reconciliation adopts orphaned sum: key');
  assert.equal('sum:v_dangling' in idxAfterBoot, false, 'Startup reconciliation prunes dangling index key');

  // Routine readCache & getCachedSummariesCount do NOT trigger GM_listValues or full payload scans
  const listBeforeRoutine = listCalls;
  trackingCountReads = true;
  const cachedCount = u.getCachedSummariesCount();
  trackingCountReads = false;
  assert.equal(cachedCount, 3);
  assert.equal(payloadReadsDuringCount, 0, 'Check 49a invariant: getCachedSummariesCount reads zero summary payloads');
  const readHit = u.readCache('v_closed', 'summary', 'video', true, 'executive');
  assert.equal(readHit?.text, 'Closed summary');
  assert.equal(listCalls, listBeforeRoutine, 'readCache and getCachedSummariesCount never call GM_listValues on clean index');

  // Capture 4C-1 async tokens BEFORE clearAllCache
  const staleClosedToken = u.captureCacheAsyncToken('v_closed');
  const openWin = u.openForVideo({ videoId: 'v_open', title: 'Open' });
  const openToken = u.captureCacheAsyncToken('v_open');

  const clearStats = u.clearAllCache();
  assert.ok(clearStats.clearedCacheCount >= 2, 'Closed + orphan cache entries cleared');
  assert.equal(clearStats.preservedOpenCount, 1, 'Open window summary preserved');
  assert.equal(clearStats.clearedPodCount, 1, 'AI-only regenerable pod deleted');
  assert.equal(clearStats.preservedProtectedPodCount, 1, 'Class E Q&A podcast preserved');

  assert.ok(gmStore.has('sum:v_open'), 'Open summary stays in GM storage');
  assert.ok('sum:v_open' in u.getCacheIndex(), 'Open summary stays indexed in cache_index after clear');
  assert.equal(gmStore.has('sum:v_closed'), false);
  assert.equal(gmStore.has('sum:v_orphan'), false);
  assert.equal(gmStore.has('pod:v_pod_ai'), false);
  assert.ok(gmStore.has('pod:v_pod_qa'), 'Q&A podcast remains in GM storage');
  assert.ok(gmStore.has('keys'), 'Class A API keys untouched');
  assert.ok(gmStore.has('draft:v_closed'), 'Class A draft untouched');
  assert.ok(gmStore.has('chat:v_closed'), 'Class A chat history untouched');
  assert.ok(gmStore.has('response_ratings'), 'Class A ratings untouched');

  // Stale in-flight async write for cleared closed video is suppressed
  assert.equal(u.isCacheWriteSuppressed('v_closed', staleClosedToken.cacheEpoch, staleClosedToken.videoEpoch), true);
  const suppressedWrite = u.writeCache('v_closed', 'summary', 'video', { title: 'Resurrect?', text: 'Should not write' }, 'executive', {
    expectedCacheEpoch: staleClosedToken.cacheEpoch,
    expectedVideoEpoch: staleClosedToken.videoEpoch
  });
  assert.equal(suppressedWrite.ok, false);
  assert.equal(gmStore.has('sum:v_closed'), false, 'Cleared closed summary is never resurrected by stale in-flight completion');

  // Open window retains ability to update its own cache if needed, then closes cleanly
  const openWrite = u.writeCache('v_open', 'summary', 'video', { title: 'Open v2', text: 'Updated open summary' }, 'executive', {
    expectedCacheEpoch: openToken.cacheEpoch,
    expectedVideoEpoch: openToken.videoEpoch
  });
  assert.equal(openWrite.ok, true);
  openWin.close();
});

test('F-10D.10: M-04 bounded retention, QuotaExceededError recovery, interrupted migration recovery, future-schema deferral & ASYNC-OBS-02 listener safety in userscript VM', () => {
  // 1. QuotaExceededError on write triggers regenerable eviction & succeeds while protecting Class A & Q&A
  let failOnce = true;
  const quotaEnv = loadUserscriptVm({
    initialGmData: {
      keys: [{ id: 'kActive', name: 'Key', key: 'AIzaValid' }],
      'draft:v_q': 'Important user draft',
      'sum:v_evictable': { videoId: 'v_evictable', title: 'Old Closed', text: 'Old summary body', ts: 100 },
      cache_index: { 'sum:v_evictable': 100 },
      'pod:v_qa_keep': { title: 'User QA', createdAt: 100, turns: [{ speaker: 'You', text: 'User question', isUser: true }] },
      pod_index: { v_qa_keep: 100 }
    },
    onGmSet: (k: string, v: any, store: Map<string, any>) => {
      if (k === 'sum:v_new_quota' && failOnce) {
        failOnce = false;
        const e: any = new Error('QuotaExceededError');
        e.name = 'QuotaExceededError';
        throw e;
      }
      store.set(k, v);
    }
  });
  const wq = quotaEnv.u.writeCache('v_new_quota', 'summary', 'video', { title: 'New', text: 'New summary' }, 'executive', {
    silentQuotaToast: true
  });
  assert.equal(wq.ok, true, 'QuotaExceededError recovers after evicting regenerable closed entries');
  assert.ok(quotaEnv.gmStore.has('keys'));
  assert.ok(quotaEnv.gmStore.has('draft:v_q'));
  assert.ok(quotaEnv.gmStore.has('pod:v_qa_keep'));

  // 2. Bounded ai_made (<= 500), models_cache (<= 25 + 7d TTL + orphan pruning), pod:* (<= 40) & stale win cleanup
  const seededBulk: Record<string, any> = {
    keys: [{ id: 'kLive1', name: 'Live', key: 'AIza1' }],
    models_cache: {
      kLive1: { ts: Date.now(), ids: ['gemini-3-flash'] },
      kExpired: { ts: Date.now() - 8 * 86400_000, ids: ['gemini-2'] },
      kOrphan: { ts: Date.now(), ids: ['gemini-3-flash'] }
    },
    'win:v_stale_win': { busy: false, hb: Date.now() - 8 * 86400_000 },
    'win:v_active_win': { busy: true, hb: Date.now() - 10 * 86400_000 },
    'pod:v_legacy_unwritten': { title: 'Legacy Pod', createdAt: 777, turns: [{ speaker: 'Host', text: 'Alpha' }] }
  };
  for (let i = 0; i < 508; i++) {
    seededBulk[`ai_made:v_ai_${i}`] = true;
  }
  const bulkEnv = loadUserscriptVm({
    initialGmData: seededBulk
  });
  const aiCount = Array.from(bulkEnv.gmStore.keys()).filter((k) => k.startsWith('ai_made:')).length;
  assert.equal(aiCount, 500, 'Migration enforces 500-entry bound on ai_made:*');
  assert.deepEqual(Object.keys(bulkEnv.gmStore.get('models_cache')), ['kLive1'], 'Expired & orphan models_cache keys pruned');
  assert.equal(bulkEnv.gmStore.has('win:v_stale_win'), false, 'Stale >7d non-busy window cleaned during migration');
  assert.equal(bulkEnv.gmStore.has('win:v_active_win'), true, 'Busy active window preserved across migration');

  // ASYNC-OBS-02: Legacy podcast normalized lazily WITHOUT rewriting raw storage unless modified
  const rawLegacyBefore = JSON.stringify(bulkEnv.gmStore.get('pod:v_legacy_unwritten'));
  assert.equal('episodeId' in bulkEnv.gmStore.get('pod:v_legacy_unwritten'), false, 'Migration leaves legacy pod payload untouched until edited');
  const normEp = bulkEnv.u.normalizeLegacyPodcastEpisode(bulkEnv.gmStore.get('pod:v_legacy_unwritten'), 'v_legacy_unwritten');
  assert.ok(normEp.episode.episodeId.startsWith('pod_legacy_'));
  assert.equal(JSON.stringify(bulkEnv.gmStore.get('pod:v_legacy_unwritten')), rawLegacyBefore, 'Read/normalization does not mutate raw stored podcast');

  // Interrupted migration recovery + cross-tab GM_addValueChangeListener without write feedback loop
  let setCallsDuringListener = 0;
  const recEnv = loadUserscriptVm({
    initialGmData: {
      ytais_storage_schema: { version: 1, status: 'in_progress', startedAt: 100 }
    },
    onGmSet: (k, v, store) => {
      setCallsDuringListener++;
      store.set(k, v);
    }
  });
  assert.equal(recEnv.gmStore.get('ytais_storage_schema').status, 'complete');
  assert.equal(recEnv.gmStore.get('ytais_storage_schema').recoveredFromInterruption, true);

  setCallsDuringListener = 0;
  const cacheIdxListeners = recEnv.gmValueListeners.get('cache_index') || [];
  for (const fn of cacheIdxListeners) {
    fn('cache_index', {}, { 'sum:remote_1': Date.now() }, true);
  }
  assert.equal(setCallsDuringListener, 0, 'Cross-tab cache_index listener must not echo GM_setValue back to storage');

  // Future schema version (> 1) defers migration & writes safely
  const futEnv = loadUserscriptVm({
    initialGmData: {
      ytais_storage_schema: { version: 3, status: 'complete' },
      future_custom_key: 'do_not_drop'
    }
  });
  assert.equal(futEnv.u.getStorageMigrationState().lastResult.status, 'future_version_deferred');
  const blockedFutWrite = futEnv.u.safeGmSet('sum:v_fut', { videoId: 'v_fut', text: 'blocked' });
  assert.equal(blockedFutWrite.ok, false);
  assert.equal(blockedFutWrite.reason, 'future_schema_deferred');
  assert.equal(futEnv.gmStore.get('future_custom_key'), 'do_not_drop');
});

test('F-10D.11: 4D-2 Live WS setup frame never sends [object Object], handles outputTranscription, and STORE-OBS-02 enforces universal safe storage writes under version > 1', async () => {
  // 1. Live WebSocket setup payload & outputTranscription extraction inside full userscript VM
  const wsInstances: any[] = [];
  class MockWebSocket {
    readyState = 0;
    sent: string[] = [];
    closed = false;
    onopen: (() => void) | null = null;
    onmessage: ((ev: any) => any) | null = null;
    onerror: ((err: any) => void) | null = null;
    onclose: (() => void) | null = null;
    constructor(public url: string) {
      wsInstances.push(this);
    }
    send(payload: string) {
      this.sent.push(payload);
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.readyState = 3;
      this.onclose?.();
    }
  }

  const env = loadUserscriptVm({
    webSocketCtor: MockWebSocket,
    initialGmData: {
      keys: [{ id: 'k1', name: 'Live', key: 'AIzaTestLiveKey' }]
    }
  });
  const win = env.u.openForVideo({ videoId: 'LIVE_SETUP_4D2', title: 'Live Model Fix Check' });
  win.status = 'done';
  win.text = '## TL;DR\nSodium electrolyte stability.';
  win.followUpMode = 'live';
  win.liveFollowUpModel = 'gemini-3.8-live';
  win.renderAll();

  await win.startLiveFollowUpSession();
  const ws = wsInstances[0];
  assert.ok(ws);
  ws.readyState = 1;
  ws.onopen?.();
  const setupObj = JSON.parse(ws.sent[0]);
  assert.equal(setupObj.setup.model, 'models/gemini-3.8-live');
  assert.equal(setupObj.setup.model.includes('[object Object]'), false);
  assert.ok((setupObj.setup.systemInstruction?.parts?.[0]?.text || '').includes('Sodium electrolyte'));

  win.composerTa.value = 'What about cycle life?';
  const turnPromise = win.sendFollowUp();
  await ws.onmessage?.({
    data: JSON.stringify({
      serverContent: {
        outputTranscription: { text: 'Over 1,500 cycles at 45C.' },
        turnComplete: true
      }
    })
  });
  await turnPromise;
  assert.equal(win.turns[0].a, 'Over 1,500 cycles at 45C.');
  win.close();

  // 2. STORE-OBS-02 static invariant: zero unguarded GM_setValue/GM_deleteValue outside safeGmSet/safeGmDelete
  const userscriptSrc = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const lines = userscriptSrc.split(/\r?\n/);
  const unguardedGmLines: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    // Allow only inside safeGmSet/safeGmDelete implementation lines
    if (/\b(?:GM_setValue|GM_deleteValue)\b/.test(lines[i])) {
      const prevWindow = lines.slice(Math.max(0, i - 40), i + 1).join('\n');
      if (!/function safeGmSet\b|function safeGmDelete\b/.test(prevWindow)) {
        unguardedGmLines.push(lineNo);
      }
    }
  }
  assert.deepEqual(unguardedGmLines, [], 'Userscript must route all GM_setValue/GM_deleteValue calls through safeGmSet/safeGmDelete');

  // 3. Simulator App.tsx must also route all localStorage writes through safeSimSetString/safeSimRemove/saveSimDraft
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'App.tsx'), 'utf8');
  assert.equal(/\blocalStorage\.(?:setItem|removeItem)\b/.test(appSrc), false, 'src/App.tsx must not invoke raw localStorage.setItem/removeItem');

  // 4. Future-schema version > 1 defers ALL preference & window persistence setters in userscript VM
  let writeCountUnderFuture = 0;
  const futEnv = loadUserscriptVm({
    initialGmData: {
      ytais_storage_schema: { version: 2, status: 'complete' },
      keys: [{ id: 'kOrig', name: 'Orig', key: 'AIzaOrig' }]
    },
    onGmSet: (_k, _v, store) => {
      writeCountUnderFuture++;
      store.set(_k, _v);
    }
  });
  writeCountUnderFuture = 0;
  futEnv.u.saveStoredKeys([{ id: 'kNew', name: 'New', key: 'AIzaNew' }]);
  futEnv.u.saveGlobalOpts({ fc: false });
  futEnv.u.setLastModel('gemini-3.5-flash-lite');
  futEnv.u.setChannelTitleRule('Some Channel', 'exempt');
  const futWin = futEnv.u.openForVideo({ videoId: 'FUT_WIN_4D2', title: 'Future Window' });
  futWin.commit();
  futWin.close();
  assert.equal(writeCountUnderFuture, 0, 'All userscript preference and window persistence writes defer when schema version > 1');
});



