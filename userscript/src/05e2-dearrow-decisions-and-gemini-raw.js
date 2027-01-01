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

