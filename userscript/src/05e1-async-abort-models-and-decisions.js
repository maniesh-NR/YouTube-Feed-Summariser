  // --- ASYNC RELIABILITY & CANCELLATION HELPERS ---
  function createAbortError(message = 'Operation aborted') {
    const err = new Error(message);
    err.name = 'AbortError';
    err.code = 'ABORTED';
    return err;
  }

  function isAbortError(err) {
    if (!err) return false;
    return (
      err.name === 'AbortError' ||
      err.code === 'ABORTED' ||
      err.code === 'ERR_CANCELED' ||
      /^(Aborted|Ask job was cancelled|Operation aborted)$/i.test(String(err.message || '').trim())
    );
  }

  function logAsyncUiError(context, err) {
    if (isAbortError(err)) return;
    try {
      const safeContext = redactSensitiveLogText(context);
      const safeDetail = isDebugLoggingEnabled()
        ? sanitizeLogArg(err)
        : redactSensitiveLogText(err?.message || err || 'Unknown error');
      console.warn(`[YTAIS] Async error in ${safeContext}:`, safeDetail);
    } catch (_) {}
  }

  function delayWithAbort(ms, signal = null, message = 'Operation aborted') {
    if (signal?.aborted) {
      return Promise.reject(createAbortError(message));
    }
    const waitMs = Math.max(0, Number(ms) || 0);
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const cleanup = () => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (signal && onAbort) {
          signal.removeEventListener('abort', onAbort);
        }
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(createAbortError(message));
      };
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      }, waitMs);
    });
  }

  function raceWithAbort(promise, signal = null, message = 'Operation aborted') {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(createAbortError(message));
    return new Promise((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        reject(createAbortError(message));
      };
      signal.addEventListener('abort', onAbort, { once: true });
      Promise.resolve(promise).then(
        (val) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          resolve(val);
        },
        (err) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          reject(err);
        }
      );
    });
  }

  // --- MODEL AVAILABILITY CHECK & BOUNDED CACHE ---
  function normalizeAndPruneModelsCache(raw = null) {
    const src = raw !== null ? raw : safeGmGet('models_cache', {});
    const validKeyIds = getStoredKeys().map((k) => k?.id).filter(Boolean);
    const pruned = pruneModelsCacheMap(src, validKeyIds, MAX_MODELS_CACHE_KEYS, Date.now(), MODELS_CACHE_PRUNE_TTL_MS);
    if (pruned.prunedCount > 0 || !src || typeof src !== 'object' || Array.isArray(src)) {
      safeGmSet('models_cache', pruned.cache, { retryWithEviction: false });
    }
    return pruned.cache;
  }

  let modelsCache = normalizeAndPruneModelsCache();
  const modelsCheckInFlight = new Map();

  async function checkModelsForKey(keyObj, force = false, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Model check cancelled');
    }
    if (!keyObj || !keyObj.key) return null;
    const keyId = keyObj.id;
    const now = Date.now();
    if (!force && modelsCache[keyId] && now - modelsCache[keyId].ts < CONFIG.modelCheckTtlMs) {
      return modelsCache[keyId].ids;
    }
    if (!force && modelsCheckInFlight.has(keyId)) {
      const existing = modelsCheckInFlight.get(keyId);
      existing.waiters += 1;
      try {
        return await raceWithAbort(existing.promise, signal, 'Model check cancelled');
      } finally {
        existing.waiters = Math.max(0, existing.waiters - 1);
      }
    }

    const activeReqs = new Set();
    const entry = { waiters: 1, promise: null };

    const reqPromise = (async () => {
      try {
        const ids = [];
        let pageToken = '';
        let url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000';
        do {
          if (signal?.aborted) {
            throw createAbortError('Model check cancelled');
          }
          const reqUrl = pageToken ? `${url}&pageToken=${encodeURIComponent(pageToken)}` : url;
          const res = await new Promise((resolve, reject) => {
            if (signal?.aborted) {
              reject(createAbortError('Model check cancelled'));
              return;
            }
            let settled = false;
            let req = null;
            const cleanup = () => {
              if (req) activeReqs.delete(req);
              if (signal && onAbort) {
                signal.removeEventListener('abort', onAbort);
              }
            };
            const finishResolve = (val) => {
              if (settled) return;
              settled = true;
              cleanup();
              resolve(val);
            };
            const finishReject = (err) => {
              if (settled) return;
              settled = true;
              cleanup();
              reject(err);
            };
            const onAbort = () => {
              if (settled) return;
              if (entry.waiters > 1) return;
              settled = true;
              const targetReq = req;
              cleanup();
              try {
                targetReq?.abort?.();
              } catch (_) {}
              reject(createAbortError('Model check cancelled'));
            };
            req = GM_xmlhttpRequest({
              method: 'GET',
              url: reqUrl,
              headers: { 'x-goog-api-key': keyObj.key },
              timeout: 15000,
              onload: (r) => {
                if (r.status >= 200 && r.status < 300) {
                  try {
                    finishResolve(JSON.parse(r.responseText));
                  } catch (e) {
                    finishReject(new Error('Invalid JSON from models endpoint'));
                  }
                } else {
                  finishReject(new Error(`HTTP ${r.status}: ${r.responseText}`));
                }
              },
              ontimeout: () => finishReject(new Error('Models request timed out')),
              onerror: (e) => finishReject(new Error('Models request error: ' + (e.error || 'network error'))),
              onabort: () => finishReject(createAbortError('Model check cancelled'))
            });
            if (req && !settled) {
              activeReqs.add(req);
            }
            if (signal && !settled) {
              if (signal.aborted) {
                onAbort();
              } else {
                signal.addEventListener('abort', onAbort, { once: true });
              }
            }
          });

          if (res.models && Array.isArray(res.models)) {
            for (const m of res.models) {
              const rawName = m.name ? m.name.replace(/^models\//, '') : '';
              const methods = m.supportedGenerationMethods || [];
              const usable =
                methods.length === 0 ||
                methods.includes('generateContent') ||
                methods.some((meth) => /nteraction/i.test(meth));
              if (rawName && usable) {
                ids.push(rawName);
              }
            }
          }
          pageToken = res.nextPageToken || '';
        } while (pageToken);

        const nextModelsMap = Object.assign({}, modelsCache && typeof modelsCache === 'object' ? modelsCache : {});
        nextModelsMap[keyId] = { ts: now, ids: ids };
        const validIds = getStoredKeys().map((k) => k?.id).filter(Boolean);
        modelsCache = pruneModelsCacheMap(nextModelsMap, validIds, MAX_MODELS_CACHE_KEYS, Date.now(), MODELS_CACHE_PRUNE_TTL_MS).cache;
        safeGmSet('models_cache', modelsCache, { retryWithEviction: false });
        return ids;
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) {
          throw isAbortError(err) ? err : createAbortError('Model check cancelled');
        }
        debugWarn('[YTAIS] checkModelsForKey failed:', err);
        return null;
      } finally {
        activeReqs.clear();
        if (modelsCheckInFlight.get(keyId) === entry) {
          modelsCheckInFlight.delete(keyId);
        }
      }
    })();

    entry.promise = reqPromise;
    modelsCheckInFlight.set(keyId, entry);
    try {
      return await raceWithAbort(reqPromise, signal, 'Model check cancelled');
    } finally {
      entry.waiters = Math.max(0, entry.waiters - 1);
    }
  }

  // --- GEMINI API CALLS, COORDINATOR & ERROR FORMATTING ---
  let decisionCoordinatorSessionUnavailable = false;
  let decisionCoordinatorSessionReason = '';
  let decisionCoordinatorEpoch = 0;
  let decisionCoordinatorLastTransientReason = '';
  let decisionCoordinatorConsecutiveTransientFailures = 0;

