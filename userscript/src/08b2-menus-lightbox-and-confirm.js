  // --- TOP-LEFT QUICK MENU, IMAGE LIGHTBOX & CONFIRM DIALOG ---
  function openQuickMenuWindow(anchorRect = null, options = {}) {
    ensureHostAndShadow();
    const existing = modalsContainer?.querySelector('.yt-quick-menu-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') existing._ytaisClose();
      else {
        if (typeof existing._ytaisCleanup === 'function') existing._ytaisCleanup();
        existing.remove();
      }
      return;
    }

    const openerEl = options?.openerEl !== undefined ? options.openerEl : getDeepActiveElement();
    const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
    const saved = getLastQuickMenuBounds();
    const defaultLeft = anchorRect ? Math.max(12, Math.round(anchorRect.left)) : 16;
    const defaultTop = anchorRect ? Math.max(12, Math.round(anchorRect.bottom + 8)) : 56;
    const initBounds = clampWindowBounds(
      saved || { left: defaultLeft, top: defaultTop, width: 320, height: 260 },
      vp,
      260,
      210
    );

    const scrim = h('div', {
      className: 'yt-modal-scrim yt-floating-scrim yt-quick-menu-scrim'
    });

    let cleanupInteractions = null;
    let overlayReg = null;
    let closed = false;
    const closeMenu = (closeOpts = {}) => {
      if (closed) return;
      closed = true;
      if (cleanupInteractions) cleanupInteractions();
      if (overlayReg) overlayReg.unregister({ skipRestoreFocus: Boolean(closeOpts?.skipRestoreFocus) });
      scrim.remove();
    };
    scrim._ytaisClose = closeMenu;

    const box = h('div', {
      className: 'yt-window-box yt-floating-window yt-quick-menu-box',
      tabindex: '-1',
      style: `left:${initBounds.left}px;top:${initBounds.top}px;width:${initBounds.width}px;height:${initBounds.height}px;`,
      onwheel: (e) => e.stopPropagation()
    });

    const header = h('div', { className: 'yt-win-header', title: 'Drag header to move Quick Menu' });
    header.appendChild(
      h(
        'button',
        {
          className: 'yt-win-drag-grip',
          type: 'button',
          tabindex: '0',
          'aria-label': 'Move Quick Menu with arrow keys'
        },
        iconDragGrip(15)
      )
    );
    const titleCol = h('div', { className: 'yt-win-title-col' });
    titleCol.appendChild(h('div', { className: 'yt-win-title', style: 'font-size:13px;' }, 'Summariser Menu'));
    header.appendChild(titleCol);
    header.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'yt-win-btn yt-win-close-btn yt-quick-menu-close-btn',
          title: 'Close menu',
          'aria-label': 'Close menu',
          onclick: () => closeMenu()
        },
        iconClose(18)
      )
    );
    box.appendChild(header);

    const body = h('div', { className: 'yt-quick-menu-body' });
    const openHistBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-quick-menu-item yt-quick-open-history-btn',
        onclick: () => {
          closeMenu({ skipRestoreFocus: true });
          openHistoryDialog({ openerEl });
        }
      },
      iconHistory(16),
      h('div', { className: 'yt-quick-menu-item-text' },
        h('div', { className: 'yt-quick-menu-item-title' }, 'Previous Summaries'),
        h('div', { className: 'yt-quick-menu-item-sub' }, `${getCachedSummariesCount()} cached items`)
      )
    );
    const openSettingsBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-quick-menu-item yt-quick-open-settings-btn',
        onclick: () => {
          closeMenu({ skipRestoreFocus: true });
          openSettingsDialog(null, { openerEl });
        }
      },
      iconGear(16),
      h('div', { className: 'yt-quick-menu-item-text' },
        h('div', { className: 'yt-quick-menu-item-title' }, 'Settings & Appearance'),
        h('div', { className: 'yt-quick-menu-item-sub' }, 'Theme, fonts, formatting & API keys')
      )
    );

    body.appendChild(openHistBtn);
    body.appendChild(openSettingsBtn);
    box.appendChild(body);

    cleanupInteractions = attachFloatingWindowInteractions({
      box,
      headerEl: header,
      initialBounds: initBounds,
      minWidth: 260,
      minHeight: 210,
      onSaveBounds: (b) => setLastQuickMenuBounds(b),
      onFocus: () => {
        if (overlayReg) overlayReg.raise();
      }
    });
    scrim._ytaisCleanup = cleanupInteractions;

    overlayReg = registerOverlayDialog({
      id: 'quick_menu',
      tier: 'quick_menu',
      kind: 'quick_menu',
      scrimEl: scrim,
      boxEl: box,
      closeFn: closeMenu,
      openerEl,
      trapFocus: false
    });

    scrim.appendChild(box);
    modalsContainer.appendChild(scrim);
    if (typeof openHistBtn.focus === 'function') {
      try { openHistBtn.focus(); } catch (_) {}
    }
  }
