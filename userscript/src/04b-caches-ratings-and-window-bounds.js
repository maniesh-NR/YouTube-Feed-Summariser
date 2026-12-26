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

  function clampWindowBounds(bounds, viewport, minWidth = 340, minHeight = 300) {
    const vw = Math.max(280, viewport?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
    const vh = Math.max(320, viewport?.height || (typeof window !== 'undefined' ? window.innerHeight : 800) || 800);
    const marginX = vw < 400 ? 8 : 12;
    const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
    const effMinH = Math.min(minHeight, Math.max(220, vh - 64));
    const maxW = Math.max(effMinW, vw - marginX * 2);
    const maxH = Math.max(effMinH, vh - 64);

    const width = Math.round(Math.max(effMinW, Math.min(maxW, bounds.width)));
    const height = Math.round(Math.max(effMinH, Math.min(maxH, bounds.height)));
    const maxLeft = Math.max(marginX, vw - width - marginX);
    const maxTop = Math.max(12, vh - height - 52);
    const left = Math.round(Math.max(marginX, Math.min(maxLeft, bounds.left)));
    const top = Math.round(Math.max(12, Math.min(maxTop, bounds.top)));
    return { left, top, width, height };
  }

  function computeDefaultWindowBounds(viewport, cascadeIndex = 0, preferred = null) {
    const vw = Math.max(280, viewport?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
    const vh = Math.max(320, viewport?.height || (typeof window !== 'undefined' ? window.innerHeight : 800) || 800);
    const marginX = vw < 400 ? 8 : 16;
    const maxDefaultW = Math.max(240, vw - marginX * 2);
    const minDefaultW = Math.min(360, maxDefaultW);
    const defaultWidth = preferred?.width ?? Math.min(920, Math.max(minDefaultW, vw - (vw < 400 ? 16 : 64)));
    const defaultHeight = preferred?.height ?? Math.min(760, Math.max(Math.min(380, vh - 72), vh - 110));
    const step = vw < 400 ? (Math.max(0, cascadeIndex) % 4) * 12 : (Math.max(0, cascadeIndex) % 5) * 28;
    const baseLeft = preferred?.left ?? Math.max(marginX, Math.round((vw - defaultWidth) / 2) + (vw < 400 ? 0 : step - 28));
    const baseTop = preferred?.top ?? Math.max(12, Math.round((vh - defaultHeight - 44) / 2) + step - (vw < 400 ? 0 : 28));
    return clampWindowBounds({ left: baseLeft, top: baseTop, width: defaultWidth, height: defaultHeight }, { width: vw, height: vh });
  }

  function applyKeyboardWindowAdjustment(bounds, mode, dir, key, shiftKey, viewport, minWidth = 340, minHeight = 300) {
    const step = shiftKey ? 48 : 16;
    let dx = 0;
    let dy = 0;
    if (key === 'ArrowLeft') dx = -step;
    else if (key === 'ArrowRight') dx = step;
    else if (key === 'ArrowUp') dy = -step;
    else if (key === 'ArrowDown') dy = step;
    else return { handled: false, bounds };

    const vw = Math.max(280, viewport?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
    const vh = Math.max(320, viewport?.height || (typeof window !== 'undefined' ? window.innerHeight : 800) || 800);
    const marginX = vw < 400 ? 8 : 12;
    const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
    const effMinH = Math.min(minHeight, Math.max(220, vh - 64));

    if (mode === 'move') {
      return {
        handled: true,
        bounds: clampWindowBounds(
          { left: bounds.left + dx, top: bounds.top + dy, width: bounds.width, height: bounds.height },
          viewport,
          minWidth,
          minHeight
        )
      };
    }

    const edge = dir || 'se';
    const next = { ...bounds };
    if (edge.includes('e')) {
      next.width = bounds.width + dx;
    }
    if (edge.includes('s')) {
      next.height = bounds.height + dy;
    }
    if (edge.includes('w')) {
      const maxWFromLeft = bounds.width + Math.max(0, bounds.left - marginX);
      const proposedW = Math.max(effMinW, Math.min(maxWFromLeft, bounds.width - dx));
      next.left = bounds.left + (bounds.width - proposedW);
      next.width = proposedW;
    }
    if (edge.includes('n')) {
      const maxHFromTop = bounds.height + Math.max(0, bounds.top - 12);
      const proposedH = Math.max(effMinH, Math.min(maxHFromTop, bounds.height - dy));
      next.top = bounds.top + (bounds.height - proposedH);
      next.height = proposedH;
    }

    return {
      handled: true,
      bounds: clampWindowBounds(next, viewport, minWidth, minHeight)
    };
  }

  function classifyWindowSizeTier(width) {
    if (width < 540) return 'compact';
    if (width < 780) return 'medium';
    return 'wide';
  }

  function getAdaptiveWindowFlags(width, height) {
    const tier = classifyWindowSizeTier(width);
    return {
      tier,
      isCompact: tier === 'compact',
      isMedium: tier === 'medium',
      isWide: tier === 'wide',
      isShort: height < 460,
      useOverflowHeaderMenu: width < 540,
      collapseOptionsRow: width < 540,
      compactTtsBar: width < 780,
      singleColumnAdvPanel: width < 580
    };
  }

  function getLastWindowBounds() {
    const raw = GM_getValue('lastWindowBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastWindowBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastWindowBounds', bounds, { retryWithEviction: false });
  }

  function getLastHistoryBounds() {
    const raw = GM_getValue('lastHistoryBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastHistoryBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastHistoryBounds', bounds, { retryWithEviction: false });
  }

  function getLastQuickMenuBounds() {
    const raw = GM_getValue('lastQuickMenuBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastQuickMenuBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastQuickMenuBounds', bounds, { retryWithEviction: false });
  }

  function getLastSettingsBounds() {
    const raw = GM_getValue('lastSettingsBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastSettingsBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastSettingsBounds', bounds, { retryWithEviction: false });
  }

  function attachFloatingWindowInteractions({
    box,
    headerEl,
    initialBounds,
    minWidth = 300,
    minHeight = 220,
    ignoreSelector = 'button, a, input, select, .yt-win-header-btns, .yt-win-overflow-menu',
    onSaveBounds = null,
    onApplyBounds = null,
    onFocus = null,
    getBounds = null
  }) {
    const cleanups = [];
    let currentBounds = { ...initialBounds };
    const readCurrentBounds = () => {
      if (typeof getBounds === 'function') {
        try {
          const ext = getBounds();
          if (ext && typeof ext === 'object') {
            currentBounds = { ...ext };
          }
        } catch (_) {}
      }
      return { ...currentBounds };
    };

    const applyBounds = (nextBounds, commit = false) => {
      const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
      const clamped = clampWindowBounds(nextBounds, vp, minWidth, minHeight);
      currentBounds = clamped;
      if (typeof onApplyBounds === 'function') {
        onApplyBounds(clamped, commit);
      } else {
        box.style.left = clamped.left + 'px';
        box.style.top = clamped.top + 'px';
        box.style.width = clamped.width + 'px';
        box.style.height = clamped.height + 'px';
      }
      if (commit && typeof onSaveBounds === 'function') {
        onSaveBounds(clamped);
      }
      return clamped;
    };

    const onDownFocus = () => {
      if (typeof onFocus === 'function') onFocus();
    };
    box.addEventListener('mousedown', onDownFocus);
    cleanups.push(() => box.removeEventListener('mousedown', onDownFocus));

    const onHeaderDown = (e) => {
      if (e.button !== 0) return;
      if (e.target.closest(ignoreSelector)) return;
      e.preventDefault();
      if (typeof onFocus === 'function') onFocus();
      const startX = e.clientX;
      const startY = e.clientY;
      const startBounds = readCurrentBounds();
      const onMove = (ev) => {
        applyBounds({
          ...startBounds,
          left: startBounds.left + (ev.clientX - startX),
          top: startBounds.top + (ev.clientY - startY)
        }, false);
      };
      const cleanupDrag = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      const onUp = () => {
        cleanupDrag();
        if (typeof onSaveBounds === 'function') onSaveBounds(currentBounds);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      cleanups.push(cleanupDrag);
    };
    headerEl.addEventListener('mousedown', onHeaderDown);
    cleanups.push(() => headerEl.removeEventListener('mousedown', onHeaderDown));

    const dragGripEl = headerEl.querySelector('.yt-win-drag-grip');
    if (dragGripEl) {
      const onGripKeyDown = (e) => {
        const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
        const adj = applyKeyboardWindowAdjustment(readCurrentBounds(), 'move', null, e.key, e.shiftKey, vp, minWidth, minHeight);
        if (!adj.handled) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (typeof onFocus === 'function') onFocus();
        applyBounds(adj.bounds, true);
      };
      dragGripEl.addEventListener('keydown', onGripKeyDown);
      cleanups.push(() => dragGripEl.removeEventListener('keydown', onGripKeyDown));
    }

    const edges = [
      { dir: 'n', label: 'Resize height from top', orientation: 'horizontal' },
      { dir: 's', label: 'Resize height', orientation: 'horizontal' },
      { dir: 'e', label: 'Resize width', orientation: 'vertical' },
      { dir: 'w', label: 'Resize width from left', orientation: 'vertical' },
      { dir: 'nw', label: 'Resize corner top-left', orientation: 'horizontal' },
      { dir: 'ne', label: 'Resize corner top-right', orientation: 'horizontal' },
      { dir: 'sw', label: 'Resize corner bottom-left', orientation: 'horizontal' },
      { dir: 'se', label: 'Resize summary window', orientation: 'horizontal' }
    ];
    for (const edge of edges) {
      const handle = h('div', {
        className: `yt-resize-handle yt-resize-handle-${edge.dir}`,
        'data-resize-dir': edge.dir,
        role: 'separator',
        tabindex: '0',
        'aria-orientation': edge.orientation,
        'aria-label': edge.label,
        title: 'Drag or focus and press Arrow keys (Shift for larger steps) to resize window. Double-click or press Home to reset.'
      });
      const onResizeDown = (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        if (typeof onFocus === 'function') onFocus();
        const startX = e.clientX;
        const startY = e.clientY;
        const startBounds = readCurrentBounds();
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const marginX = vw < 400 ? 8 : 12;
        const effMinW = Math.min(minWidth, Math.max(220, vw - marginX * 2));
        const effMinH = Math.min(minHeight, Math.max(180, vh - 64));

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          const next = { ...startBounds };
          if (edge.dir.includes('e')) next.width = startBounds.width + dx;
          if (edge.dir.includes('s')) next.height = startBounds.height + dy;
          if (edge.dir.includes('w')) {
            const maxWFromLeft = startBounds.width + Math.max(0, startBounds.left - marginX);
            const proposedW = Math.max(effMinW, Math.min(maxWFromLeft, startBounds.width - dx));
            next.width = proposedW;
            next.left = startBounds.left + (startBounds.width - proposedW);
          }
          if (edge.dir.includes('n')) {
            const maxHFromTop = startBounds.height + Math.max(0, startBounds.top - 12);
            const proposedH = Math.max(effMinH, Math.min(maxHFromTop, startBounds.height - dy));
            next.height = proposedH;
            next.top = startBounds.top + (startBounds.height - proposedH);
          }
          applyBounds(next, false);
        };
        const cleanupResize = () => {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
        };
        const onUp = () => {
          cleanupResize();
          if (typeof onSaveBounds === 'function') onSaveBounds(currentBounds);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        cleanups.push(cleanupResize);
      };
      const onResizeReset = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (typeof onFocus === 'function') onFocus();
        const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
        const fallbackBounds = computeDefaultWindowBounds(vp);
        applyBounds(initialBounds || fallbackBounds, true);
      };
      const onResizeKeyDown = (e) => {
        if (e.key === 'Home') {
          e.stopImmediatePropagation();
          onResizeReset(e);
          return;
        }
        const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
        const adj = applyKeyboardWindowAdjustment(readCurrentBounds(), 'resize', edge.dir, e.key, e.shiftKey, vp, minWidth, minHeight);
        if (!adj.handled) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (typeof onFocus === 'function') onFocus();
        applyBounds(adj.bounds, true);
      };
      handle.addEventListener('mousedown', onResizeDown);
      handle.addEventListener('dblclick', onResizeReset);
      handle.addEventListener('keydown', onResizeKeyDown);
      cleanups.push(() => {
        handle.removeEventListener('mousedown', onResizeDown);
        handle.removeEventListener('dblclick', onResizeReset);
        handle.removeEventListener('keydown', onResizeKeyDown);
      });
      box.appendChild(handle);
    }

    const onViewportResize = () => applyBounds(readCurrentBounds(), false);
    window.addEventListener('resize', onViewportResize);
    cleanups.push(() => window.removeEventListener('resize', onViewportResize));

    return () => {
      for (const fn of cleanups) {
        try { fn(); } catch (_) {}
      }
    };
  }

  // Cache slot calculation
  const CACHE_PREFIXES = ['sum:', 'sut:', 'trn:', 'trt:'];
  const SCOPED_PERSONA_SEGMENTS = ['technical:', 'quiz:', 'chronological:', 'executive:'];

  function extractVideoIdFromCacheKey(key) {
    return extractVideoIdFromManagedCacheKey(key);
  }

  function extractPersonaFromCacheKey(key) {
    if (!key || typeof key !== 'string' || !CACHE_PREFIXES.some((p) => key.startsWith(p))) return 'executive';
    const rest = key.slice(4);
    for (const seg of SCOPED_PERSONA_SEGMENTS) {
      if (rest.startsWith(seg)) {
        return normalizeSummaryPersona(seg.slice(0, -1));
      }
    }
    return 'executive';
  }

  function mk(mode, source, persona = 'executive') {
    if (mode === 'transcript') {
      return source === 'text' ? 'trt:' : 'trn:';
    }
    const safePersona = normalizeSummaryPersona(persona);
    const base = source === 'text' ? 'sut:' : 'sum:';
    return safePersona === 'executive' ? base : `${base}${safePersona}:`;
  }

  function getCacheMeta() {
    const raw = safeGmGet('cache_meta', null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { entryBytes: {}, invalidationSeq: 0, videoInvalidatedAt: {}, repairedAt: 0 };
    }
    return {
      entryBytes: raw.entryBytes && typeof raw.entryBytes === 'object' && !Array.isArray(raw.entryBytes) ? Object.assign({}, raw.entryBytes) : {},
      invalidationSeq: typeof raw.invalidationSeq === 'number' && Number.isFinite(raw.invalidationSeq) ? Math.max(0, Math.floor(raw.invalidationSeq)) : 0,
      videoInvalidatedAt: raw.videoInvalidatedAt && typeof raw.videoInvalidatedAt === 'object' && !Array.isArray(raw.videoInvalidatedAt) ? Object.assign({}, raw.videoInvalidatedAt) : {},
      repairedAt: typeof raw.repairedAt === 'number' && Number.isFinite(raw.repairedAt) ? raw.repairedAt : 0
    };
  }

  function getCacheIndex() {
    return normalizeIndexMap(safeGmGet('cache_index', {}));
  }

  function getCacheInvalidationEpoch() {
    return getCacheMeta().invalidationSeq || 0;
  }

  function getVideoInvalidatedEpoch(videoId) {
    if (!videoId) return 0;
    const val = getCacheMeta().videoInvalidatedAt?.[videoId];
    return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
  }

  function captureCacheAsyncToken(videoId) {
    const meta = getCacheMeta();
    const invSeq = meta.invalidationSeq || 0;
    const vidSeq = videoId && typeof meta.videoInvalidatedAt?.[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0;
    return {
      cacheEpoch: invSeq,
      videoEpoch: vidSeq
    };
  }

  function isCacheWriteSuppressed(videoId, expectedCacheEpoch, expectedVideoEpoch) {
    if (expectedCacheEpoch === undefined && expectedVideoEpoch === undefined) return false;
    const meta = getCacheMeta();
    const curVidEpoch = videoId && typeof meta.videoInvalidatedAt?.[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0;
    if (expectedVideoEpoch !== undefined && curVidEpoch > expectedVideoEpoch) {
      return true;
    }
    if (expectedCacheEpoch !== undefined && (meta.invalidationSeq || 0) > expectedCacheEpoch) {
      const liveWin = videoId ? activeWindows.get(videoId) : null;
      if (!liveWin || liveWin.closed) {
        return true;
      }
    }
    return false;
  }

  function pruneStaleIndexKey(key) {
    if (!key) return;
    const index = getCacheIndex();
    const meta = getCacheMeta();
    let changed = false;
    if (key in index) {
      delete index[key];
      changed = true;
    }
    if (key in meta.entryBytes) {
      delete meta.entryBytes[key];
      changed = true;
    }
    if (changed) {
      safeGmSet('cache_index', index, { retryWithEviction: false });
      safeGmSet('cache_meta', meta, { retryWithEviction: false });
    }
  }

  function reconcileCacheIndex(options = {}) {
    const rawIdx = safeGmGet('cache_index', null);
    const meta = getCacheMeta();
    const openIds = getActiveProtectedWindowIds();
    const allKeys = Array.isArray(options.allStorageKeys) ? options.allStorageKeys : safeGmList();
    const snap = reconcileCacheIndexSnapshot({
      rawIndex: rawIdx,
      rawEntryBytes: meta.entryBytes,
      allStorageKeys: allKeys,
      readValue: (k) => safeGmGet(k, null),
      openWindowIds: openIds,
      nowMs: Date.now()
    });
    const protectedCacheKeys = new Set();
    for (const k of Object.keys(snap.index)) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid && openIds.has(vid)) protectedCacheKeys.add(k);
    }
    const ev = planBoundedEviction({
      index: snap.index,
      entryBytes: snap.entryBytes,
      maxEntries: CONFIG.cacheMax,
      maxBytes: CACHE_MAX_BYTES,
      protectedKeys: protectedCacheKeys,
      defaultEntryBytes: 2048
    });
    for (const oldKey of ev.evicted) {
      safeGmDelete(oldKey);
    }
    if (snap.mutated || ev.evicted.length > 0 || !safeGmGet('cache_meta', null)) {
      safeGmSet('cache_index', ev.kept, { retryWithEviction: false });
      safeGmSet('cache_meta', Object.assign({}, meta, {
        entryBytes: ev.keptBytesMap,
        repairedAt: Date.now()
      }), { retryWithEviction: false });
    }
    return {
      index: ev.kept,
      entryBytes: ev.keptBytesMap,
      totalBytes: ev.keptBytes,
      adopted: snap.adopted,
      pruned: snap.pruned,
      evicted: ev.evicted,
      openProtectedCount: snap.openProtectedCount,
      status: ev.status
    };
  }

  function touchCacheIndex(key, entryByteCount = null) {
    if (!key) return { status: 'ok' };
    const index = getCacheIndex();
    const meta = getCacheMeta();
    const now = Date.now();
    index[key] = now;
    if (typeof entryByteCount === 'number' && Number.isFinite(entryByteCount) && entryByteCount > 0) {
      meta.entryBytes[key] = Math.floor(entryByteCount);
    } else if (!meta.entryBytes[key]) {
      const existingVal = safeGmGet(key, null);
      meta.entryBytes[key] = existingVal ? estimateSerializedBytes(key, existingVal) : 2048;
    }

    let totalBytes = 0;
    const keys = Object.keys(index);
    for (let i = 0; i < keys.length; i++) {
      totalBytes += meta.entryBytes[keys[i]] || 2048;
    }

    if (keys.length <= CONFIG.cacheMax && totalBytes <= CACHE_MAX_BYTES) {
      safeGmSet('cache_index', index, { retryWithEviction: false });
      safeGmSet('cache_meta', meta, { retryWithEviction: false });
      return { status: 'ok', evicted: [], keptCount: keys.length, keptBytes: totalBytes };
    }

    const openIds = getActiveProtectedWindowIds();
    const protectedCacheKeys = new Set();
    for (const k of keys) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid && openIds.has(vid)) {
        protectedCacheKeys.add(k);
      }
    }

    const eviction = planBoundedEviction({
      index,
      entryBytes: meta.entryBytes,
      maxEntries: CONFIG.cacheMax,
      maxBytes: CACHE_MAX_BYTES,
      protectedKeys: protectedCacheKeys,
      skipKeys: [key],
      defaultEntryBytes: 2048
    });
    for (const oldKey of eviction.evicted) {
      safeGmDelete(oldKey);
    }
    meta.entryBytes = eviction.keptBytesMap;
    safeGmSet('cache_index', eviction.kept, { retryWithEviction: false });
    safeGmSet('cache_meta', meta, { retryWithEviction: false });
    if (eviction.status === 'all_protected') {
      debugWarn('[YTAIS] Summary cache exceeds budget because all remaining entries belong to open windows.');
    }
    return eviction;
  }

  function readCache(videoId, mode, source, skipTouch = false, persona = 'executive') {
    if (!videoId) return null;
    const prefix = mk(mode, source, persona);
    const key = prefix + videoId;
    const entry = safeGmGet(key, null);
    if (isValidManagedCachePayload(entry)) {
      if (!skipTouch) touchCacheIndex(key, estimateSerializedBytes(key, entry));
      return entry;
    }
    if (entry !== null) {
      pruneStaleIndexKey(key);
    }
    const altPrefix = mk(mode, source === 'text' ? 'video' : 'text', persona);
    const altKey = altPrefix + videoId;
    const altEntry = safeGmGet(altKey, null);
    if (isValidManagedCachePayload(altEntry)) {
      if (!skipTouch) touchCacheIndex(altKey, estimateSerializedBytes(altKey, altEntry));
      return altEntry;
    }
    if (altEntry !== null) {
      pruneStaleIndexKey(altKey);
    }
    return null;
  }

  function writeCache(videoId, mode, source, data, persona = 'executive', writeOpts = {}) {
    if (!videoId || !data) return { ok: false, reason: 'invalid_input' };
    if (isCacheWriteSuppressed(videoId, writeOpts.expectedCacheEpoch, writeOpts.expectedVideoEpoch)) {
      return { ok: false, skipped: true, reason: 'invalidated_during_flight' };
    }
    const prefix = mk(mode, source, persona);
    const key = prefix + videoId;
    const now = Date.now();
    const payload = Object.assign({}, data, {
      videoId,
      ts: now,
      ts2: now + Math.random()
    });
    if (mode !== 'transcript') {
      payload.persona = normalizeSummaryPersona(persona);
    }

    const compacted = compactOversizedCacheEntry(payload, MAX_CACHE_ENTRY_BYTES, key);
    if (!compacted.fits) {
      debugWarn('[YTAIS] Cache entry exceeds per-entry size limit; skipped persistent write for', redactSensitiveLogText(key));
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Summary kept in open window (too large for persistent cache).');
      }
      return { ok: false, reason: 'oversized_entry', bytes: compacted.bytes };
    }

    const writeRes = safeGmSet(key, compacted.entry, { excludeVideoId: videoId });
    if (!writeRes.ok) {
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Summary kept in open window (persistent storage full).');
      }
      return { ok: false, reason: writeRes.reason || 'storage_error', error: writeRes.error };
    }

    const touchRes = touchCacheIndex(key, compacted.bytes);
    return {
      ok: true,
      compacted: compacted.compacted,
      bytes: compacted.bytes,
      status: touchRes.status || 'ok',
      evictedCount: Array.isArray(touchRes.evicted) ? touchRes.evicted.length : 0
    };
  }

  function clearAllCache() {
    const openIds = getActiveProtectedWindowIds();
    const all = safeGmList();
    const rawIdx = safeGmGet('cache_index', {});
    const cacheMeta = getCacheMeta();
    const plan = planCacheClear({
      allStorageKeys: all,
      rawIndex: rawIdx,
      rawEntryBytes: cacheMeta.entryBytes,
      readValue: (k) => safeGmGet(k, null),
      openWindowIds: openIds,
      prevInvalidationSeq: cacheMeta.invalidationSeq,
      nowMs: Date.now()
    });

    for (const k of plan.deleteCacheKeys) {
      safeGmDelete(k);
    }
    for (const pk of plan.deletePodKeys) {
      safeGmDelete(pk);
    }

    const preservedOpenSet = new Set();
    for (const k of plan.preservedCacheKeys) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid) preservedOpenSet.add(vid);
    }

    safeGmSet('cache_index', plan.nextCacheIndex, { retryWithEviction: false });
    safeGmSet('cache_meta', {
      entryBytes: plan.nextCacheEntryBytes,
      invalidationSeq: plan.nextInvalidationSeq,
      videoInvalidatedAt: cacheMeta.videoInvalidatedAt || {},
      repairedAt: Date.now()
    }, { retryWithEviction: false });

    const nextPodIndex = {};
    const nextPodBytes = {};
    let preservedProtectedPodCount = 0;
    for (const pk of plan.preservedPodKeys) {
      const vid = pk.slice(4);
      const rawEp = safeGmGet(pk, null);
      const norm = normalizeLegacyPodcastEpisode(rawEp, vid);
      if (norm.episode) {
        nextPodIndex[vid] = normalizeTimestampValue(norm.episode.updatedAt, Date.now());
        nextPodBytes[vid] = estimateSerializedBytes(pk, norm.episode);
        if (hasPodcastUserInteractions(norm.episode)) {
          preservedProtectedPodCount++;
        }
      }
    }
    const prevPodMeta = getPodMeta();
    safeGmSet('pod_index', nextPodIndex, { retryWithEviction: false });
    safeGmSet('pod_meta', {
      entryBytes: nextPodBytes,
      invalidationSeq: plan.nextInvalidationSeq,
      repairedAt: Date.now(),
      migratedAt: prevPodMeta.migratedAt || 0
    }, { retryWithEviction: false });

    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }

    return {
      clearedCacheCount: plan.deleteCacheKeys.length,
      clearedPodCount: plan.deletePodKeys.length,
      preservedCacheCount: plan.preservedCacheKeys.length,
      preservedOpenCount: preservedOpenSet.size,
      preservedProtectedPodCount,
      invalidationSeq: plan.nextInvalidationSeq
    };
  }

  function getAllCachedSummaries() {
    const rec = reconcileCacheIndex();
    const items = [];
    const seenIds = new Set();
    const index = rec.index;
    const sortedKeys = Object.keys(index).sort((a, b) => ((index[b] || 0) - (index[a] || 0)) || a.localeCompare(b));

    for (const k of sortedKeys) {
      if (!CACHE_PREFIXES.some((p) => k.startsWith(p))) continue;
      const videoId = extractVideoIdFromCacheKey(k);
      if (!videoId || seenIds.has(videoId)) continue;

      const entry = safeGmGet(k, null);
      if (isValidManagedCachePayload(entry)) {
        seenIds.add(videoId);
        const isTranscript = k.startsWith('trn:') || k.startsWith('trt:');
        const isTextSource = k.startsWith('sut:') || k.startsWith('trt:');
        items.push({
          key: k,
          videoId: entry.videoId || videoId,
          title: entry.title || `Video ${videoId}`,
          text: entry.text,
          mode: isTranscript ? 'transcript' : 'summary',
          source: isTextSource ? 'text' : 'video',
          persona: isTranscript ? 'executive' : normalizeSummaryPersona(entry.persona || extractPersonaFromCacheKey(k)),
          model: entry.model || '',
          ts: normalizeTimestampValue(entry.ts, normalizeTimestampValue(index[k], Date.now())),
          turns: Array.isArray(entry.turns) ? entry.turns : [],
          notes: Array.isArray(entry.notes) ? entry.notes : [],
          images: entry.images || null,
          fact: entry.fact || null
        });
      }
    }
    return items;
  }

  function countUniqueCachedVideoIds(allKeys, cacheIndexKeys = []) {
    const seenIds = new Set();
    const combined = [...(Array.isArray(cacheIndexKeys) ? cacheIndexKeys : []), ...(Array.isArray(allKeys) ? allKeys : [])];
    for (let i = 0; i < combined.length; i++) {
      const id = extractVideoIdFromCacheKey(combined[i]);
      if (id) seenIds.add(id);
    }
    return seenIds.size;
  }

  function getCachedSummariesCount() {
    const rawIndex = safeGmGet('cache_index', null);
    if (!rawIndex || typeof rawIndex !== 'object' || Array.isArray(rawIndex)) {
      const rec = reconcileCacheIndex();
      return countUniqueCachedVideoIds([], Object.keys(rec.index));
    }
    const cleanIndex = normalizeIndexMap(rawIndex);
    return countUniqueCachedVideoIds([], Object.keys(cleanIndex));
  }

  function shouldDeferBackgroundAltTitleFetch(options) {
    const opts = options || {};
    if (opts.hasCachedAltTitle || opts.hasTranscriptInMemoryOrMock || opts.isExplicitCall) {
      return { action: 'fetch_now', reason: opts.isExplicitCall ? 'explicit' : 'zero_network_cache' };
    }
    if (!opts.pageLoadSettled) {
      return { action: 'defer_until_load', reason: 'page_loading' };
    }
    if (opts.isIntersectingViewport === false) {
      return { action: 'observe_visibility', reason: 'offscreen' };
    }
    return { action: 'fetch_now', reason: 'visible_after_load' };
  }

  function isRelevantMutationSignal(sig) {
    if (!sig) return false;
    if (sig.type === 'attributes') {
      if (sig.attributeName === 'data-dearrow' || sig.attributeName === 'data-dearrow-title') {
        return true;
      }
      if (sig.attributeName === 'style' || sig.attributeName === 'class') {
        return Boolean(!sig.inNoiseSubtree && sig.inTitleOrDeArrowSubtree);
      }
      return false;
    }
    if (sig.inNoiseSubtree && !sig.inTitleOrDeArrowSubtree) {
      return false;
    }
    if (sig.type === 'characterData') {
      return Boolean(sig.inTitleOrDeArrowSubtree);
    }
    if (sig.type === 'childList') {
      return Boolean(sig.hasFeedOrDeArrowNodes || (sig.inTitleOrDeArrowSubtree && !sig.inNoiseSubtree));
    }
    return false;
  }

  const DEARROW_TITLE_LOWER_WORDS = new Set([
    'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'yet', 'so',
    'as', 'at', 'by', 'in', 'of', 'on', 'per', 'to', 'via', 'vs', 'v'
  ]);
  const DEARROW_ACRONYM_ALLOW_SINGLE = new Set(['A', 'I']);

  function cleanDeArrowEmojis(title) {
    const raw = String(title || '');
    if (!raw.trim()) return '';
    try {
      const cleaned = raw
        .replace(/\s+(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)+(?=\s|$)/gu, ' ')
        .replace(/(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)*/gu, '')
        .replace(/[\uFE0E\uFE0F\u200D]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return cleaned.length > 0 ? cleaned : raw.trim();
    } catch (_) {
      return raw.replace(/\s+/g, ' ').trim();
    }
  }

  function cleanDeArrowUnformattedTitle(title) {
    return String(title || '')
      .replace(/(^|\s)>(\S)/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isDeArrowStrictAcronym(word) {
    return /^[^\p{L}]*(\S\.)+(\S)?$/u.test(word);
  }

  function isDeArrowCompoundAcronym(word) {
    const core = word.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
    if (!core) return false;
    if (isDeArrowStrictAcronym(core)) return true;
    if (/^[A-Z]{2,5}(?:[-/][A-Z0-9]{1,5})+$/.test(core)) return true;
    if (/^[A-Z0-9]{2,5}[-/]\d+[A-Za-z]?$/.test(core)) return true;
    if (/^(?:JWST|NASA|RISC|ARM|CPU|GPU|API|SDK|LLM|RAG|TTS|FPS|DNA|RNA|CLI|HTML|CSS|JSON|SQL|USB|LED|OLED|HDMI|NVME|PCIe|GPT|HTTP|HTTPS|WiFi)$/i.test(core)) {
      return core === core.toUpperCase() || /^(?:PCIe|WiFi)$/.test(core);
    }
    return core.length >= 2 && core.length <= 4 && /^[A-Z0-9]+$/.test(core) && /[A-Z]/.test(core);
  }

  function cleanDeArrowPunctuation(title) {
    let trimmed = String(title || '').replace(/\s+/g, ' ').trim();
    if (!trimmed) return '';
    const words = trimmed.split(' ');
    const lastWord = words[words.length - 1] || '';
    const keepLast = isDeArrowStrictAcronym(lastWord) && lastWord.endsWith('.');
    if (!keepLast) {
      let qCount = 0;
      let cutIdx = trimmed.length - 1;
      while (cutIdx >= 0) {
        const ch = trimmed[cutIdx];
        if (ch === '?') {
          qCount++;
          cutIdx--;
        } else if (ch === '!' || ch === '.' || ch === ' ') {
          cutIdx--;
        } else {
          break;
        }
      }
      trimmed = trimmed.slice(0, cutIdx + 1).trim();
      if (qCount > 0 && trimmed) {
        trimmed += '?';
      }
    }
    const outWords = trimmed
      .split(' ')
      .map((w, idx, arr) => {
        if (idx === arr.length - 1) return w;
        if (/!{2,}$/.test(w) || (idx < arr.length - 1 && /!$/.test(w) && !/^[-:;~—–|]$/.test(arr[idx + 1]))) {
          return w.replace(/!+$/, '.');
        }
        return w;
      })
      .filter(Boolean);
    return outWords.join(' ').replace(/\s+/g, ' ').trim();
  }

  function formatDeArrowTitle(title, options = {}) {
    let out = String(title || '');
    if (!out.trim()) return '';
    if (options.cleanEmojis !== false) {
      out = cleanDeArrowEmojis(out);
    }
    out = cleanDeArrowUnformattedTitle(out);
    out = cleanDeArrowPunctuation(out);
    if (!out) return '';

    const mode = options.formatMode || 'clean';
    const words = out.split(' ');
    const multiAlphaWords = words.filter((w) => w.replace(/[^A-Za-z]/g, '').length >= 3);
    const allCapsWords = multiAlphaWords.filter((w) => {
      const core = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      return core === core.toUpperCase() && !isDeArrowCompoundAcronym(w);
    });
    const isMostlyShouting =
      multiAlphaWords.length >= 2 && allCapsWords.length / multiAlphaWords.length >= 0.5;

    if (mode === 'original' || (mode === 'clean' && !isMostlyShouting)) {
      return out;
    }

    const effectiveMode = mode === 'clean' ? 'sentence' : mode;
    const formatted = words.map((word, idx) => {
      if (DEARROW_ACRONYM_ALLOW_SINGLE.has(word)) return word;
      if (isDeArrowCompoundAcronym(word)) return word;
      const isStart = idx === 0 || /^[-:;~—–|]$/.test(words[idx - 1]) || /[:?.!]$/.test(words[idx - 1]);
      const isEnd = idx === words.length - 1;
      const lowerCore = word.toLowerCase();
      if (effectiveMode === 'title') {
        if (!isStart && !isEnd && DEARROW_TITLE_LOWER_WORDS.has(lowerCore)) {
          return lowerCore;
        }
        return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
      }
      if (isStart) {
        return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
      }
      if (!isMostlyShouting && /^[A-Z][a-z]/.test(word)) {
        return word;
      }
      return lowerCore;
    });

    return formatted.join(' ').replace(/\s+/g, ' ').trim();
  }

  function classifyDeArrowDomState(snapshot) {
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const customTxt = norm(snapshot?.cbCustomTitleText);
    const origTxt = norm(snapshot?.originalTitleText);
    const explicitAttr = norm(snapshot?.explicitDeArrowTitleAttr);
    const showOrigTitleLower = norm(snapshot?.showOriginalTitleAttr).toLowerCase();
    const isShowFormattedAttr = showOrigTitleLower.includes('show formatted');

    if (explicitAttr && explicitAttr.toLowerCase() !== 'true') {
      return {
        hasDeArrowTitle: true,
        reason: 'explicit_attr',
        isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
        detectedDeArrowTitle: explicitAttr,
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasCbCustomTitle) {
      if (!snapshot.cbCustomTitleHidden && customTxt.length > 0) {
        return {
          hasDeArrowTitle: true,
          reason: 'custom_title_active',
          isShowingOriginalOverlay: false,
          detectedDeArrowTitle: customTxt,
          detectedOriginalTitle: origTxt
        };
      }

      if (
        customTxt.length > 0 &&
        (!origTxt || customTxt.toLowerCase() !== origTxt.toLowerCase()) &&
        !isShowFormattedAttr
      ) {
        return {
          hasDeArrowTitle: true,
          reason: 'custom_title_toggled_original',
          isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass || !snapshot.originalTitleHidden),
          detectedDeArrowTitle: customTxt,
          detectedOriginalTitle: origTxt
        };
      }

      return {
        hasDeArrowTitle: false,
        reason: 'thumbnail_only_empty_custom',
        isShowingOriginalOverlay: false,
        detectedDeArrowTitle: '',
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasTitleButtonContainer || snapshot?.hasShowOriginalButton) {
      if (snapshot.hasOriginalShownClass && isShowFormattedAttr && !snapshot.hasExplicitDeArrowAttr && !snapshot.ytaisDearrowDataset) {
        return {
          hasDeArrowTitle: false,
          reason: 'thumbnail_only_formatted_marker',
          isShowingOriginalOverlay: false,
          detectedDeArrowTitle: '',
          detectedOriginalTitle: origTxt
        };
      }

      return {
        hasDeArrowTitle: true,
        reason: 'legacy_button_marker',
        isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass),
        detectedDeArrowTitle: origTxt,
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasExplicitDeArrowAttr || snapshot?.ytaisDearrowDataset) {
      return {
        hasDeArrowTitle: true,
        reason: 'explicit_attr',
        isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
        detectedDeArrowTitle: explicitAttr || origTxt,
        detectedOriginalTitle: origTxt
      };
    }

    return {
      hasDeArrowTitle: false,
      reason: 'none',
      isShowingOriginalOverlay: false,
      detectedDeArrowTitle: '',
      detectedOriginalTitle: origTxt
    };
  }
