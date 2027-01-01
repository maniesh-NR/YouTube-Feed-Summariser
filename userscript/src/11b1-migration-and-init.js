  let lastMigrationResult = { status: 'not_run', currentVersion: 0, targetVersion: STORAGE_SCHEMA_VERSION };

  function getStorageMigrationState() {
    const raw = safeGmGet('ytais_storage_schema', null);
    return {
      schema: raw,
      lastResult: Object.assign({}, lastMigrationResult)
    };
  }

  function runStorageMigrationIfNeeded(options = {}) {
    const rawSchema = safeGmGet('ytais_storage_schema', null);
    const evalRes = evaluateStorageMigrationState(rawSchema, STORAGE_SCHEMA_VERSION);
    if (evalRes.action === 'defer_future') {
      lastMigrationResult = {
        status: 'future_version_deferred',
        currentVersion: evalRes.currentVersion,
        targetVersion: evalRes.targetVersion,
        skippedFutureVersion: true,
        deferredAt: Date.now()
      };
      return Object.assign({}, lastMigrationResult);
    }
    if (evalRes.action === 'noop_current' && !options.force) {
      lastMigrationResult = {
        status: 'noop_current',
        currentVersion: STORAGE_SCHEMA_VERSION,
        targetVersion: STORAGE_SCHEMA_VERSION,
        skippedFutureVersion: false
      };
      return Object.assign({}, lastMigrationResult);
    }

    const now = Date.now();
    const startedAt = normalizeTimestampValue(rawSchema?.startedAt, now);
    safeGmSet('ytais_storage_schema', {
      version: evalRes.currentVersion,
      status: 'in_progress',
      stage: evalRes.action === 'recover_interrupted' ? 'recovering' : 'migrating',
      startedAt,
      targetVersion: STORAGE_SCHEMA_VERSION,
      migratedNamespaces: [],
      skippedFutureVersion: false,
      lastError: ''
    }, { retryWithEviction: false });

    try {
      const allKeys = Array.isArray(options.allStorageKeys) ? options.allStorageKeys : safeGmList();

      // 1. Reconcile summary/transcript cache_index & cache_meta
      const cacheRec = reconcileCacheIndex({ allStorageKeys: allKeys });

      // 2. Reconcile podcast pod_index & pod_meta conservatively without rewriting user turns
      const podRec = reconcilePodcastIndex({ allStorageKeys: allKeys });

      // 3. Reconcile ai_made_index (bounded at MAX_AI_MADE_CACHE = 500)
      const prevAiIdx = normalizeIndexMap(safeGmGet('ai_made_index', {}));
      const nextAiIdx = {};
      for (const [vid, ts] of Object.entries(prevAiIdx)) {
        if (safeGmGet('ai_made:' + vid, null) === true) {
          nextAiIdx[vid] = ts > 0 ? ts : now;
        }
      }
      for (const k of allKeys) {
        if (!k.startsWith('ai_made:')) continue;
        const vid = k.slice(8);
        if (vid && !(vid in nextAiIdx) && safeGmGet(k, null) === true) {
          nextAiIdx[vid] = now;
        }
      }
      const aiEv = planBoundedEviction({ index: nextAiIdx, maxEntries: MAX_AI_MADE_CACHE });
      for (const oldId of aiEv.evicted) {
        aiMadeMemoryCache.delete(oldId);
        safeGmDelete('ai_made:' + oldId);
      }
      safeGmSet('ai_made_index', aiEv.kept, { retryWithEviction: false });

      // 4. Prune models_cache
      modelsCache = normalizeAndPruneModelsCache();

      // 5. Reconcile chat_index cleanly without dropping Class A chat:* payloads
      const prevChatIdx = getChatIndex();
      const nextChatIdx = {};
      for (const [vid, ts] of Object.entries(prevChatIdx)) {
        const rawChat = safeGmGet('chat:' + vid, null);
        if (Array.isArray(rawChat) && rawChat.length > 0) {
          nextChatIdx[vid] = ts > 0 ? ts : now;
        }
      }
      for (const k of allKeys) {
        if (!k.startsWith('chat:')) continue;
        const vid = k.slice(5);
        if (vid && !(vid in nextChatIdx)) {
          const rawChat = safeGmGet(k, null);
          if (Array.isArray(rawChat) && rawChat.length > 0) {
            nextChatIdx[vid] = now;
          }
        }
      }
      safeGmSet('chat_index', nextChatIdx, { retryWithEviction: false });

      // 6. Clean stale orphaned non-busy win:<id> entries (> 7 days idle)
      let staleWindowsCleaned = 0;
      for (const k of allKeys) {
        if (!k.startsWith('win:')) continue;
        const vid = k.slice(4);
        if (!vid || activeWindows.has(vid)) continue;
        const meta = safeGmGet(k, null);
        if (!isActiveWindowRecordForProtection(meta, now, STALE_WINDOW_TTL_MS)) {
          safeGmDelete(k);
          staleWindowsCleaned++;
        }
      }

      const migratedNamespaces = ['cache_index', 'cache_meta', 'pod_index', 'pod_meta', 'ai_made_index', 'models_cache', 'chat_index'];
      const repairedCount =
        (cacheRec.adopted?.length || 0) +
        (cacheRec.pruned?.length || 0) +
        (cacheRec.evicted?.length || 0) +
        (podRec.evicted?.length || 0) +
        (aiEv.evicted?.length || 0) +
        staleWindowsCleaned;

      const finalSchema = {
        version: STORAGE_SCHEMA_VERSION,
        status: 'complete',
        startedAt,
        completedAt: Date.now(),
        migratedNamespaces,
        repairedCount,
        staleWindowsCleaned,
        recoveredFromInterruption: evalRes.action === 'recover_interrupted',
        skippedFutureVersion: false,
        lastError: ''
      };
      safeGmSet('ytais_storage_schema', finalSchema, { retryWithEviction: false });
      lastMigrationResult = Object.assign({}, finalSchema);
      return Object.assign({}, lastMigrationResult);
    } catch (err) {
      const safeErr = redactSensitiveLogText(err?.message || err || 'Migration failed');
      safeGmSet('ytais_storage_schema', {
        version: evalRes.currentVersion,
        status: 'in_progress',
        startedAt,
        migratedNamespaces: [],
        skippedFutureVersion: false,
        lastError: safeErr
      }, { retryWithEviction: false });
      debugWarn('[YTAIS] Storage migration failed safely:', safeErr);
      lastMigrationResult = {
        status: 'failed',
        currentVersion: evalRes.currentVersion,
        targetVersion: STORAGE_SCHEMA_VERSION,
        lastError: safeErr
      };
      return Object.assign({}, lastMigrationResult);
    }
  }

  // --- INITIALIZATION ---
  setupKeyboardListeners();
  setupCrossTabSync();
  registerMenuCommands();

  function onDomReady() {
    ensureFeedStylesInjected();
    ensureHostAndShadow();
    setupFullscreenListeners();
    ensureTopbarLauncher();
    initMenuIntegration();
    observeFeedCards();

    const initialKeys = safeGmList();
    runStorageMigrationIfNeeded({ allStorageKeys: initialKeys });

    // Restore existing active windows from storage (skip cache_index touch writes during page load)
    const nowInit = Date.now();
    const winKeys = initialKeys.filter((k) => k.startsWith('win:'));
    if (winKeys.length > 0) {
      const metas = [];
      for (const k of winKeys) {
        const meta = safeGmGet(k, null);
        if (meta && isActiveWindowRecordForProtection(meta, nowInit, STALE_WINDOW_TTL_MS)) {
          metas.push(meta);
        }
      }
      metas.sort((a, b) => (a.created || 0) - (b.created || 0));

      for (const meta of metas) {
        if (meta.videoId && !activeWindows.has(meta.videoId)) {
          const win = new SummaryWindow(meta.videoId, meta.title, Object.assign({}, meta, { isOpen: false }));
          const cached = readCache(meta.videoId, win.mode, win.source, true, win.getSummaryPersona());
          if (cached) win.loadFromCache(cached);
          win.renderDockTab();
        }
      }
    }

    // Defer background model availability check until page load settles & browser is idle
    const runDeferredModelCheck = () => {
      scheduleIdleWork(() => {
        const keys = getStoredKeys();
        for (const k of keys) {
          checkModelsForKey(k, false);
        }
      }, 2000);
    };
    if (document.readyState === 'complete') {
      setTimeout(runDeferredModelCheck, 600);
    } else {
      window.addEventListener('load', () => setTimeout(runDeferredModelCheck, 600), { once: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } else {
    onDomReady();
  }

  window.addEventListener('pagehide', () => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  });

  // Expose internal test harness strictly when bound via isolated test harness capability.
  if (hasGenuineHarnessBinding) {
