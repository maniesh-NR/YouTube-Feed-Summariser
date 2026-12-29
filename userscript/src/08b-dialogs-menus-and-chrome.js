  // --- PREVIOUS SUMMARIES & HISTORY DIALOG ---
  let dockHistoryTab = null;
  let lastSyncedFullscreen = null;
  let fullscreenListenersAttached = false;
  let fullscreenDomObserver = null;
  const observedFullscreenNodes = new WeakSet();

  function syncFullscreenDockVisibility() {
    const isFs = isPageInFullscreen();
    const host = document.getElementById('yt-ai-summary-host');
    if (host) {
      if (isFs) host.setAttribute('data-ytais-fullscreen', 'true');
      else host.removeAttribute('data-ytais-fullscreen');
    }
    if (dockContainer) {
      dockContainer.classList.toggle('yt-dock-fullscreen-hidden', isFs);
      dockContainer.hidden = isFs;
      dockContainer.style.display = isFs ? 'none' : '';
      if (isFs) dockContainer.setAttribute('aria-hidden', 'true');
      else dockContainer.removeAttribute('aria-hidden');
    }
    for (const win of activeWindows.values()) {
      if (!win?.dockTab) continue;
      win.dockTab.hidden = isFs;
      win.dockTab.style.display = isFs ? 'none' : '';
      if (!isFs) win.renderDockTab();
    }
    if (lastSyncedFullscreen !== isFs || (isFs && dockHistoryTab)) {
      lastSyncedFullscreen = isFs;
      updateDockHistoryTab();
    } else if (!isFs) {
      updateDockHistoryTab();
    }
  }

  function attachFullscreenDomObservers() {
    if (typeof MutationObserver !== 'function' || typeof document === 'undefined') return;
    if (!fullscreenDomObserver) {
      fullscreenDomObserver = new MutationObserver(() => {
        syncFullscreenDockVisibility();
      });
    }
    const candidates = [
      document.documentElement,
      document.querySelector('ytd-app'),
      document.querySelector('ytd-watch-flexy'),
      document.querySelector('#movie_player'),
      document.querySelector('.html5-video-player')
    ];
    for (const node of candidates) {
      if (node && !observedFullscreenNodes.has(node)) {
        observedFullscreenNodes.add(node);
        try {
          fullscreenDomObserver.observe(node, {
            attributes: true,
            attributeFilter: ['fullscreen', 'hidden', 'class', 'data-sim-fullscreen']
          });
        } catch (_) {}
      }
    }
  }

  function setupFullscreenListeners() {
    attachFullscreenDomObservers();
    syncFullscreenDockVisibility();
    if (fullscreenListenersAttached || typeof document === 'undefined') return;
    fullscreenListenersAttached = true;
    const onFullscreenEvent = () => {
      attachFullscreenDomObservers();
      syncFullscreenDockVisibility();
    };
    const evNames = [
      'fullscreenchange',
      'webkitfullscreenchange',
      'mozfullscreenchange',
      'MSFullscreenChange'
    ];
    for (const ev of evNames) {
      document.addEventListener(ev, onFullscreenEvent, true);
      if (typeof window !== 'undefined') window.addEventListener(ev, onFullscreenEvent, true);
    }
  }

  function updateDockHistoryTab() {
    if (!dockContainer) return;
    const isFs = isPageInFullscreen();
    const cachedCount = getCachedSummariesCount();
    const currentPage =
      typeof window !== 'undefined' && window.location
        ? `${window.location.pathname || '/'}${window.location.search || ''}`
        : '/';
    const shouldShow = shouldShowHistoryTab({
      visibility: getHistoryTabVisibility(),
      cachedCount,
      activeTabCount: activeWindows.size,
      showHistoryBottomTab: getShowHistoryBottomTab(),
      pageScope: getHistoryPageScope(),
      currentPage,
      isFullscreen: isFs
    });
    if (!shouldShow) {
      if (dockHistoryTab) {
        dockHistoryTab.remove();
        dockHistoryTab = null;
      }
      return;
    }
    if (!dockHistoryTab) {
      dockHistoryTab = h(
        'div',
        {
          className: 'yt-dock-tab yt-dock-history-tab',
          title: 'Browse previous summaries that were closed',
          onclick: () => openHistoryDialog()
        },
        h('div', { className: 'yt-dock-status-icon' }, iconHistory(14)),
        h('div', { className: 'yt-dock-title yt-dock-history-title' }, `History (${cachedCount})`),
        h(
          'button',
          {
            className: 'yt-dock-btn yt-dock-open-history-btn',
            title: 'Browse previous summaries',
            onclick: (e) => {
              e.stopPropagation();
              openHistoryDialog();
            }
          },
          iconExternal(12)
        )
      );
      dockContainer.appendChild(dockHistoryTab);
    } else {
      const titleEl = dockHistoryTab.querySelector('.yt-dock-history-title');
      if (titleEl) {
        titleEl.textContent = `History (${cachedCount})`;
      }
      dockContainer.appendChild(dockHistoryTab);
    }
  }

  function openHistoryDialog(options = {}) {
    ensureHostAndShadow();
    const openerEl = options?.openerEl !== undefined ? options.openerEl : getDeepActiveElement();
    const existing = modalsContainer?.querySelector('.yt-history-dialog-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') existing._ytaisClose({ skipRestoreFocus: true });
      else {
        if (typeof existing._ytaisCleanup === 'function') existing._ytaisCleanup();
        existing.remove();
      }
    }

    const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
    const savedHistoryBounds = getLastHistoryBounds();
    const initBounds = clampWindowBounds(
      savedHistoryBounds || {
        width: Math.min(740, vp.width - 32),
        height: Math.min(620, vp.height - 96),
        left: Math.round((vp.width - Math.min(740, vp.width - 32)) / 2),
        top: Math.max(24, Math.round((vp.height - Math.min(620, vp.height - 96)) / 2) - 12)
      },
      vp,
      360,
      300
    );

    const scrim = h('div', {
      className: 'yt-modal-scrim yt-floating-scrim yt-history-dialog-scrim'
    });

    let cleanupInteractions = null;
    let overlayReg = null;
    let closed = false;
    const closeHistory = (closeOpts = {}) => {
      if (closed) return;
      closed = true;
      closeActiveConfirmDialog(false);
      if (cleanupInteractions) cleanupInteractions();
      if (overlayReg) overlayReg.unregister({ skipRestoreFocus: Boolean(closeOpts?.skipRestoreFocus) });
      scrim.remove();
    };
    scrim._ytaisClose = closeHistory;

    const box = h('div', {
      className: 'yt-window-box yt-floating-window yt-history-dialog-box',
      tabindex: '-1',
      style: `left:${initBounds.left}px;top:${initBounds.top}px;width:${initBounds.width}px;height:${initBounds.height}px;`,
      onwheel: (e) => e.stopPropagation()
    });

    // Header (Movable + Settings next to Close button)
    const header = h('div', { className: 'yt-win-header', title: 'Drag header to move Previous Summaries window' });
    const dragGrip = h(
      'button',
      {
        className: 'yt-win-drag-grip',
        type: 'button',
        tabindex: '0',
        'aria-label': 'Move Previous Summaries window with arrow keys',
        title: 'Drag or press Arrow keys to move window'
      },
      iconDragGrip(16)
    );
    const titleCol = h('div', { className: 'yt-win-title-col' });
    const titleText = h('div', { className: 'yt-win-title' }, 'Previous Summaries');
    const subtitle = h('div', { className: 'yt-win-status-line' });
    titleCol.appendChild(titleText);
    titleCol.appendChild(subtitle);

    const btnGroup = h('div', { className: 'yt-win-header-btns' });
    const settingsBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-win-btn yt-history-settings-btn',
        title: 'Settings & Appearance',
        'aria-label': 'Open Settings',
        onclick: (e) => {
          e.stopPropagation();
          openSettingsDialog(() => applyShadowAppTheme(), { openerEl: settingsBtn });
        }
      },
      iconGear(18)
    );
    const closeBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-win-btn yt-win-close-btn',
        title: 'Close history',
        'aria-label': 'Close history',
        onclick: () => closeHistory()
      },
      iconClose(20)
    );
    btnGroup.appendChild(settingsBtn);
    btnGroup.appendChild(closeBtn);

    header.appendChild(dragGrip);
    header.appendChild(titleCol);
    header.appendChild(btnGroup);
    box.appendChild(header);

    // Search / Filter bar
    const filterState = {
      query: '',
      mode: 'all',
      persona: 'all',
      tags: []
    };

    const searchBar = h('div', { className: 'yt-history-search-bar' });
    const searchInput = h('input', {
      type: 'text',
      className: 'yt-history-search-input',
      placeholder: 'Search summaries, titles, transcripts, or Q&A…',
      'aria-label': 'Search saved summary history',
      onkeydown: (e) => {
        if (e.key === 'Escape' && searchInput.value) {
          e.preventDefault();
          e.stopPropagation();
          searchInput.value = '';
          filterState.query = '';
          renderList();
        }
      }
    });
    searchBar.appendChild(searchInput);
    box.appendChild(searchBar);

    const filterBar = h('div', { className: 'yt-history-filter-bar' });
    const modeRow = h('div', { className: 'yt-history-mode-row', role: 'group', 'aria-label': 'Filter history by mode' });
    const modeBtns = new Map();
    const HISTORY_MODE_TABS = [
      { id: 'all', label: 'All' },
      { id: 'summary', label: 'Summary' },
      { id: 'transcript', label: 'Transcript' }
    ];
    for (const m of HISTORY_MODE_TABS) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `yt-history-mode-btn${m.id === 'all' ? ' active' : ''}`,
          'data-history-mode': m.id,
          'aria-pressed': m.id === 'all' ? 'true' : 'false',
          onclick: () => {
            filterState.mode = m.id;
            renderList();
          }
        },
        m.label
      );
      modeBtns.set(m.id, btn);
      modeRow.appendChild(btn);
    }

    const tagRow = h('div', { className: 'yt-history-tag-row', role: 'group', 'aria-label': 'Filter history by tags and persona' });
    const tagBtns = new Map();
    for (const tagDef of HISTORY_FILTER_TAGS) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: 'yt-history-tag-btn',
          'data-history-tag': tagDef.id,
          'aria-pressed': 'false',
          onclick: () => {
            if (filterState.tags.includes(tagDef.id)) {
              filterState.tags = filterState.tags.filter((id) => id !== tagDef.id);
            } else {
              filterState.tags = [...filterState.tags, tagDef.id];
            }
            renderList();
          }
        },
        tagDef.label
      );
      tagBtns.set(tagDef.id, btn);
      tagRow.appendChild(btn);
    }

    const personaOptions = new Map();
    const personaSelect = h(
      'select',
      {
        className: 'yt-select yt-history-persona-select',
        'aria-label': 'Filter history by persona',
        onchange: (e) => {
          filterState.persona = e.target.value || 'all';
          renderList();
        }
      },
      h('option', { value: 'all' }, 'All Personas'),
      ...Object.values(SUMMARY_PERSONA_PRESETS).map((preset) => {
        const opt = h('option', { value: preset.id }, preset.shortLabel);
        personaOptions.set(preset.id, opt);
        return opt;
      })
    );
    tagRow.appendChild(personaSelect);

    const resetFiltersBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-reset-filters-btn',
        style: 'display:none',
        onclick: () => {
          searchInput.value = '';
          filterState.query = '';
          filterState.mode = 'all';
          filterState.persona = 'all';
          filterState.tags = [];
          personaSelect.value = 'all';
          renderList();
        }
      },
      'Reset'
    );
    tagRow.appendChild(resetFiltersBtn);

    filterBar.appendChild(modeRow);
    filterBar.appendChild(tagRow);
    box.appendChild(filterBar);

    // List container
    const listContainer = h('div', { className: 'yt-history-list' });
    box.appendChild(listContainer);

    // Footer actions
    const footer = h('div', { className: 'yt-history-footer' });
    const clearAllBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-del-btn yt-history-clear-all-btn',
        onclick: async () => {
          const confirmed = await showShadowConfirmDialog({
            title: 'Clear All History?',
            message: 'Clear all cached summaries? Open windows will remain.',
            confirmLabel: 'Clear All History',
            cancelLabel: 'Cancel',
            danger: true,
            triggerEl: clearAllBtn,
            afterConfirmFocusEl: closeBtn
          });
          if (!confirmed) return;
          const clearRes = clearAllCache();
          updateDockHistoryTab();
          renderList(searchInput.value || '');
          const preservedNotes = [];
          if (clearRes.preservedOpenCount > 0) preservedNotes.push(`${clearRes.preservedOpenCount} open window(s)`);
          if (clearRes.preservedProtectedPodCount > 0) preservedNotes.push(`${clearRes.preservedProtectedPodCount} Q&A podcast(s)`);
          showGlobalToast(
            preservedNotes.length > 0
              ? `Saved summary history cleared (kept ${preservedNotes.join(' and ')}).`
              : 'Saved summary history cleared'
          );
        }
      },
      'Clear All History'
    );
    const visSelect = h(
      'select',
      {
        className: 'yt-select yt-history-visibility-select',
        title: 'Control when the bottom-right History dock tab is shown',
        'aria-label': 'History tab visibility',
        onchange: (e) => {
          setHistoryTabVisibility(e.target.value);
        }
      },
      h('option', { value: 'always' }, 'History tab: Always shown'),
      h('option', { value: 'with_tabs' }, 'History tab: With open/minimized tabs'),
      h('option', { value: 'never' }, 'History tab: Never shown')
    );
    visSelect.value = getHistoryTabVisibility();
    const doneBtn = h('button', { className: 'yt-primary-btn', onclick: () => closeHistory() }, 'Close');
    footer.appendChild(clearAllBtn);
    footer.appendChild(visSelect);
    footer.appendChild(h('div', { className: 'yt-spacer' }));
    footer.appendChild(doneBtn);
    box.appendChild(footer);

    function renderList(explicitQuery) {
      if (typeof explicitQuery === 'string') {
        filterState.query = explicitQuery;
      } else {
        filterState.query = searchInput.value || '';
      }

      clearEl(listContainer);
      const allItems = getAllCachedSummaries();
      const counts = computeHistoryFacetCounts(allItems);
      const filteredEntries = filterHistoryItems(allItems, filterState);
      const activeFilters = hasActiveHistoryFilters(filterState);

      for (const m of HISTORY_MODE_TABS) {
        const btn = modeBtns.get(m.id);
        if (!btn) continue;
        const cnt = m.id === 'all' ? counts.total : counts.modes[m.id] || 0;
        btn.textContent = `${m.label} (${cnt})`;
        const isOn = filterState.mode === m.id;
        btn.classList.toggle('active', isOn);
        btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }

      for (const tagDef of HISTORY_FILTER_TAGS) {
        const btn = tagBtns.get(tagDef.id);
        if (!btn) continue;
        const cnt = counts.tags[tagDef.id] || 0;
        btn.textContent = cnt > 0 ? `${tagDef.label} (${cnt})` : tagDef.label;
        const isOn = filterState.tags.includes(tagDef.id);
        btn.classList.toggle('active', isOn);
        btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }

      for (const [presetId, opt] of personaOptions.entries()) {
        const preset = SUMMARY_PERSONA_PRESETS[presetId];
        const baseLabel = preset ? preset.shortLabel : presetId;
        const pCount = counts.personas[presetId] || 0;
        opt.textContent = pCount > 0 ? `${baseLabel} (${pCount})` : baseLabel;
      }

      resetFiltersBtn.style.display = activeFilters ? '' : 'none';

      subtitle.textContent = activeFilters
        ? `${filteredEntries.length} of ${allItems.length} saved summar${allItems.length === 1 ? 'y' : 'ies'} match`
        : `${allItems.length} previous summar${allItems.length === 1 ? 'y' : 'ies'} saved`;

      if (filteredEntries.length === 0) {
        const rawQ = String(filterState.query || '').trim();
        const empty = h(
          'div',
          { className: 'yt-history-empty' },
          activeFilters
            ? rawQ
              ? `No previous summaries match "${filterState.query}".`
              : 'No previous summaries match the active filters.'
            : 'No previous summaries yet. Videos you summarize will be saved here so you can access them even after closing the window.'
        );
        listContainer.appendChild(empty);
        return;
      }

      for (const entry of filteredEntries) {
        const item = entry.item;
        const card = h('div', { className: 'yt-history-card' });

        // Left: Thumbnail preview
        const thumbWrap = h(
          'div',
          {
            className: 'yt-history-thumb-wrap',
            onclick: () => {
              closeHistory({ skipRestoreFocus: true });
              openForVideo({ videoId: item.videoId, title: item.title });
            }
          },
          h('img', {
            src: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
            alt: item.title,
            className: 'yt-history-thumb',
            onerror: (e) => {
              e.target.style.display = 'none';
            }
          })
        );

        // Middle: Info & snippet
        const infoCol = h('div', { className: 'yt-history-info' });
        const safeHistoryWatchUrl = safeWatchUrl(item.videoId);
        const itemTitle = safeHistoryWatchUrl
          ? h(
              'a',
              {
                className: 'yt-history-item-title',
                href: safeHistoryWatchUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                title: `${item.title} (Open video in new tab)`
              },
              item.title
            )
          : h(
              'span',
              {
                className: 'yt-history-item-title',
                title: item.title
              },
              item.title
            );

        const metaRow = h('div', { className: 'yt-history-item-meta' });
        metaRow.appendChild(
          h('span', { className: 'yt-history-badge mode' }, item.mode === 'transcript' ? 'Transcript' : 'Summary')
        );
        if (item.model) {
          metaRow.appendChild(h('span', { className: 'yt-history-badge model' }, item.model));
        }
        if (item.persona && SUMMARY_PERSONA_PRESETS[item.persona]) {
          metaRow.appendChild(
            h('span', { className: 'yt-history-badge persona' }, SUMMARY_PERSONA_PRESETS[item.persona].shortLabel)
          );
        }
        const tsValid = typeof item.ts === 'number' && Number.isFinite(item.ts) && item.ts > 0;
        const tsDate = tsValid ? new Date(item.ts) : null;
        metaRow.appendChild(
          h(
            'span',
            {
              className: 'yt-history-date',
              title: tsDate ? tsDate.toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : ''
            },
            tsDate
              ? tsDate.toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit'
                })
              : ''
          )
        );
        for (const tagId of entry.tags) {
          const tagDef = HISTORY_FILTER_TAGS.find((t) => t.id === tagId);
          metaRow.appendChild(
            h(
              'span',
              { className: 'yt-history-trait-badge', 'data-history-card-tag': tagId },
              tagDef ? tagDef.shortLabel : tagId
            )
          );
        }

        const snippetText = (item.text || '')
          .replace(/[#*`_\[\]]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160);
        const snippetEl = h('div', { className: 'yt-history-snippet' }, snippetText ? `${snippetText}…` : 'Summary ready.');

        infoCol.appendChild(itemTitle);
        infoCol.appendChild(metaRow);
        infoCol.appendChild(snippetEl);
        if (entry.qaSnippet) {
          infoCol.appendChild(
            h('div', { className: 'yt-history-qa-match' }, `Matched in Q&A: ${entry.qaSnippet}`)
          );
        }

        // Right: Actions
        const actionsCol = h('div', { className: 'yt-history-actions' });
        const reopenBtn = h(
          'button',
          {
            className: 'yt-primary-btn yt-history-reopen-btn',
            title: 'Re-open this summary in dock',
            onclick: () => {
              closeHistory({ skipRestoreFocus: true });
              openForVideo({ videoId: item.videoId, title: item.title });
            }
          },
          'Open Summary'
        );

        const openVideoBtn = safeHistoryWatchUrl
          ? h(
              'a',
              {
                className: 'yt-sec-btn yt-history-video-btn',
                href: safeHistoryWatchUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                title: 'Open video in new tab'
              },
              iconExternal(12),
              h('span', {}, 'Watch video')
            )
          : h(
              'span',
              {
                className: 'yt-sec-btn yt-history-video-btn yt-ext-link-disabled',
                title: 'Video URL unavailable'
              },
              iconExternal(12),
              h('span', {}, 'Unavailable')
            );

        const delBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-history-del-btn',
            title: 'Remove from history',
            'aria-label': `Remove ${item.title} from history`,
            onclick: () => {
              deleteCachedVideo(item.videoId);
              updateDockHistoryTab();
              renderList(searchInput.value);
            }
          },
          iconClose(12)
        );

        actionsCol.appendChild(reopenBtn);
        actionsCol.appendChild(openVideoBtn);
        actionsCol.appendChild(delBtn);

        card.appendChild(thumbWrap);
        card.appendChild(infoCol);
        card.appendChild(actionsCol);
        listContainer.appendChild(card);
      }
    }

    searchInput.addEventListener('input', (e) => {
      renderList(e.target.value);
    });

    cleanupInteractions = attachFloatingWindowInteractions({
      box,
      headerEl: header,
      initialBounds: initBounds,
      minWidth: 360,
      minHeight: 300,
      onSaveBounds: (b) => setLastHistoryBounds(b),
      onFocus: () => {
        if (overlayReg) overlayReg.raise();
      }
    });
    scrim._ytaisCleanup = cleanupInteractions;

    overlayReg = registerOverlayDialog({
      id: 'history',
      tier: 'history',
      kind: 'history',
      scrimEl: scrim,
      boxEl: box,
      closeFn: closeHistory,
      openerEl,
      trapFocus: false
    });

    renderList();
    scrim.appendChild(box);
    modalsContainer.appendChild(scrim);
    if (typeof searchInput.focus === 'function') {
      try { searchInput.focus(); } catch (_) {}
    }
  }

  // --- TOP-LEFT LAUNCHER & QUICK MENU WINDOW ---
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

  function ensureTopbarLauncher() {
    if (typeof document === 'undefined' || !document.body) return null;
    ensureFeedStylesInjected();
    let btn = document.querySelector('.yt-topbar-launcher-btn');
    const mastheadStart = document.querySelector('ytd-masthead #start');
    const logoAnchor = mastheadStart?.querySelector('ytd-topbar-logo-renderer, #logo');

    if (!btn) {
      btn = h(
        'button',
        {
          type: 'button',
          className: 'yt-topbar-launcher-btn',
          'data-ytais-launcher': 'true',
          title: 'Open Summariser Quick Menu (Previous Summaries & Settings)',
          'aria-label': 'Open Summariser Quick Menu',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            openQuickMenuWindow(btn.getBoundingClientRect());
          }
        },
        iconSparkle(16)
      );
    }

    if (mastheadStart && logoAnchor && logoAnchor.parentElement === mastheadStart) {
      btn.classList.remove('yt-topbar-launcher-fixed');
      if (btn.parentElement !== mastheadStart || btn.previousElementSibling !== logoAnchor) {
        logoAnchor.insertAdjacentElement('afterend', btn);
      }
    } else if (mastheadStart) {
      btn.classList.remove('yt-topbar-launcher-fixed');
      if (btn.parentElement !== mastheadStart) {
        mastheadStart.appendChild(btn);
      }
    } else {
      btn.classList.add('yt-topbar-launcher-fixed');
      if (btn.parentElement !== document.body) {
        document.body.appendChild(btn);
      }
    }

    const eff = getEffectiveAppTheme();
    btn.classList.remove('yt-ui-light', 'yt-ui-dark');
    btn.classList.add(eff === 'light' ? 'yt-ui-light' : 'yt-ui-dark');
    return btn;
  }

  // --- OPEN FOR VIDEO HELPER (§4) ---
  function openForVideo({ videoId, title }) {
    if (!videoId) return;

    // 1. Existing local window
    if (activeWindows.has(videoId)) {
      const existing = activeWindows.get(videoId);
      existing.maximize();
      return existing;
    }

    // 2. Existing remote registry entry
    const meta = GM_getValue('win:' + videoId, null);
    const win = new SummaryWindow(videoId, title, meta || {});

    // Check cache
    const cached = readCache(videoId, win.mode, win.source, false, win.getSummaryPersona());
    if (cached) {
      win.loadFromCache(cached);
      win.commit(true);
      win.maximize();
      if (
        normalizeAutoFactCheckSetting(win.opts?.autoFactCheck) &&
        (win.opts.fc || win.opts.src) &&
        win.mode === 'summary' &&
        !win.fact
      ) {
        Promise.resolve(win.runFactCheck()).catch((err) => logAsyncUiError('win.runFactCheck(openForVideo)', err));
      }
      return win;
    }

    // Check auto-start
    const keys = getStoredKeys();
    const isAsk = win.modelId.includes('Ask');
    if (getAutoStart() && (keys.length > 0 || isAsk)) {
      win.commit(true);
      win.startJob();
      return win;
    }

    // Otherwise maximize idle
    win.commit(true);
    win.maximize();

    if (keys.length === 0 && !isAsk) {
      openKeyManagerDialog(() => win.renderAll());
    }
    return win;
  }

  // --- 3-DOT MENU INTEGRATION (§5) ---
  let menuPollTimer = null;

  const GUIDE_SIDEBAR_SELECTOR =
    'ytd-guide-renderer, ytd-mini-guide-renderer, ytd-guide-entry-renderer, ytd-guide-section-renderer, tp-yt-app-drawer, #guide, #guide-inner-content, ytd-masthead';
  const POPUP_MENU_CONTAINER_SELECTOR =
    'tp-yt-iron-dropdown, ytd-popup-container, yt-sheet-view-model, ytd-menu-popup-renderer, tp-yt-paper-listbox, [role="menu"]';

  function initMenuIntegration() {
    document.addEventListener(
      'click',
      (e) => {
        const path = e.composedPath();
        const hitOwnControl = path.some((el) => {
          if (!el) return false;
          if (el.id === 'yt-ai-summary-host' || el?.dataset?.ytaisItem) return true;
          const cl = el.classList;
          return Boolean(
            cl &&
              (cl.contains('yt-alt-title-btn') ||
                cl.contains('yt-regen-title-btn') ||
                cl.contains('yt-channel-rule-btn') ||
                cl.contains('yt-channel-rule-menu') ||
                cl.contains('yt-channel-rule-option') ||
                cl.contains('yt-music-exempt-icon') ||
                cl.contains('yt-topbar-launcher-btn') ||
                cl.contains('cbShowOriginal') ||
                cl.contains('cbShowOriginalImage') ||
                cl.contains('cbButton') ||
                cl.contains('cbTitleButton'))
          );
        });
        if (hitOwnControl) return;

        const targetNode = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
        const inGuideSidebar = Boolean(
          targetNode?.closest?.(GUIDE_SIDEBAR_SELECTOR) ||
            path.some((el) => el?.matches?.(GUIDE_SIDEBAR_SELECTOR))
        );
        if (inGuideSidebar) return;

        const card = path.find((el) => {
          if (!el || !el.tagName) return false;
          const tag = el.tagName.toLowerCase();
          return (
            tag.startsWith('yt-lockup-view-model') ||
            tag.startsWith('ytm-shorts-lockup-view-model') ||
            tag === 'ytd-rich-item-renderer' ||
            tag === 'ytd-video-renderer' ||
            tag === 'ytd-compact-video-renderer' ||
            tag === 'ytd-grid-video-renderer' ||
            tag === 'ytd-playlist-video-renderer' ||
            tag === 'ytd-reel-item-renderer'
          );
        });

        if (!card) return;

        // Check if an authentic 3-dot / action menu button was clicked (never title/rule buttons)
        const isMenuClick = path.some((el) => {
          if (!el || !el.getAttribute) return false;
          const tag = el.tagName?.toLowerCase() || '';
          const cl = el.classList;
          if (
            cl &&
            (cl.contains('yt-alt-title-btn') ||
              cl.contains('yt-regen-title-btn') ||
              cl.contains('yt-channel-rule-btn') ||
              cl.contains('yt-channel-rule-option') ||
              cl.contains('cbShowOriginal') ||
              cl.contains('cbShowOriginalImage'))
          ) {
            return false;
          }
          if (
            tag === 'ytd-menu-renderer' ||
            cl?.contains('yt-lockup-metadata-view-model__menu-button') ||
            cl?.contains('yt-lockup-metadata-view-model-menu-button')
          ) {
            return true;
          }
          const aria = el.getAttribute('aria-label') || '';
          if (/more actions|action menu/i.test(aria)) return true;
          if (
            (tag === 'button' || tag === 'yt-icon-button' || tag === 'button-view-model') &&
            !el.closest('a[href], ytd-thumbnail, yt-thumbnail-view-model, #hover-overlays, #overlays') &&
            Boolean(el.closest('ytd-menu-renderer, .yt-lockup-metadata-view-model__menu-button, #menu, [class*="menu-button"]'))
          ) {
            return true;
          }
          return false;
        });

        // Extract video ID and Title (prefer live href to survive SPA card recycling)
        let videoId = getCardVideoId(card) || card.dataset.ytaisVideoId || '';
        if (!videoId) {
          const link = card.querySelector('a[href*="/watch?v="], a[href*="/shorts/"], a[href*="/live/"]');
          if (link) {
            const href = link.getAttribute('href') || '';
            const matchV = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
            if (matchV) videoId = matchV[1];
            else {
              const matchS = /\/(?:shorts|live)\/([a-zA-Z0-9_-]{8,32})/.exec(href);
              if (matchS) videoId = matchS[1];
            }
          }
        }

        if (
          !shouldTriggerFeedCardMenuPoll({
            hitOwnControl,
            inGuideSidebar,
            isMenuButton: isMenuClick,
            hasVideoId: Boolean(videoId)
          })
        ) {
          return;
        }

        let title = '';
        const titleEl = getCardTitleElement(card) || card.querySelector('#video-title, .yt-lockup-metadata-view-model__title, h3');
        if (titleEl) {
          title = (card._originalTitle || titleEl.getAttribute('title') || getTitleCleanText(titleEl) || '').trim();
        }

        // Poll for popup menu flyout (strictly excluding left sidebar Watch later / guide links)
        if (menuPollTimer) clearInterval(menuPollTimer);
        let ticks = 0;
        menuPollTimer = setInterval(() => {
          ticks++;
          if (ticks > 45) {
            clearInterval(menuPollTimer);
            return;
          }

          const items = Array.from(
            document.querySelectorAll(
              'ytd-menu-service-item-renderer, ytd-menu-navigation-item-renderer, yt-list-item-view-model, tp-yt-paper-item, [role="menuitem"]'
            )
          ).filter((el) => {
            if (!(el.offsetWidth > 0 && el.offsetHeight > 0 && !el.dataset.ytaisItem)) return false;
            if (el.closest(GUIDE_SIDEBAR_SELECTOR)) return false;
            if (el.closest('a[href]') || el.querySelector?.('a[href*="/playlist?list=WL"]')) return false;
            return Boolean(el.closest(POPUP_MENU_CONTAINER_SELECTOR));
          });

          if (!items.length) return;

          let targetItem = null;
          let insertMode = 'after'; // 'after' or 'before'

          for (const it of items) {
            const label = (it.getAttribute('aria-label') || it.textContent || '').slice(0, 60).trim();
            if (CONFIG.savePattern.test(label)) {
              targetItem = it;
              insertMode = 'after';
              break;
            }
          }
          if (!targetItem) {
            for (const it of items) {
              const label = (it.getAttribute('aria-label') || it.textContent || '').slice(0, 60).trim();
              if (CONFIG.downloadPattern.test(label)) {
                targetItem = it;
                insertMode = 'before';
                break;
              }
            }
          }
          if (!targetItem) {
            for (const it of items) {
              const label = (it.getAttribute('aria-label') || it.textContent || '').slice(0, 60).trim();
              if (CONFIG.watchLaterPattern.test(label)) {
                targetItem = it;
                insertMode = 'after';
                break;
              }
            }
          }

          if (targetItem) {
            clearInterval(menuPollTimer);
            injectMenuItem(targetItem, insertMode, { videoId, title });
          }
        }, 60);
      },
      true
    );
  }

  function injectMenuItem(targetSibling, mode, ctx) {
    if (!targetSibling) return;
    if (
      targetSibling.closest?.(GUIDE_SIDEBAR_SELECTOR) ||
      targetSibling.closest?.('a[href]') ||
      !targetSibling.closest?.(POPUP_MENU_CONTAINER_SELECTOR)
    ) {
      return;
    }
    const parent = targetSibling.parentNode;
    if (!parent) return;

    // Remove existing injected items in this menu
    const existing = parent.querySelectorAll('[data-ytais-item]');
    for (const ex of existing) ex.remove();

    const item = h(
      'div',
      {
        role: 'menuitem',
        className: 'ytd-menu-service-item-renderer yt-ai-menu-item',
        'data-ytais-item': 'true',
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          fontSize: CONFIG.menuFontSize,
          fontWeight: '500',
          minHeight: `${CONFIG.menuMinHeight}px`,
          padding: '0 16px',
          cursor: 'pointer',
          color: 'var(--yt-spec-text-primary, #f1f1f1)',
          userSelect: 'none'
        },
        onmouseenter: () => {
          item.style.backgroundColor = 'var(--yt-spec-10-percent-layer, rgba(255,255,255,0.1))';
        },
        onmouseleave: () => {
          item.style.backgroundColor = 'transparent';
        },
        onclick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          // Close flyout
          const active = document.activeElement;
          if (active) {
            active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
          }
          document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true }));
          setTimeout(() => {
            document.body.click();
            openForVideo(ctx);
          }, 150);
        }
      },
      iconSparkle(26),
      h('span', {}, CONFIG.menuLabel)
    );

    if (mode === 'before') {
      parent.insertBefore(item, targetSibling);
    } else {
      parent.insertBefore(item, targetSibling.nextSibling);
    }
  }
