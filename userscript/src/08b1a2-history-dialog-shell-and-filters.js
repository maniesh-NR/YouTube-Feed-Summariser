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
    const listState = {
      currentFilteredItems: [],
      renderedCards: [],
      activeKeyboardIdx: 0,
      lastFilterSig: ''
    };
    const tagShortLabelMap = new Map(HISTORY_FILTER_TAGS.map((t) => [t.id, t.shortLabel]));
    const dateFormatter = typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function'
      ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      : null;

    const HISTORY_MODE_TABS = [
      { id: 'all', label: 'All' },
      { id: 'summary', label: 'Summary' },
      { id: 'transcript', label: 'Transcript' },
      { id: 'podcast', label: 'Podcast' }
    ];

    let renderList = () => {};
    const {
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
    } = buildHistoryDialogFilterControls({
      filterState,
      selectedIds,
      listState,
      HISTORY_MODE_TABS,
      closeBtn,
      onRenderList: (...args) => renderList(...args)
    });

    box.appendChild(searchBar);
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
      const bulk = resolveHistoryBulkTargets(listState.currentFilteredItems, Array.from(selectedIds));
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
      const cards = listState.renderedCards;
      if (!cards.length) {
        searchInput.removeAttribute('aria-activedescendant');
        return;
      }
      if (listState.activeKeyboardIdx < 0 || listState.activeKeyboardIdx >= cards.length) {
        listState.activeKeyboardIdx = 0;
      }
      for (let idx = 0; idx < cards.length; idx++) {
        const card = cards[idx];
        const isAct = idx === listState.activeKeyboardIdx;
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
        if (listState.currentFilteredItems.length === 0) return true;
        listState.activeKeyboardIdx = stepHistorySelectionIndex(
          listState.activeKeyboardIdx,
          listState.currentFilteredItems.length,
          action.delta
        );
        syncActiveHistoryCardHighlight(true);
        return true;
      }
      if (action.action === 'activate') {
        const targetItem =
          listState.activeKeyboardIdx >= 0 && listState.activeKeyboardIdx < listState.currentFilteredItems.length
            ? listState.currentFilteredItems[listState.activeKeyboardIdx]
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

    renderList = createHistoryDialogListRenderer({
      filterState,
      selectedIds,
      listState,
      tagShortLabelMap,
      dateFormatter,
      HISTORY_MODE_TABS,
      searchInput,
      searchClearBtn,
      searchCountEl,
      listContainer,
      modeBtns,
      tagBtns,
      personaOptions,
      personaSelect,
      sortSelect,
      resetFiltersBtn,
      subtitle,
      selectionBar,
      selectAllBtn,
      selectedCountEl,
      clearSelectionBtn,
      bulkDeleteBtn,
      batchCountEl,
      batchMdBtn,
      batchJsonBtn,
      batchCopyBtn,
      clearAllBtn,
      syncActiveHistoryCardHighlight,
      closeHistory
    });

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
