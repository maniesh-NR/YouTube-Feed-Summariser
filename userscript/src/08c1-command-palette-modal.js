  // --- COMMAND PALETTE & KEYBOARD SHORTCUTS OVERLAY (Trusted-Types-Safe DOM) ---
  const COMMAND_PALETTE_PREFS_STORAGE_KEY = 'yt_command_palette_prefs';

  function getUserscriptCommandPaletteItems() {
    const custom = typeof getCustomPromptTemplates === 'function' ? getCustomPromptTemplates() : [];
    const activeId = typeof getActivePromptTemplateId === 'function' ? getActivePromptTemplateId() : '';
    if (typeof buildCommandPaletteItemsWithTemplates === 'function') {
      return buildCommandPaletteItemsWithTemplates(DEFAULT_COMMAND_PALETTE_ITEMS, custom, activeId);
    }
    return DEFAULT_COMMAND_PALETTE_ITEMS.slice();
  }

  function loadUserscriptCommandPalettePrefs() {
    const validIds = getUserscriptCommandPaletteItems().map((i) => i.id);
    try {
      const raw = typeof safeGmGet === 'function' ? safeGmGet(COMMAND_PALETTE_PREFS_STORAGE_KEY, null) : null;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return normalizeCommandPalettePrefs(parsed, validIds);
    } catch (_) {
      return { pinnedIds: [], recentIds: [] };
    }
  }

  function saveUserscriptCommandPalettePrefs(nextPrefs) {
    const validIds = getUserscriptCommandPaletteItems().map((i) => i.id);
    const normalized = normalizeCommandPalettePrefs(nextPrefs, validIds);
    try {
      if (typeof safeGmSet === 'function') {
        safeGmSet(COMMAND_PALETTE_PREFS_STORAGE_KEY, normalized);
      }
    } catch (_) {}
    return normalized;
  }

  function executeUserscriptCommandPaletteAction(commandId) {
    const win = maximizedWindow || null;
    switch (commandId) {
      case 'open-history':
        if (typeof openHistoryDialog === 'function') openHistoryDialog();
        return;
      case 'open-settings':
        if (typeof openSettingsDialog === 'function') openSettingsDialog();
        return;
      case 'open-quick-menu':
        if (typeof openQuickMenuWindow === 'function') openQuickMenuWindow();
        return;
      case 'open-shortcuts':
        openKeyboardShortcutsDialog();
        return;
      case 'toggle-theme': {
        const cur = typeof getAppThemeMode === 'function' ? getAppThemeMode() : 'dark';
        const isLight = cur === 'light' || (cur === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)')?.matches);
        const nextMode = isLight ? 'dark' : 'light';
        if (typeof setAppThemeMode === 'function') setAppThemeMode(nextMode);
        if (typeof announceLive === 'function') announceLive(`Theme switched to ${nextMode}`);
        return;
      }
      case 'toggle-readability':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        win.toggleReadability();
        return;
      case 'toggle-playback':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary or podcast window first');
          return;
        }
        if (win.mode === 'podcast' && typeof win.togglePodcastPlayback === 'function') {
          win.togglePodcastPlayback();
        } else if (typeof win.toggleTts === 'function') {
          win.toggleTts();
        }
        return;
      case 'switch-summary':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        if (win.mode !== 'summary') {
          if (typeof win.stopPodcastPlayback === 'function') win.stopPodcastPlayback();
          win.mode = 'summary';
          win.onModeOrSourceChanged();
        }
        return;
      case 'switch-transcript':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        if (win.mode !== 'transcript') {
          if (typeof win.stopPodcastPlayback === 'function') win.stopPodcastPlayback();
          win.mode = 'transcript';
          win.onModeOrSourceChanged();
        }
        return;
      case 'switch-podcast':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        if (typeof win.switchToPodcastMode === 'function') win.switchToPodcastMode();
        return;
      case 'export-markdown':
        if (!win || typeof win.exportAsMarkdown !== 'function') {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        win.exportAsMarkdown();
        return;
      case 'export-json':
        if (!win || typeof win.exportAsJson !== 'function') {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        win.exportAsJson();
        return;
      default: {
        if (typeof parsePromptTemplateCommandId === 'function') {
          const parsedTpl = parsePromptTemplateCommandId(commandId);
          if (parsedTpl.matched) {
            const nextId = typeof setActivePromptTemplateId === 'function'
              ? setActivePromptTemplateId(parsedTpl.templateId)
              : '';
            const activeTpl = typeof resolveActivePromptTemplate === 'function'
              ? resolveActivePromptTemplate(nextId, typeof getCustomPromptTemplates === 'function' ? getCustomPromptTemplates() : [])
              : null;
            if (typeof announceLive === 'function') {
              announceLive(
                activeTpl
                  ? `Prompt template switched to ${activeTpl.label}`
                  : 'Prompt template reset to Default'
              );
            }
          }
        }
        return;
      }
    }
  }

  function closeCommandPaletteDialog() {
    const existing = modalsContainer?.querySelector('.yt-cmd-palette-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') {
        existing._ytaisClose();
      } else {
        existing.remove();
        if (typeof pruneDisconnectedOverlays === 'function') pruneDisconnectedOverlays();
      }
    }
  }

  function closeKeyboardShortcutsDialog() {
    const existing = modalsContainer?.querySelector('.yt-shortcuts-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') {
        existing._ytaisClose();
      } else {
        existing.remove();
        if (typeof pruneDisconnectedOverlays === 'function') pruneDisconnectedOverlays();
      }
    }
  }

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
    const countEl = h('span', { className: 'yt-cmd-palette-count' }, '');
    const searchRow = h('div', { className: 'yt-cmd-palette-search' }, searchInput, countEl);
    const listEl = h('div', { className: 'yt-cmd-palette-list', role: 'listbox' });

    let query = '';
    let activeIndex = 0;
    let filtered = [];
    let prefs = loadUserscriptCommandPalettePrefs();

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

    const renderList = () => {
      const allItems = getUserscriptCommandPaletteItems();
      const sectioned = sectionCommandPaletteItems(allItems, prefs, query);
      filtered = sectioned.flatList;
      const pinnedSet = new Set(prefs.pinnedIds || []);
      if (activeIndex >= filtered.length) activeIndex = Math.max(0, filtered.length - 1);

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
              h('span', { className: 'yt-cmd-palette-item-title' }, item.title),
              h('span', { className: 'yt-cmd-palette-item-cat' }, COMMAND_PALETTE_CATEGORY_LABELS[item.category] || item.category)
            ),
            h('div', { className: 'yt-cmd-palette-item-desc' }, item.description)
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
            item.shortcut ? h('kbd', { className: 'yt-kbd' }, item.shortcut) : null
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
        close();
      }
    });

    const footer = h(
      'div',
      { className: 'yt-cmd-palette-footer' },
      h('span', {}, '↑/↓ navigate · Enter run · Esc close'),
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
