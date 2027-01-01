  function isVideoTaggedAiGenerated(videoId, cardEl = null) {
    if (cardEl && hasAiMadeBadgeInRoot(cardEl)) {
      if (videoId) setVideoAiMadeTag(videoId, true, { skipRetroSync: true });
      return true;
    }
    if (!videoId) return false;
    if (aiMadeMemoryCache.has(videoId)) return Boolean(aiMadeMemoryCache.get(videoId));
    const watchMeta = watchMetadataCache.get(videoId);
    if (watchMeta && watchMeta.isAiGenerated) {
      aiMadeMemoryCache.set(videoId, true);
      return true;
    }
    const stored = GM_getValue('ai_made:' + videoId, false);
    if (stored === true) {
      aiMadeMemoryCache.set(videoId, true);
      return true;
    }
    if (typeof document !== 'undefined') {
      const watchId = getCurrentWatchVideoId();
      if (watchId && watchId === videoId) {
        const watchMetaEl = document.querySelector('ytd-watch-metadata');
        if (watchMetaEl && hasAiMadeBadgeInRoot(watchMetaEl)) {
          setVideoAiMadeTag(videoId, true, { skipRetroSync: true });
          return true;
        }
      }
    }
    return false;
  }

  function extractVideoIdFromHref(href) {
    if (!href || typeof href !== 'string') return null;
    const watchMatch = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
    if (watchMatch) return watchMatch[1];
    const shortsMatch = /\/shorts\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
    if (shortsMatch) return shortsMatch[1];
    const liveMatch = /\/live\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
    if (liveMatch) return liveMatch[1];
    return null;
  }

  function getCurrentWatchVideoId() {
    if (typeof window === 'undefined' || !window.location) return '';
    const rawHref = `${window.location.pathname || ''}${window.location.search || ''}`;
    return extractVideoIdFromHref(rawHref) || '';
  }

  function getAiMadeIndex() {
    return normalizeIndexMap(safeGmGet('ai_made_index', {}));
  }

  function setVideoAiMadeTag(videoId, isAi = true, opts = {}) {
    if (!videoId || !isAi) return false;
    const prevVal = aiMadeMemoryCache.get(videoId) === true || safeGmGet('ai_made:' + videoId, false) === true;
    aiMadeMemoryCache.set(videoId, true);
    const writeRes = safeGmSet('ai_made:' + videoId, true, { excludeVideoId: videoId });
    if (writeRes.ok) {
      const nextIdx = Object.assign({}, getAiMadeIndex());
      nextIdx[videoId] = Date.now();
      const evicted = planBoundedEviction({
        index: nextIdx,
        maxEntries: MAX_AI_MADE_CACHE,
        skipKeys: [videoId]
      });
      for (const oldId of evicted.evicted) {
        aiMadeMemoryCache.delete(oldId);
        safeGmDelete('ai_made:' + oldId);
      }
      safeGmSet('ai_made_index', evicted.kept, { retryWithEviction: false });
    }
    if (watchMetadataCache.has(videoId)) {
      const curMeta = watchMetadataCache.get(videoId);
      if (curMeta && !curMeta.isAiGenerated) {
        watchMetadataCache.set(videoId, Object.assign({}, curMeta, { isAiGenerated: true }));
      }
    }
    if (opts && opts.skipRetroSync) return true;
    if (!prevVal) {
      const rawCached = altTitlesMemoryCache.get(videoId) || safeGmGet('alt_title:' + videoId, null);
      if (rawCached && typeof rawCached === 'string') {
        const cleaned = applyAiMadePrefix(rawCached, false);
        if (cleaned && cleaned !== rawCached) {
          setCachedAltTitle(videoId, cleaned);
        }
      }
    }
    if (typeof document !== 'undefined') {
      const cards = document.querySelectorAll(`[data-ytais-processed="true"][data-ytais-video-id="${videoId}"]`);
      for (const card of cards) {
        if (typeof syncCardAiSyntheticThumbLabel === 'function') {
          syncCardAiSyntheticThumbLabel(card, true);
        } else {
          card.dataset.ytaisAiMade = 'true';
        }
        if (card._aiTitle) {
          const nextTitle = applyAiMadePrefix(card._aiTitle, false);
          if (nextTitle && nextTitle !== card._aiTitle) {
            card._aiTitle = nextTitle;
            if (card._currentTitleMode === 'ai') {
              const titleEl = getCardTitleElement(card);
              if (titleEl) {
                setCardTitleText(card, titleEl, nextTitle);
                const isDeArrow = card.dataset.ytaisDearrow === 'true';
                const baseTitle = isDeArrow ? (card._dearrowTitle || card._originalTitle || '') : (card._originalTitle || '');
                titleEl.title = `[AI Summary Title] ${nextTitle} (${isDeArrow ? 'DeArrow' : 'Original'}: ${baseTitle})`;
              }
            }
          }
        }
      }
    }
    const win = activeWindows.get(videoId);
    if (win) {
      const candidateAi = win.aiTitle || getCachedAltTitle(videoId) || '';
      if (candidateAi) {
        const cleaned = applyAiMadePrefix(candidateAi, false);
        if (cleaned && cleaned !== win.aiTitle) {
          win.aiTitle = cleaned;
          win.syncHeaderTitleDom();
          win.commit(true);
        }
      }
    }
    return true;
  }

  function syncWatchPageAiMadeBadge() {
    if (typeof document === 'undefined') return false;
    const watchId = getCurrentWatchVideoId();
    if (!watchId) return false;
    const watchMetaEl = document.querySelector('ytd-watch-metadata');
    if (watchMetaEl && hasAiMadeBadgeInRoot(watchMetaEl)) {
      return setVideoAiMadeTag(watchId, true);
    }
    return false;
  }

  function getWatchPageTitleScope() {
    if (typeof document === 'undefined') return null;
    const watchMetaEl = document.querySelector('ytd-watch-metadata');
    if (!watchMetaEl) return null;
    const headingOrTitle =
      watchMetaEl.querySelector('#title h1') ||
      watchMetaEl.querySelector('h1.ytd-watch-metadata') ||
      watchMetaEl.querySelector('#title');
    if (!headingOrTitle) return null;
    return watchMetaEl.querySelector('#title') || headingOrTitle;
  }

  function getWatchPageWritableTitleEl(titleScope) {
    if (!titleScope) return null;
    const domInfo = getDeArrowDomElements(titleScope, true);
    if (domInfo.hasCbCustomTitle && !isElementHiddenForTitle(domInfo.cbCustomTitleEl) && domInfo.cbCustomTitleText) {
      return domInfo.cbCustomTitleEl;
    }
    return (
      domInfo.originalTitleEl ||
      titleScope.querySelector('h1 yt-formatted-string, h1 .yt-core-attributed-string, yt-formatted-string, h1') ||
      titleScope
    );
  }

  function setWatchPageTitleText(titleScope, targetEl, newText) {
    if (!titleScope || !targetEl) return;
    titleScope._ytaisMutatingTitle = true;
    titleScope._ytaisSelfMutatedTs = Date.now();
    try {
      setCardTitleText(null, targetEl, newText);
    } finally {
      titleScope._ytaisMutatingTitle = false;
      titleScope._ytaisSelfMutatedTs = Date.now();
    }
  }
