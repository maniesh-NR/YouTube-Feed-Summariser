  function openCommandPaletteDialog() {
    if (!ensureHostAndShadow() || !modalsContainer) return;
    closeCommandPaletteDialog();
    closeKeyboardShortcutsDialog();

    const prevFocus = typeof getDeepActiveElement === 'function' ? getDeepActiveElement() : null;
    let overlayReg = null;

    const scrim = h('div', {
      className: 'yt-cmd-palette-scrim',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Command Palette',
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

    const dialog = h('div', { className: 'yt-cmd-palette-dialog', tabindex: -1 });
    const searchInput = h('input', {
      type: 'text',
      className: 'yt-cmd-palette-input',
      placeholder: 'Type a command, action, mode, or prompt template…',
      'aria-label': 'Search commands',
      autocomplete: 'off',
      autocorrect: 'off',
      autocapitalize: 'off',
      spellcheck: 'false'
    });
    const searchClearBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-cmd-palette-search-clear-btn',
        'data-testid': 'command-palette-search-clear-btn',
        'aria-label': 'Clear command search',
        'aria-keyshortcuts': 'Escape',
        title: 'Clear search (Esc)',
        style: 'display:none;'
      },
      '×'
    );
    const countEl = h('span', { className: 'yt-cmd-palette-count' }, '');
    const searchRow = h('div', { className: 'yt-cmd-palette-search-row yt-cmd-palette-search' }, searchInput, searchClearBtn, countEl);
    const listEl = h('div', { className: 'yt-cmd-palette-list', role: 'listbox' });

    let query = '';
    let activeIndex = 0;
    let filtered = [];
    let prefs = loadUserscriptCommandPalettePrefs();

    const clearCommandSearch = () => {
      query = '';
      searchInput.value = '';
      activeIndex = 0;
      renderList();
      try { searchInput.focus(); } catch (_) {}
    };
    searchInput._ytaisClearSearch = clearCommandSearch;
    searchClearBtn.addEventListener('click', clearCommandSearch);

    const runItem = (item) => {
      if (!item) return;
      prefs = saveUserscriptCommandPalettePrefs(recordRecentCommandAction(prefs, item.id));
      close();
      setTimeout(() => {
        executeUserscriptCommandPaletteAction(item.id);
      }, 0);
    };

    const syncSelection = () => {
      const rows = listEl.querySelectorAll('.yt-cmd-palette-row');
      rows.forEach((r, idx) => {
        const isSel = idx === activeIndex;
        r.classList.toggle('active', isSel);
        const optBtn = r.querySelector('.yt-cmd-palette-item');
        if (optBtn) optBtn.setAttribute('aria-selected', isSel ? 'true' : 'false');
        if (isSel) {
          try {
            r.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          } catch (_) {}
        }
      });
      if (filtered[activeIndex]) {
        searchInput.setAttribute('aria-activedescendant', `yt-us-cmd-opt-${filtered[activeIndex].id}`);
      } else {
        searchInput.removeAttribute('aria-activedescendant');
      }
    };

    const buildCmdHighlightNodes = (text) => {
      const segs = typeof splitTextByHighlightTokens === 'function'
        ? splitTextByHighlightTokens(text, query)
        : [{ text: String(text ?? ''), match: false }];
      return segs.map((seg) => (
        seg.match
          ? h('mark', { className: 'yt-shortcuts-mark yt-cmd-palette-mark', 'data-testid': 'cmd-palette-highlight' }, seg.text)
          : seg.text
      ));
    };

    const renderList = () => {
      const allItems = getUserscriptCommandPaletteItems();
      const sectioned = buildCommandPaletteSections(allItems, query, prefs);
      filtered = sectioned.flatItems;
      const pinnedSet = new Set(prefs.pinnedIds || []);
      if (activeIndex >= filtered.length) activeIndex = Math.max(0, filtered.length - 1);

      searchClearBtn.style.display = query.length > 0 ? 'inline-flex' : 'none';
      countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'action' : 'actions'}`;
      clearEl(listEl);

      if (filtered.length === 0) {
        const emptyBox = h(
          'div',
          { className: 'yt-cmd-palette-empty', role: 'status' },
          h('div', {}, `No commands match "${query}".`),
          h(
            'button',
            {
              type: 'button',
              className: 'yt-sec-btn',
              onclick: () => {
                query = '';
                searchInput.value = '';
                activeIndex = 0;
                renderList();
                searchInput.focus();
              }
            },
            'Clear search'
          )
        );
        listEl.appendChild(emptyBox);
        syncSelection();
        return;
      }

      let cursor = 0;
      sectioned.sections.forEach((section) => {
        const secEl = h('div', { className: 'yt-cmd-palette-section', 'data-palette-section': section.id });
        const secHeader = h(
          'div',
          { className: 'yt-cmd-palette-section-hdr' },
          h('span', { className: 'yt-cmd-palette-section-label' }, section.label),
          section.id === 'recent'
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'yt-cmd-palette-clear-btn',
                  onclick: () => {
                    prefs = saveUserscriptCommandPalettePrefs({ pinnedIds: prefs.pinnedIds, recentIds: [] });
                    renderList();
                    searchInput.focus();
                  }
                },
                'Clear recent'
              )
            : null
        );
        secEl.appendChild(secHeader);

        section.items.forEach((item) => {
          const itemIdx = cursor++;
          const isSel = itemIdx === activeIndex;
          const isPinned = pinnedSet.has(item.id);
          const left = h(
            'div',
            { className: 'yt-cmd-palette-item-main' },
            h(
              'div',
              { className: 'yt-cmd-palette-item-top' },
              h('span', { className: 'yt-cmd-palette-item-title' }, ...buildCmdHighlightNodes(item.title)),
              h('span', { className: 'yt-cmd-palette-item-cat' }, COMMAND_PALETTE_CATEGORY_LABELS[item.category] || item.category)
            ),
            h('div', { className: 'yt-cmd-palette-item-desc' }, ...buildCmdHighlightNodes(item.description))
          );
          const btn = h(
            'button',
            {
              id: `yt-us-cmd-opt-${item.id}`,
              type: 'button',
              role: 'option',
              'aria-selected': isSel ? 'true' : 'false',
              'data-command-id': item.id,
              className: `yt-cmd-palette-item ${isSel ? 'active' : ''}`,
              onclick: () => runItem(item)
            },
            left,
            item.shortcut ? h('kbd', { className: 'yt-kbd' }, ...buildCmdHighlightNodes(item.shortcut)) : null
          );
          const pinBtn = h(
            'button',
            {
              type: 'button',
              className: `yt-cmd-palette-pin-btn ${isPinned ? 'pinned' : ''}`,
              'data-pin-command-id': item.id,
              'aria-label': isPinned ? `Unpin ${item.title}` : `Pin ${item.title} to favorites`,
              'aria-pressed': isPinned ? 'true' : 'false',
              title: isPinned ? 'Remove from pinned favorites' : 'Pin to favorites',
              onclick: (e) => {
                e.stopPropagation();
                prefs = saveUserscriptCommandPalettePrefs(togglePinnedCommandAction(prefs, item.id));
                renderList();
              }
            },
            isPinned ? '★' : '☆'
          );
          const row = h(
            'div',
            {
              className: `yt-cmd-palette-row ${isSel ? 'active' : ''}`,
              onmouseenter: () => {
                activeIndex = itemIdx;
                syncSelection();
              }
            },
            btn,
            pinBtn
          );
          secEl.appendChild(row);
        });
        listEl.appendChild(secEl);
      });
      syncSelection();
    };

    searchInput.addEventListener('input', (e) => {
      query = e.target.value;
      activeIndex = 0;
      renderList();
    });

    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filtered.length > 0) {
          activeIndex = (activeIndex + 1) % filtered.length;
          syncSelection();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filtered.length > 0) {
          activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
          syncSelection();
        }
      } else if (e.key === 'Home' && filtered.length > 0) {
        e.preventDefault();
        activeIndex = 0;
        syncSelection();
      } else if (e.key === 'End' && filtered.length > 0) {
        e.preventDefault();
        activeIndex = filtered.length - 1;
        syncSelection();
      } else if (e.key === 'Enter' && activeIndex >= 0 && activeIndex < filtered.length) {
        e.preventDefault();
        runItem(filtered[activeIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (query.length > 0) {
          clearCommandSearch();
          return;
        }
        close();
      }
    });

    const footer = h(
      'div',
      { className: 'yt-cmd-palette-footer' },
      h('span', {}, '↑/↓ navigate · Enter run · Esc clear or close'),
      h(
        'button',
        {
          type: 'button',
          className: 'yt-cmd-palette-link-btn',
          onclick: () => {
            close({ skipRestoreFocus: true });
            openKeyboardShortcutsDialog();
          }
        },
        'All Shortcuts (?)'
      )
    );

    dialog.appendChild(searchRow);
    dialog.appendChild(listEl);
    dialog.appendChild(footer);
    scrim.appendChild(dialog);
    modalsContainer.appendChild(scrim);
    renderList();

    if (typeof registerOverlayDialog === 'function') {
      overlayReg = registerOverlayDialog({
        id: 'command_palette',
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
