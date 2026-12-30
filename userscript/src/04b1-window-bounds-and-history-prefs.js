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

