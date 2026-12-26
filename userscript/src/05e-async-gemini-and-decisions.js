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

  const MAX_DEARROW_DECISION_CACHE = 400;
  const dearrowDecisionCache = new Map();
  const dearrowDecisionInflight = new Map();
  const dearrowDecisionGenSeq = new Map();

  function pickBestActiveKey() {
    const keys = getStoredKeys().filter((k) => k && k.key);
    if (!keys.length) return null;
    const lastId = typeof getLastKeyId === 'function' ? getLastKeyId() : '';
    return (lastId && keys.find((k) => k.id === lastId)) || keys[0] || null;
  }

  function makeDeArrowComparisonKey(originalTitle, dearrowTitle) {
    const o = String(originalTitle || '').replace(/\s+/g, ' ').trim();
    const d = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
    return `${o}|||${d}`;
  }

  function hasComparableDeArrowOriginal(scopeEl, classification, rawAttrTitle = '') {
    if (!classification || !classification.hasDeArrowTitle) return false;
    const domInfo = classification.domInfo;
    if (
      classification.reason === 'custom_title_active' ||
      classification.reason === 'custom_title_toggled_original'
    ) {
      if (
        domInfo?.cbCustomTitleEl &&
        domInfo?.originalTitleEl &&
        domInfo.originalTitleEl !== domInfo.cbCustomTitleEl
      ) {
        return true;
      }
      if (rawAttrTitle && classification.detectedDeArrowTitle) {
        return true;
      }
    }
    if (
      domInfo?.explicitDeArrowTitleAttr &&
      domInfo.explicitDeArrowTitleAttr.toLowerCase() !== 'true' &&
      Boolean(classification.detectedOriginalTitle || rawAttrTitle)
    ) {
      return true;
    }
    if (scopeEl?._hasComparableDearrowPair) {
      return true;
    }
    const orig = String(scopeEl?._originalTitle || classification.detectedOriginalTitle || '').trim();
    const da = String(scopeEl?._dearrowTitle || classification.detectedDeArrowTitle || '').trim();
    if (orig && da && orig !== da) {
      return true;
    }
    return false;
  }

  function getCachedDeArrowComparison(originalTitle, dearrowTitle) {
    if (!originalTitle || !dearrowTitle) return null;
    const key = makeDeArrowComparisonKey(originalTitle, dearrowTitle);
    return dearrowDecisionCache.has(key) ? dearrowDecisionCache.get(key) : null;
  }

  async function compareDeArrowWithDecisionModel(originalTitle, dearrowTitle, keyObj = null, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('DeArrow comparison aborted');
    }
    const bypassCache = Boolean(options?.bypassCache);
    const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
    const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
    if (!rawOrig || !rawDa) {
      return {
        verdict: 'DISTINCT_DEARROW_TITLE',
        sameAsOriginal: false,
        usedCoordinator: false,
        revertedToLadder: false
      };
    }
    const key = makeDeArrowComparisonKey(rawOrig, rawDa);
    if (!bypassCache && dearrowDecisionCache.has(key)) {
      const cached = dearrowDecisionCache.get(key);
      if (cached?.usedCoordinator || !isDecisionCoordinatorAvailable()) {
        return cached;
      }
      dearrowDecisionCache.delete(key);
    }

    const detSame = isDeArrowTitleSameAsOriginal(rawOrig, rawDa);
    const activeKey = keyObj || pickBestActiveKey();
    if (!isDecisionCoordinatorAvailable() || !activeKey?.key) {
      return {
        verdict: detSame ? 'SAME_FORMATTED_COPY' : 'DISTINCT_DEARROW_TITLE',
        sameAsOriginal: detSame,
        usedCoordinator: false,
        revertedToLadder: decisionCoordinatorSessionUnavailable,
        revertedReason: decisionCoordinatorSessionReason
      };
    }

    const existingInflight = dearrowDecisionInflight.get(key);
    if (!bypassCache && existingInflight && existingInflight.epoch === decisionCoordinatorEpoch) {
      existingInflight.waiters += 1;
      try {
        return await raceWithAbort(existingInflight.promise, signal, 'DeArrow comparison aborted');
      } finally {
        existingInflight.waiters = Math.max(0, existingInflight.waiters - 1);
        if (signal?.aborted && existingInflight.waiters === 0) {
          try {
            existingInflight.controller?.abort?.();
          } catch (_) {}
        }
      }
    }

    const requestEpoch = decisionCoordinatorEpoch;
    const dearrowSeq = (dearrowDecisionGenSeq.get(key) || 0) + 1;
    dearrowDecisionGenSeq.set(key, dearrowSeq);
    const internalController = typeof AbortController === 'function' ? new AbortController() : null;
    const entry = {
      seq: dearrowSeq,
      epoch: requestEpoch,
      waiters: 1,
      controller: internalController,
      promise: null
    };

    const pending = (async () => {
      try {
        const body = buildDeArrowComparisonDecisionBody(rawOrig, rawDa, {
          coordinator_model: DECISION_COORDINATOR_MODEL
        });
        const apiRes = await callDecisionsRaw(activeKey.key, body, 8000, {
          signal: internalController?.signal || null
        });
        if (!apiRes || typeof apiRes !== 'object' || Array.isArray(apiRes)) {
          throw createInvalidDecisionResponseError('Invalid DeArrow decision response payload');
        }
        const rawVerdict =
          apiRes?.answers?.dearrow_comparison?.choice ??
          apiRes?.answers?.dearrow_comparison?.value ??
          apiRes?.answers?.route?.choice ??
          apiRes?.answers?.route?.value ??
          apiRes?.decisions?.[0]?.answer ??
          apiRes?.choice ??
          apiRes?.selected ??
          '';
        const verdict = typeof rawVerdict === 'string' ? rawVerdict.trim().toUpperCase() : '';
        if (verdict !== 'SAME_FORMATTED_COPY' && verdict !== 'DISTINCT_DEARROW_TITLE') {
          throw createInvalidDecisionResponseError(
            verdict ? `Decisions API returned invalid DeArrow choice "${verdict}"` : 'Decisions API response missing dearrow_comparison answer choice'
          );
        }
        markDecisionCoordinatorSuccess();
        const result = {
          verdict,
          sameAsOriginal: verdict === 'SAME_FORMATTED_COPY',
          usedCoordinator: true,
          revertedToLadder: false,
          revertedReason: ''
        };
        if (requestEpoch === decisionCoordinatorEpoch && (dearrowDecisionGenSeq.get(key) || 0) === dearrowSeq) {
          if (dearrowDecisionCache.size >= MAX_DEARROW_DECISION_CACHE) {
            const oldest = dearrowDecisionCache.keys().next().value;
            if (oldest) dearrowDecisionCache.delete(oldest);
          }
          dearrowDecisionCache.set(key, result);
        }
        return result;
      } catch (err) {
        if (isAbortError(err) || internalController?.signal?.aborted) {
          throw isAbortError(err) ? err : createAbortError('DeArrow comparison aborted');
        }
        const failure = handleDecisionCoordinatorFailure(err);
        debugWarn(
          failure.permanent
            ? '[YTAIS] gemini-decision-1 DeArrow comparison unavailable for this session, reverting to deterministic comparison:'
            : '[YTAIS] gemini-decision-1 DeArrow comparison transient error, using deterministic comparison without caching fallback:',
          failure.reason
        );
        const fallbackResult = {
          verdict: detSame ? 'SAME_FORMATTED_COPY' : 'DISTINCT_DEARROW_TITLE',
          sameAsOriginal: detSame,
          usedCoordinator: false,
          revertedToLadder: true,
          revertedReason: failure.reason,
          transientFailure: !failure.permanent
        };
        if (
          failure.permanent &&
          requestEpoch === decisionCoordinatorEpoch &&
          (dearrowDecisionGenSeq.get(key) || 0) === dearrowSeq
        ) {
          if (dearrowDecisionCache.size >= MAX_DEARROW_DECISION_CACHE) {
            const oldest = dearrowDecisionCache.keys().next().value;
            if (oldest) dearrowDecisionCache.delete(oldest);
          }
          dearrowDecisionCache.set(key, fallbackResult);
        }
        return fallbackResult;
      } finally {
        if (dearrowDecisionInflight.get(key) === entry) {
          dearrowDecisionInflight.delete(key);
        }
      }
    })();

    entry.promise = pending;
    dearrowDecisionInflight.set(key, entry);
    try {
      return await raceWithAbort(pending, signal, 'DeArrow comparison aborted');
    } finally {
      entry.waiters = Math.max(0, entry.waiters - 1);
      if (signal?.aborted && entry.waiters === 0) {
        try {
          internalController?.abort?.();
        } catch (_) {}
      }
    }
  }

  function scheduleDeArrowDecisionCheckForCard(card, scanContext = null) {
    if (!card || !card._hasComparableDearrowPair || !card._dearrowTitle || !card._originalTitle) return;
    const activeKey = pickBestActiveKey();
    if (!isDecisionCoordinatorAvailable() || !activeKey?.key) return;
    const orig = card._originalTitle;
    const da = card._dearrowTitle;
    const compKey = makeDeArrowComparisonKey(orig, da);
    if (card._ytaisDearrowCheckKey === compKey && dearrowDecisionCache.has(compKey)) return;
    card._ytaisDearrowCheckKey = compKey;

    Promise.resolve(compareDeArrowWithDecisionModel(orig, da, activeKey))
      .then((res) => {
        if (!card || !card.isConnected || card.dataset.ytaisMusicExempt === 'true') return;
        if (makeDeArrowComparisonKey(card._originalTitle, card._dearrowTitle) !== compKey) return;
        card._dearrowSameAsOriginal = Boolean(res?.sameAsOriginal);
        card.dataset.ytaisDearrowSameAsOrig = card._dearrowSameAsOriginal ? 'true' : 'false';

        const altMode = (scanContext && scanContext.altTitleMode) || getAltTitleMode();
        const altEnabled =
          scanContext && typeof scanContext.altTitlesEnabled === 'boolean'
            ? scanContext.altTitlesEnabled
            : altMode === 'on';
        const channelName = card.dataset.ytaisChannelName || getCardChannelName(card);
        const channelRules = (scanContext && scanContext.channelRules) || getChannelTitleRules();
        const postDecision = resolveAutoTitleDecision({
          altTitlesEnabled: altEnabled,
          altTitleMode: altMode,
          isMusic: false,
          hasDeArrowTitle: card.dataset.ytaisDearrow === 'true',
          dearrowSameAsOriginal: card._dearrowSameAsOriginal,
          channelName,
          channelRules,
          manualOverride: null
        });

        if (postDecision.shouldAutoFetchAi) {
          if (!card._userManualOriginal && card._currentTitleMode !== 'ai') {
            card._ytaisAutoFetchStarted = true;
            Promise.resolve(applyAiTitleToCard(card, false, scanContext)).catch((err) =>
              logAsyncUiError('applyAiTitleToCard(dearrowCheck)', err)
            );
          }
        } else if (!card._userChoseAi && card._currentTitleMode === 'ai') {
          revertCardToNonAiTitle(card);
        }
      })
      .catch((err) => logAsyncUiError('compareDeArrowWithDecisionModel(card)', err));
  }

  function scheduleDeArrowDecisionCheckForWatch(titleScope) {
    if (!titleScope || !titleScope._hasComparableDearrowPair || !titleScope._dearrowTitle || !titleScope._originalTitle) return;
    const activeKey = pickBestActiveKey();
    if (!isDecisionCoordinatorAvailable() || !activeKey?.key) return;
    const orig = titleScope._originalTitle;
    const da = titleScope._dearrowTitle;
    const compKey = makeDeArrowComparisonKey(orig, da);
    if (titleScope._ytaisDearrowCheckKey === compKey && dearrowDecisionCache.has(compKey)) return;
    titleScope._ytaisDearrowCheckKey = compKey;

    Promise.resolve(compareDeArrowWithDecisionModel(orig, da, activeKey))
      .then((res) => {
        if (!titleScope || !titleScope.isConnected) return;
        if (makeDeArrowComparisonKey(titleScope._originalTitle, titleScope._dearrowTitle) !== compKey) return;
        titleScope._dearrowSameAsOriginal = Boolean(res?.sameAsOriginal);
        titleScope.dataset.ytaisDearrowSameAsOrig = titleScope._dearrowSameAsOriginal ? 'true' : 'false';

        const postDecision = resolveAutoTitleDecision({
          altTitlesEnabled: getAltTitlesEnabled(),
          altTitleMode: getAltTitleMode(),
          isMusic: false,
          hasDeArrowTitle: titleScope.dataset?.ytaisDearrow === 'true',
          dearrowSameAsOriginal: titleScope._dearrowSameAsOriginal,
          channelName: '',
          channelRules: getChannelTitleRules(),
          manualOverride: null
        });

        if (postDecision.shouldAutoFetchAi) {
          if (!titleScope._userManualOriginal && titleScope._currentTitleMode !== 'ai') {
            titleScope._ytaisWatchAutoFetchStarted = true;
            Promise.resolve(applyAiTitleToWatchPage(titleScope, false)).catch((err) =>
              logAsyncUiError('applyAiTitleToWatchPage(dearrowCheck)', err)
            );
          }
        } else if (!titleScope._userChoseAi && titleScope._currentTitleMode === 'ai') {
          revertWatchPageToNonAiTitle(titleScope);
        }
      })
      .catch((err) => logAsyncUiError('compareDeArrowWithDecisionModel(watch)', err));
  }

  function apiError(status, text) {
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (_) {}

    const err = new Error(parsed?.error?.message || text || `API Error ${status}`);
    err.status = status;
    err.raw = text;

    if (parsed?.error?.details && Array.isArray(parsed.error.details)) {
      for (const d of parsed.error.details) {
        if (d['@type']?.includes('RetryInfo') && d.retryDelay) {
          const match = /(\d+)s/.exec(d.retryDelay);
          if (match) err.retryMs = parseInt(match[1], 10) * 1000;
        }
        if (d['@type']?.includes('QuotaFailure') && Array.isArray(d.violations)) {
          err.violations = d.violations.map((v) => `${v.quotaId || ''} · ${v.subject || ''}`);
        }
      }
    }

    const cls = classifyGeminiApiError(
      { status, message: err.message, raw: text, retryMs: err.retryMs, violations: err.violations },
      text
    );
    err.kind = cls.kind;
    err.shouldDropFileData = cls.shouldDropFileData;
    err.shouldDropTools = cls.shouldDropTools;
    err.shouldCooldownModel = cls.shouldCooldownModel;
    err.friendlyMessage = cls.userFriendlyMessage;
    err.code =
      cls.kind === 'TOOL_LIMIT'
        ? 'TOOL_LIMIT'
        : cls.kind === 'RATE_LIMIT'
          ? 'RATE_LIMIT'
          : status === 429
            ? 'QUOTA'
            : String(status);
    return err;
  }

  function callGeminiRaw(model, key, body, timeoutMs = CONFIG.requestTimeoutMs, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      return Promise.reject(createAbortError('Gemini request aborted'));
    }
    return new Promise((resolve, reject) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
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
        reject(createAbortError('Gemini request aborted'));
      };
      req = GM_xmlhttpRequest({
        method: 'POST',
        url: url,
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
            } catch (e) {
              finishReject(new Error('Invalid JSON from Gemini'));
            }
          } else {
            finishReject(apiError(res.status, res.responseText));
          }
        },
        ontimeout: () => finishReject(new Error('Gemini request timed out')),
        onerror: (err) => finishReject(new Error('Gemini network error: ' + (err.error || 'failed'))),
        onabort: () => finishReject(createAbortError('Gemini request aborted'))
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

  async function callGeminiWithDrops(
    model,
    key,
    makeBody,
    { requireTools = false, requireFileData = false, onDrop = null, signal = null } = {}
  ) {
    let dropMediaRes = false;
    let dropThink = false;
    let dropTools = false;
    let dropFileData = false;

    for (let attempt = 0; attempt < 5; attempt++) {
      if (signal?.aborted) {
        throw createAbortError('Gemini request aborted');
      }
      const body = makeBody({ dropMediaRes, dropThink, dropTools, dropFileData });
      try {
        const res = await callGeminiRaw(model, key, body, CONFIG.requestTimeoutMs, { signal });
        return { res, dropMediaRes, dropThink, dropTools, dropFileData };
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Gemini request aborted');
        }
        const msg = String(err.message || '').toLowerCase();
        const raw = String(err.raw || '').toLowerCase();
        const combined = msg + ' ' + raw;
        const cls = classifyGeminiApiError(err, combined);

        if (!requireFileData && (err.status === 400 || cls.kind === 'VIDEO_LIMIT') && (cls.shouldDropFileData || combined.includes('file_data') || combined.includes('multimodal')) && !dropFileData) {
          dropFileData = true;
          if (onDrop) onDrop('video_file_data', cls.kind === 'VIDEO_LIMIT' ? 'video_limit' : 'unsupported');
          continue;
        }
        if (err.status === 400 && combined.includes('resolution') && !dropMediaRes) {
          dropMediaRes = true;
          if (onDrop) onDrop('mediaResolution');
          continue;
        }
        if (err.status === 400 && combined.includes('think') && !dropThink) {
          dropThink = true;
          if (onDrop) onDrop('thinking');
          continue;
        }
        if (
          !dropTools &&
          !requireTools &&
          (cls.kind === 'TOOL_LIMIT' ||
            cls.shouldDropTools ||
            (err.status === 400 && (combined.includes('tool') || combined.includes('search') || combined.includes('map') || combined.includes('code') || combined.includes('function'))) ||
            (err.status === 429 && (combined.includes('tool') || combined.includes('search') || combined.includes('ground'))) ||
            err.status === 403)
        ) {
          dropTools = true;
          if (onDrop) onDrop('tools', err.status === 429 ? 'tool_quota' : 'unsupported');
          continue;
        }
        throw err;
      }
    }
  }

  // Interactions API for images
  function callInteractionsRaw(model, key, body, timeoutMs = CONFIG.requestTimeoutMs, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      return Promise.reject(createAbortError('Interactions request aborted'));
    }
    return new Promise((resolve, reject) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/interactions`;
      const fullBody = Object.assign({ model }, body);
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
        reject(createAbortError('Interactions request aborted'));
      };
      req = GM_xmlhttpRequest({
        method: 'POST',
        url: url,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        data: JSON.stringify(fullBody),
        timeout: timeoutMs,
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            try {
              finishResolve(JSON.parse(res.responseText));
            } catch (e) {
              finishReject(new Error('Invalid JSON from Interactions API'));
            }
          } else {
            finishReject(apiError(res.status, res.responseText));
          }
        },
        ontimeout: () => finishReject(new Error('Interactions request timed out')),
        onerror: (err) => finishReject(new Error('Interactions network error: ' + (err.error || 'failed'))),
        onabort: () => finishReject(createAbortError('Interactions request aborted'))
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

