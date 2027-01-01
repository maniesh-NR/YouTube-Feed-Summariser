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
