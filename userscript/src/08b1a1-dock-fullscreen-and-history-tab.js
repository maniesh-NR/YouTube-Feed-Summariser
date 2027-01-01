  // --- PREVIOUS SUMMARIES & HISTORY DIALOG (SHELL & FULLSCREEN DOCK SYNC) ---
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

  function buildHistoryDialogFilterControls({ filterState, selectedIds, listState, HISTORY_MODE_TABS, closeBtn, onRenderList }) {
    const searchBar = h('div', { className: 'yt-history-search-bar' });
    const searchInput = h('input', {
      type: 'text',
      className: 'yt-history-search-input',
      placeholder: 'Search summaries, titles, transcripts, or Q&A…',
      'aria-label': 'Search saved summary history',
      'aria-controls': 'yt-us-history-listbox',
      onkeydown: (e) => {
        if (e.key === 'Escape' && searchInput.value) {
          e.preventDefault();
          e.stopPropagation();
          clearHistorySearchInput();
        }
      }
    });
    function clearHistorySearchInput() {
      searchInput.value = '';
      filterState.query = '';
      onRenderList();
      if (typeof searchInput.focus === 'function') {
        try { searchInput.focus(); } catch (_) {}
      }
    }
    searchInput._ytaisClearSearch = clearHistorySearchInput;
    const searchClearBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-history-search-clear-btn',
        'data-testid': 'history-search-clear-btn',
        'aria-label': 'Clear history search',
        'aria-keyshortcuts': 'Escape',
        title: 'Clear search (Esc)',
        style: 'display:none;',
        onclick: () => clearHistorySearchInput()
      },
      '×'
    );
    const searchCountEl = h('span', {
      className: 'yt-history-search-count',
      'data-testid': 'history-search-count',
      'aria-live': 'polite'
    }, '0 saved');
    searchBar.appendChild(searchInput);
    searchBar.appendChild(searchClearBtn);
    searchBar.appendChild(searchCountEl);

    const filterBar = h('div', { className: 'yt-history-filter-bar' });
    const modeRow = h('div', { className: 'yt-history-mode-row', role: 'group', 'aria-label': 'Filter history by mode' });
    const modeBtns = new Map();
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
            onRenderList();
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
            onRenderList();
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
          onRenderList();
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

    const sortSelect = h(
      'select',
      {
        className: 'yt-select yt-history-sort-select',
        'data-testid': 'history-sort-select',
        'aria-label': 'Sort history entries',
        onchange: (e) => {
          filterState.sortBy = normalizeHistorySortOrder(e.target.value);
          onRenderList();
        }
      },
      ...HISTORY_SORT_OPTIONS.map((opt) => h('option', { value: opt.id }, opt.label))
    );
    tagRow.appendChild(sortSelect);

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
          filterState.sortBy = 'newest';
          personaSelect.value = 'all';
          sortSelect.value = 'newest';
          onRenderList();
        }
      },
      'Reset'
    );
    tagRow.appendChild(resetFiltersBtn);

    const selectionBar = h('div', { className: 'yt-history-selection-bar', style: 'display:none' });
    const selectionLeft = h('div', { className: 'yt-history-selection-left' });
    const selectAllBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-select-all-btn',
        'data-history-select-all': 'true',
        onclick: () => {
          if (listState.currentFilteredItems.length === 0) return;
          const allSelected = listState.currentFilteredItems.every((it) => selectedIds.has(it.videoId));
          if (allSelected) {
            for (const it of listState.currentFilteredItems) {
              selectedIds.delete(it.videoId);
            }
          } else {
            for (const it of listState.currentFilteredItems) {
              if (it.videoId) selectedIds.add(it.videoId);
            }
          }
          onRenderList();
        }
      },
      'Select All'
    );
    const selectedCountEl = h('span', { className: 'yt-history-selected-count', style: 'display:none' });
    const clearSelectionBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-clear-selection-btn',
        style: 'display:none',
        onclick: () => {
          selectedIds.clear();
          onRenderList();
        }
      },
      'Clear Selection'
    );
    selectionLeft.appendChild(selectAllBtn);
    selectionLeft.appendChild(selectedCountEl);
    selectionLeft.appendChild(clearSelectionBtn);

    const bulkDeleteBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-del-btn yt-history-bulk-delete-btn',
        style: 'display:none',
        onclick: async () => {
          const bulk = resolveHistoryBulkTargets(listState.currentFilteredItems, Array.from(selectedIds));
          if (bulk.mode !== 'selected' || bulk.targets.length === 0) return;
          const targetIds = bulk.targets.map((it) => it.videoId).filter(Boolean);
          const count = targetIds.length;
          const confirmed = await showShadowConfirmDialog({
            title: 'Delete Selected Summaries?',
            message: `Delete ${count} selected saved summar${count === 1 ? 'y' : 'ies'}? Open windows will remain.`,
            confirmLabel: `Delete (${count})`,
            cancelLabel: 'Cancel',
            danger: true,
            triggerEl: bulkDeleteBtn,
            afterConfirmFocusEl: closeBtn
          });
          if (!confirmed) return;
          for (const vid of targetIds) {
            deleteCachedVideo(vid);
            selectedIds.delete(vid);
          }
          updateDockHistoryTab();
          onRenderList(searchInput.value || '');
          const msg = `Removed ${count} selected summar${count === 1 ? 'y' : 'ies'} from history`;
          showGlobalToast(msg);
          announceLive(msg);
        }
      },
      iconTrash(12),
      h('span', { className: 'yt-history-bulk-delete-label' }, 'Delete Selected (0)')
    );
    selectionBar.appendChild(selectionLeft);
    selectionBar.appendChild(bulkDeleteBtn);

    filterBar.appendChild(modeRow);
    filterBar.appendChild(tagRow);
    filterBar.appendChild(selectionBar);

    return {
      searchBar,
      searchInput,
      searchClearBtn,
      searchCountEl,
      filterBar,
      modeBtns,
      tagBtns,
      personaOptions,
      personaSelect,
      sortSelect,
      resetFiltersBtn,
      selectionBar,
      selectAllBtn,
      selectedCountEl,
      clearSelectionBtn,
      bulkDeleteBtn
    };
  }
