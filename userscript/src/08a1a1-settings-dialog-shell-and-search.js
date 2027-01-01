  // --- SETTINGS & CONTROL CENTER DIALOG (Movable, 8-Dir Resizable & Theme-Synced) ---
  function openSettingsDialog(onClose = null, options = {}) {
    ensureHostAndShadow();
    const prevOpenerEl = options?.openerEl !== undefined ? options.openerEl : getDeepActiveElement();
    const existing = modalsContainer?.querySelector('.yt-key-dialog-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') existing._ytaisClose({ skipRestoreFocus: true });
      else {
        if (typeof existing._ytaisCleanup === 'function') existing._ytaisCleanup();
        existing.remove();
      }
    }

    const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
    const savedBounds = getLastSettingsBounds();
    const defaultW = Math.min(720, Math.max(360, vp.width - 32));
    const defaultH = Math.min(680, Math.max(360, vp.height - 88));
    const initBounds = clampWindowBounds(
      savedBounds || {
        left: Math.max(12, Math.round((vp.width - defaultW) / 2)),
        top: Math.max(16, Math.round((vp.height - defaultH) / 2) - 8),
        width: defaultW,
        height: defaultH
      },
      vp,
      360,
      340
    );

    const scrim = h('div', {
      className: 'yt-modal-scrim yt-floating-scrim yt-key-dialog-scrim yt-settings-dialog-scrim',
      onclick: (e) => {
        if (e.target === scrim) closeDialog();
      }
    });

    let cleanupInteractions = null;
    let overlayReg = null;
    let closed = false;
    function closeDialog(closeOpts = {}) {
      if (closed) return;
      closed = true;
      closeActiveConfirmDialog(false);
      if (cleanupInteractions) cleanupInteractions();
      if (overlayReg) overlayReg.unregister({ skipRestoreFocus: Boolean(closeOpts?.skipRestoreFocus) });
      scrim.remove();
      if (onClose) onClose();
    }
    scrim._ytaisClose = closeDialog;

    const box = h('div', {
      className: 'yt-key-dialog-box yt-floating-window yt-settings-dialog-box',
      tabindex: '-1',
      style: `left:${initBounds.left}px;top:${initBounds.top}px;width:${initBounds.width}px;height:${initBounds.height}px;`,
      onwheel: (e) => e.stopPropagation()
    });

    const header = h('div', {
      className: 'yt-win-header yt-dialog-header',
      title: 'Drag header or press Arrow keys on grip to move Settings'
    });
    const dragGrip = h(
      'button',
      {
        type: 'button',
        className: 'yt-win-drag-grip',
        tabindex: '0',
        'aria-label': 'Move Settings window with arrow keys',
        title: 'Drag or press Arrow keys to move Settings window'
      },
      iconDragGrip(16)
    );
    const titleCol = h('div', { className: 'yt-win-title-col' });
    titleCol.appendChild(h('h3', { className: 'yt-win-title', style: 'margin:0;font-size:15px;' }, 'Settings & Control Center'));
    titleCol.appendChild(
      h('div', { className: 'yt-win-status-line' }, 'Appearance, summaries, video titles, podcast, transcript/TTS & history dock')
    );

    const headerBtns = h('div', { className: 'yt-win-header-btns' });
    let transferCardEl = null;
    const jumpExportBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-jump-export-import-btn',
        'data-setting': 'jump-export-import-btn',
        title: 'Jump to Export & Import Settings',
        onclick: () => {
          applyCategoryFilter('keys');
          if (transferCardEl && typeof transferCardEl.scrollIntoView === 'function') {
            setTimeout(() => transferCardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 20);
          }
        }
      },
      'Export / Import'
    );
    const resetAllBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-reset-all-settings-btn',
        title: 'Reset all Settings to factory defaults',
        onclick: () => {
          resetAllSettings();
          showGlobalToast('All settings reset to defaults');
          announceLive('All settings reset to defaults');
          closeDialog({ skipRestoreFocus: true });
          openSettingsDialog(onClose, { openerEl: prevOpenerEl });
        }
      },
      'Reset All'
    );
    const closeBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-win-btn yt-win-close-btn',
        title: 'Close settings',
        'aria-label': 'Close settings',
        onclick: () => closeDialog()
      },
      iconClose(20)
    );
    headerBtns.appendChild(jumpExportBtn);
    headerBtns.appendChild(resetAllBtn);
    headerBtns.appendChild(closeBtn);
    header.appendChild(dragGrip);
    header.appendChild(titleCol);
    header.appendChild(headerBtns);
    box.appendChild(header);

    // Category Filter Tabs (default 'all' so every control is mounted & immediately interactive)
    const CATEGORIES = [
      { id: 'all', label: 'All Settings' },
      { id: 'appearance', label: 'Appearance' },
      { id: 'summaries', label: 'Summaries' },
      { id: 'titles', label: 'Video Titles' },
      { id: 'podcast', label: 'Podcast' },
      { id: 'transcript_tts', label: 'Transcript & TTS' },
      { id: 'history', label: 'History & Dock' },
      { id: 'keys', label: 'Keys & Models' }
    ];
    let activeCat = 'all';
    let settingsSearchQuery = '';
    const sectionEls = [];

    const searchRow = h('div', { className: 'yt-settings-search-row' });
    const searchInput = h('input', {
      type: 'text',
      className: 'yt-settings-search-input',
      placeholder: 'Search settings (e.g. theme, template, dearrow, voice, api key)…',
      'aria-label': 'Search settings',
      'data-testid': 'settings-search-input',
      onkeydown: (e) => {
        if (e.key === 'Escape' && String(searchInput.value || '').trim().length > 0) {
          e.preventDefault();
          e.stopPropagation();
          clearSettingsSearch();
        }
      }
    });
    const searchClearBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-settings-search-clear-btn',
        'data-testid': 'settings-search-clear-btn',
        'aria-label': 'Clear settings search',
        'aria-keyshortcuts': 'Escape',
        title: 'Clear search (Esc)',
        style: 'display:none;',
        onclick: () => clearSettingsSearch()
      },
      '×'
    );
    const searchCountEl = h('span', {
      className: 'yt-settings-search-count',
      'data-testid': 'settings-search-count',
      'aria-live': 'polite'
    });
    searchRow.appendChild(searchInput);
    searchRow.appendChild(searchClearBtn);
    searchRow.appendChild(searchCountEl);
    box.appendChild(searchRow);

    const searchEmptyMsg = h('div', {}, 'No settings sections match your search.');
    const searchEmptyClearBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn',
        onclick: () => clearSettingsSearch()
      },
      'Clear search'
    );
    const searchEmptyEl = h(
      'div',
      {
        className: 'yt-settings-search-empty',
        role: 'status',
        style: 'display:none;'
      },
      searchEmptyMsg,
      searchEmptyClearBtn
    );

    const tabsBar = h('div', {
      className: 'yt-settings-tabs',
      role: 'tablist',
      'aria-label': 'Settings categories'
    });
    let scrollBody = null;

    function clearSettingsSearch() {
      settingsSearchQuery = '';
      searchInput.value = '';
      applyCategoryFilter(activeCat);
      if (typeof searchInput.focus === 'function') {
        try { searchInput.focus(); } catch (_) {}
      }
    }

    searchInput._ytaisClearSearch = clearSettingsSearch;

    function extractSettingsNodeSearchText(el) {
      if (!el) return '';
      const attrs = [];
      for (const k of ['placeholder', 'aria-label', 'title']) {
        const v = el.getAttribute?.(k);
        if (v) attrs.push(v);
      }
      const descendants = el.querySelectorAll
        ? el.querySelectorAll('input[placeholder], input[aria-label], select[aria-label], button[aria-label], button[title]')
        : [];
      for (const d of descendants) {
        for (const k of ['placeholder', 'aria-label', 'title']) {
          const v = d.getAttribute?.(k);
          if (v) attrs.push(v);
        }
      }
      return `${el.textContent || ''} ${attrs.join(' ')}`;
    }

    function setSettingsElHighlight(el, rawQ) {
      if (!el) return;
      if (el._ytaisOrigText === undefined) el._ytaisOrigText = el.textContent || '';
      const orig = el._ytaisOrigText;
      const segs = rawQ ? splitTextByHighlightTokens(orig, rawQ) : [];
      if (!segs.some((s) => s.match)) {
        clearEl(el);
        el.textContent = orig;
        return;
      }
      clearEl(el);
      for (const s of segs) {
        if (s.match) {
          el.appendChild(h('mark', { className: 'yt-shortcuts-mark yt-settings-mark', 'data-testid': 'settings-search-highlight' }, s.text));
        } else {
          el.appendChild(document.createTextNode(s.text));
        }
      }
    }

    function applyCategoryFilter(catId) {
      activeCat = catId;
      for (const btn of tabsBar.querySelectorAll('.yt-settings-tab')) {
        const isAct = btn.getAttribute('data-settings-tab') === catId;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
        btn.setAttribute('tabindex', isAct ? '0' : '-1');
      }
      const tokens = tokenizeSettingsSearch(settingsSearchQuery);
      const isSearching = tokens.length > 0;
      searchClearBtn.style.display = searchInput.value.length > 0 ? 'inline-flex' : 'none';
      searchCountEl.classList?.toggle?.('active', isSearching);
      if (!isSearching) {
        for (const sec of sectionEls) {
          const secCat = sec.getAttribute('data-settings-cat');
          sec.style.display = catId === 'all' || secCat === catId ? 'flex' : 'none';
          for (const hiddenEl of sec.querySelectorAll('.yt-settings-search-hidden')) {
            hiddenEl.classList.remove('yt-settings-search-hidden');
          }
          for (const lbl of sec.querySelectorAll('.yt-settings-group-title, .yt-setting-label')) {
            setSettingsElHighlight(lbl, '');
          }
        }
        searchEmptyEl.style.display = 'none';
        searchCountEl.textContent = formatSettingsSearchSummary({
          isSearching: false,
          sectionCount: sectionEls.length,
          matchedRowCount: 0
        });
      } else {
        let visibleSections = 0;
        let totalMatchedRows = 0;
        for (const sec of sectionEls) {
          const secCat = sec.getAttribute('data-settings-cat') || '';
          const children = Array.from(sec.children || []);
          let headerText = '';
          const rowEls = [];
          for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (child.classList?.contains('yt-settings-group-title')) {
              headerText = child._ytaisOrigText !== undefined ? child._ytaisOrigText : (child.textContent || '');
              continue;
            }
            rowEls.push(child);
          }
          const categoryText = `${SETTINGS_CATEGORY_SEARCH_KEYWORDS[secCat] || ''} ${headerText}`;
          const rowTexts = rowEls.map((el) => extractSettingsNodeSearchText(el));
          const res = evaluateSettingsSectionSearch(categoryText, rowTexts, settingsSearchQuery);
          sec.style.display = res.showSection ? 'flex' : 'none';
          const visibleSet = new Set(res.visibleRowIndices);
          for (let i = 0; i < rowEls.length; i++) {
            const showRow = res.showSection && visibleSet.has(i);
            rowEls[i].classList.toggle('yt-settings-search-hidden', !showRow);
          }
          for (const lbl of sec.querySelectorAll('.yt-settings-group-title, .yt-setting-label')) {
            setSettingsElHighlight(lbl, res.showSection ? settingsSearchQuery : '');
          }
          if (res.showSection) {
            visibleSections += 1;
            totalMatchedRows += res.matchedRowCount;
          }
        }
        searchCountEl.textContent = formatSettingsSearchSummary({
          isSearching: true,
          sectionCount: visibleSections,
          matchedRowCount: totalMatchedRows
        });
        if (visibleSections === 0) {
          searchEmptyMsg.textContent = `No settings match "${settingsSearchQuery}".`;
          searchEmptyEl.style.display = 'flex';
        } else {
          searchEmptyEl.style.display = 'none';
        }
      }
      if (scrollBody) scrollBody.scrollTop = 0;
    }

    searchInput.addEventListener('input', (e) => {
      settingsSearchQuery = e.target.value;
      applyCategoryFilter(activeCat);
    });

    CATEGORIES.forEach((c, idx) => {
      tabsBar.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            className: `yt-settings-tab ${c.id === 'all' ? 'active' : ''}`,
            'data-settings-tab': c.id,
            'aria-selected': c.id === 'all' ? 'true' : 'false',
            tabindex: c.id === 'all' ? '0' : '-1',
            onkeydown: (e) => {
              let nextIdx = -1;
              if (e.key === 'ArrowRight') nextIdx = (idx + 1) % CATEGORIES.length;
              else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + CATEGORIES.length) % CATEGORIES.length;
              else if (e.key === 'Home') nextIdx = 0;
              else if (e.key === 'End') nextIdx = CATEGORIES.length - 1;
              if (nextIdx === -1) return;
              e.preventDefault();
              const nextCat = CATEGORIES[nextIdx].id;
              applyCategoryFilter(nextCat);
              const nextBtn = tabsBar.querySelector(`[data-settings-tab="${nextCat}"]`);
              if (nextBtn && typeof nextBtn.focus === 'function') {
                try { nextBtn.focus(); } catch (_) {}
              }
            },
            onclick: () => applyCategoryFilter(c.id)
          },
          c.label
        )
      );
    });
    box.appendChild(tabsBar);

    scrollBody = h('div', { className: 'yt-settings-scroll-body' });

    const makeSection = (cat, title) => {
      const sec = h('div', { className: 'yt-settings-section yt-settings-section-card', 'data-settings-cat': cat });
      sec.appendChild(h('div', { className: 'yt-settings-group-title' }, title));
      sectionEls.push(sec);
      return sec;
    };

    const makeToggleRow = (label, checked, cls, ariaLabel, onChange) => {
      const row = h('label', { className: 'yt-key-row', style: 'cursor:pointer;' });
      row.appendChild(h('span', { className: 'yt-setting-label' }, label));
      const cb = h('input', {
        type: 'checkbox',
        className: cls,
        checked: Boolean(checked),
        'aria-label': ariaLabel || label,
        onchange: (e) => onChange(Boolean(e.target.checked))
      });
      row.appendChild(cb);
      return { row, cb };
    };

