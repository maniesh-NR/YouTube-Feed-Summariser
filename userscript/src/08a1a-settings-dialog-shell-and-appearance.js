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
      'data-testid': 'settings-search-input'
    });
    const searchClearBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-settings-search-clear-btn',
        'aria-label': 'Clear settings search',
        style: 'display:none;',
        onclick: () => clearSettingsSearch()
      },
      '×'
    );
    const searchCountEl = h('span', {
      className: 'yt-settings-search-count',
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
      searchClearBtn.style.display = isSearching ? 'inline-flex' : 'none';
      if (!isSearching) {
        for (const sec of sectionEls) {
          const secCat = sec.getAttribute('data-settings-cat');
          sec.style.display = catId === 'all' || secCat === catId ? 'flex' : 'none';
          for (const hiddenEl of sec.querySelectorAll('.yt-settings-search-hidden')) {
            hiddenEl.classList.remove('yt-settings-search-hidden');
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
              headerText = child.textContent || '';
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

    // --- SECTION 1: APPEARANCE & FORMATTING ---
    const appSec = makeSection('appearance', 'Interface Theme, Formatting & Reader View');

    // Accent Color Picker (placed at top of Appearance & All Settings tabs): Color Wheel + 12 Pastel Presets + Hex Input + Reset
    const accentCard = h('div', { className: 'yt-accent-picker-card' });
    const accentHeader = h('div', { className: 'yt-accent-picker-header' });
    accentHeader.appendChild(h('span', { className: 'yt-setting-label' }, 'UI Accent Color (Wheel & Pastel Palette)'));
    const resetAccentBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-accent-reset-btn',
        title: 'Restore default Material Blue accent',
        onclick: () => {
          setUiAccentColor('');
          showGlobalToast('Restored default UI accent');
        }
      },
      'Reset Accent'
    );
    accentHeader.appendChild(resetAccentBtn);
    accentCard.appendChild(accentHeader);

    const accentPickerBody = h('div', { className: 'yt-accent-picker-body' });
    const curAccent = getUiAccentColor();
    const wheelPt = hexToColorWheelPoint(curAccent || '#93C5FD');
    const wheelThumb = h('div', {
      className: 'yt-accent-wheel-thumb',
      style: `left:${((0.5 + wheelPt.nx * 0.5) * 100).toFixed(2)}%;top:${((0.5 + wheelPt.ny * 0.5) * 100).toFixed(2)}%;background:${curAccent || '#93C5FD'};`
    });
    const wheelEl = h(
      'div',
      {
        className: 'yt-accent-color-wheel',
        role: 'slider',
        tabindex: '0',
        'aria-label': 'UI Accent Color Wheel',
        title: 'Click or drag anywhere on the wheel to choose an accent color'
      },
      wheelThumb
    );
    const pickWheelAtClientPos = (clientX, clientY) => {
      const rect = wheelEl.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const r = Math.min(rect.width, rect.height) / 2;
      let nx = (clientX - cx) / r;
      let ny = (clientY - cy) / r;
      const dist = Math.hypot(nx, ny);
      if (dist > 1) {
        nx /= dist;
        ny /= dist;
      }
      const hex = colorWheelPointToHex(nx, ny, 76);
      setUiAccentColor(hex);
    };
    const onWheelMouseDown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      pickWheelAtClientPos(e.clientX, e.clientY);
      const onMove = (ev) => pickWheelAtClientPos(ev.clientX, ev.clientY);
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    };
    wheelEl.addEventListener('mousedown', onWheelMouseDown);
    wheelEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const curHex = getUiAccentColor() || '#93C5FD';
        const rgb = hexToRgb(curHex) || { r: 147, g: 197, b: 253 };
        const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        const nextH = (hsl.h + (e.key === 'ArrowRight' ? 15 : e.key === 'ArrowLeft' ? -15 : 0) + 360) % 360;
        const nextS = Math.max(10, Math.min(100, hsl.s + (e.key === 'ArrowUp' ? 10 : e.key === 'ArrowDown' ? -10 : 0)));
        setUiAccentColor(hslToHex(nextH, nextS, 76));
      }
    });

    const accentRightCol = h('div', { className: 'yt-accent-right-col' });
    const swatchesGrid = h('div', { className: 'yt-accent-swatches-grid', role: 'group', 'aria-label': '12 Pastel Accent Presets' });
    for (const preset of PASTEL_ACCENT_PRESETS) {
      const isAct = curAccent === preset.hex;
      swatchesGrid.appendChild(
        h('button', {
          type: 'button',
          className: `yt-accent-swatch ${isAct ? 'active' : ''}`,
          'data-accent-hex': preset.hex,
          'data-accent-id': preset.id,
          'aria-label': `Pastel accent ${preset.name} (${preset.hex})`,
          'aria-pressed': isAct ? 'true' : 'false',
          title: `${preset.name} (${preset.hex})`,
          style: `background-color:${preset.hex};`,
          onclick: () => setUiAccentColor(preset.hex)
        })
      );
    }
    accentRightCol.appendChild(swatchesGrid);

    const accentInputsRow = h('div', { className: 'yt-accent-inputs-row' });
    const colorNativeInput = h('input', {
      type: 'color',
      className: 'yt-accent-color-input',
      value: curAccent || '#93C5FD',
      'aria-label': 'Pick custom UI accent color',
      oninput: (e) => setUiAccentColor(e.target.value)
    });
    const hexTextInput = h('input', {
      type: 'text',
      className: 'yt-input yt-accent-hex-input',
      value: curAccent || 'Default (#a3c9ff)',
      placeholder: '#93C5FD',
      'aria-label': 'UI Accent Hex Code',
      onchange: (e) => {
        const val = e.target.value.trim();
        if (!val || val.toLowerCase().startsWith('default')) {
          setUiAccentColor('');
          return;
        }
        const norm = normalizeAccentColorHex(val);
        if (norm) setUiAccentColor(norm);
        else syncSettingsAccentDom(getUiAccentColor());
      }
    });
    accentInputsRow.appendChild(colorNativeInput);
    accentInputsRow.appendChild(hexTextInput);
    accentRightCol.appendChild(accentInputsRow);

    accentPickerBody.appendChild(wheelEl);
    accentPickerBody.appendChild(accentRightCol);
    accentCard.appendChild(accentPickerBody);
    appSec.appendChild(accentCard);

    const themeRow = h('div', { className: 'yt-key-row yt-app-theme-row' });
    themeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Material You UI Theme'));
    const currentThemeMode = getAppThemeMode();
    const themeGroup = h('div', {
      className: 'yt-app-theme-group',
      role: 'group',
      'aria-label': 'UI Appearance Theme'
    });
    for (const opt of [
      { id: 'system', label: 'System' },
      { id: 'light', label: 'Light' },
      { id: 'dark', label: 'Dark' }
    ]) {
      const isSelected = currentThemeMode === opt.id;
      themeGroup.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `yt-app-theme-btn ${isSelected ? 'active' : ''}`,
            'data-app-theme': opt.id,
            'aria-pressed': isSelected ? 'true' : 'false',
            onclick: () => setAppThemeMode(opt.id)
          },
          opt.label
        )
      );
    }
    themeRow.appendChild(themeGroup);
    appSec.appendChild(themeRow);

    const uiPrefs = getUiFormattingPrefs();
    const uiFontRow = h('div', { className: 'yt-key-row' });
    uiFontRow.appendChild(h('span', { className: 'yt-setting-label' }, 'UI Font Family'));
    const uiFontSel = h(
      'select',
      {
        className: 'yt-select yt-ui-font-select',
        'aria-label': 'UI Font Family',
        onchange: (e) => setUiFormattingPrefs({ fontFamily: e.target.value })
      },
      h('option', { value: 'system' }, 'System Sans'),
      h('option', { value: 'dm-sans' }, 'DM Sans'),
      h('option', { value: 'serif' }, 'Editorial Serif'),
      h('option', { value: 'mono' }, 'Monospace')
    );
    uiFontSel.value = uiPrefs.fontFamily;
    uiFontRow.appendChild(uiFontSel);
    appSec.appendChild(uiFontRow);

    const uiSizeRow = h('div', { className: 'yt-key-row' });
    const uiSizeVal = h('span', { className: 'yt-setting-val' }, `${uiPrefs.fontSizePx}px`);
    uiSizeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'UI Font Size'));
    const uiSizeRange = h('input', {
      type: 'range',
      min: '11',
      max: '18',
      step: '1',
      value: String(uiPrefs.fontSizePx),
      className: 'yt-setting-range yt-ui-fontsize-range',
      'aria-label': 'UI Font Size',
      oninput: (e) => {
        const next = setUiFormattingPrefs({ fontSizePx: Number(e.target.value) });
        uiSizeVal.textContent = `${next.fontSizePx}px`;
      }
    });
    uiSizeRow.appendChild(uiSizeRange);
    uiSizeRow.appendChild(uiSizeVal);
    appSec.appendChild(uiSizeRow);

    const uiDensityRow = h('div', { className: 'yt-key-row' });
    uiDensityRow.appendChild(h('span', { className: 'yt-setting-label' }, 'UI Density'));
    const uiDensitySel = h(
      'select',
      {
        className: 'yt-select yt-ui-density-select',
        'aria-label': 'UI Density',
        onchange: (e) => setUiFormattingPrefs({ density: e.target.value })
      },
      h('option', { value: 'compact' }, 'Compact'),
      h('option', { value: 'comfortable' }, 'Comfortable'),
      h('option', { value: 'relaxed' }, 'Relaxed')
    );
    uiDensitySel.value = uiPrefs.density;
    uiDensityRow.appendChild(uiDensitySel);
    appSec.appendChild(uiDensityRow);

    const genPrefs = getGeneratedTextPrefs();
    const genFontRow = h('div', { className: 'yt-key-row' });
    genFontRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Summary & Transcript Font'));
    const genFontSel = h(
      'select',
      {
        className: 'yt-select yt-gen-font-select',
        'aria-label': 'Generated Text Font Family',
        onchange: (e) => setGeneratedTextPrefs({ fontFamily: e.target.value })
      },
      h('option', { value: 'sans' }, 'Clean Sans'),
      h('option', { value: 'serif' }, 'Reading Serif'),
      h('option', { value: 'mono' }, 'Code Monospace')
    );
    genFontSel.value = genPrefs.fontFamily;
    genFontRow.appendChild(genFontSel);
    appSec.appendChild(genFontRow);

    const genSizeRow = h('div', { className: 'yt-key-row' });
    const genSizeVal = h('span', { className: 'yt-setting-val' }, `${genPrefs.fontSizePx}px`);
    genSizeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Generated Font Size'));
    const genSizeRange = h('input', {
      type: 'range',
      min: '12',
      max: '22',
      step: '1',
      value: String(genPrefs.fontSizePx),
      className: 'yt-setting-range yt-gen-fontsize-range',
      'aria-label': 'Generated Font Size',
      oninput: (e) => {
        const next = setGeneratedTextPrefs({ fontSizePx: Number(e.target.value) });
        genSizeVal.textContent = `${next.fontSizePx}px`;
      }
    });
    genSizeRow.appendChild(genSizeRange);
    genSizeRow.appendChild(genSizeVal);
    appSec.appendChild(genSizeRow);

    const genLhRow = h('div', { className: 'yt-key-row' });
    const genLhVal = h('span', { className: 'yt-setting-val' }, `${genPrefs.lineHeight.toFixed(1)}`);
    genLhRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Generated Line Height'));
    const genLhRange = h('input', {
      type: 'range',
      min: '1.3',
      max: '2.0',
      step: '0.1',
      value: String(genPrefs.lineHeight),
      className: 'yt-setting-range yt-gen-lineheight-range',
      'aria-label': 'Generated Text Line Height',
      oninput: (e) => {
        const next = setGeneratedTextPrefs({ lineHeight: Number(e.target.value) });
        genLhVal.textContent = `${next.lineHeight.toFixed(1)}`;
      }
    });
    genLhRow.appendChild(genLhRange);
    genLhRow.appendChild(genLhVal);
    appSec.appendChild(genLhRow);

    const genParaRow = h('div', { className: 'yt-key-row' });
    genParaRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Paragraph Spacing'));
    const genParaSel = h(
      'select',
      {
        className: 'yt-select yt-gen-para-select',
        'aria-label': 'Paragraph Spacing',
        onchange: (e) => setGeneratedTextPrefs({ paragraphSpacing: e.target.value })
      },
      h('option', { value: 'compact' }, 'Compact'),
      h('option', { value: 'normal' }, 'Normal'),
      h('option', { value: 'relaxed' }, 'Relaxed')
    );
    genParaSel.value = genPrefs.paragraphSpacing;
    genParaRow.appendChild(genParaSel);
    appSec.appendChild(genParaRow);

    const richToggle = makeToggleRow(
      'Rich Markdown Formatting (Headings, Bold, Lists)',
      genPrefs.richFormatting,
      'yt-gen-rich-checkbox',
      'Rich Markdown Formatting',
      (checked) => setGeneratedTextPrefs({ richFormatting: checked })
    );
    appSec.appendChild(richToggle.row);

    const readerThemeRow = h('div', { className: 'yt-key-row' });
    readerThemeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Reader View Theme'));
    const readerThemeSel = h(
      'select',
      {
        className: 'yt-select yt-reader-theme-select',
        'aria-label': 'Default Reader View Theme',
        onchange: (e) => setLastReadabilityTheme(e.target.value)
      },
      h('option', { value: 'system' }, 'System / Match UI'),
      h('option', { value: 'light' }, 'Light'),
      h('option', { value: 'sepia' }, 'Sepia'),
      h('option', { value: 'dark' }, 'Dark')
    );
    readerThemeSel.value = getLastReadabilityTheme();
    readerThemeRow.appendChild(readerThemeSel);
    appSec.appendChild(readerThemeRow);

    const syncYtThemeToggle = makeToggleRow(
      'Sync Reader View Theme with YouTube Dark/Light Mode',
      getLastSyncYouTubeTheme(),
      'yt-sync-yt-theme-checkbox',
      'Sync Reader View Theme with YouTube Theme',
      (checked) => setLastSyncYouTubeTheme(checked)
    );
    appSec.appendChild(syncYtThemeToggle.row);

    const resetRow = h('div', { style: 'display:flex;justify-content:flex-end;margin-top:4px;' });
    resetRow.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-reset-formatting-btn',
          onclick: () => {
            resetFormattingPrefs();
            uiFontSel.value = DEFAULT_UI_FORMATTING_PREFS.fontFamily;
            uiSizeRange.value = String(DEFAULT_UI_FORMATTING_PREFS.fontSizePx);
            uiSizeVal.textContent = `${DEFAULT_UI_FORMATTING_PREFS.fontSizePx}px`;
            uiDensitySel.value = DEFAULT_UI_FORMATTING_PREFS.density;
            genFontSel.value = DEFAULT_GENERATED_TEXT_PREFS.fontFamily;
            genSizeRange.value = String(DEFAULT_GENERATED_TEXT_PREFS.fontSizePx);
            genSizeVal.textContent = `${DEFAULT_GENERATED_TEXT_PREFS.fontSizePx}px`;
            genLhRange.value = String(DEFAULT_GENERATED_TEXT_PREFS.lineHeight);
            genLhVal.textContent = `${DEFAULT_GENERATED_TEXT_PREFS.lineHeight.toFixed(1)}`;
            genParaSel.value = DEFAULT_GENERATED_TEXT_PREFS.paragraphSpacing;
            richToggle.cb.checked = DEFAULT_GENERATED_TEXT_PREFS.richFormatting;
            showGlobalToast('Formatting defaults restored');
          }
        },
        'Reset Formatting Defaults'
      )
    );
    appSec.appendChild(resetRow);

