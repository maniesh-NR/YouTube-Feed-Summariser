  function openKeyboardShortcutsDialog() {
    if (!ensureHostAndShadow() || !modalsContainer) return;
    closeCommandPaletteDialog();
    closeKeyboardShortcutsDialog();

    const prevFocus = typeof getDeepActiveElement === 'function' ? getDeepActiveElement() : null;
    let overlayReg = null;

    const scrim = h('div', {
      className: 'yt-shortcuts-scrim',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Keyboard Shortcuts',
      style: `z-index:${computeTieredOverlayZIndex('settings_modal', 16, 'userscript')};`
    });

    const close = (opts = {}) => {
      const hadOverlayReg = Boolean(overlayReg && typeof overlayReg.unregister === 'function');
      if (hadOverlayReg) {
        overlayReg.unregister({ skipRestoreFocus: Boolean(opts.skipRestoreFocus) });
      }
      overlayReg = null;
      scrim.remove();
      if (!hadOverlayReg && !opts.skipRestoreFocus && prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus({ preventScroll: true }); } catch (_) {}
      }
    };
    scrim._ytaisClose = close;

    scrim.addEventListener('click', (e) => {
      if (e.target === scrim) close();
    });

    const dialog = h('div', { className: 'yt-shortcuts-dialog', tabindex: -1 });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    });

    const closeBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-cmd-palette-icon-btn',
        'aria-label': 'Close keyboard shortcuts',
        onclick: close
      },
      '×'
    );

    const header = h(
      'div',
      { className: 'yt-shortcuts-header' },
      h(
        'div',
        {},
        h('h2', { className: 'yt-shortcuts-title' }, 'Keyboard Shortcuts'),
        h('p', { className: 'yt-shortcuts-subtitle' }, 'Single-key playback bindings work when a summary window is open outside text inputs.')
      ),
      closeBtn
    );

    const body = h('div', { className: 'yt-shortcuts-grid' });
    const groups = groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'userscript');
    groups.forEach((group) => {
      const list = h('ul', { className: 'yt-shortcuts-list' });
      group.items.forEach((entry) => {
        const keyWrap = h(
          'span',
          { className: 'yt-shortcuts-keys' },
          ...entry.keys.map((k) => h('kbd', { className: 'yt-kbd' }, k))
        );
        list.appendChild(
          h(
            'li',
            { className: 'yt-shortcuts-row' },
            h('span', { className: 'yt-shortcuts-action' }, entry.action),
            keyWrap
          )
        );
      });
      body.appendChild(
        h(
          'section',
          { className: 'yt-shortcuts-section', 'aria-label': group.scope },
          h('h3', { className: 'yt-shortcuts-scope' }, group.scope),
          list
        )
      );
    });

    const footer = h(
      'div',
      { className: 'yt-cmd-palette-footer' },
      h('span', {}, 'Press Esc to dismiss'),
      h(
        'button',
        {
          type: 'button',
          className: 'yt-cmd-palette-link-btn',
          onclick: () => {
            close({ skipRestoreFocus: true });
            openCommandPaletteDialog();
          }
        },
        'Open Command Palette (Ctrl/⌘+K)'
      )
    );

    dialog.appendChild(header);
    dialog.appendChild(body);
    dialog.appendChild(footer);
    scrim.appendChild(dialog);
    modalsContainer.appendChild(scrim);

    if (typeof registerOverlayDialog === 'function') {
      overlayReg = registerOverlayDialog({
        id: 'keyboard_shortcuts',
        tier: 'settings_modal',
        scrimEl: scrim,
        boxEl: dialog,
        openerEl: prevFocus,
        trapFocus: true,
        closeFn: close
      });
      scrim.setAttribute('aria-modal', 'true');
    }

    setTimeout(() => {
      try { closeBtn.focus(); } catch (_) {}
    }, 0);
  }
