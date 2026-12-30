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

  function createInvalidDecisionResponseError(reason = 'Invalid or incomplete Decisions API response') {
    const err = new Error(reason);
    err.code = 'INVALID_DECISION_RESPONSE';
    err.kind = 'INVALID_RESPONSE';
    return err;
  }

  function classifyDecisionCoordinatorError(err) {
    if (!err) {
      return { permanent: false, kind: 'TRANSIENT_UNKNOWN', reason: 'Decisions API unavailable' };
    }
    if (isAbortError(err)) {
      return { permanent: false, kind: 'ABORTED', reason: err?.message || 'Decisions request aborted' };
    }
    const status = Number(err?.status || 0);
    const code = String(err?.code || '').toUpperCase();
    const kindHint = String(err?.kind || '').toUpperCase();
    const msg = String(err?.message || '');
    const raw = String(err?.raw || '');
    const combined = `${msg} ${raw}`.toLowerCase();

    if (
      code === 'NO_KEY' ||
      status === 401 ||
      kindHint === 'AUTH' ||
      /api key not valid|invalid api key|unauthenticated|missing.*api key/.test(combined)
    ) {
      return { permanent: true, kind: 'AUTH', reason: msg || 'Invalid or missing Gemini API key' };
    }
    if (
      status === 403 ||
      /permission_denied|permission denied|api.*disabled|not enabled|billing/.test(combined)
    ) {
      return { permanent: true, kind: 'PERMISSION_DENIED', reason: msg || 'Decisions API access denied' };
    }
    if (
      status === 429 ||
      code === 'RATE_LIMIT' ||
      code === 'QUOTA' ||
      kindHint === 'RATE_LIMIT' ||
      kindHint === 'QUOTA_EXHAUSTED'
    ) {
      return { permanent: false, kind: 'RATE_LIMIT', reason: msg || 'Decisions API rate limited' };
    }
    if (status >= 500 && status < 600) {
      return { permanent: false, kind: 'SERVER_ERROR', reason: msg || `Decisions API HTTP ${status}` };
    }
    const isModelSpecificUnsupported =
      code === 'UNSUPPORTED_MODEL' ||
      kindHint === 'UNSUPPORTED_MODEL' ||
      /(?:models\/)?gemini-decision-1[^.\n]*(?:not found|not supported|unsupported|does not exist|unavailable)|(?:model|decision model)[^.\n]*(?:not found|not supported|unsupported|does not exist)|not found[^.\n]*(?:model|gemini-decision-1)|not supported for (?:decisions|this method|generate)|decisions[^.\n]*not supported|unsupported model/.test(
        combined
      );
    if (isModelSpecificUnsupported) {
      return { permanent: true, kind: 'UNSUPPORTED_MODEL', reason: msg || 'gemini-decision-1 model unavailable' };
    }
    if (status === 404) {
      return {
        permanent: false,
        kind: 'HTTP_404_TRANSIENT',
        reason: msg || 'Decisions API HTTP 404 (not confirmed model-specific)'
      };
    }
    if (
      code === 'INVALID_DECISION_RESPONSE' ||
      kindHint === 'INVALID_RESPONSE' ||
      /invalid json|invalid.*decision|missing.*answer|empty.*choice|invalid.*choice|malformed/.test(combined)
    ) {
      return {
        permanent: false,
        kind: 'INVALID_RESPONSE',
        reason: msg || 'Decisions API returned invalid or incomplete response'
      };
    }
    if (/timed out|timeout|network error|failed to fetch|offline|connection reset/.test(combined)) {
      return { permanent: false, kind: 'NETWORK_OR_TIMEOUT', reason: msg || 'Decisions API transient failure' };
    }
    return { permanent: false, kind: 'TRANSIENT_OTHER', reason: msg || 'Decisions API unavailable' };
  }

  function invalidateFallbackDecisionCaches() {
    if (typeof dearrowDecisionCache !== 'undefined' && dearrowDecisionCache?.entries) {
      for (const [k, v] of Array.from(dearrowDecisionCache.entries())) {
        if (!v || !v.usedCoordinator) {
          dearrowDecisionCache.delete(k);
        }
      }
    }
    if (typeof frameSelectionCache !== 'undefined' && frameSelectionCache?.entries) {
      for (const [k, v] of Array.from(frameSelectionCache.entries())) {
        if (!v || !v.usedCoordinator) {
          frameSelectionCache.delete(k);
        }
      }
    }
  }

  function handleDecisionCoordinatorFailure(err) {
    const cls = classifyDecisionCoordinatorError(err);
    if (cls.permanent) {
      decisionCoordinatorSessionUnavailable = true;
      decisionCoordinatorSessionReason = cls.reason;
    } else {
      decisionCoordinatorLastTransientReason = cls.reason;
      decisionCoordinatorConsecutiveTransientFailures += 1;
    }
    return cls;
  }

  function markDecisionCoordinatorSuccess() {
    if (decisionCoordinatorConsecutiveTransientFailures > 0 || decisionCoordinatorLastTransientReason) {
      decisionCoordinatorConsecutiveTransientFailures = 0;
      decisionCoordinatorLastTransientReason = '';
    }
    invalidateFallbackDecisionCaches();
  }

  function isDecisionCoordinatorAvailable() {
    return getDecisionCoordinatorEnabled() && !decisionCoordinatorSessionUnavailable;
  }

  function resetDecisionCoordinatorSession() {
    decisionCoordinatorSessionUnavailable = false;
    decisionCoordinatorSessionReason = '';
    decisionCoordinatorLastTransientReason = '';
    decisionCoordinatorConsecutiveTransientFailures = 0;
    decisionCoordinatorEpoch += 1;
    invalidateFallbackDecisionCaches();
  }

  function getDecisionCoordinatorSessionStatus() {
    const enabled = getDecisionCoordinatorEnabled();
    return {
      enabled,
      available: enabled && !decisionCoordinatorSessionUnavailable,
      unavailableForSession: decisionCoordinatorSessionUnavailable,
      reason: decisionCoordinatorSessionReason,
      lastTransientReason: decisionCoordinatorLastTransientReason,
      consecutiveTransientFailures: decisionCoordinatorConsecutiveTransientFailures,
      epoch: decisionCoordinatorEpoch
    };
  }

  function callDecisionsRaw(key, body, timeoutMs = 8000, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      return Promise.reject(createAbortError('Decisions request aborted'));
    }
    return new Promise((resolve, reject) => {
      const url = 'https://generativelanguage.googleapis.com/v1beta/decisions';
      let settled = false;
      let req = null;
      const cleanup = () => {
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
        settled = true;
        cleanup();
        try {
          req?.abort?.();
        } catch (_) {}
        reject(createAbortError('Decisions request aborted'));
      };
      req = GM_xmlhttpRequest({
        method: 'POST',
        url,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        data: JSON.stringify(body),
        timeout: timeoutMs,
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            try {
              finishResolve(JSON.parse(res.responseText));
            } catch (_) {
              finishReject(new Error('Invalid JSON from Decisions API'));
            }
          } else {
            finishReject(apiError(res.status, res.responseText));
          }
        },
        ontimeout: () => finishReject(new Error('gemini-decision-1 timed out')),
        onerror: (err) => finishReject(new Error('gemini-decision-1 network error: ' + (err.error || 'failed'))),
        onabort: () => finishReject(createAbortError('Decisions request aborted'))
      });
      if (signal && !settled) {
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener('abort', onAbort, { once: true });
        }
      }
    });
  }

  async function coordinateWithDecisionModel(task, candidates, keyObj, criteria = {}, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Decision coordinator aborted');
    }
    const list = Array.isArray(candidates) ? candidates.filter(Boolean) : [];
    if (list.length <= 1 || !isDecisionCoordinatorAvailable() || !keyObj?.key) {
      return {
        chosenModel: list[0] || CONFIG.defaultModel,
        orderedCandidates: list,
        usedCoordinator: false,
        revertedToLadder: decisionCoordinatorSessionUnavailable,
        revertedReason: decisionCoordinatorSessionReason
      };
    }

    try {
      const body = buildDecisionRequestBody(task, list, criteria);
      const res = await callDecisionsRaw(keyObj.key, body, 8000, { signal });
      if (!res || typeof res !== 'object' || Array.isArray(res)) {
        throw createInvalidDecisionResponseError('Invalid decision response payload from Decisions API');
      }
      const rawChoice =
        res?.answers?.route?.choice ??
        res?.answers?.route?.value ??
        res?.decisions?.[0]?.answer ??
        res?.choice ??
        res?.selected ??
        '';
      const picked = typeof rawChoice === 'string' || typeof rawChoice === 'number'
        ? String(rawChoice).replace(/^models\//, '').trim()
        : '';
      const validRouteMap = new Map(
        list.map((c) => [String(c || '').replace(/^models\//, '').trim(), c]).filter(([k]) => Boolean(k))
      );
      if (!picked || (validRouteMap.size > 0 && !validRouteMap.has(picked))) {
        throw createInvalidDecisionResponseError(
          picked ? `Decisions API returned invalid model choice "${picked}"` : 'Decisions API response missing route answer choice'
        );
      }
      const chosen = validRouteMap.get(picked) || picked;
      markDecisionCoordinatorSuccess();
      const ordered = [chosen, ...list.filter((c) => c !== chosen)];
      return {
        chosenModel: chosen,
        orderedCandidates: ordered,
        usedCoordinator: true,
        revertedToLadder: false,
        revertedReason: ''
      };
    } catch (err) {
      if (signal?.aborted || isAbortError(err)) {
        throw isAbortError(err) ? err : createAbortError('Decision coordinator aborted');
      }
      const failure = handleDecisionCoordinatorFailure(err);
      debugWarn(
        failure.permanent
          ? '[YTAIS] gemini-decision-1 unavailable for this session, reverting to model ladder:'
          : '[YTAIS] gemini-decision-1 transient error, falling back to model ladder for this request:',
        failure.reason
      );
      return {
        chosenModel: list[0],
        orderedCandidates: list,
        usedCoordinator: false,
        revertedToLadder: true,
        revertedReason: failure.reason,
        transientFailure: !failure.permanent
      };
    }
  }
