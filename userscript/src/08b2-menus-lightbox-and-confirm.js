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

  function closeImageLightbox() {
    const scrim = modalsContainer?.querySelector('.yt-image-lightbox-scrim');
    if (!scrim) return false;
    if (typeof scrim._ytaisClose === 'function') {
      scrim._ytaisClose();
    } else {
      scrim.remove();
    }
    return true;
  }

  function downloadDataUriImageSafely(dataUri, baseName = 'generated-illustration') {
    const m = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUri || '').trim());
    if (!m || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') return false;
    const subtype = m[1].toLowerCase();
    const ext = subtype === 'jpeg' ? 'jpg' : subtype;
    let binStr = '';
    try {
      binStr = atob(m[2]);
    } catch (_) {
      return false;
    }
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: `image/${subtype === 'jpg' ? 'jpeg' : subtype}` });
    const url = URL.createObjectURL(blob);
    const safeTitle = String(baseName || 'generated-illustration')
      .replace(/[/\\?%*:|"<>]/g, '-')
      .slice(0, 48)
      .trim() || 'generated-illustration';
    let a = null;
    try {
      a = document.createElement('a');
      a.href = url;
      a.download = `${safeTitle}.${ext}`;
      document.body.appendChild(a);
      a.click();
    } finally {
      setTimeout(() => {
        try {
          if (a && a.parentNode) a.parentNode.removeChild(a);
        } catch (_) {}
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 500);
    }
    return true;
  }

  function openImageLightbox(options = {}) {
    const caption = String(options?.caption || 'Generated illustration').trim() || 'Generated illustration';
    const preview = resolveImagePreviewState(options?.src, { caption });
    if (!preview.valid || !preview.src) return null;
    if (!ensureHostAndShadow() || !modalsContainer) return null;

    closeImageLightbox();

    const triggerEl = options?.triggerEl || getDeepActiveElement();
    const modelLabel = options?.modelLabel ? String(options.modelLabel) : '';
    let closed = false;
    let overlayReg = null;

    const scrim = h('div', {
      className: 'yt-modal-scrim yt-image-lightbox-scrim',
      'aria-label': `Image preview: ${caption}`
    });

    const closeLightbox = () => {
      if (closed) return;
      closed = true;
      if (overlayReg) overlayReg.unregister({ restoreFocusEl: triggerEl });
      scrim.remove();
    };
    scrim._ytaisClose = closeLightbox;
    scrim.onclick = (e) => {
      if (e.target === scrim) closeLightbox();
    };

    const box = h('div', {
      className: 'yt-image-lightbox-box',
      tabindex: '-1',
      onclick: (e) => e.stopPropagation()
    });

    const closeBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-win-btn yt-image-lightbox-close-btn',
        title: 'Close image preview (Escape)',
        'aria-label': 'Close image preview',
        onclick: closeLightbox
      },
      '✕'
    );

    const header = h(
      'div',
      { className: 'yt-image-lightbox-header' },
      h('div', { className: 'yt-image-lightbox-title' }, caption),
      closeBtn
    );

    const stage = h('div', { className: 'yt-image-lightbox-stage' });
    const img = h('img', {
      src: preview.src,
      alt: caption,
      className: 'yt-image-lightbox-img',
      referrerPolicy: 'no-referrer',
      onerror: () => {
        clearEl(stage);
        stage.appendChild(
          h('div', { className: 'yt-ai-image-fallback' }, 'Image preview could not be loaded.')
        );
      }
    });
    stage.appendChild(img);

    const footer = h('div', { className: 'yt-image-lightbox-footer' });
    footer.appendChild(
      h(
        'span',
        { className: 'yt-image-lightbox-meta' },
        modelLabel ? `AI-generated illustration (${modelLabel})` : 'AI-generated illustration'
      )
    );

    const actions = h('div', { className: 'yt-image-lightbox-actions' });
    if (preview.isDataUri) {
      actions.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-image-lightbox-download-btn',
            onclick: () => downloadDataUriImageSafely(preview.src, caption)
          },
          'Download PNG/JPG'
        )
      );
    } else {
      actions.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-image-lightbox-open-btn',
            onclick: () => openSafeExternalWindow(window, preview.src)
          },
          'Open source image'
        )
      );
    }
    actions.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'yt-primary-btn',
          onclick: closeLightbox
        },
        'Close'
      )
    );
    footer.appendChild(actions);

    box.appendChild(header);
    box.appendChild(stage);
    box.appendChild(footer);
    scrim.appendChild(box);
    overlayReg = registerOverlayDialog({
      id: 'lightbox',
      tier: 'lightbox',
      kind: 'lightbox',
      scrimEl: scrim,
      boxEl: box,
      closeFn: closeLightbox,
      openerEl: triggerEl,
      trapFocus: true
    });
    modalsContainer.appendChild(scrim);
    if (typeof closeBtn.focus === 'function') {
      try {
        closeBtn.focus();
      } catch (_) {}
    }
    return scrim;
  }

  let activeConfirmDialogCloser = null;

  function closeActiveConfirmDialog(confirmed = false) {
    if (typeof activeConfirmDialogCloser === 'function') {
      const fn = activeConfirmDialogCloser;
      fn(Boolean(confirmed));
      return true;
    }
    const existing = modalsContainer?.querySelector('.yt-confirm-dialog-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') {
        existing._ytaisClose(Boolean(confirmed));
      } else {
        existing.remove();
      }
      return true;
    }
    return false;
  }

  function showShadowConfirmDialog(options = {}) {
    if (!ensureHostAndShadow() || !modalsContainer) {
      return Promise.resolve(false);
    }
    closeActiveConfirmDialog(false);

    const title = String(options?.title || 'Confirm Action');
    const message = String(options?.message || 'Are you sure you want to continue?');
    const confirmLabel = String(options?.confirmLabel || 'Confirm');
    const cancelLabel = String(options?.cancelLabel || 'Cancel');
    const danger = options?.danger !== false;
    const triggerEl = options?.triggerEl || getDeepActiveElement() || null;
    const afterConfirmFocusEl = options?.afterConfirmFocusEl || triggerEl;
    const uid = Math.random().toString(36).slice(2, 8);
    const titleId = `yt-confirm-title-${uid}`;
    const descId = `yt-confirm-desc-${uid}`;

    return new Promise((resolve) => {
      let settled = false;
      let overlayReg = null;

      const cancelBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-confirm-cancel-btn'
        },
        cancelLabel
      );
      const confirmBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-primary-btn yt-confirm-accept-btn${danger ? ' yt-confirm-danger-btn' : ''}`
        },
        confirmLabel
      );

      const scrim = h('div', {
        className: 'yt-modal-scrim yt-confirm-dialog-scrim',
        'aria-labelledby': titleId,
        'aria-describedby': descId
      });

      const box = h(
        'div',
        {
          className: 'yt-confirm-dialog-box',
          tabindex: '-1',
          onclick: (e) => e.stopPropagation()
        },
        h('div', { id: titleId, className: 'yt-confirm-dialog-title' }, title),
        h('div', { id: descId, className: 'yt-confirm-dialog-message' }, message),
        h('div', { className: 'yt-confirm-dialog-actions' }, cancelBtn, confirmBtn)
      );

      const settle = (confirmed) => {
        if (settled) return;
        settled = true;
        cancelBtn.disabled = true;
        confirmBtn.disabled = true;
        if (activeConfirmDialogCloser === settle) {
          activeConfirmDialogCloser = null;
        }
        const targetFocus = confirmed ? afterConfirmFocusEl : triggerEl;
        if (overlayReg) overlayReg.unregister({ restoreFocusEl: targetFocus });
        scrim.remove();
        resolve(Boolean(confirmed));
      };

      activeConfirmDialogCloser = settle;
      scrim._ytaisClose = () => settle(false);
      scrim.onclick = (e) => {
        if (e.target === scrim) settle(false);
      };

      cancelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        settle(false);
      });
      confirmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        settle(true);
      });

      scrim.appendChild(box);
      overlayReg = registerOverlayDialog({
        id: 'confirm_dialog',
        tier: 'confirm_dialog',
        kind: 'confirm',
        scrimEl: scrim,
        boxEl: box,
        closeFn: () => settle(false),
        openerEl: triggerEl,
        restoreFallbackEl: afterConfirmFocusEl,
        trapFocus: true
      });
      box.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab' || e.defaultPrevented || e._ytaisFocusTrapHandled) return;
        e._ytaisFocusTrapHandled = true;
        const active = getDeepActiveElement();
        e.preventDefault();
        e.stopPropagation();
        (active === cancelBtn ? confirmBtn : cancelBtn).focus();
      });
      modalsContainer.appendChild(scrim);
      if (typeof cancelBtn.focus === 'function') {
        try {
          cancelBtn.focus();
        } catch (_) {}
      }
    });
  }
