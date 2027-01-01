import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadUserscriptVm } from './integration-vm-harness.ts';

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

  win.text = 'Updated summary v2';
  win.renderAll();
  win.translatedLang = 'Japanese';
  win.translatedText = 'Koushin sareta youyaku';
  win.renderAll();
  assert.equal(win.modalScrim, initialModal, 'renderAll preserves modalScrim instance');
  assert.equal(win.windowBox, initialBox, 'renderAll preserves floating windowBox instance');
  assert.equal(win.composerWrapEl, initialComposer, 'renderAll preserves composerWrapEl instance');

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

  const idxAfterBoot = u.getCacheIndex();
  assert.ok('sum:v_orphan' in idxAfterBoot, 'Startup reconciliation adopts orphaned sum: key');
  assert.equal('sum:v_dangling' in idxAfterBoot, false, 'Startup reconciliation prunes dangling index key');

  const listBeforeRoutine = listCalls;
  trackingCountReads = true;
  const cachedCount = u.getCachedSummariesCount();
  trackingCountReads = false;
  assert.equal(cachedCount, 3);
  assert.equal(payloadReadsDuringCount, 0, 'Check 49a invariant: getCachedSummariesCount reads zero summary payloads');
  const readHit = u.readCache('v_closed', 'summary', 'video', true, 'executive');
  assert.equal(readHit?.text, 'Closed summary');
  assert.equal(listCalls, listBeforeRoutine, 'readCache and getCachedSummariesCount never call GM_listValues on clean index');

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

  assert.equal(u.isCacheWriteSuppressed('v_closed', staleClosedToken.cacheEpoch, staleClosedToken.videoEpoch), true);
  const suppressedWrite = u.writeCache('v_closed', 'summary', 'video', { title: 'Resurrect?', text: 'Should not write' }, 'executive', {
    expectedCacheEpoch: staleClosedToken.cacheEpoch,
    expectedVideoEpoch: staleClosedToken.videoEpoch
  });
  assert.equal(suppressedWrite.ok, false);
  assert.equal(gmStore.has('sum:v_closed'), false, 'Cleared closed summary is never resurrected by stale in-flight completion');

  const openWrite = u.writeCache('v_open', 'summary', 'video', { title: 'Open v2', text: 'Updated open summary' }, 'executive', {
    expectedCacheEpoch: openToken.cacheEpoch,
    expectedVideoEpoch: openToken.videoEpoch
  });
  assert.equal(openWrite.ok, true);
  openWin.close();
});

test('F-10D.10: M-04 bounded retention, QuotaExceededError recovery, interrupted migration recovery, future-schema deferral & ASYNC-OBS-02 listener safety in userscript VM', () => {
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

  const rawLegacyBefore = JSON.stringify(bulkEnv.gmStore.get('pod:v_legacy_unwritten'));
  assert.equal('episodeId' in bulkEnv.gmStore.get('pod:v_legacy_unwritten'), false, 'Migration leaves legacy pod payload untouched until edited');
  const normEp = bulkEnv.u.normalizeLegacyPodcastEpisode(bulkEnv.gmStore.get('pod:v_legacy_unwritten'), 'v_legacy_unwritten');
  assert.ok(normEp.episode.episodeId.startsWith('pod_legacy_'));
  assert.equal(JSON.stringify(bulkEnv.gmStore.get('pod:v_legacy_unwritten')), rawLegacyBefore, 'Read/normalization does not mutate raw stored podcast');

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

  const userscriptSrc = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const lines = userscriptSrc.split(/\r?\n/);
  const unguardedGmLines: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    if (/\b(?:GM_setValue|GM_deleteValue)\b/.test(lines[i])) {
      const prevWindow = lines.slice(Math.max(0, i - 40), i + 1).join('\n');
      if (!/function safeGmSet\b|function safeGmDelete\b/.test(prevWindow)) {
        unguardedGmLines.push(lineNo);
      }
    }
  }
  assert.deepEqual(unguardedGmLines, [], 'Userscript must route all GM_setValue/GM_deleteValue calls through safeGmSet/safeGmDelete');

  for (const rel of ['src/App.tsx', 'src/hooks/useSimController.ts', 'src/hooks/useSimControllerCore.ts']) {
    const controllerSrc = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(/\blocalStorage\.(?:setItem|removeItem)\b/.test(controllerSrc), false, `${rel} must not invoke raw localStorage.setItem/removeItem`);
  }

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
