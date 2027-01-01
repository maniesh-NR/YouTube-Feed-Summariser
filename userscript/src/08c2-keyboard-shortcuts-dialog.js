  function buildHighlightedShortcutNodes(text, rawQuery) {
    const segs = typeof splitTextByHighlightTokens === 'function'
      ? splitTextByHighlightTokens(text, rawQuery)
      : [{ text: String(text ?? ''), match: false }];
    return segs.map((seg) => (
      seg.match
        ? h('mark', { className: 'yt-shortcuts-mark', 'data-testid': 'shortcut-highlight' }, seg.text)
        : seg.text
    ));
  }

  function makeCopyAllShortcutsBtn(getGroups) {
    let copyAllTimer = null;
    const btn = h(
      'button',
      {
        type: 'button',
        className: 'yt-shortcuts-copy-all-btn',
        'data-testid': 'shortcuts-copy-all-btn',
        'data-copied': 'false',
        'aria-label': 'Copy all visible shortcuts',
        title: 'Copy all visible shortcuts'
      },
      'Copy all'
    );
    btn.addEventListener('click', (e) => {
      e.stopPropagation?.();
      const groups = typeof getGroups === 'function' ? getGroups() : [];
      const text = typeof formatAllShortcutGroupsCopyText === 'function'
        ? formatAllShortcutGroupsCopyText(groups)
        : '';
      if (!text || typeof copyTextSafely !== 'function') return;
      Promise.resolve(copyTextSafely(text)).then((ok) => {
        if (ok === false) return;
        btn.setAttribute('data-copied', 'true');
        btn.setAttribute('aria-label', 'Copied all visible shortcuts');
        btn.classList?.add?.('copied');
        btn.textContent = 'Copied';
        if (copyAllTimer) clearTimeout(copyAllTimer);
        copyAllTimer = setTimeout(() => {
          btn.setAttribute('data-copied', 'false');
          btn.setAttribute('aria-label', 'Copy all visible shortcuts');
          btn.classList?.remove?.('copied');
          btn.textContent = 'Copy all';
          copyAllTimer = null;
        }, 1600);
      });
    });
    return btn;
  }

  function renderShortcutGroupsInto(container, groups, sectionClass, headingClass, emptyText, emptyTestId, rawQuery) {
    clearEl(container);
    if (!groups || groups.length === 0) {
      container.appendChild(h('p', { className: 'yt-shortcuts-empty', 'data-testid': emptyTestId }, emptyText));
      return;
    }
    groups.forEach((group) => {
      const list = h('ul', { className: 'yt-shortcuts-list' });
      group.items.forEach((entry) => {
        const copyText = typeof formatShortcutCopyText === 'function'
          ? formatShortcutCopyText(entry)
          : `${entry.action} (${(entry.keys || []).join(' + ')})`;
        let copyTimer = null;
        const copyBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-shortcuts-copy-btn',
            'data-testid': 'shortcut-copy-btn',
            'data-copied': 'false',
            'aria-label': `Copy shortcut: ${entry.action}`,
            title: 'Copy shortcut'
          },
          '⧉'
        );
        copyBtn.addEventListener('click', (e) => {
          e.stopPropagation?.();
          if (!copyText) return;
          const finish = (ok) => {
            if (!ok) return;
            copyBtn.setAttribute('data-copied', 'true');
            copyBtn.setAttribute('aria-label', `Copied shortcut: ${entry.action}`);
            copyBtn.setAttribute('title', 'Copied');
            copyBtn.classList?.add?.('copied');
            copyBtn.textContent = '✓';
            if (copyTimer) clearTimeout(copyTimer);
            copyTimer = setTimeout(() => {
              copyBtn.setAttribute('data-copied', 'false');
              copyBtn.setAttribute('aria-label', `Copy shortcut: ${entry.action}`);
              copyBtn.setAttribute('title', 'Copy shortcut');
              copyBtn.classList?.remove?.('copied');
              copyBtn.textContent = '⧉';
              copyTimer = null;
            }, 1600);
          };
          if (typeof copyTextSafely === 'function') {
            Promise.resolve(copyTextSafely(copyText)).then((ok) => finish(ok !== false));
          }
        });
        const keyWrap = h(
          'span',
          { className: 'yt-shortcuts-keys' },
          ...entry.keys.map((k) => h('kbd', { className: 'yt-kbd' }, ...buildHighlightedShortcutNodes(k, rawQuery))),
          copyBtn
        );
        list.appendChild(
          h(
            'li',
            { className: 'yt-shortcuts-row' },
            h('span', { className: 'yt-shortcuts-action' }, ...buildHighlightedShortcutNodes(entry.action, rawQuery)),
            keyWrap
          )
        );
      });
      container.appendChild(
        h(
          'section',
          { className: sectionClass, 'aria-label': group.scope },
          h('h3', { className: headingClass }, ...buildHighlightedShortcutNodes(group.scope, rawQuery)),
          list
        )
      );
    });
  }

  function openKeyboardShortcutsDialog() {
    if (!ensureHostAndShadow() || !modalsContainer) return;
    closeCommandPaletteDialog();
    closeKeyboardShortcutsDialog();

    const prevFocus = typeof getDeepActiveElement === 'function' ? getDeepActiveElement() : null;
    let overlayReg = null;
    const allGroups = groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'userscript');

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

    const searchInput = h('input', {
      type: 'search',
      className: 'yt-shortcuts-search-input',
      'data-testid': 'shortcuts-modal-search',
      'aria-label': 'Filter keyboard shortcuts',
      placeholder: 'Filter shortcuts, actions, or keys...'
    });
    const clearBtn = h('button', {
      type: 'button',
      className: 'yt-shortcuts-search-clear',
      'data-testid': 'shortcuts-modal-search-clear',
      'aria-keyshortcuts': 'Escape',
      title: 'Clear search (Esc)',
      'aria-label': 'Clear shortcut filter',
      style: 'display:none;'
    }, '×');
    const countEl = h('span', { className: 'yt-shortcuts-search-count' });
    const body = h('div', { className: 'yt-shortcuts-grid' });

    const renderList = () => {
      const q = String(searchInput.value || '');
      const filtered = typeof filterKeyboardShortcutGroups === 'function'
        ? filterKeyboardShortcutGroups(allGroups, q)
        : allGroups;
      const total = filtered.reduce((sum, g) => sum + g.items.length, 0);
      countEl.textContent = `${total} ${total === 1 ? 'shortcut' : 'shortcuts'}`;
      clearBtn.style.display = q.length > 0 ? 'inline-flex' : 'none';
      renderShortcutGroupsInto(
        body,
        filtered,
        'yt-shortcuts-section',
        'yt-shortcuts-scope',
        `No keyboard shortcuts match "${q.trim()}".`,
        'shortcuts-modal-empty',
        q
      );
    };

    const clearDlgSearch = () => {
      searchInput.value = '';
      renderList();
      try { searchInput.focus(); } catch (_) {}
    };
    searchInput._ytaisClearSearch = clearDlgSearch;
    searchInput.addEventListener('input', renderList);
    clearBtn.addEventListener('click', clearDlgSearch);

    const dialog = h('div', { className: 'yt-shortcuts-dialog', tabindex: -1 });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (String(searchInput.value || '').trim().length > 0) {
          searchInput.value = '';
          renderList();
          try { searchInput.focus(); } catch (_) {}
          return;
        }
        close();
      }
    });

    const closeBtn = h('button', {
      type: 'button',
      className: 'yt-cmd-palette-icon-btn',
      'aria-label': 'Close keyboard shortcuts',
      onclick: close
    }, '×');

    const getFilteredDlgGroups = () => {
      const q = String(searchInput.value || '');
      return typeof filterKeyboardShortcutGroups === 'function'
        ? filterKeyboardShortcutGroups(allGroups, q)
        : allGroups;
    };
    const copyAllDlgBtn = makeCopyAllShortcutsBtn(getFilteredDlgGroups);
    const header = h(
      'div',
      { className: 'yt-shortcuts-header' },
      h(
        'div',
        {},
        h('h2', { className: 'yt-shortcuts-title' }, 'Keyboard Shortcuts'),
        h('p', { className: 'yt-shortcuts-subtitle' }, 'Single-key playback bindings work when a summary window is open outside text inputs.')
      ),
      h('div', { style: 'display:flex;align-items:center;gap:6px;flex-shrink:0;' }, copyAllDlgBtn, closeBtn)
    );
    const searchRow = h(
      'div',
      { className: 'yt-shortcuts-search-row' },
      h('div', { className: 'yt-shortcuts-search-wrap' }, searchInput, clearBtn),
      countEl
    );

    const footer = h(
      'div',
      { className: 'yt-cmd-palette-footer' },
      h('span', {}, 'Press Esc to clear filter or dismiss'),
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

    renderList();
    dialog.appendChild(header);
    dialog.appendChild(searchRow);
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
      try { searchInput.focus(); } catch (_) {}
    }, 0);
  }

  function closeWindowShortcutsPopover(win) {
    if (!win) return;
    if (win._shortcutsPopoverCleanup) {
      try { win._shortcutsPopoverCleanup(); } catch (_) {}
      win._shortcutsPopoverCleanup = null;
    }
    if (win._shortcutsPopoverEl) {
      win._shortcutsPopoverEl.remove?.();
      win._shortcutsPopoverEl = null;
    }
    if (win.headerShortcutsBtn) {
      win.headerShortcutsBtn.classList?.remove?.('active');
      win.headerShortcutsBtn.setAttribute?.('aria-expanded', 'false');
    }
  }

  function toggleWindowShortcutsPopover(win, anchorBtn) {
    if (!win || !win.windowBox) return false;
    if (win._shortcutsPopoverEl) {
      closeWindowShortcutsPopover(win);
      return false;
    }
    const popover = h('div', {
      className: 'yt-win-shortcuts-popover',
      role: 'dialog',
      'aria-label': 'Summary window keyboard shortcuts',
      'data-testid': 'win-shortcuts-popover',
      onclick: (e) => e.stopPropagation()
    });
    const closeBtn = h('button', {
      type: 'button',
      className: 'yt-win-shortcuts-close',
      'aria-label': 'Close shortcuts popover',
      onclick: () => {
        closeWindowShortcutsPopover(win);
        try { anchorBtn?.focus?.(); } catch (_) {}
      }
    }, '×');
    let currentPopGroups = [];
    const copyAllPopBtn = makeCopyAllShortcutsBtn(() => currentPopGroups);
    popover.appendChild(
      h(
        'div',
        { className: 'yt-win-shortcuts-head' },
        h('div', {}, h('strong', {}, 'Keyboard Shortcuts'), h('span', { className: 'yt-win-shortcuts-sub' }, 'Outside text inputs · Esc closes')),
        h('div', { style: 'display:flex;align-items:center;gap:4px;flex-shrink:0;' }, copyAllPopBtn, closeBtn)
      )
    );

    const searchInput = h('input', {
      type: 'search',
      className: 'yt-shortcuts-search-input yt-win-shortcuts-search',
      'data-testid': 'win-shortcuts-search',
      'aria-label': 'Filter keyboard shortcuts',
      placeholder: 'Filter shortcuts or keys...'
    });
    const clearBtn = h('button', {
      type: 'button',
      className: 'yt-shortcuts-search-clear',
      'data-testid': 'win-shortcuts-search-clear',
      'aria-keyshortcuts': 'Escape',
      title: 'Clear search (Esc)',
      'aria-label': 'Clear shortcut filter',
      style: 'display:none;'
    }, '×');
    popover.appendChild(h('div', { className: 'yt-shortcuts-search-wrap yt-win-shortcuts-search-wrap' }, searchInput, clearBtn));

    const body = h('div', { className: 'yt-win-shortcuts-body' });
    const allGroups = [
      {
        scope: 'Transcript View',
        items: [
          { action: 'Resize transcript font', keys: ['-', '+', '0'] },
          { action: 'Scrub transcript progress bar', keys: ['←', '→', 'Home', 'End'] }
        ]
      },
      ...groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'userscript')
    ];

    const renderList = () => {
      const q = String(searchInput.value || '');
      const filtered = typeof filterKeyboardShortcutGroups === 'function'
        ? filterKeyboardShortcutGroups(allGroups, q)
        : allGroups;
      currentPopGroups = filtered;
      copyAllPopBtn.style.display = filtered.length > 0 ? 'inline-flex' : 'none';
      clearBtn.style.display = q.length > 0 ? 'inline-flex' : 'none';
      renderShortcutGroupsInto(
        body,
        filtered,
        'yt-win-shortcuts-sec',
        'yt-win-shortcuts-scope',
        `No shortcuts match "${q.trim()}".`,
        'win-shortcuts-empty',
        q
      );
    };

    const clearPopoverSearch = () => {
      searchInput.value = '';
      renderList();
      try { searchInput.focus(); } catch (_) {}
    };
    searchInput._ytaisClearSearch = clearPopoverSearch;
    searchInput.addEventListener('input', renderList);
    clearBtn.addEventListener('click', clearPopoverSearch);

    renderList();
    popover.appendChild(body);
    win.windowBox.appendChild(popover);
    win._shortcutsPopoverEl = popover;
    if (anchorBtn) {
      anchorBtn.classList?.add?.('active');
      anchorBtn.setAttribute?.('aria-expanded', 'true');
    }
    const onDocDown = (e) => {
      if (popover.contains?.(e.target) || anchorBtn?.contains?.(e.target)) return;
      closeWindowShortcutsPopover(win);
    };
    const onDocKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault?.();
        e.stopPropagation?.();
        if (String(searchInput.value || '').trim().length > 0) {
          searchInput.value = '';
          renderList();
          try { searchInput.focus(); } catch (_) {}
          return;
        }
        closeWindowShortcutsPopover(win);
        try { anchorBtn?.focus?.(); } catch (_) {}
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onDocKey, true);
    win._shortcutsPopoverCleanup = () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onDocKey, true);
    };
    return true;
  }
