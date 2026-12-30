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

