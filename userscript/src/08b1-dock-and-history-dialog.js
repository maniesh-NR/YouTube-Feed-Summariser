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
        width: Math.min(760, vp.width - 32),
        height: Math.min(640, vp.height - 96),
        left: Math.round((vp.width - Math.min(760, vp.width - 32)) / 2),
        top: Math.max(24, Math.round((vp.height - Math.min(640, vp.height - 96)) / 2) - 12)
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
    let batchStatusTimer = null;
    let closed = false;
    const closeHistory = (closeOpts = {}) => {
      if (closed) return;
      closed = true;
      if (batchStatusTimer) {
        clearTimeout(batchStatusTimer);
        batchStatusTimer = null;
      }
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

    // Search / Filter / Selection state
    const filterState = {
      query: '',
      mode: 'all',
      persona: 'all',
      tags: [],
      sortBy: 'newest'
    };
    const selectedIds = new Set();
    let currentFilteredItems = [];
    let renderedCards = [];
    let activeKeyboardIdx = 0;
    let lastFilterSig = '';
    const tagShortLabelMap = new Map(HISTORY_FILTER_TAGS.map((t) => [t.id, t.shortLabel]));
    const dateFormatter = typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function'
      ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      : null;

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
      { id: 'transcript', label: 'Transcript' },
      { id: 'podcast', label: 'Podcast' }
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

    const sortSelect = h(
      'select',
      {
        className: 'yt-select yt-history-sort-select',
        'data-testid': 'history-sort-select',
        'aria-label': 'Sort history entries',
        onchange: (e) => {
          filterState.sortBy = normalizeHistorySortOrder(e.target.value);
          renderList();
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
          renderList();
        }
      },
      'Reset'
    );
    tagRow.appendChild(resetFiltersBtn);

    // Multi-select & bulk delete toolbar
    const selectionBar = h('div', { className: 'yt-history-selection-bar', style: 'display:none' });
    const selectionLeft = h('div', { className: 'yt-history-selection-left' });
    const selectAllBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-select-all-btn',
        'data-history-select-all': 'true',
        onclick: () => {
          if (currentFilteredItems.length === 0) return;
          const allSelected = currentFilteredItems.every((it) => selectedIds.has(it.videoId));
          if (allSelected) {
            for (const it of currentFilteredItems) {
              selectedIds.delete(it.videoId);
            }
          } else {
            for (const it of currentFilteredItems) {
              if (it.videoId) selectedIds.add(it.videoId);
            }
          }
          renderList();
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
          renderList();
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
          const bulk = resolveHistoryBulkTargets(currentFilteredItems, Array.from(selectedIds));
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
          renderList(searchInput.value || '');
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
    box.appendChild(filterBar);

    // List container
    const listContainer = h('div', { id: 'yt-us-history-listbox', className: 'yt-history-list' });
    box.appendChild(listContainer);

    // Batch Export Bar
    const batchBar = h('div', { className: 'yt-history-batch-bar' });
    const batchSummaryWrap = h('div', { className: 'yt-history-batch-summary' });
    const batchCountEl = h('span', { className: 'yt-history-batch-count' }, '0 saved');
    const batchStatusEl = h('span', { className: 'yt-history-batch-status', style: 'display:none' });
    batchSummaryWrap.appendChild(batchCountEl);
    batchSummaryWrap.appendChild(batchStatusEl);

    const setBatchStatus = (msg) => {
      batchStatusEl.textContent = msg;
      batchStatusEl.style.display = msg ? '' : 'none';
      if (batchStatusTimer) clearTimeout(batchStatusTimer);
      batchStatusTimer = setTimeout(() => {
        batchStatusEl.textContent = '';
        batchStatusEl.style.display = 'none';
      }, 2600);
    };

    const runBatchExport = async (format) => {
      const bulk = resolveHistoryBulkTargets(currentFilteredItems, Array.from(selectedIds));
      if (!bulk.targets.length) return;
      const res = await exportHistoryBatch(format, bulk.targets, filterState.query, bulk.mode);
      if (format === 'md') {
        setBatchStatus(`Exported ${bulk.targets.length} as .md`);
      } else if (format === 'json') {
        setBatchStatus(`Exported ${bulk.targets.length} as .json`);
      } else {
        setBatchStatus(res?.ok ? `Copied ${bulk.targets.length} (.md)` : 'Clipboard blocked; use Export (.md)');
      }
    };

    const batchBtnsWrap = h('div', { className: 'yt-history-batch-actions' });
    const batchMdBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-batch-btn yt-history-batch-export-md-btn',
        title: 'Download selected or matching summaries as a single Obsidian Markdown bundle (.md)',
        onclick: () => runBatchExport('md')
      },
      iconExport(12),
      h('span', { className: 'yt-history-batch-md-label' }, 'Export (.md)')
    );
    const batchJsonBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-batch-btn yt-history-batch-export-json-btn',
        title: 'Download selected or matching summaries as structured JSON (.json)',
        onclick: () => runBatchExport('json')
      },
      iconFileText(12),
      h('span', {}, 'Export (.json)')
    );
    const batchCopyBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-batch-btn yt-history-batch-copy-md-btn',
        title: 'Copy selected or matching summaries Markdown bundle to clipboard',
        onclick: () => runBatchExport('copy_md')
      },
      iconCopy(12),
      h('span', {}, 'Copy (.md)')
    );
    batchBtnsWrap.appendChild(batchMdBtn);
    batchBtnsWrap.appendChild(batchJsonBtn);
    batchBtnsWrap.appendChild(batchCopyBtn);
    batchBar.appendChild(batchSummaryWrap);
    batchBar.appendChild(batchBtnsWrap);
    box.appendChild(batchBar);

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
          selectedIds.clear();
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
    const kbdHint = h('span', { className: 'yt-history-kbd-hint' }, '↑/↓ navigate · Enter open');
    const doneBtn = h('button', { className: 'yt-primary-btn', onclick: () => closeHistory() }, 'Close');
    footer.appendChild(clearAllBtn);
    footer.appendChild(visSelect);
    footer.appendChild(kbdHint);
    footer.appendChild(h('div', { className: 'yt-spacer' }));
    footer.appendChild(doneBtn);
    box.appendChild(footer);

    function syncActiveHistoryCardHighlight(shouldScroll) {
      if (!renderedCards.length) {
        searchInput.removeAttribute('aria-activedescendant');
        return;
      }
      if (activeKeyboardIdx < 0 || activeKeyboardIdx >= renderedCards.length) {
        activeKeyboardIdx = 0;
      }
      for (let idx = 0; idx < renderedCards.length; idx++) {
        const card = renderedCards[idx];
        const isAct = idx === activeKeyboardIdx;
        card.classList.toggle('is-keyboard-active', isAct);
        card.setAttribute('data-history-keyboard-active', isAct ? 'true' : 'false');
        if (isAct) {
          if (card.id) searchInput.setAttribute('aria-activedescendant', card.id);
          if (shouldScroll && typeof card.scrollIntoView === 'function') {
            try {
              card.scrollIntoView({ block: 'nearest' });
            } catch (_) {}
          }
        }
      }
    }

    function handleHistoryBoxKeyDown(e) {
      if (!e || e._ytaisHistoryHandled) return false;
      const targetEl = e.target && e.target.nodeType === 1 ? e.target : getDeepActiveElement();
      const action = resolveHistoryKeyboardNavAction({
        key: e.key,
        ctrlKey: Boolean(e.ctrlKey),
        metaKey: Boolean(e.metaKey),
        altKey: Boolean(e.altKey),
        shiftKey: Boolean(e.shiftKey),
        isComposing: Boolean(e.isComposing),
        defaultPrevented: Boolean(e.defaultPrevented),
        targetTagName: targetEl?.tagName || '',
        targetInputType: targetEl?.type || '',
        isGripOrResizeTarget: Boolean(targetEl?.closest?.('.yt-win-drag-grip, .yt-resize-handle'))
      });
      if (action.action === 'move') {
        e._ytaisHistoryHandled = true;
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        if (currentFilteredItems.length === 0) return true;
        activeKeyboardIdx = stepHistorySelectionIndex(
          activeKeyboardIdx,
          currentFilteredItems.length,
          action.delta
        );
        syncActiveHistoryCardHighlight(true);
        return true;
      }
      if (action.action === 'activate') {
        const targetItem =
          activeKeyboardIdx >= 0 && activeKeyboardIdx < currentFilteredItems.length
            ? currentFilteredItems[activeKeyboardIdx]
            : null;
        if (!targetItem) return false;
        e._ytaisHistoryHandled = true;
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        closeHistory({ skipRestoreFocus: true });
        openForVideo({ videoId: targetItem.videoId, title: targetItem.title, mode: targetItem.mode });
        return true;
      }
      return false;
    }

    box.addEventListener('keydown', handleHistoryBoxKeyDown);
    scrim._ytaisHandleKeydown = handleHistoryBoxKeyDown;

    function renderList(explicitQuery) {
      if (typeof explicitQuery === 'string') {
        filterState.query = explicitQuery;
      } else {
        filterState.query = searchInput.value || '';
      }

      clearEl(listContainer);
      const allItems = getAllCachedSummaries();
      const allIdSet = new Set(allItems.map((it) => it.videoId).filter(Boolean));
      for (const sid of Array.from(selectedIds)) {
        if (!allIdSet.has(sid)) selectedIds.delete(sid);
      }

      const pinnedIds = getPinnedHistoryIds();
      const counts = computeHistoryFacetCounts(allItems);
      const baseFiltered = filterHistoryItems(allItems, filterState);
      const filteredEntries = sortHistoryEntriesWithPins(baseFiltered, pinnedIds, {
        sortBy: filterState.sortBy,
        hasQuery: Boolean(String(filterState.query || '').trim())
      });
      currentFilteredItems = filteredEntries.map((entry) => entry.item);
      renderedCards = [];
      const curSig = `${String(filterState.query || '').trim().toLowerCase()}|${filterState.mode}|${filterState.persona}|${filterState.tags.join(',')}|${filterState.sortBy}`;
      if (currentFilteredItems.length === 0) {
        activeKeyboardIdx = -1;
        lastFilterSig = curSig;
      } else if (curSig !== lastFilterSig) {
        lastFilterSig = curSig;
        activeKeyboardIdx = 0;
      } else if (activeKeyboardIdx < 0) {
        activeKeyboardIdx = 0;
      } else if (activeKeyboardIdx >= currentFilteredItems.length) {
        activeKeyboardIdx = currentFilteredItems.length - 1;
      }
      const activeFilters = hasActiveHistoryFilters(filterState);
      sortSelect.value = normalizeHistorySortOrder(filterState.sortBy);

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

      const bulkInfo = resolveHistoryBulkTargets(currentFilteredItems, Array.from(selectedIds));
      const allVisibleSelected =
        currentFilteredItems.length > 0 && currentFilteredItems.every((it) => selectedIds.has(it.videoId));

      selectionBar.style.display = currentFilteredItems.length > 0 ? '' : 'none';
      selectAllBtn.textContent = allVisibleSelected ? 'Deselect All' : `Select All (${currentFilteredItems.length})`;
      selectedCountEl.textContent = `${bulkInfo.selectedCount} selected`;
      selectedCountEl.style.display = bulkInfo.selectedCount > 0 ? '' : 'none';
      clearSelectionBtn.style.display = bulkInfo.selectedCount > 0 ? '' : 'none';
      bulkDeleteBtn.style.display = bulkInfo.selectedCount > 0 ? '' : 'none';
      const bulkDeleteLabelEl = bulkDeleteBtn.querySelector('.yt-history-bulk-delete-label');
      if (bulkDeleteLabelEl) {
        bulkDeleteLabelEl.textContent = `Delete Selected (${bulkInfo.selectedCount})`;
      }

      batchCountEl.textContent =
        bulkInfo.selectedCount > 0
          ? `${bulkInfo.selectedCount} selected (of ${currentFilteredItems.length})`
          : activeFilters
          ? `${currentFilteredItems.length} matched`
          : `${currentFilteredItems.length} saved`;
      const batchMdLabelEl = batchMdBtn.querySelector('.yt-history-batch-md-label');
      if (batchMdLabelEl) {
        batchMdLabelEl.textContent =
          bulkInfo.selectedCount > 0
            ? `Export Selected (${bulkInfo.selectedCount}) (.md)`
            : activeFilters
            ? 'Export Filtered (.md)'
            : 'Export (.md)';
      }
      const noTargets = bulkInfo.targets.length === 0;
      batchMdBtn.disabled = noTargets;
      batchJsonBtn.disabled = noTargets;
      batchCopyBtn.disabled = noTargets;
      clearAllBtn.disabled = allItems.length === 0;

      if (filteredEntries.length === 0) {
        syncActiveHistoryCardHighlight(false);
        const rawQ = String(filterState.query || '').trim();
        const empty = h(
          'div',
          { className: 'yt-history-empty' },
          h(
            'div',
            {},
            activeFilters
              ? rawQ
                ? `No previous summaries match "${filterState.query}".`
                : 'No previous summaries match the active filters.'
              : 'No previous summaries yet. Videos you summarize will be saved here so you can access them even after closing the window.'
          ),
          activeFilters
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'yt-sec-btn yt-history-empty-reset-btn',
                  style: 'margin-top:8px;',
                  onclick: () => {
                    searchInput.value = '';
                    filterState.query = '';
                    filterState.mode = 'all';
                    filterState.persona = 'all';
                    filterState.tags = [];
                    filterState.sortBy = 'newest';
                    personaSelect.value = 'all';
                    sortSelect.value = 'newest';
                    renderList();
                  }
                },
                'Clear active filters'
              )
            : null
        );
        listContainer.appendChild(empty);
        return;
      }

      for (let entryIdx = 0; entryIdx < filteredEntries.length; entryIdx++) {
        const entry = filteredEntries[entryIdx];
        const item = entry.item;
        const isPinned = Boolean(entry.pinned);
        const isKeyboardActive = entryIdx === activeKeyboardIdx;
        const card = h('div', {
          id: `yt-us-history-card-${item.videoId}`,
          className: `yt-history-card${isPinned ? ' is-pinned' : ''}${isKeyboardActive ? ' is-keyboard-active' : ''}`,
          'data-history-card-id': item.videoId,
          'data-history-pinned': isPinned ? 'true' : 'false',
          'data-history-keyboard-active': isKeyboardActive ? 'true' : 'false'
        });

        const selectCheckbox = h('input', {
          type: 'checkbox',
          className: 'yt-history-select-checkbox',
          'data-history-select': item.videoId,
          'aria-label': `Select ${item.title}`,
          checked: selectedIds.has(item.videoId),
          onchange: () => {
            if (selectCheckbox.checked) selectedIds.add(item.videoId);
            else selectedIds.delete(item.videoId);
            renderList();
          }
        });
        card.appendChild(selectCheckbox);

        // Left: Thumbnail preview
        const thumbWrap = h(
          'div',
          {
            className: 'yt-history-thumb-wrap',
            onclick: () => {
              closeHistory({ skipRestoreFocus: true });
              openForVideo({ videoId: item.videoId, title: item.title, mode: item.mode });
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
        if (isPinned) {
          metaRow.appendChild(
            h(
              'span',
              { className: 'yt-history-pinned-badge', 'data-history-pinned-badge': item.videoId },
              iconPin(10, true),
              h('span', {}, 'Pinned')
            )
          );
        }
        metaRow.appendChild(
          h(
            'span',
            { className: 'yt-history-badge mode' },
            item.mode === 'transcript' ? 'Transcript' : item.mode === 'podcast' ? 'Podcast' : 'Summary'
          )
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
              ? dateFormatter
                ? dateFormatter.format(tsDate)
                : tsDate.toLocaleString()
              : ''
          )
        );
        for (const tagId of entry.tags) {
          metaRow.appendChild(
            h(
              'span',
              { className: 'yt-history-trait-badge', 'data-history-card-tag': tagId },
              tagShortLabelMap.get(tagId) || tagId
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
        const pinBtn = h(
          'button',
          {
            type: 'button',
            className: `yt-sec-btn yt-history-pin-btn${isPinned ? ' is-pinned' : ''}`,
            'data-history-pin-btn': item.videoId,
            'aria-pressed': isPinned ? 'true' : 'false',
            title: isPinned ? 'Unpin from top' : 'Pin to top',
            'aria-label': isPinned ? `Unpin ${item.title}` : `Pin ${item.title} to top`,
            onclick: () => {
              const res = togglePinnedHistoryVideoId(item.videoId);
              renderList();
              announceLive(res.pinned ? `Pinned ${item.title}` : `Unpinned ${item.title}`);
            }
          },
          iconPin(13, isPinned)
        );
        const reopenBtn = h(
          'button',
          {
            className: 'yt-primary-btn yt-history-reopen-btn',
            title: 'Re-open this summary in dock',
            onclick: () => {
              closeHistory({ skipRestoreFocus: true });
              openForVideo({ videoId: item.videoId, title: item.title, mode: item.mode });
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
              selectedIds.delete(item.videoId);
              deleteCachedVideo(item.videoId);
              updateDockHistoryTab();
              renderList(searchInput.value);
            }
          },
          iconClose(12)
        );

        actionsCol.appendChild(pinBtn);
        actionsCol.appendChild(reopenBtn);
        actionsCol.appendChild(openVideoBtn);
        actionsCol.appendChild(delBtn);

        card.appendChild(thumbWrap);
        card.appendChild(infoCol);
        card.appendChild(actionsCol);
        renderedCards.push(card);
        listContainer.appendChild(card);
      }
      syncActiveHistoryCardHighlight(false);
    }

    scrim._ytaisRefresh = () => renderList(searchInput.value || '');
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
