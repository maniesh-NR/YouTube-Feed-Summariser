  function getCachedAltTitle(videoId) {
    if (!videoId) return null;
    let val = altTitlesMemoryCache.has(videoId) ? altTitlesMemoryCache.get(videoId) : null;
    if (!val) {
      val = GM_getValue('alt_title:' + videoId, null);
      if (val && typeof val === 'string') {
        altTitlesMemoryCache.set(videoId, val);
      }
    }
    if (val && typeof val === 'string') {
      const cleaned = applyAiMadePrefix(val, false);
      if (cleaned && cleaned !== val) {
        setCachedAltTitle(videoId, cleaned);
        return cleaned;
      }
      return cleaned || val;
    }
    return null;
  }

  const MAX_ALT_TITLES_CACHE = 500;
  function getAltTitleIndex() {
    return normalizeIndexMap(safeGmGet('alt_title_index', {}));
  }

  function setCachedAltTitle(videoId, title) {
    if (!videoId || !title) return;
    const finalTitle = applyAiMadePrefix(String(title), false) || String(title);
    if (!finalTitle) return;
    if (altTitlesMemoryCache.size >= MAX_ALT_TITLES_CACHE && !altTitlesMemoryCache.has(videoId)) {
      const oldestKey = altTitlesMemoryCache.keys().next().value;
      if (oldestKey) altTitlesMemoryCache.delete(oldestKey);
    }
    altTitlesMemoryCache.set(videoId, finalTitle);
    const saveRes = safeGmSet('alt_title:' + videoId, finalTitle);
    if (!saveRes.ok) return;

    const index = Object.assign({}, getAltTitleIndex());
    index[videoId] = Date.now();
    const ev = planBoundedEviction({
      index,
      maxEntries: MAX_ALT_TITLES_CACHE,
      skipKeys: [videoId]
    });
    for (const oldId of ev.evicted) {
      altTitlesMemoryCache.delete(oldId);
      safeGmDelete('alt_title:' + oldId);
    }
    safeGmSet('alt_title_index', ev.kept, { retryWithEviction: false });
  }

  function deleteCachedAltTitle(videoId) {
    if (!videoId) return;
    altTitlesMemoryCache.delete(videoId);
    safeGmDelete('alt_title:' + videoId);
    const index = Object.assign({}, getAltTitleIndex());
    if (Object.prototype.hasOwnProperty.call(index, videoId)) {
      delete index[videoId];
      safeGmSet('alt_title_index', index, { retryWithEviction: false });
    }
  }

  const MAX_DRAFTS_CACHE = 200;
  function getDraftFollowUp(videoId) {
    if (!videoId) return '';
    const draft = safeGmGet('draft:' + videoId, '');
    return typeof draft === 'string' ? draft : '';
  }

  function setDraftFollowUp(videoId, text) {
    if (!videoId) return;
    const index = Object.assign({}, normalizeIndexMap(safeGmGet('draft_index', {})));
    if (!text || !text.trim()) {
      safeGmDelete('draft:' + videoId);
      if (videoId in index) {
        delete index[videoId];
        safeGmSet('draft_index', index, { retryWithEviction: false });
      }
    } else {
      const wr = safeGmSet('draft:' + videoId, text, { excludeVideoId: videoId });
      if (!wr.ok) {
        if (typeof showGlobalToast === 'function') {
          showGlobalToast('Draft could not be saved permanently (storage quota full).');
        }
        return;
      }
      index[videoId] = Date.now();
      const ev = planBoundedEviction({
        index,
        maxEntries: MAX_DRAFTS_CACHE,
        skipKeys: [videoId]
      });
      for (const oldId of ev.evicted) {
        safeGmDelete('draft:' + oldId);
      }
      safeGmSet('draft_index', ev.kept, { retryWithEviction: false });
    }
  }

  function clearDraftFollowUp(videoId) {
    if (!videoId) return;
    safeGmDelete('draft:' + videoId);
    const rawIndex = normalizeIndexMap(safeGmGet('draft_index', {}));
    if (videoId in rawIndex) {
      delete rawIndex[videoId];
      safeGmSet('draft_index', rawIndex, { retryWithEviction: false });
    }
  }

  function normalizeHistoryTabVisibility(val) {
    if (val === 'always' || val === 'with_tabs' || val === 'never') {
      return val;
    }
    return 'always';
  }

  function normalizeHistoryPageScope(val) {
    const s = String(val || '').trim().toLowerCase();
    if (s === 'home_only' || s === 'home' || s === 'feed_only') {
      return 'home_only';
    }
    return 'all_pages';
  }

  function extractYouTubePathAndSearch(pathnameOrUrl) {
    const raw = String(pathnameOrUrl || '').trim();
    if (!raw) return '/';
    if (/^https?:\/\//i.test(raw)) {
      try {
        const parsed = new URL(raw);
        return `${parsed.pathname || '/'}${parsed.search || ''}`;
      } catch (_) {
        return raw;
      }
    }
    return raw.startsWith('/') ? raw : `/${raw}`;
  }

  function isYouTubeVideoPage(pathnameOrUrl) {
    const path = extractYouTubePathAndSearch(pathnameOrUrl).toLowerCase();
    return (
      path.startsWith('/watch') ||
      path.startsWith('/shorts') ||
      path.startsWith('/live') ||
      /[?&]v=[a-z0-9_-]{6,}/i.test(path)
    );
  }

  function isYouTubeHomeFeedPage(pathnameOrUrl) {
    const path = extractYouTubePathAndSearch(pathnameOrUrl).toLowerCase();
    if (isYouTubeVideoPage(path)) return false;
    const pathOnly = path.split('?')[0].split('#')[0] || '/';
    return pathOnly === '/' || pathOnly === '' || pathOnly.startsWith('/feed');
  }

  function getHistoryTabVisibility() {
    return normalizeHistoryTabVisibility(GM_getValue('history_tab_visibility', 'always'));
  }

  function getShowHistoryBottomTab() {
    return GM_getValue('show_history_bottom_tab', true) !== false;
  }

  function setShowHistoryBottomTab(val) {
    const enabled = Boolean(val);
    safeGmSet('show_history_bottom_tab', enabled, { retryWithEviction: false });
    if (enabled && getHistoryTabVisibility() === 'never') {
      safeGmSet('history_tab_visibility', 'always', { retryWithEviction: false });
    }
    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-show-history-tab-checkbox').forEach((cb) => {
        cb.checked = enabled;
      });
      shadowRoot.querySelectorAll('.yt-history-visibility-select').forEach((s) => {
        s.value = getHistoryTabVisibility();
      });
    }
    return enabled;
  }

  function getHistoryPageScope() {
    return normalizeHistoryPageScope(GM_getValue('history_page_scope', 'all_pages'));
  }

  function setHistoryPageScope(scope) {
    const norm = normalizeHistoryPageScope(scope);
    safeGmSet('history_page_scope', norm, { retryWithEviction: false });
    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-history-scope-select').forEach((s) => {
        if (s.value !== norm) s.value = norm;
      });
      shadowRoot.querySelectorAll('.yt-history-scope-btn').forEach((b) => {
        const isAct = b.getAttribute('data-history-scope') === norm;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
    }
    return norm;
  }

  function setHistoryTabVisibility(val) {
    const normalized = normalizeHistoryTabVisibility(val);
    safeGmSet('history_tab_visibility', normalized, { retryWithEviction: false });
    if (normalized === 'never') {
      safeGmSet('show_history_bottom_tab', false, { retryWithEviction: false });
    } else if (!getShowHistoryBottomTab()) {
      safeGmSet('show_history_bottom_tab', true, { retryWithEviction: false });
    }
    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }
    if (shadowRoot) {
      const selects = shadowRoot.querySelectorAll('.yt-history-visibility-select');
      for (const s of selects) {
        if (s.value !== normalized) s.value = normalized;
      }
      shadowRoot.querySelectorAll('.yt-show-history-tab-checkbox').forEach((cb) => {
        cb.checked = normalized !== 'never' && getShowHistoryBottomTab();
      });
    }
    return normalized;
  }

  function isPageInFullscreen(docOverride = null) {
    const doc = docOverride || (typeof document !== 'undefined' ? document : null);
    if (!doc) return false;
    if (
      doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement ||
      doc.fullscreen === true ||
      doc.webkitIsFullScreen === true
    ) {
      return true;
    }
    try {
      if (
        typeof doc.querySelector === 'function' &&
        doc.querySelector(
          'ytd-app[fullscreen], ytd-watch-flexy:not([hidden])[fullscreen], .html5-video-player.ytp-fullscreen, [data-sim-fullscreen="true"]'
        )
      ) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function shouldShowHistoryTab({
    visibility,
    cachedCount,
    activeTabCount,
    showHistoryBottomTab,
    pageScope,
    currentPage,
    isHomeFeedPage,
    isFullscreen
  }) {
    if (isFullscreen) return false;
    if (showHistoryBottomTab === false) return false;
    const scope = normalizeHistoryPageScope(pageScope);
    if (scope === 'home_only') {
      if (typeof isHomeFeedPage === 'boolean') {
        if (!isHomeFeedPage) return false;
      } else if (typeof currentPage === 'string' && currentPage.trim().length > 0) {
        if (!isYouTubeHomeFeedPage(currentPage)) return false;
      }
    }
    const mode = normalizeHistoryTabVisibility(visibility);
    if (!cachedCount || cachedCount <= 0) return false;
    if (mode === 'never') return false;
    if (mode === 'with_tabs') return (activeTabCount || 0) > 0;
    return true;
  }

  function buildResponseRatingKey(videoId, targetType, targetId = 'main') {
    return `${videoId}:${targetType}:${targetId || 'main'}`;
  }

  function getResponseRatings() {
    const map = safeGmGet('response_ratings', {});
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  }

  function getResponseRating(videoId, targetType, targetId = 'main') {
    if (!videoId) return null;
    const map = getResponseRatings();
    return map[buildResponseRatingKey(videoId, targetType, targetId)] || null;
  }

  const MAX_RATINGS_CACHE = 500;
  function setResponseRating(videoId, targetType, targetId = 'main', rating, note) {
    if (!videoId) return null;
    const map = Object.assign({}, getResponseRatings());
    const key = buildResponseRatingKey(videoId, targetType, targetId);
    const existing = map[key];

    if (existing && existing.rating === rating && note === undefined) {
      delete map[key];
      safeGmSet('response_ratings', map);
      return null;
    }

    const record = {
      videoId,
      targetType,
      targetId: targetId || 'main',
      rating,
      note: note !== undefined ? note : existing?.note,
      updatedAt: Date.now()
    };
    map[key] = record;
    const keys = Object.keys(map);
    if (keys.length > MAX_RATINGS_CACHE) {
      keys.sort((a, b) => (normalizeTimestampValue(map[a]?.updatedAt, 0) - normalizeTimestampValue(map[b]?.updatedAt, 0)) || a.localeCompare(b));
      let remaining = keys.length;
      for (const oldKey of keys) {
        if (remaining <= MAX_RATINGS_CACHE) break;
        if (oldKey === key) continue;
        delete map[oldKey];
        remaining--;
      }
    }
    safeGmSet('response_ratings', map);
    return record;
  }

