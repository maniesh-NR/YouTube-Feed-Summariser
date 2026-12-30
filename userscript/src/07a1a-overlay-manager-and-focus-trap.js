  // --- WINDOW CONTROLLER & UI CLASS (§6) ---
  const activeWindows = new Map(); // videoId -> SummaryWindow instance
  let maximizedWindow = null;
  let topWindowZIndex = 10;
  let shadowRoot = null;
  let dockContainer = null;
  let modalsContainer = null;
  let liveRegionEl = null;
  let liveAnnouncementSeq = 0;
  let globalToastEl = null;
  let globalToastTimer = null;

  function announceLive(message) {
    if (!message) return;
    if (!ensureHostAndShadow() || !liveRegionEl) return;
    liveAnnouncementSeq += 1;
    liveRegionEl.setAttribute('data-announcement-seq', String(liveAnnouncementSeq));
    liveRegionEl.textContent = String(message);
  }

  function showGlobalToast(message, durationMs = 3200) {
    if (!message) return;
    if (!ensureHostAndShadow() || !shadowRoot) return;
    if (!globalToastEl) {
      globalToastEl = h('div', {
        className: 'yt-global-toast',
        role: 'status',
        'aria-live': 'polite'
      });
      shadowRoot.appendChild(globalToastEl);
    }
    globalToastEl.textContent = String(message);
    globalToastEl.classList.remove('yt-global-toast-show');
    void globalToastEl.offsetWidth;
    globalToastEl.classList.add('yt-global-toast-show');
    if (globalToastTimer) clearTimeout(globalToastTimer);
    globalToastTimer = setTimeout(() => {
      globalToastEl?.classList.remove('yt-global-toast-show');
      globalToastTimer = null;
    }, durationMs);
  }

  function getOpenWindows() {
    return Array.from(activeWindows.values()).filter((w) => w.isOpen);
  }

  let activeOverlayStack = [];
  let overlaySeqCounter = 0;
  const overlayTierSeq = {
    quick_menu: 0,
    history: 0,
    settings_modal: 0,
    lightbox: 0,
    confirm_dialog: 0
  };

  function getDeepActiveElement() {
    if (typeof document === 'undefined') return null;
    let cur = shadowRoot?.activeElement || document.activeElement || null;
    const seen = new Set();
    while (cur && cur.shadowRoot && cur.shadowRoot.activeElement && !seen.has(cur)) {
      seen.add(cur);
      cur = cur.shadowRoot.activeElement;
    }
    return cur;
  }

  function isElementFocusableVisible(el) {
    if (!el || !el.isConnected || el.disabled) return false;
    if (el.hidden === true || el.getAttribute?.('aria-hidden') === 'true') return false;
    try {
      if (typeof getComputedStyle === 'function') {
        const st = getComputedStyle(el);
        if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
      }
    } catch (_) {}
    return true;
  }

  function replaceDomNode(oldEl, newEl) {
    if (!oldEl || !newEl) return;
    if (typeof oldEl.replaceWith === 'function') {
      oldEl.replaceWith(newEl);
      return;
    }
    const parent = oldEl.parentNode;
    if (parent && typeof parent.insertBefore === 'function') {
      parent.insertBefore(newEl, oldEl);
      if (typeof parent.removeChild === 'function') {
        parent.removeChild(oldEl);
      } else if (typeof oldEl.remove === 'function') {
        oldEl.remove();
      }
    }
  }

  function getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const selector = 'button, [href], input, select, textarea, [tabindex]';
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      if (!el || el.disabled) return false;
      const tag = String(el.tagName || '').toLowerCase();
      if (tag === 'input' && String(el.type || el.getAttribute?.('type') || '').toLowerCase() === 'hidden') return false;
      if (el.getAttribute?.('tabindex') === '-1' || el.tabIndex === -1) return false;
      return isElementFocusableVisible(el);
    });
  }

  function findFallbackRestoreFocusEl(explicitFallback = null) {
    if (explicitFallback && explicitFallback.isConnected && typeof explicitFallback.focus === 'function') {
      return explicitFallback;
    }
    if (maximizedWindow?.windowBox && maximizedWindow.windowBox.isConnected) {
      const candidate =
        maximizedWindow.windowBox.querySelector('.yt-composer-textarea:not([disabled])') ||
        maximizedWindow.windowBox.querySelector('.yt-win-drag-grip') ||
        maximizedWindow.windowBox.querySelector('.yt-win-close-btn');
      if (candidate && candidate.isConnected && typeof candidate.focus === 'function') {
        return candidate;
      }
    }
    if (dockContainer && dockContainer.isConnected) {
      const dockTab = dockContainer.querySelector('.yt-dock-tab');
      if (dockTab && dockTab.isConnected && typeof dockTab.focus === 'function') return dockTab;
    }
    const launcher = typeof document !== 'undefined' ? document.querySelector('.yt-topbar-launcher-btn') : null;
    if (launcher && launcher.isConnected && typeof launcher.focus === 'function') return launcher;
    const host = typeof document !== 'undefined' ? document.getElementById('yt-ai-summary-host') : null;
    if (host && host.isConnected && typeof host.focus === 'function') return host;
    return typeof document !== 'undefined' ? document.body : null;
  }

  function restoreFocusSafely(preferredEl, fallbackEl = null) {
    const target =
      preferredEl && preferredEl.isConnected && typeof preferredEl.focus === 'function'
        ? preferredEl
        : findFallbackRestoreFocusEl(fallbackEl);
    if (target && typeof target.focus === 'function') {
      try {
        target.focus();
      } catch (_) {}
    }
    return target || null;
  }

  function pruneDisconnectedOverlays() {
    activeOverlayStack = activeOverlayStack.filter(
      (entry) => Boolean(entry && entry.scrimEl && entry.scrimEl.isConnected)
    );
  }

  function getConnectedOverlayStackEntries() {
    pruneDisconnectedOverlays();
    return sortOverlayStackByPriority(
      activeOverlayStack.map((entry) => ({
        id: entry.id,
        tier: entry.tier,
        zIndex: entry.zIndex,
        seq: entry.seq,
        connected: Boolean(entry.scrimEl && entry.scrimEl.isConnected)
      }))
    );
  }

  function installModalFocusTrap(scrimEl, boxEl) {
    if (!scrimEl) return () => {};
    const container = boxEl || scrimEl;
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || e._ytaisFocusTrapHandled) return;
      const focusables = getFocusableElements(container);
      const active = getDeepActiveElement();
      const activeIndex = focusables.indexOf(active);
      const step = resolveFocusTrapStep({
        totalFocusable: focusables.length,
        activeIndex,
        shiftKey: Boolean(e.shiftKey)
      });
      if (!step.shouldTrap) return;
      e._ytaisFocusTrapHandled = true;
      e.preventDefault();
      e.stopPropagation();
      if (step.targetIndex >= 0 && focusables[step.targetIndex]) {
        try {
          focusables[step.targetIndex].focus();
        } catch (_) {}
      } else if (typeof container.focus === 'function') {
        try {
          container.focus();
        } catch (_) {}
      }
    };
    scrimEl.addEventListener('keydown', onKeyDown, true);
    if (boxEl && boxEl !== scrimEl) {
      boxEl.addEventListener('keydown', onKeyDown, true);
    }
    return () => {
      try {
        scrimEl.removeEventListener('keydown', onKeyDown, true);
        if (boxEl && boxEl !== scrimEl) {
          boxEl.removeEventListener('keydown', onKeyDown, true);
        }
      } catch (_) {}
    };
  }

  function registerOverlayDialog({
    id,
    tier,
    kind,
    scrimEl,
    boxEl = null,
    closeFn,
    openerEl = null,
    restoreFallbackEl = null,
    trapFocus = false
  }) {
    pruneDisconnectedOverlays();
    const aria = resolveOverlayAriaAttrs(kind || tier, 'userscript');
    scrimEl.setAttribute('role', aria.role);
    scrimEl.setAttribute('aria-modal', aria.ariaModal);
    const tierSpec = DIALOG_Z_INDEX_TIERS.userscript[tier] || DIALOG_Z_INDEX_TIERS.userscript.floating_window;
    const range = Math.max(1, tierSpec.max - tierSpec.base + 1);
    overlayTierSeq[tier] = ((overlayTierSeq[tier] || 0) + 1) % range;
    const zVal = computeTieredOverlayZIndex(tier, overlayTierSeq[tier], 'userscript');
    scrimEl.style.zIndex = String(zVal);
    const entry = {
      id,
      tier,
      zIndex: zVal,
      seq: ++overlaySeqCounter,
      scrimEl,
      closeFn,
      openerEl,
      restoreFallbackEl
    };
    activeOverlayStack.push(entry);
    const removeTrap = trapFocus ? installModalFocusTrap(scrimEl, boxEl || scrimEl) : () => {};
    let unregistered = false;
    return {
      entry,
      raise: () => {
        if (unregistered) return zVal;
        overlayTierSeq[tier] = ((overlayTierSeq[tier] || 0) + 1) % range;
        const nextZ = computeTieredOverlayZIndex(tier, overlayTierSeq[tier], 'userscript');
        entry.zIndex = nextZ;
        entry.seq = ++overlaySeqCounter;
        scrimEl.style.zIndex = String(nextZ);
        return nextZ;
      },
      unregister: (opts = {}) => {
        if (unregistered) return;
        unregistered = true;
        removeTrap();
        activeOverlayStack = activeOverlayStack.filter((it) => it !== entry);
        if (!opts.skipRestoreFocus) {
          restoreFocusSafely(opts.restoreFocusEl || openerEl, restoreFallbackEl);
        }
      }
    };
  }

