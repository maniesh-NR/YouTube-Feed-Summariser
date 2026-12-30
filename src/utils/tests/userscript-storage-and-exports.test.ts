import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  buildLiveFollowUpSetupPayload,
  STORAGE_SCHEMA_VERSION,
  MAX_CACHE_ENTRY_BYTES,
  MAX_PODCAST_CACHE,
  PODCAST_MAX_BYTES,
  MAX_PODCAST_ENTRY_BYTES,
  MAX_AI_MADE_CACHE,
  MAX_MODELS_CACHE_KEYS,
  classifyStorageNamespace,
  estimateSerializedBytes,
  normalizeIndexMap,
  hasPodcastUserInteractions,
  classifyPodcastRetention,
  normalizeLegacyPodcastEpisode,
  isActiveWindowRecordForProtection,
  compactOversizedCacheEntry,
  planBoundedEviction,
  reconcileCacheIndexSnapshot,
  planCacheClear,
  pruneModelsCacheMap,
  evaluateStorageMigrationState
} from '../userscript-helpers';
import {
  SIM_STORAGE_SCHEMA_KEY,
  SIM_CACHE_DATA_KEY,
  SIM_CACHE_INDEX_KEY,
  SIM_CACHE_META_KEY,
  SIM_POD_PREFIX,
  SIM_POD_INDEX_KEY,
  SIM_CHAT_PREFIX,
  SIM_CHAT_INDEX_KEY,
  SIM_DRAFT_PREFIX,
  SIM_DRAFT_INDEX_KEY,
  SIM_AI_MADE_INDEX_KEY,
  MAX_SIM_SUMMARY_CACHE,
  runSimStorageMigration,
  loadSimClosedSummaries,
  saveSimClosedSummary,
  deleteSimCachedVideo,
  clearSimHistoryCache,
  loadSimPodcastEpisode,
  loadAllSimPodcasts,
  saveSimPodcastEpisode,
  saveSimChatTurns,
  saveSimDraft,
  recordSimAiMadeVideo,
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  safeSimSetString,
  safeSimRemove,
  type SimStorageLike
} from '../simulator-storage';
import {
  loadUserscriptVmHarness,
  wrapAuthorizedUserscriptSource
} from './vm-harness';

test('129. M-03 / M-04 / ASYNC-OBS-02 pure helpers and AUD-08 VM parity with userscript', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  // 1. classifyStorageNamespace parity across A..E & unknown
  for (const key of [
    'keys',
    'chat:v1',
    'draft:v1',
    'response_ratings',
    'opts',
    'ytais_storage_schema',
    'win:v1',
    'sum:v1',
    'pod:v1',
    'ai_made:v1',
    'models_cache',
    'custom_plugin_unknown_key'
  ]) {
    assert.deepEqual(clone(u.classifyStorageNamespace(key)), classifyStorageNamespace(key), `classifyStorageNamespace(${key}) parity`);
  }
  assert.equal(classifyStorageNamespace('keys').retentionClass, 'A');
  assert.equal(classifyStorageNamespace('opts').retentionClass, 'B');
  assert.equal(classifyStorageNamespace('win:abc').retentionClass, 'C');
  assert.equal(classifyStorageNamespace('sum:abc').retentionClass, 'D');
  assert.equal(classifyStorageNamespace('pod:abc').retentionClass, 'E');
  assert.equal(classifyStorageNamespace('third_party_key').retentionClass, 'unknown');

  // 2. hasPodcastUserInteractions & classifyPodcastRetention + ASYNC-OBS-02 normalizeLegacyPodcastEpisode
  const aiOnlyPod = { title: 'AI Only', turns: [{ speaker: 'Host A', text: 'Intro' }], createdAt: 1000 };
  const qaPod = {
    title: 'Q&A Pod',
    turns: [{ speaker: 'Host A', text: 'Intro' }, { speaker: 'You', text: 'Question?', isUser: true }],
    createdAt: 2000
  };
  assert.equal(hasPodcastUserInteractions(aiOnlyPod), false);
  assert.equal(hasPodcastUserInteractions(qaPod), true);
  assert.equal(classifyPodcastRetention(aiOnlyPod, false), 'regenerable');
  assert.equal(classifyPodcastRetention(aiOnlyPod, true), 'active_protected');
  assert.equal(classifyPodcastRetention(qaPod, false), 'user_content_protected');

  const legA = normalizeLegacyPodcastEpisode(aiOnlyPod, 'VID_LEG');
  const legB = normalizeLegacyPodcastEpisode(aiOnlyPod, 'VID_LEG');
  assert.equal(legA.migrated, true);
  assert.ok(legA.episode?.episodeId.startsWith('pod_legacy_'));
  assert.equal(legA.episode?.episodeId, legB.episode?.episodeId, 'Legacy episodeId deterministic across reads');
  assert.equal(legA.episode?.updatedAt, 1000);
  assert.deepEqual(clone(u.normalizeLegacyPodcastEpisode(aiOnlyPod, 'VID_LEG')), legA, 'AUD-08 normalizeLegacyPodcastEpisode parity');

  // 3. planBoundedEviction deterministic tie-break + all_protected safeguard
  const evRes = planBoundedEviction({
    index: { b: 100, a: 100, c: 200, openWin: 50, qaPod: 10 },
    entryBytes: { a: 500, b: 500, c: 500, openWin: 500, qaPod: 500 },
    maxEntries: 3,
    maxBytes: 1800,
    protectedKeys: ['openWin', 'qaPod']
  });
  assert.deepEqual(evRes.evicted, ['a', 'b'], 'Equal timestamps tie-break deterministically via localeCompare, protected skipped');
  assert.equal(evRes.status, 'evicted');

  const allProt = planBoundedEviction({
    index: { p1: 10, p2: 20, p3: 30 },
    entryBytes: { p1: 1000, p2: 1000, p3: 1000 },
    maxEntries: 1,
    maxBytes: 500,
    protectedKeys: ['p1', 'p2', 'p3']
  });
  assert.equal(allProt.status, 'all_protected');
  assert.equal(allProt.evicted.length, 0, 'Protected entries never deleted even when over cap');
  assert.deepEqual(
    clone(u.planBoundedEviction({ index: { b: 100, a: 100, c: 200 }, maxEntries: 1 })),
    planBoundedEviction({ index: { b: 100, a: 100, c: 200 }, maxEntries: 1 })
  );

  // 4. compactOversizedCacheEntry compacts heavy embedded images before skipping
  const bigImgEntry = {
    videoId: 'vBig',
    text: 'Summary text',
    images: { img1: 'data:image/png;base64,' + 'A'.repeat(MAX_CACHE_ENTRY_BYTES + 1024) },
    notes: []
  };
  const compRes = compactOversizedCacheEntry(bigImgEntry, MAX_CACHE_ENTRY_BYTES, 'sum:vBig');
  assert.equal(compRes.compacted, true);
  assert.equal(compRes.fits, true);
  assert.equal(compRes.entry.images, null);
  assert.ok(Array.isArray(compRes.entry.notes) && compRes.entry.notes.length === 1);

  // 5. reconcileCacheIndexSnapshot & planCacheClear & pruneModelsCacheMap & evaluateStorageMigrationState + stale win TTL
  const storeVals: Record<string, any> = {
    'sum:closed1': { videoId: 'closed1', text: 'Alpha', ts: 100 },
    'sum:open1': { videoId: 'open1', text: 'OpenBeta', ts: 200 },
    'sum:corrupt': { bad: true },
    'pod:closedAi': aiOnlyPod,
    'pod:closedQa': qaPod
  };
  const rec = reconcileCacheIndexSnapshot({
    rawIndex: { 'sum:dangling': 999, 'sum:corrupt': 888 },
    allStorageKeys: Object.keys(storeVals),
    readValue: (k) => storeVals[k] ?? null,
    openWindowIds: ['open1'],
    nowMs: 5000
  });
  assert.deepEqual(rec.pruned.sort(), ['sum:corrupt', 'sum:dangling']);
  assert.deepEqual(rec.adopted.sort(), ['sum:closed1', 'sum:open1']);
  assert.equal(rec.openProtectedCount, 1);

  const clr = planCacheClear({
    allStorageKeys: Object.keys(storeVals),
    rawIndex: rec.index,
    rawEntryBytes: rec.entryBytes,
    readValue: (k) => storeVals[k] ?? null,
    openWindowIds: ['open1'],
    prevInvalidationSeq: 4,
    nowMs: 6000
  });
  assert.deepEqual(clr.preservedCacheKeys, ['sum:open1']);
  assert.ok(clr.deleteCacheKeys.includes('sum:closed1'));
  assert.deepEqual(clr.deletePodKeys, ['pod:closedAi']);
  assert.deepEqual(clr.preservedPodKeys, ['pod:closedQa']);
  assert.equal(clr.nextInvalidationSeq, 5);

  const prunedModels = pruneModelsCacheMap(
    {
      kValid: { ts: 10_000_000, ids: ['gemini-3-flash'] },
      kOld: { ts: 100, ids: ['gemini-2'] },
      kOrphan: { ts: 10_000_000, ids: ['gemini-3-flash'] }
    },
    ['kValid'],
    MAX_MODELS_CACHE_KEYS,
    10_000_500
  );
  assert.deepEqual(Object.keys(prunedModels.cache), ['kValid']);
  assert.equal(prunedModels.prunedCount, 2);

  assert.equal(evaluateStorageMigrationState(null, STORAGE_SCHEMA_VERSION).action, 'run_fresh');
  assert.equal(evaluateStorageMigrationState({ version: 1, status: 'in_progress' }, STORAGE_SCHEMA_VERSION).action, 'recover_interrupted');
  assert.equal(evaluateStorageMigrationState({ version: 1, status: 'complete' }, STORAGE_SCHEMA_VERSION).action, 'noop_current');
  assert.equal(evaluateStorageMigrationState({ version: 2, status: 'complete' }, STORAGE_SCHEMA_VERSION).action, 'defer_future');
  assert.deepEqual(
    clone(u.evaluateStorageMigrationState({ version: 2, status: 'complete' })),
    evaluateStorageMigrationState({ version: 2, status: 'complete' })
  );

  const now = 20_000_000_000;
  assert.equal(isActiveWindowRecordForProtection({ busy: false, hb: now - 8 * 86400_000 }, now), false);
  assert.equal(isActiveWindowRecordForProtection({ busy: true, hb: now - 10 * 86400_000 }, now), true);
  assert.equal(estimateSerializedBytes('k', { a: 1 }), 8);
  assert.deepEqual(normalizeIndexMap({ a: 12, bad: 'x', __proto__: 9 } as any), { a: 12, bad: 0 });
  assert.equal(MAX_AI_MADE_CACHE, 500);
  assert.equal(MAX_PODCAST_CACHE, 40);
  assert.equal(PODCAST_MAX_BYTES, 2 * 1024 * 1024);
  assert.equal(MAX_PODCAST_ENTRY_BYTES, 256 * 1024);
});

test('130. simulator-storage engine enforces M-03, M-04, ASYNC-OBS-02, quota recovery, corruption tolerance & future schema deferral', () => {
  const createMemStorage = (opts: { throwQuotaOnPrefix?: string } = {}): SimStorageLike & { map: Map<string, string>; calls: { set: number } } => {
    const map = new Map<string, string>();
    let failedOnce = false;
    return {
      map,
      calls: { set: 0 },
      get length() {
        return map.size;
      },
      key(i: number) {
        return Array.from(map.keys())[i] ?? null;
      },
      getItem(k: string) {
        return map.has(k) ? map.get(k)! : null;
      },
      setItem(k: string, v: string) {
        this.calls.set++;
        if (opts.throwQuotaOnPrefix && k.startsWith(opts.throwQuotaOnPrefix) && !failedOnce) {
          failedOnce = true;
          const e: any = new Error('Quota exceeded');
          e.name = 'QuotaExceededError';
          throw e;
        }
        map.set(k, String(v));
      },
      removeItem(k: string) {
        map.delete(k);
      }
    };
  };

  const makeHist = (id: string, timestamp: number, summary = `Summary ${id}`) => ({
    id,
    title: `Video ${id}`,
    channel: 'Test Channel',
    views: '10K views',
    duration: '10:00',
    mode: 'summary' as const,
    model: 'gemini-3-flash',
    persona: 'executive' as const,
    summary,
    transcript: '[00:00] Transcript',
    timestamp
  });

  const makePod = (id: string, ts: number) => ({
    episodeId: `pod_${id}`,
    title: `Podcast ${id}`,
    hostCount: 2,
    hosts: [
      { id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Puck' as const, pitch: 1, style: 'Warm', color: '#38bdf8' },
      { id: 'h2', name: 'Maya', role: 'Analyst', voiceName: 'Kore' as const, pitch: 1, style: 'Crisp', color: '#f472b6' }
    ],
    turns: [{ id: `t_${id}_1`, speaker: 'Alex', role: 'Host', voiceName: 'Puck', pitch: 1, text: `Line ${id}` }],
    createdAt: ts,
    updatedAt: ts,
    isComplete: true,
    generatedParts: 1,
    totalParts: 1
  });

  // 1. Fresh initialization seeds default item ONLY once; reload is idempotent; cleared stays empty
  const s1 = createMemStorage();
  const seed = makeHist('D_seed_1', 1000, 'Seed summary');
  const m1 = runSimStorageMigration(s1, [], seed);
  assert.equal(m1.action, 'run_fresh');
  assert.equal(loadSimClosedSummaries(s1).items.length, 1);

  const clearRes = clearSimHistoryCache(s1, []);
  assert.equal(clearRes.ok, true);
  assert.equal(clearRes.deletedCacheCount, 1);
  // Simulate second mount after clear + reload (schema already complete -> noop, does NOT re-seed!)
  const m2 = runSimStorageMigration(s1, [], seed);
  assert.equal(m2.action, 'noop_current');
  assert.equal(loadSimClosedSummaries(s1).items.length, 0, 'Cleared history never re-seeds on reload');

  // 2. Bounded closed summary cap (100) + open-window protection + image compaction (>750 KiB)
  const s2 = createMemStorage();
  runSimStorageMigration(s2, []);
  for (let i = 0; i < MAX_SIM_SUMMARY_CACHE + 5; i++) {
    saveSimClosedSummary(s2, makeHist(`vid_${i}`, 1000 + i), ['vid_0']); // pin vid_0 as open window
  }
  const cacheMap2 = JSON.parse(s2.getItem(SIM_CACHE_DATA_KEY) || '{}');
  assert.equal(Object.keys(cacheMap2).length, MAX_SIM_SUMMARY_CACHE);
  assert.ok('vid_0' in cacheMap2, 'Open window summary preserved across LRU eviction');

  const imgComp = saveSimClosedSummary(
    s2,
    {
      ...makeHist('vid_big_img', 999999, 'Summary body'),
      images: { i1: 'data:image/png;base64,' + 'Z'.repeat(MAX_CACHE_ENTRY_BYTES + 2048) }
    } as any,
    []
  );
  assert.equal(imgComp.ok, true);
  assert.equal(imgComp.compacted, true);

  const imgImpossible = saveSimClosedSummary(
    s2,
    makeHist('vid_huge_text', 999999, 'X'.repeat(MAX_CACHE_ENTRY_BYTES + 10_000)),
    []
  );
  assert.equal(imgImpossible.ok, false);
  assert.equal(imgImpossible.reason, 'oversized_entry');

  // 3. Podcast Class E Q&A protection, 40-entry cap & legacy lazy normalization + Class A preservation on clear & quota retry
  const s3 = createMemStorage({ throwQuotaOnPrefix: SIM_POD_PREFIX + 'vid_quota_trigger' });
  // Legacy podcast missing episodeId/updatedAt present BEFORE v1 migration
  s3.setItem(SIM_POD_PREFIX + 'vid_legacy_qa', JSON.stringify({ title: 'Legacy QA', createdAt: 1234, turns: [{ speaker: 'You', text: 'Wait why?', isUser: true }] }));
  runSimStorageMigration(s3, []);
  s3.setItem('yt_sim_api_keys', JSON.stringify([{ id: 'k1', name: 'Key', key: 'AIza123' }]));
  saveSimChatTurns(s3, 'vid_closed_a', [{ q: 'Follow up question', a: 'Answer', model: 'gemini-3-flash' }]);
  saveSimDraft(s3, 'vid_closed_a', 'Unsent draft text');
  saveSimClosedSummary(s3, makeHist('vid_closed_a', 500, 'Alpha'), []);

  const legRead = loadSimPodcastEpisode(s3, 'vid_legacy_qa');
  assert.ok(legRead.episode?.episodeId.startsWith('pod_legacy_'));
  assert.equal(legRead.episode?.updatedAt, 1234);

  // Trigger QuotaExceededError on podcast write -> frees closed regenerable summary while preserving Class A + Q&A
  const quotaRes = saveSimPodcastEpisode(s3, 'vid_quota_trigger', makePod('qt_1', 2000), []);
  assert.equal(quotaRes.ok, true);
  assert.equal(quotaRes.quotaRecovered, true);
  assert.ok(s3.getItem('yt_sim_api_keys')?.includes('AIza123'), 'Class A API keys survive quota recovery');
  assert.ok(s3.getItem(SIM_CHAT_PREFIX + 'vid_closed_a')?.includes('Follow up'), 'Class A chat turns survive quota recovery & clear');
  assert.equal(s3.getItem(SIM_DRAFT_PREFIX + 'vid_closed_a'), 'Unsent draft text', 'Class A draft survives quota recovery');
  assert.ok(s3.getItem(SIM_POD_PREFIX + 'vid_legacy_qa'), 'Class E user Q&A podcast survives clear/quota recovery');

  // Exceed 40 podcast entries -> Q&A episode kept, oldest non-Q&A evicted
  for (let i = 0; i < MAX_PODCAST_CACHE + 3; i++) {
    saveSimPodcastEpisode(s3, `pod_bulk_${i}`, makePod(`b_${i}`, 3000 + i), []);
  }
  assert.equal(Object.keys(loadAllSimPodcasts(s3).episodes).length, MAX_PODCAST_CACHE);
  assert.ok(s3.getItem(SIM_POD_PREFIX + 'vid_legacy_qa'), 'Q&A podcast remains protected during 40-cap eviction');

  // 4. Async epoch invalidation + deleteSimCachedVideo monotonicity + corrupted JSON + interrupted/future schema
  const s4 = createMemStorage();
  runSimStorageMigration(s4, []);
  const tokenBeforeClear = captureSimCacheAsyncToken(s4, 'vid_stale_async');
  saveSimClosedSummary(s4, makeHist('vid_stale_async', 10, 'T'), []);
  clearSimHistoryCache(s4, []);
  assert.equal(isSimCacheWriteSuppressed(s4, 'vid_stale_async', tokenBeforeClear.cacheEpoch, tokenBeforeClear.videoEpoch, []), true);
  const blockedWrite = saveSimClosedSummary(s4, makeHist('vid_stale_async', 11, 'T'), [], tokenBeforeClear);
  assert.equal(blockedWrite.ok, false);
  assert.equal(blockedWrite.reason, 'invalidated_during_flight');

  // Monotonic single-video delete suppression
  const tokDel = captureSimCacheAsyncToken(s4, 'vid_del_1');
  const delRes = deleteSimCachedVideo(s4, 'vid_del_1');
  assert.ok(delRes.videoEpoch > tokDel.videoEpoch);
  assert.equal(isSimCacheWriteSuppressed(s4, 'vid_del_1', tokDel.cacheEpoch, tokDel.videoEpoch, ['vid_del_1']), true);

  // Corrupted JSON + interrupted recovery
  s4.setItem(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 1, status: 'in_progress', startedAt: 555 }));
  s4.setItem(SIM_CACHE_DATA_KEY, '{corrupt json!!!');
  s4.setItem(SIM_CACHE_INDEX_KEY, '{bad index');
  s4.setItem(SIM_POD_PREFIX + 'vid_corrupt_pod', '{broken pod');
  const rec4 = runSimStorageMigration(s4, []);
  assert.equal(rec4.action, 'recover_interrupted');
  assert.equal(rec4.corruptedDetected, true);
  assert.equal(s4.getItem(SIM_POD_PREFIX + 'vid_corrupt_pod'), null, 'Corrupted podcast cleaned safely');
  assert.equal(JSON.parse(s4.getItem(SIM_STORAGE_SCHEMA_KEY) || '{}').status, 'complete');

  // Future schema version > 1 defers writes & deletes conservatively
  s4.setItem(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 2, status: 'complete' }));
  s4.setItem('unknown_future_v2_key', 'keep_me');
  const futMig = runSimStorageMigration(s4, []);
  assert.equal(futMig.action, 'defer_future');
  assert.equal(futMig.deferred, true);
  const futSave = saveSimClosedSummary(s4, makeHist('vid_fut', 1, 'F'), []);
  assert.equal(futSave.ok, false);
  assert.equal(futSave.reason, 'future_schema_deferred');
  assert.equal(s4.getItem('unknown_future_v2_key'), 'keep_me');

  // Verify ai_made_index / chat_index / draft_index keys bounded clean
  recordSimAiMadeVideo(s2, 'ai1', true);
  assert.ok(JSON.parse(s2.getItem(SIM_AI_MADE_INDEX_KEY) || '{}').ai1 > 0);
  assert.ok(SIM_CACHE_META_KEY && SIM_POD_INDEX_KEY && SIM_CHAT_INDEX_KEY && SIM_DRAFT_INDEX_KEY);
});

test('131. 4D-2 Live FollowUp setup payload supports object & string signatures and simulator-storage safeSimSetString/safeSimRemove enforce STORE-OBS-02', () => {
  // 1. Live WebSocket setup payload regression: object-arg form must never emit models/[object Object]
  const objForm = buildLiveFollowUpSetupPayload({
    model: 'gemini-3.8-live',
    title: 'Battery Architecture Review',
    summaryContext: 'Solid-state separator durability at high cycling rates.'
  } as any);
  assert.equal(objForm.setup.model, 'models/gemini-3.8-live');
  assert.deepEqual(objForm.setup.generationConfig.responseModalities, ['AUDIO']);
  const sysTextObj = objForm.setup.systemInstruction?.parts?.[0]?.text || '';
  assert.ok(sysTextObj.includes('Battery Architecture Review'));
  assert.ok(sysTextObj.includes('Solid-state separator'));

  const strForm = buildLiveFollowUpSetupPayload('gemini-3.8-live', {
    title: 'Battery Architecture Review',
    summaryContext: 'Solid-state separator durability at high cycling rates.'
  });
  assert.deepEqual(strForm, objForm);

  // 2. AUD-08 VM parity on buildLiveFollowUpSetupPayload
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    className: '',
    textContent: '',
    innerText: '',
    value: '',
    checked: false,
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildLiveFollowUpSetupPayload({ model: 'gemini-3.8-live', title: 'Battery Architecture Review', summaryContext: 'Solid-state separator durability at high cycling rates.' }))),
    objForm
  );

  // 3. STORE-OBS-02: safeSimSetString & safeSimRemove defer writes under version > 1 and recover QuotaExceededError
  const storeMap = new Map<string, string>();
  let triggerQuota = true;
  const simStore: SimStorageLike = {
    get length() {
      return storeMap.size;
    },
    key(i: number) {
      return Array.from(storeMap.keys())[i] ?? null;
    },
    getItem(k: string) {
      return storeMap.has(k) ? storeMap.get(k)! : null;
    },
    setItem(k: string, v: string) {
      if (k === 'yt_ui_accent_color' && triggerQuota) {
        triggerQuota = false;
        const err: any = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      storeMap.set(k, String(v));
    },
    removeItem(k: string) {
      storeMap.delete(k);
    }
  };
  storeMap.set(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 1, status: 'complete' }));
  storeMap.set(SIM_CACHE_DATA_KEY, JSON.stringify({ v1: { id: 'v1', title: 'Old', timestamp: 1 } }));
  storeMap.set(SIM_CACHE_INDEX_KEY, JSON.stringify({ v1: 1 }));
  const recovered = safeSimSetString(simStore, 'yt_ui_accent_color', '#8ab4f8');
  assert.equal(recovered.ok, true);
  assert.equal(recovered.quotaRecovered, true);
  assert.equal(storeMap.get('yt_ui_accent_color'), '#8ab4f8');

  // Upgrade schema to future version > 1 -> safeSimSetString & safeSimRemove defer without modifying storage
  storeMap.set(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 9, status: 'complete' }));
  const futPref = safeSimSetString(simStore, 'yt_app_theme_mode', 'dark');
  assert.equal(futPref.ok, false);
  assert.equal(futPref.reason, 'future_schema_deferred');
  assert.equal(storeMap.has('yt_app_theme_mode'), false);
  assert.equal(safeSimRemove(simStore, 'yt_ui_accent_color'), false);
  assert.equal(storeMap.get('yt_ui_accent_color'), '#8ab4f8');
});

