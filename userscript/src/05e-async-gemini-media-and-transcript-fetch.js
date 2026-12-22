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

  function extractStoryboardConfigFromHtml(html) {
    const match = /"playerStoryboardSpecRenderer"\s*:\s*\{[^}]*"spec"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(String(html || ''));
    if (!match) return null;
    let specStr = match[1];
    try {
      specStr = JSON.parse(`"${match[1]}"`);
    } catch (_) {}
    return parseStoryboardSpecString(specStr);
  }

  function cacheStoryboardAndHeatmapFromWatchHtml(videoId, html) {
    if (!videoId || !html) return;
    const watchMeta = extractWatchMetadataFromHtml(html);
    mergeWatchMetadata(videoId, watchMeta);
    if (!storyboardCache.has(videoId)) {
      const cfg = extractStoryboardConfigFromHtml(html);
      if (cfg) storyboardCache.set(videoId, cfg);
    }
    if (!heatmapCache.has(videoId)) {
      const markers = parseYouTubeHeatmapFromHtmlOrData(html);
      if (markers.length > 0) heatmapCache.set(videoId, markers);
    }
  }

  async function fetchVideoStoryboardAndHeatmap(videoId, options = {}) {
    if (!videoId) return { storyboardConfig: null, heatmapMarkers: [] };
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Storyboard fetch aborted');
    }

    let sbCfg = storyboardCache.get(videoId) || null;
    if (!sbCfg && typeof window !== 'undefined' && window.__yt_mock_storyboards?.[videoId]) {
      const mockSpec = window.__yt_mock_storyboards[videoId];
      sbCfg = typeof mockSpec === 'string' ? parseStoryboardSpecString(mockSpec) : mockSpec;
      if (sbCfg) storyboardCache.set(videoId, sbCfg);
    }

    let markers = heatmapCache.get(videoId) || null;
    if (!markers && typeof window !== 'undefined' && window.__yt_mock_heatmaps?.[videoId]) {
      const parsedMock = parseYouTubeHeatmapFromHtmlOrData(window.__yt_mock_heatmaps[videoId]);
      if (parsedMock.length > 0) {
        markers = parsedMock;
        heatmapCache.set(videoId, parsedMock);
      }
    }

    if (typeof window !== 'undefined' && window.location?.search?.includes(videoId)) {
      if (!sbCfg) {
        const inlineSpec = window.ytInitialPlayerResponse?.storyboards?.playerStoryboardSpecRenderer?.spec ||
          window.ytInitialPlayerResponse?.playerStoryboardSpecRenderer?.spec;
        if (typeof inlineSpec === 'string' && inlineSpec.includes('|')) {
          sbCfg = parseStoryboardSpecString(inlineSpec);
          if (sbCfg) storyboardCache.set(videoId, sbCfg);
        }
      }
      if (!markers) {
        const inlineMarkers = parseYouTubeHeatmapFromHtmlOrData(window.ytInitialData || window.ytInitialPlayerResponse);
        if (inlineMarkers.length > 0) {
          markers = inlineMarkers;
          heatmapCache.set(videoId, inlineMarkers);
        }
      }
    }

    if (sbCfg && markers) {
      return { storyboardConfig: sbCfg, heatmapMarkers: markers };
    }

    try {
      const res = await fetchWithTimeout(`/watch?v=${encodeURIComponent(videoId)}`, {
        credentials: 'same-origin',
        signal
      });
      const html = await res.text();
      cacheStoryboardAndHeatmapFromWatchHtml(videoId, html);
      return {
        storyboardConfig: storyboardCache.get(videoId) || sbCfg || null,
        heatmapMarkers: heatmapCache.get(videoId) || markers || []
      };
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) {
        throw isAbortError(e) ? e : createAbortError('Storyboard fetch aborted');
      }
      debugWarn('[YTAIS] fetchVideoStoryboardAndHeatmap failed:', e);
      return { storyboardConfig: sbCfg || null, heatmapMarkers: markers || [] };
    }
  }

  async function fetchStoryboardSpec(videoId) {
    if (storyboardCache.has(videoId)) return storyboardCache.get(videoId);
    const res = await fetchVideoStoryboardAndHeatmap(videoId);
    return res.storyboardConfig || null;
  }

  async function fetchVideoHeatmapMarkers(videoId) {
    if (!videoId) return [];
    if (heatmapCache.has(videoId)) return heatmapCache.get(videoId);
    const res = await fetchVideoStoryboardAndHeatmap(videoId);
    return res.heatmapMarkers || [];
  }

  function parseCardDurationSeconds(cardEl) {
    if (!cardEl) return 0;
    const durEl = getCardDurationBadgeElement(getCardThumbnailContainer(cardEl), cardEl);
    const raw = String(durEl?.textContent || '').trim();
    if (!raw) return 0;
    const match = /(\d{1,2}:)?(\d{1,2}):(\d{2})/.exec(raw);
    if (!match) return 0;
    const hrs = match[1] ? parseInt(match[1].replace(':', ''), 10) : 0;
    const mins = parseInt(match[2], 10);
    const secs = parseInt(match[3], 10);
    if (!Number.isFinite(mins) || !Number.isFinite(secs)) return 0;
    return hrs * 3600 + mins * 60 + secs;
  }

  const frameSelectionGenSeq = new Map();

  function invalidateFrameSelectionCacheForVideo(videoId) {
    if (!videoId || typeof frameSelectionCache === 'undefined' || !frameSelectionCache) return;
    frameSelectionCache.delete(videoId);
    const prefix = `${videoId}:v`;
    if (typeof frameSelectionCache.keys === 'function') {
      for (const k of Array.from(frameSelectionCache.keys())) {
        if (typeof k === 'string' && k.startsWith(prefix)) {
          frameSelectionCache.delete(k);
        }
      }
    }
  }

  async function selectBestThumbnailFrame(videoId, origTitle = '', aiTitle = '', options = {}) {
    if (!videoId) return null;
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Frame selection aborted');
    }
    const bypassCache = Boolean(options?.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(options?.variantIndex) || 0));
    const cacheKey = variantIndex > 0 ? `${videoId}:v${variantIndex}` : videoId;

    if (!bypassCache && frameSelectionCache.has(cacheKey)) {
      const cachedFrame = frameSelectionCache.get(cacheKey);
      if (cachedFrame?.usedCoordinator || !isDecisionCoordinatorAvailable()) {
        return cachedFrame;
      }
      frameSelectionCache.delete(cacheKey);
    }
    const existingInflight = frameSelectionInflight.get(cacheKey);
    if (!bypassCache && existingInflight && existingInflight.epoch === decisionCoordinatorEpoch) {
      existingInflight.waiters += 1;
      try {
        return await raceWithAbort(existingInflight.promise, signal, 'Frame selection aborted');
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
    const videoSeq = (frameSelectionGenSeq.get(videoId) || 0) + 1;
    frameSelectionGenSeq.set(videoId, videoSeq);
    const internalController = typeof AbortController === 'function' ? new AbortController() : null;
    const entry = {
      seq: videoSeq,
      epoch: requestEpoch,
      waiters: 1,
      controller: internalController,
      promise: null
    };

    const pending = (async () => {
      try {
        const fetchedAssets =
          options.storyboardConfig && options.heatmapMarkers
            ? { storyboardConfig: options.storyboardConfig, heatmapMarkers: options.heatmapMarkers }
            : await fetchVideoStoryboardAndHeatmap(videoId, { signal: internalController?.signal || null });

        if (internalController?.signal?.aborted) {
          throw createAbortError('Frame selection aborted');
        }

        const storyboardConfig = options.storyboardConfig || fetchedAssets.storyboardConfig || null;
        const heatmapMarkers = Array.isArray(options.heatmapMarkers)
          ? options.heatmapMarkers
          : (fetchedAssets.heatmapMarkers || []);

        const watchMeta = watchMetadataCache.get(videoId) || null;
        const transcript =
          options.transcript ||
          transcriptCache.get(videoId) ||
          (typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) ||
          '';
        const summary = options.summary || getCachedSummaryTextForAltTitle(videoId) || '';

        let durationSeconds = Math.max(
          0,
          Number(options.durationSeconds) ||
            Number(watchMeta?.lengthSeconds) ||
            parseCardDurationSeconds(options.cardEl) ||
            0
        );
        if (durationSeconds <= 0 && heatmapMarkers.length > 0) {
          const lastHm = heatmapMarkers[heatmapMarkers.length - 1];
          durationSeconds = Math.max(0, Math.round(((lastHm.startMs || 0) + (lastHm.durationMs || 0)) / 1000));
        }
        if (durationSeconds <= 0 && transcript) {
          const parsedTx = parseTranscriptCues(transcript, { skipSilence: false });
          const cues = parsedTx?.cues || [];
          if (cues.length > 0) {
            durationSeconds = Math.max(30, cues[cues.length - 1].startSec + 15);
          }
        }
        if (durationSeconds <= 0) durationSeconds = 180;

        const chapters = watchMeta?.shortDescription
          ? parseVideoChaptersFromDescription(watchMeta.shortDescription, durationSeconds)
          : [];

        const candidates = extractCandidateVideoFrames({
          transcript,
          summary,
          chapters,
          durationSeconds,
          maxCandidates: 6
        });

        const heatmapPeak = findMostReplayedHeatmapTimestamp(heatmapMarkers, durationSeconds);
        let decisionResult = null;
        let coordinatorSucceeded = false;
        let coordinatorTransientFailed = false;
        let coordinatorPermanentFailed = false;
        let coordinatorFailReason = '';
        const activeKey = pickBestActiveKey();

        if (isDecisionCoordinatorAvailable() && activeKey?.key && candidates.length > 0) {
          try {
            const body = buildBestFrameDecisionBody({
              videoTitle: origTitle || watchMeta?.title || '',
              aiTitle,
              candidates,
              heatmapPeak,
              durationSeconds,
              hasStoryboard: Boolean(storyboardConfig),
              extraCriteria: variantIndex > 0 ? { variant_index: variantIndex } : {}
            });
            decisionResult = await callDecisionsRaw(activeKey.key, body, 8000, {
              signal: internalController?.signal || null
            });
            if (!decisionResult || typeof decisionResult !== 'object' || Array.isArray(decisionResult)) {
              throw createInvalidDecisionResponseError('Invalid thumbnail frame decision response payload');
            }
            const rawFrameChoice =
              decisionResult?.answers?.thumbnail_frame?.choice ??
              decisionResult?.answers?.thumbnail_frame?.value ??
              decisionResult?.answers?.route?.choice ??
              decisionResult?.answers?.route?.value ??
              decisionResult?.decisions?.[0]?.answer ??
              decisionResult?.choice ??
              decisionResult?.selected ??
              '';
            const cleanedFrameChoice =
              typeof rawFrameChoice === 'string' || typeof rawFrameChoice === 'number'
                ? String(rawFrameChoice).trim()
                : '';
            const isExplicitNoBest = cleanedFrameChoice.toUpperCase() === NO_BEST_FRAME_CHOICE;
            const parsedFrameChoice = cleanedFrameChoice
              ? parseBestFrameDecisionChoice(decisionResult, candidates)
              : null;
            if (!cleanedFrameChoice || (!isExplicitNoBest && !parsedFrameChoice?.candidate)) {
              throw createInvalidDecisionResponseError(
                cleanedFrameChoice
                  ? `Decisions API returned invalid thumbnail_frame choice "${cleanedFrameChoice}"`
                  : 'Decisions API response missing thumbnail_frame answer choice'
              );
            }
            coordinatorSucceeded = true;
            markDecisionCoordinatorSuccess();
          } catch (err) {
            if (isAbortError(err) || internalController?.signal?.aborted) {
              throw isAbortError(err) ? err : createAbortError('Frame selection aborted');
            }
            const failure = handleDecisionCoordinatorFailure(err);
            coordinatorFailReason = failure.reason;
            if (failure.permanent) {
              coordinatorPermanentFailed = true;
            } else {
              coordinatorTransientFailed = true;
            }
            debugWarn(
              failure.permanent
                ? '[YTAIS] gemini-decision-1 frame selection unavailable for session, falling back to most replayed heatmap peak:'
                : '[YTAIS] gemini-decision-1 frame selection transient error, using fallback without poisoning cache:',
              failure.reason
            );
            decisionResult = null;
          }
        }

        const resolved = resolveRepresentativeVideoFrame({
          videoId,
          videoTitle: origTitle || watchMeta?.title || '',
          aiTitle,
          decisionResult,
          candidates,
          heatmapMarkers,
          durationSeconds,
          storyboardConfig
        });

        const resultWithMeta = Object.assign(
          {},
          resolved,
          {
            usedCoordinator: coordinatorSucceeded,
            revertedToLadder:
              coordinatorTransientFailed ||
              coordinatorPermanentFailed ||
              (!coordinatorSucceeded && decisionCoordinatorSessionUnavailable)
          },
          coordinatorFailReason ? { revertedReason: coordinatorFailReason } : {}
        );

        const isLatestVideoSeq = (frameSelectionGenSeq.get(videoId) || 0) === videoSeq;
        const isCurrentEpoch = requestEpoch === decisionCoordinatorEpoch;
        const shouldCacheResult =
          isLatestVideoSeq &&
          isCurrentEpoch &&
          !coordinatorTransientFailed &&
          (coordinatorSucceeded || !isDecisionCoordinatorAvailable() || !activeKey?.key || candidates.length === 0);

        if (shouldCacheResult) {
          frameSelectionCache.set(cacheKey, resultWithMeta);
          frameSelectionCache.set(videoId, resultWithMeta);
        }
        return resultWithMeta;
      } finally {
        if (frameSelectionInflight.get(cacheKey) === entry) {
          frameSelectionInflight.delete(cacheKey);
        }
      }
    })();

    entry.promise = pending;
    frameSelectionInflight.set(cacheKey, entry);
    try {
      return await raceWithAbort(pending, signal, 'Frame selection aborted');
    } finally {
      entry.waiters = Math.max(0, entry.waiters - 1);
      if (signal?.aborted && entry.waiters === 0) {
        try {
          internalController?.abort?.();
        } catch (_) {}
      }
    }
  }

  function getFrameUrlAndOffset(config, seconds) {
    return computeStoryboardFrameInfo(config, seconds);
  }

  function buildCommonsSchematicSvg(captionText) {
    const title = String(captionText || 'Diagram & Concept Overview').slice(0, 42);
    return hSvg(
      'svg',
      { viewBox: '0 0 420 150', className: 'yt-commons-fallback-svg' },
      hSvg('rect', { x: 0, y: 0, width: 420, height: 150, rx: 8, fill: 'rgba(62,166,255,0.08)' }),
      hSvg('rect', { x: 24, y: 42, width: 102, height: 52, rx: 8, fill: 'rgba(62,166,255,0.16)', stroke: 'rgba(62,166,255,0.55)', 'stroke-width': 1.5 }),
      hSvg('line', { x1: 126, y1: 68, x2: 158, y2: 68, stroke: 'rgba(62,166,255,0.75)', 'stroke-width': 2 }),
      hSvg('rect', { x: 158, y: 34, width: 108, height: 68, rx: 10, fill: 'rgba(129,199,132,0.16)', stroke: 'rgba(129,199,132,0.65)', 'stroke-width': 1.5 }),
      hSvg('line', { x1: 266, y1: 68, x2: 296, y2: 68, stroke: 'rgba(129,199,132,0.75)', 'stroke-width': 2 }),
      hSvg('rect', { x: 296, y: 42, width: 100, height: 52, rx: 8, fill: 'rgba(186,104,200,0.16)', stroke: 'rgba(186,104,200,0.6)', 'stroke-width': 1.5 }),
      hSvg('text', { x: 75, y: 72, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 11, 'font-weight': 600 }, 'INPUT'),
      hSvg('text', { x: 212, y: 72, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 11, 'font-weight': 700 }, 'CORE MODEL'),
      hSvg('text', { x: 346, y: 72, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 11, 'font-weight': 600 }, 'OUTPUT'),
      hSvg('text', { x: 18, y: 128, fill: 'currentColor', opacity: '0.78', 'font-size': 11 }, title)
    );
  }

  function queryCommonsApi(searchQuery) {
    return new Promise((resolve) => {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&origin=*&format=json&generator=search&gsrnamespace=6&gsrlimit=6&gsrsearch=${encodeURIComponent(
        searchQuery
      )}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=720`;
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        timeout: 10000,
        onload: (res) => {
          try {
            const data = JSON.parse(res.responseText);
            if (!data?.query?.pages) return resolve(null);
            const pages = Object.values(data.query.pages);
            for (const p of pages) {
              const info = p.imageinfo?.[0];
              const thumbUrl = safeExternalUrl(info?.thumburl || info?.url);
              if (thumbUrl && (info.width >= 200 || info.thumbwidth >= 200 || /\.svg(?:[?#]|$)/i.test(thumbUrl))) {
                const meta = info.extmetadata || {};
                const license = meta.LicenseShortName?.value || 'CC';
                const artist = (meta.Artist?.value || '').replace(/<[^>]+>/g, '').trim() || 'Wikimedia Commons';
                const fallbackWikiUrl = p.title
                  ? `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`
                  : '';
                const fileUrl =
                  safeExternalUrl(info.descriptionurl || p.fullurl || fallbackWikiUrl) ||
                  buildCommonsSearchUrl(searchQuery);
                return resolve({
                  thumbUrl,
                  fileUrl,
                  artist,
                  license
                });
              }
            }
            resolve(null);
          } catch (_) {
            resolve(null);
          }
        },
        ontimeout: () => resolve(null),
        onerror: () => resolve(null)
      });
    });
  }

  async function searchCommons(terms) {
    const cleanTerms = String(terms || '').trim();
    if (!cleanTerms) return null;
    const primary = await queryCommonsApi(`${cleanTerms} filetype:bitmap|drawing`);
    if (primary) return primary;
    const stripped = cleanTerms.split(/\s+/).slice(0, 4).join(' ');
    return queryCommonsApi(stripped);
  }

  // YouTube transcript route A & route B
  async function fetchWithTimeout(url, opts = {}, timeoutMs = 8000) {
    const externalSignal = opts?.signal || null;
    if (externalSignal?.aborted) {
      throw createAbortError('Fetch aborted');
    }
    if (typeof AbortController === 'undefined') {
      return fetch(url, opts);
    }
    const ctrl = new AbortController();
    const onExternalAbort = () => {
      try {
        ctrl.abort(externalSignal.reason || createAbortError('Fetch aborted'));
      } catch (_) {
        ctrl.abort();
      }
    };
    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
    } catch (err) {
      if (externalSignal?.aborted) {
        throw isAbortError(err) ? err : createAbortError('Fetch aborted');
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  async function fetchTranscriptRouteA(videoId, signal = null) {
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    const watchRes = await fetchWithTimeout(`/watch?v=${encodeURIComponent(videoId)}`, {
      credentials: 'same-origin',
      signal
    });
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    const html = await watchRes.text();
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    cacheStoryboardAndHeatmapFromWatchHtml(videoId, html);
    const watchMeta = watchMetadataCache.get(videoId) || extractWatchMetadataFromHtml(html);

    const endpointMatch = /"getTranscriptEndpoint"\s*:\s*\{\s*"params"\s*:\s*"([^"]+)"/.exec(html);
    const keyMatch = /"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/.exec(html);
    const clientVerMatch = /"INNERTUBE_CONTEXT_CLIENT_VERSION"\s*:\s*"([^"]+)"/.exec(html);
    const pageVisitorData =
      watchMeta.visitorData || (typeof window !== 'undefined' && window.ytcfg?.get?.('VISITOR_DATA')) || '';

    if (endpointMatch && (keyMatch || watchMeta.innertubeApiKey)) {
      try {
        const params = endpointMatch[1];
        const key = keyMatch?.[1] || watchMeta.innertubeApiKey;
        const clientVersion = clientVerMatch ? clientVerMatch[1] : '2.20250101.00.00';
        const clientCtx = {
          clientName: 'WEB',
          clientVersion: clientVersion,
          hl: 'en'
        };
        if (pageVisitorData) clientCtx.visitorData = pageVisitorData;

        const postRes = await fetchWithTimeout(`/youtubei/v1/get_transcript?prettyPrint=false&key=${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            context: { client: clientCtx },
            params: params
          }),
          signal
        });

        if (postRes.ok) {
          const data = await postRes.json();
          const segments = [];

          function walk(node) {
            if (!node || typeof node !== 'object') return;
            if (node.transcriptSegmentRenderer) {
              const seg = node.transcriptSegmentRenderer;
              const startMs = parseInt(seg.startMs, 10) || 0;
              let text = '';
              if (seg.snippet?.runs) {
                text = seg.snippet.runs.map((r) => r.text).join('');
              } else if (seg.snippet?.simpleText) {
                text = seg.snippet.simpleText;
              }
              if (text) {
                segments.push({ startMs, text: text.trim() });
              }
            } else if (node.transcriptCueRenderer) {
              const cue = node.transcriptCueRenderer;
              const startMs = parseInt(cue.startOffsetMs, 10) || 0;
              let text = '';
              if (cue.cue?.runs) {
                text = cue.cue.runs.map((r) => r.text).join('');
              } else if (cue.cue?.simpleText) {
                text = cue.cue.simpleText;
              }
              if (text) {
                segments.push({ startMs, text: text.trim() });
              }
            }
            for (const k of Object.keys(node)) {
              walk(node[k]);
            }
          }

          walk(data);
          if (segments.length > 0) return segments;
        }
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
        }
        // Fall through to zero-iframe captionTracks timedtext fallback
      }
    }

    async function fetchCaptionTracksSegments(tracks) {
      for (const track of (tracks || []).slice(0, 3)) {
        if (signal?.aborted) {
          throw createAbortError('Transcript fetch aborted');
        }
        const rawUrl = decodeBasicEntities(String(track.baseUrl || '').replace(/\\u0026/g, '&').replace(/\\\//g, '/'));
        if (!rawUrl) continue;
        const sep = rawUrl.includes('?') ? '&' : '?';
        try {
          const jsonUrl = rawUrl.includes('fmt=') ? rawUrl : `${rawUrl}${sep}fmt=json3`;
          const capRes = await fetchWithTimeout(jsonUrl, { credentials: 'same-origin', signal });
          if (capRes.ok) {
            const rawBody = await capRes.text();
            if (rawBody.trim().startsWith('{')) {
              const parsed = JSON.parse(rawBody);
              const jsonSegs = parseJson3TranscriptEvents(parsed);
              if (jsonSegs.length > 0) return jsonSegs;
            } else {
              const xmlSegs = parseXmlTranscriptEvents(rawBody);
              if (xmlSegs.length > 0) return xmlSegs;
            }
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }

        try {
          const xmlRes = await fetchWithTimeout(rawUrl, { credentials: 'same-origin', signal });
          if (xmlRes.ok) {
            const xmlText = await xmlRes.text();
            const xmlSegs = parseXmlTranscriptEvents(xmlText);
            if (xmlSegs.length > 0) return xmlSegs;
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }
      }
      return null;
    }

    // Fallback A2: Zero-iframe captionTracks timedtext JSON3 / XML extraction from watch HTML
    const htmlTracks = extractCaptionTracksFromHtml(html);
    const htmlTrackSegs = await fetchCaptionTracksSegments(htmlTracks);
    if (htmlTrackSegs && htmlTrackSegs.length > 0) return htmlTrackSegs;

    // Fallback A3: Zero-iframe InnerTube player captionTracks (ANDROID then IOS clients)
    const innertubeKey =
      keyMatch?.[1] || watchMeta.innertubeApiKey || (typeof window !== 'undefined' && window.ytcfg?.get?.('INNERTUBE_API_KEY')) || '';
    if (innertubeKey) {
      const playerClients = [
        {
          headers: {
            'Content-Type': 'application/json',
            'X-YouTube-Client-Name': '3',
            'X-YouTube-Client-Version': '20.10.38'
          },
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            androidSdkVersion: 30,
            hl: 'en'
          }
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-YouTube-Client-Name': '5',
            'X-YouTube-Client-Version': '20.10.4'
          },
          client: {
            clientName: 'IOS',
            clientVersion: '20.10.4',
            deviceModel: 'iPhone16,2',
            osName: 'iPhone',
            osVersion: '18.3.2.22D82',
            hl: 'en'
          }
        }
      ];

      for (const spec of playerClients) {
        if (signal?.aborted) {
          throw createAbortError('Transcript fetch aborted');
        }
        try {
          const clientPayload = Object.assign({}, spec.client);
          if (pageVisitorData) clientPayload.visitorData = pageVisitorData;
          const playerRes = await fetchWithTimeout(`/youtubei/v1/player?prettyPrint=false&key=${encodeURIComponent(innertubeKey)}`, {
            method: 'POST',
            headers: spec.headers,
            body: JSON.stringify({
              context: { client: clientPayload },
              videoId
            }),
            signal
          });
          if (!playerRes.ok) continue;
          const playerData = await playerRes.json();
          mergeWatchMetadata(videoId, extractWatchMetadataFromPlayerData(playerData));

          const rawTracks = playerData?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
          if (Array.isArray(rawTracks) && rawTracks.length > 0) {
            const sortedTracks = rawTracks
              .filter((t) => t && typeof t.baseUrl === 'string' && t.baseUrl.length > 0)
              .map((t) => ({
                baseUrl: String(t.baseUrl),
                languageCode: String(t.languageCode || '').toLowerCase(),
                kind: String(t.kind || '').toLowerCase()
              }))
              .sort((a, b) => {
                const score = (tr) => {
                  const isEn = tr.languageCode === 'en' || tr.languageCode.startsWith('en-');
                  const isManual = tr.kind !== 'asr';
                  return (isEn ? 4 : 0) + (isManual ? 2 : 0);
                };
                return score(b) - score(a);
              });
            const playerSegs = await fetchCaptionTracksSegments(sortedTracks);
            if (playerSegs && playerSegs.length > 0) return playerSegs;
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }
      }
    }

    throw new Error('Transcript endpoint markers not found in watch page');
  }

  function muteAndPauseMediaEl(mediaEl) {
    if (!mediaEl) return;
    try {
      mediaEl.autoplay = false;
      mediaEl.defaultMuted = true;
      mediaEl.muted = true;
      mediaEl.volume = 0;
      if (typeof mediaEl.removeAttribute === 'function') {
        mediaEl.removeAttribute('autoplay');
      }
      if (!mediaEl.paused && typeof mediaEl.pause === 'function') {
        mediaEl.pause();
      }
    } catch (_) {}
  }

  function silenceWatchDocumentMedia(win, doc) {
    if (!doc) return;
    try {
      const proto = win?.HTMLMediaElement?.prototype;
      if (proto && !win.__ytaisPlayBlocked) {
        win.__ytaisPlayBlocked = true;
        proto.play = function () {
          muteAndPauseMediaEl(this);
          return Promise.resolve();
        };
      }
    } catch (_) {}

    try {
      if (!doc.__ytaisMediaListenersAttached && typeof doc.addEventListener === 'function') {
        doc.__ytaisMediaListenersAttached = true;
        const onMediaEvent = (ev) => {
          const t = ev?.target;
          if (t && (t.tagName === 'VIDEO' || t.tagName === 'AUDIO')) {
            muteAndPauseMediaEl(t);
          }
        };
        for (const evtName of ['play', 'playing', 'loadedmetadata', 'canplay', 'volumechange']) {
          doc.addEventListener(evtName, onMediaEvent, true);
        }
      }
    } catch (_) {}

    try {
      const mediaEls = doc.querySelectorAll('video, audio');
      for (const el of mediaEls) {
        muteAndPauseMediaEl(el);
      }
      const player = doc.getElementById('movie_player') || doc.querySelector('.html5-video-player');
      if (player) {
        if (typeof player.mute === 'function') player.mute();
        if (typeof player.pauseVideo === 'function') player.pauseVideo();
      }
    } catch (_) {}
  }

  function attachIframeMediaSilencer(iframe) {
    if (!iframe) return () => {};
    let stopped = false;
    const sweep = () => {
      if (stopped) return;
      try {
        const win = iframe.contentWindow;
        const doc = iframe.contentDocument || win?.document;
        if (doc) silenceWatchDocumentMedia(win, doc);
      } catch (_) {}
    };
    const onLoad = () => sweep();
    iframe.addEventListener('load', onLoad, true);
    const earlyInterval = setInterval(sweep, 25);
    sweep();
    return () => {
      stopped = true;
      clearInterval(earlyInterval);
      iframe.removeEventListener('load', onLoad, true);
    };
  }

  async function fetchTranscriptRouteB(videoId, signal = null, options = {}) {
    if (signal?.aborted) {
      throw createAbortError('Aborted');
    }
    const overallTimeoutMs = Math.max(50, Number(options?.overallTimeoutMs) || 15000);
    const pollIntervalMs = Math.max(10, Number(options?.pollIntervalMs) || 60);

    return new Promise((resolve, reject) => {
      const iframe = h('iframe', {
        src: `/watch?v=${encodeURIComponent(videoId)}`,
        title: 'Transcript helper',
        allow: "autoplay 'none'",
        style: 'position: fixed; left: -20000px; width: 1400px; height: 900px; opacity: 0; pointer-events: none;'
      });

      let timer = null;
      let overallTimer = null;
      let settled = false;
      let cleaned = false;
      let stopSilencer = null;

      function onAbort() {
        fail(createAbortError('Aborted'));
      }

      function cleanup() {
        if (cleaned) return;
        cleaned = true;
        if (signal && onAbort) {
          signal.removeEventListener('abort', onAbort);
        }
        if (overallTimer !== null) {
          clearTimeout(overallTimer);
          overallTimer = null;
        }
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
        if (stopSilencer) {
          try {
            stopSilencer();
          } catch (_) {}
          stopSilencer = null;
        }
        iframe.onload = null;
        iframe.onerror = null;
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }

      function succeed(segs) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(segs);
      }

      function fail(err) {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      overallTimer = setTimeout(() => {
        fail(new Error('Transcript panel timed out (Route B)'));
      }, overallTimeoutMs);

      document.documentElement.appendChild(iframe);
      stopSilencer = attachIframeMediaSilencer(iframe);

      iframe.onload = () => {
        if (settled) return;
        try {
          const initDoc = iframe.contentDocument || iframe.contentWindow?.document;
          silenceWatchDocumentMedia(iframe.contentWindow, initDoc);
        } catch (_) {}
        let attempts = 0;
        let clicked = false;
        timer = setInterval(() => {
          if (settled) {
            cleanup();
            return;
          }
          if (signal?.aborted) {
            onAbort();
            return;
          }
          attempts++;
          if (attempts > 40) {
            fail(new Error('Transcript panel timed out (Route B)'));
            return;
          }
          try {
            const doc = iframe.contentDocument || iframe.contentWindow?.document;
            if (!doc) return;
            silenceWatchDocumentMedia(iframe.contentWindow, doc);

            if (!clicked) {
              const btn =
                doc.querySelector('ytd-video-description-transcript-section-renderer button[aria-label]') ||
                doc.querySelector('chip-view-model button[aria-label="Transcript"]');
              if (btn) {
                btn.click();
                clicked = true;
              } else if (attempts > 20) {
                fail(new Error('No transcript button on video page'));
                return;
              }
            }

            const panel = doc.querySelector(
              'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"], ytd-engagement-panel-section-list-renderer[target-id="PAmodern_transcript_view"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]'
            );
            if (panel) {
              const text = panel.innerText || '';
              const lines = text
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              const segs = [];
              let currentTs = '';
              for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const tsMatch = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(line);
                if (tsMatch) {
                  currentTs = line;
                } else if (currentTs) {
                  const parts = currentTs.split(':').map(Number);
                  let sec = 0;
                  if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
                  else sec = parts[0] * 60 + parts[1];
                  segs.push({ startMs: sec * 1000, text: line });
                  currentTs = '';
                } else {
                  // inline timestamp like "0:05 hello"
                  const inlineMatch = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+(.+)$/.exec(line);
                  if (inlineMatch) {
                    const tsStr = line.split(/\s+/)[0];
                    const parts = tsStr.split(':').map(Number);
                    let sec = 0;
                    if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
                    else sec = parts[0] * 60 + parts[1];
                    segs.push({ startMs: sec * 1000, text: inlineMatch[4] });
                  }
                }
              }
              if (segs.length >= 2) {
                succeed(segs);
                return;
              }
            }
          } catch (e) {
            // ignore cross-origin or transient
          }
        }, pollIntervalMs);
      };

      iframe.onerror = () => {
        fail(new Error('Iframe load error in Route B'));
      };
    });
  }

  function formatTime(seconds) {
    const s = Math.floor(seconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (hrs > 0) {
      return `${hrs}:${pad(mins)}:${pad(secs)}`;
    }
    return `${pad(mins)}:${pad(secs)}`;
  }

  async function getTranscriptText(videoId, retries = 0, signal = null, options = {}) {
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch cancelled');
    }
    if (transcriptCache.has(videoId)) return transcriptCache.get(videoId);
    const { allowIframeFallback = true, routeBOptions = undefined } = options || {};

    let lastErr = null;
    for (let att = 0; att <= retries; att++) {
      if (signal?.aborted) {
        throw createAbortError('Transcript fetch cancelled');
      }
      try {
        const segs = await fetchTranscriptRouteA(videoId, signal);
        const lines = segs.map((s) => `[${formatTime(s.startMs / 1000)}] ${s.text}`);
        let full = lines.join('\n');
        if (full.length > CONFIG.maxTranscriptChars) {
          full = full.slice(0, CONFIG.maxTranscriptChars) + '\n[...truncated...]';
        }
        transcriptCache.set(videoId, full);
        return full;
      } catch (errA) {
        if (signal?.aborted || isAbortError(errA)) {
          throw isAbortError(errA) ? errA : createAbortError('Transcript fetch cancelled');
        }
        lastErr = errA;
        if (!allowIframeFallback) {
          break;
        } else {
          try {
            const segs = await fetchTranscriptRouteB(videoId, signal, routeBOptions);
            const lines = segs.map((s) => `[${formatTime(s.startMs / 1000)}] ${s.text}`);
            let full = lines.join('\n');
            if (full.length > CONFIG.maxTranscriptChars) {
              full = full.slice(0, CONFIG.maxTranscriptChars) + '\n[...truncated...]';
            }
            transcriptCache.set(videoId, full);
            return full;
          } catch (errB) {
            if (signal?.aborted || isAbortError(errB)) {
              throw isAbortError(errB) ? errB : createAbortError('Transcript fetch cancelled');
            }
            lastErr = errB;
          }
        }
      }
      if (att < retries) {
        await delayWithAbort(1500 * (att + 1), signal, 'Transcript retry cancelled');
      }
    }
    const err = new Error(
      `Couldn't get this video's transcript (it may have no captions, or be age-restricted/unavailable): ${lastErr?.message || 'failed'}`
    );
    err.code = 'TRANSCRIPT';
    throw err;
  }

  // --- YOUTUBE ASK SEMAPHORE & PROVIDER (§12) ---
  class AskSemaphore {
    constructor(max) {
      this.max = max;
      this.current = 0;
      this.queue = [];
    }

    acquire(signal = null) {
      if (signal?.aborted) {
        return Promise.reject(createAbortError('Semaphore acquire aborted'));
      }
      if (this.current < this.max) {
        this.current++;
        return Promise.resolve();
      }
      return new Promise((resolve, reject) => {
        const entry = {
          settled: false,
          cleanup: null,
          resolve: () => {
            if (entry.settled) return;
            entry.settled = true;
            entry.cleanup?.();
            resolve();
          },
          reject: (err) => {
            if (entry.settled) return;
            entry.settled = true;
            entry.cleanup?.();
            reject(err);
          }
        };
        if (signal && typeof signal.addEventListener === 'function') {
          const onAbort = () => {
            const idx = this.queue.indexOf(entry);
            if (idx !== -1) this.queue.splice(idx, 1);
            entry.reject(createAbortError('Semaphore acquire aborted'));
          };
          entry.cleanup = () => {
            try {
              signal.removeEventListener('abort', onAbort);
            } catch (_) {}
          };
          signal.addEventListener('abort', onAbort, { once: true });
          if (signal.aborted) {
            onAbort();
            return;
          }
        }
        this.queue.push(entry);
      });
    }

    release() {
      this.current = Math.max(0, this.current - 1);
      while (this.queue.length > 0 && this.current < this.max) {
        const next = this.queue.shift();
        if (!next || next.settled) continue;
        this.current++;
        next.resolve();
      }
    }
  }

  const askLimiter = new AskSemaphore(CONFIG.askConcurrency);

  function domToMarkdown(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent.replace(/\s+/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node;
    const tag = el.tagName.toLowerCase();
    if (
      [
        'button',
        'svg',
        'img',
        'style',
        'script',
        'noscript',
        'yt-icon',
        'yt-touch-feedback-shape'
      ].includes(tag) ||
      el.getAttribute('aria-hidden') === 'true' ||
      el.style.display === 'none'
    ) {
      return '';
    }

    const childrenMd = Array.from(el.childNodes)
      .map(domToMarkdown)
      .join('');

    if (tag === 'h1' || tag === 'h2') return `\n\n## ${childrenMd.trim()}\n\n`;
    if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') return `\n\n### ${childrenMd.trim()}\n\n`;
    if (tag === 'p') return `\n\n${childrenMd.trim()}\n\n`;
    if (tag === 'br') return '\n';
    if (tag === 'strong' || tag === 'b') return `**${childrenMd.trim()}**`;
    if (tag === 'em' || tag === 'i') return `*${childrenMd.trim()}*`;
    if (tag === 'code') return `\`${childrenMd.trim()}\``;
    if (tag === 'pre') return `\n\`\`\`\n${childrenMd.trim()}\n\`\`\`\n`;
    if (tag === 'li') return `\n- ${childrenMd.trim()}`;
    if (tag === 'a') {
      const href = el.getAttribute('href') || '';
      const text = childrenMd.trim();
      const tsMatch = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(text);
      if (tsMatch) return `[${text}]`;
      let finalHref = href;
      if (finalHref.includes('/redirect?q=')) {
        try {
          const u = new URL(finalHref, window.location.origin);
          finalHref = u.searchParams.get('q') || '';
        } catch (_) {
          finalHref = '';
        }
      }
      const safeHref = safeExternalUrl(finalHref, { allowRelativeWatchPath: true });
      return safeHref ? `[${text}](${safeHref})` : text;
    }
    if (tag === 'tr') {
      const cells = Array.from(el.children).map((c) => domToMarkdown(c).trim());
      return `\n- ${cells.join(' | ')}`;
    }
    return childrenMd;
  }

  async function runYouTubeAsk(videoId, prompt, { isSummary = true, signal = null, onPhase = null } = {}) {
    if (signal?.aborted) {
      throw createAbortError('Ask job was cancelled');
    }
    await askLimiter.acquire();
    const prevActive = document.activeElement;
    let iframe = null;
    let stopSilencer = null;

    try {
      if (signal?.aborted) {
        throw createAbortError('Ask job was cancelled');
      }
      if (onPhase && !signal?.aborted) onPhase('Connecting to YouTube Ask…');
      iframe = h('iframe', {
        src: `/watch?v=${encodeURIComponent(videoId)}`,
        title: 'YouTube Ask helper (hidden)',
        allow: "autoplay 'none'",
        style: 'position: fixed; left: -20000px; width: 1400px; height: 900px; opacity: 0; pointer-events: none;'
      });
      document.documentElement.appendChild(iframe);
      stopSilencer = attachIframeMediaSilencer(iframe);

      const res = await new Promise((resolve, reject) => {
        let settled = false;
        let interval = null;
        const finish = (cb) => {
          if (settled) return;
          settled = true;
          if (interval !== null) {
            clearInterval(interval);
            interval = null;
          }
          if (signal && abortHandler) {
            signal.removeEventListener('abort', abortHandler);
          }
          cb();
        };
        const abortHandler = () => {
          finish(() => reject(createAbortError('Ask job was cancelled')));
        };
        if (signal) {
          if (signal.aborted) {
            abortHandler();
            return;
          }
          signal.addEventListener('abort', abortHandler, { once: true });
        }

        const startTime = Date.now();
        let step = 'find_button';
        let askBtnClicked = false;
        let baselineItems = -1;
        let baselineTime = 0;
        let sentMethod = '';
        let questionSentTime = 0;
        let lastAnswerText = '';
        let lastChangeTime = 0;
        let formSubmitted = false;

        interval = setInterval(() => {
          if (settled) {
            if (interval !== null) {
              clearInterval(interval);
              interval = null;
            }
            return;
          }
          if (signal?.aborted) {
            abortHandler();
            return;
          }

          const doc = iframe.contentDocument || iframe.contentWindow?.document;
          if (!doc) return;

          // Mute and pause any video/audio playing in helper frame
          silenceWatchDocumentMedia(iframe.contentWindow, doc);

          const elapsed = Date.now() - startTime;

          // STEP 1: Find visible Ask button (not the player fullscreen decoy) or detect if panel is already open
          if (step === 'find_button') {
            if (elapsed > CONFIG.askLoadMs) {
              const err = new Error(
                "YouTube's Ask button didn't appear in this video. Ask requires being signed in to a Google account with YouTube experiment access. Try selecting a Gemini model with an API key."
              );
              err.code = 'ASK';
              finish(() => reject(err));
              return;
            }

            // Check if engagement panel is already open and visible in the page
            const existingPanel = doc.querySelector(
              'ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]'
            );
            if (existingPanel && (existingPanel.offsetWidth > 0 || existingPanel.offsetHeight > 0 || existingPanel.getClientRects().length > 0)) {
              askBtnClicked = true;
              step = 'wait_panel';
              if (onPhase) onPhase('Ask panel detected, preparing…');
              return;
            }

            // Inspect element matchers from YouTube feeds and watch page:
            // 1. Below video in action bar (#top-level-buttons-computed .you-chat-entrypoint-button button)
            // 2. In video description section (yt-video-description-youchat-section-view-model .you-chat-entrypoint-button button)
            // 3. Flexible buttons container, aria-label="Ask" or aria-label="Ask questions"
            const selectors = [
              '#top-level-buttons-computed .you-chat-entrypoint-button button',
              '#flexible-item-buttons .you-chat-entrypoint-button button',
              'yt-video-description-youchat-section-view-model .you-chat-entrypoint-button button',
              'yt-video-description-youchat-section-view-model button',
              '.you-chat-entrypoint-button button',
              'button[aria-label="Ask" i]',
              'button[aria-label="Ask questions" i]',
              'button[aria-label*="Ask" i]',
              '[aria-label*="Ask" i] button'
            ];
            let targetBtn = null;
            for (const sel of selectors) {
              const buttons = Array.from(doc.querySelectorAll(sel));
              for (const b of buttons) {
                if (b.closest('.html5-video-player')) continue; // Skip hidden player decoy!
                if (b.offsetWidth > 0 || b.offsetHeight > 0 || b.getClientRects().length > 0) {
                  targetBtn = b;
                  break;
                }
              }
              if (targetBtn) break;
            }

            if (!targetBtn) {
              // check if one inside ytd-watch-metadata or description
              const fallbackBtns = Array.from(doc.querySelectorAll('.you-chat-entrypoint-button button, button[aria-label*="Ask" i]'));
              for (const b of fallbackBtns) {
                if (!b.closest('.html5-video-player')) {
                  targetBtn = b;
                  break;
                }
              }
            }

            if (targetBtn && !askBtnClicked) {
              targetBtn.click();
              askBtnClicked = true;
              step = 'wait_panel';
              if (onPhase) onPhase('Opening Ask panel…');
            }
          }

          // STEP 2: Wait for panel and textarea
          else if (step === 'wait_panel') {
            const panel = doc.querySelector(
              'ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"], #chat-container'
            );
            const ta = doc.querySelector('textarea.chatInputViewModelChatInput, textarea[placeholder*="Ask"]');
            if (panel && ta) {
              step = 'wait_baseline';
              if (onPhase) onPhase('Waiting for Ask ready…');
            }
          }

          // STEP 3: Baseline items stability
          else if (step === 'wait_baseline') {
            const items = doc.querySelectorAll('you-chat-item-view-model, .chat-item');
            const count = items.length;
            if (baselineItems !== count) {
              baselineItems = count;
              baselineTime = Date.now();
            } else if (Date.now() - baselineTime >= 1200) {
              step = 'send_ladder';
              if (onPhase) onPhase('Sending question to Ask…');
            }
          }

          // STEP 4: Send Ladder
          else if (step === 'send_ladder') {
            const ta = doc.querySelector('textarea.chatInputViewModelChatInput, textarea[placeholder*="Ask"]');
            const form = doc.querySelector('.chatInputViewModelChatInputForm, form');
            const sendBtn = doc.querySelector('.chatInputViewModelChatInputForm button[aria-label="Send"], button[aria-label="Send"]');

            if (!ta) return;

            // Check if question appeared
            const promptLead = prompt.slice(0, 40);
            const currentItems = Array.from(doc.querySelectorAll('you-chat-item-view-model, .chat-item'));
            const questionItem = currentItems.find((it) => it.textContent.includes(promptLead));

            if (questionItem || (baselineItems >= 0 && currentItems.length > baselineItems + 1)) {
              step = 'wait_answer';
              questionSentTime = Date.now();
              lastChangeTime = Date.now();
              if (onPhase) onPhase('Ask is generating answer…');
              return;
            }

            if (!sentMethod) {
              sentMethod = 'typing';
              try {
                iframe.contentWindow?.focus();
                ta.focus();
                ta.select();
                const inserted = doc.execCommand('insertText', false, prompt);
                if (!inserted || ta.value !== prompt) {
                  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
                  if (nativeSetter) nativeSetter.call(ta, prompt);
                  else ta.value = prompt;
                  ta.dispatchEvent(new Event('input', { bubbles: true }));
                }
              } catch (_) {}
            }

            const sendEnabled = sendBtn && !sendBtn.disabled && sendBtn.getAttribute('aria-disabled') !== 'true';

            if (sentMethod === 'typing' && sendEnabled) {
              sendBtn.click();
              sentMethod = 'clicked_send';
              return;
            }

            // If sendEvents delay passed after typing and not sent, try input events
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendEventsMs && sentMethod === 'typing') {
              sentMethod = 'events';
              try {
                const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
                if (nativeSetter) nativeSetter.call(ta, prompt);
                else ta.value = prompt;
                ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: prompt }));
                ta.dispatchEvent(new Event('change', { bubbles: true }));
                ta.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' }));
              } catch (_) {}
            }

            if (sentMethod === 'events' && sendEnabled) {
              sendBtn.click();
              sentMethod = 'clicked_send_events';
              return;
            }

            // Try enter keydown
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendEnterMs && sentMethod === 'events') {
              sentMethod = 'enter';
              ta.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13 }));
            }

            // Try form submit event (NEVER requestSubmit!)
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendSubmitMs && sentMethod === 'enter' && !formSubmitted) {
              sentMethod = 'submit';
              formSubmitted = true;
              if (form) {
                form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
              }
            }

            // Try forced click
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendForcedClickMs && sentMethod === 'submit') {
              sentMethod = 'forced_click';
              if (sendBtn) {
                sendBtn.disabled = false;
                sendBtn.removeAttribute('aria-disabled');
                sendBtn.click();
              }
            }

            // For summary, try chips
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendChipsMs && isSummary && sentMethod === 'forced_click') {
              sentMethod = 'chips';
              const chips = Array.from(doc.querySelectorAll('button.ytwYouChatChipsDataChip, .chat-chip, yt-chip-cloud-chip-renderer button'));
              const sumChip = chips.find((c) => /summari[sz]e/i.test(c.textContent || ''));
              if (sumChip) {
                sumChip.click();
              }
            }

            // Timeout send ladder
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendTimeoutMs) {
              const diag = buildSafeAskSendTimeoutDiagnostic({
                tried: sentMethod,
                textareaChars: ta.value.length,
                sendDisabled: sendBtn?.disabled,
                sendAriaDisabled: sendBtn?.getAttribute('aria-disabled'),
                formFound: Boolean(form)
              });
              debugWarn('Ask: could not send the prompt', diag);
              const err = new Error(
                `Ask's Send button never became available (tried: ${sentMethod}). Try retrying or selecting a Gemini model in Settings.`
              );
              err.code = 'ASK';
              finish(() => reject(err));
              return;
            }
          }

          // STEP 5: Wait for answer
          else if (step === 'wait_answer') {
            if (Date.now() - questionSentTime > CONFIG.askAnswerMs) {
              finish(() => reject(new Error('Ask answer generation timed out')));
              return;
            }

            const items = Array.from(doc.querySelectorAll('you-chat-item-view-model, .chat-item'));
            const promptLead = prompt.slice(0, 40);
            let qIdx = items.findIndex((it) => it.textContent.includes(promptLead));
            if (qIdx === -1 && Date.now() - questionSentTime > 8000) {
              qIdx = baselineItems >= 0 ? baselineItems : 0;
            }

            const answerItems = qIdx >= 0 ? items.slice(qIdx + 1) : items;
            let ansNode = null;
            for (let i = answerItems.length - 1; i >= 0; i--) {
              const mdDiv = answerItems[i].querySelector('markdown-div, .markdown-content');
              if (mdDiv) {
                ansNode = mdDiv;
                break;
              }
            }

            if (!ansNode && answerItems.length > 0) {
              ansNode = answerItems[answerItems.length - 1];
            }

            const isBusy = doc.querySelector('yt-item-section-renderer[data-target-id="youchat_messages_section"][aria-busy="true"]');

            if (ansNode) {
              const currentText = ansNode.innerText || ansNode.textContent || '';
              if (currentText !== lastAnswerText) {
                lastAnswerText = currentText;
                lastChangeTime = Date.now();
              } else if (currentText.length > 30 && !isBusy && Date.now() - lastChangeTime >= CONFIG.askStableMs) {
                const markdown = domToMarkdown(ansNode);
                finish(() =>
                  resolve({
                    text: markdown.trim(),
                    note: isSummary && sentMethod === 'chips' ? 'ℹ Used YouTube Ask summary chip (sponsor filter not applied).' : null
                  })
                );
                return;
              }
            }
          }
        }, 100);
      });

      return res;
    } finally {
      if (stopSilencer) {
        try {
          stopSilencer();
        } catch (_) {}
        stopSilencer = null;
      }
      if (iframe && iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      askLimiter.release();
      if (prevActive && typeof prevActive.focus === 'function') {
        try {
          prevActive.focus();
        } catch (_) {}
      }
    }
  }
