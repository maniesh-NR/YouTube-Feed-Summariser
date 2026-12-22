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
    const sectionEls = [];

    const tabsBar = h('div', {
      className: 'yt-settings-tabs',
      role: 'tablist',
      'aria-label': 'Settings categories'
    });
    let scrollBody = null;
    function applyCategoryFilter(catId) {
      activeCat = catId;
      for (const btn of tabsBar.querySelectorAll('.yt-settings-tab')) {
        const isAct = btn.getAttribute('data-settings-tab') === catId;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      }
      for (const sec of sectionEls) {
        const secCat = sec.getAttribute('data-settings-cat');
        sec.style.display = catId === 'all' || secCat === catId ? 'flex' : 'none';
      }
      if (scrollBody) scrollBody.scrollTop = 0;
    }
    for (const c of CATEGORIES) {
      tabsBar.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            className: `yt-settings-tab ${c.id === 'all' ? 'active' : ''}`,
            'data-settings-tab': c.id,
            'aria-selected': c.id === 'all' ? 'true' : 'false',
            onclick: () => applyCategoryFilter(c.id)
          },
          c.label
        )
      );
    }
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

    // --- SECTION 2: VIDEO SUMMARIES ---
    const sumSec = makeSection('summaries', 'Video Summaries');
    let globalOpts = getGlobalOpts();
    const updateGlobalOpt = (patch) => {
      globalOpts = Object.assign({}, getGlobalOpts(), patch);
      saveGlobalOpts(globalOpts);
      for (const win of getOpenWindows()) {
        Object.assign(win.opts, patch);
        win.commit(true);
      }
    };

    const sumModelRow = h('div', { className: 'yt-key-row' });
    sumModelRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Summary Model'));
    const sumModelSel = h('select', {
      className: 'yt-select yt-default-model-select',
      'aria-label': 'Default Summary Model',
      onchange: (e) => setLastModel(e.target.value)
    });
    function populateSummaryModelSel() {
      clearEl(sumModelSel);
      const seen = new Set();
      for (const m of [...CONFIG.textModels, 'YouTube Ask (Gemini in the page)', ...getCustomModels()]) {
        if (!seen.has(m)) {
          seen.add(m);
          sumModelSel.appendChild(h('option', { value: m }, m));
        }
      }
      const curM = getLastModel();
      if (!seen.has(curM)) sumModelSel.appendChild(h('option', { value: curM }, curM));
      sumModelSel.value = curM;
    }
    populateSummaryModelSel();
    sumModelRow.appendChild(sumModelSel);
    sumSec.appendChild(sumModelRow);

    const sumSourceRow = h('div', { className: 'yt-key-row' });
    sumSourceRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Summary Input Source'));
    const sumSourceSel = h(
      'select',
      {
        className: 'yt-select yt-default-source-select',
        'aria-label': 'Default Summary Source',
        onchange: (e) => setLastSource(e.target.value)
      },
      h('option', { value: 'video' }, 'Video Stream (Multimodal Audio + Visuals)'),
      h('option', { value: 'text' }, 'Transcript / Captions Text')
    );
    sumSourceSel.value = getLastSource();
    sumSourceRow.appendChild(sumSourceSel);
    sumSec.appendChild(sumSourceRow);

    const sumModeRow = h('div', { className: 'yt-key-row' });
    sumModeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Processing Mode'));
    const sumModeSel = h(
      'select',
      {
        className: 'yt-select yt-default-processing-mode-select',
        'aria-label': 'Default Summary Processing Mode',
        onchange: (e) => updateGlobalOpt({ transcriptMode: e.target.value === 'deep' ? 'deep' : 'fast' })
      },
      h('option', { value: 'fast' }, 'Fast (Concise Executive Brief)'),
      h('option', { value: 'deep' }, 'Deep (Exhaustive Analysis + Timestamps)')
    );
    sumModeSel.value = globalOpts.transcriptMode === 'deep' ? 'deep' : 'fast';
    sumModeRow.appendChild(sumModeSel);
    sumSec.appendChild(sumModeRow);

    const sumPersonaRow = h('div', { className: 'yt-key-row' });
    sumPersonaRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Summary Persona'));
    const sumPersonaSel = h(
      'select',
      {
        className: 'yt-select yt-settings-persona-select',
        'aria-label': 'Default Summary Persona',
        onchange: (e) => setDefaultSummaryPersona(e.target.value)
      },
      ...Object.values(SUMMARY_PERSONA_PRESETS).map((p) =>
        h('option', { value: p.id }, p.label)
      )
    );
    sumPersonaSel.value = getDefaultSummaryPersona();
    sumPersonaRow.appendChild(sumPersonaSel);
    sumSec.appendChild(sumPersonaRow);

    const langRow = h('div', { className: 'yt-key-row' });
    langRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Summary Output Language'));
    const langInput = h('input', {
      type: 'text',
      className: 'yt-input yt-output-language-input',
      style: 'max-width:170px;',
      value: getOutputLanguage(),
      placeholder: 'English',
      'aria-label': 'Summary Output Language',
      onchange: (e) => {
        e.target.value = setOutputLanguage(e.target.value);
      }
    });
    langRow.appendChild(langInput);
    sumSec.appendChild(langRow);

    sumSec.appendChild(
      makeToggleRow(
        'Auto-start summarizing immediately when Summarize is clicked',
        getAutoStart(),
        'yt-autostart-checkbox',
        'Auto-start Summary on Click',
        (checked) => setAutoStart(checked)
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Include Fact-Check verification pass by default',
        globalOpts.fc,
        'yt-opt-fc-checkbox',
        'Fact Check Default',
        (checked) => updateGlobalOpt({ fc: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Automatically run Fact-Check after summary is generated',
        normalizeAutoFactCheckSetting(globalOpts.autoFactCheck),
        'yt-opt-autofc-checkbox',
        'Auto-Run Fact-Check After Summary',
        (checked) => updateGlobalOpt({ autoFactCheck: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Include clickable Source citations & references by default',
        globalOpts.src,
        'yt-opt-src-checkbox',
        'Sources Default',
        (checked) => updateGlobalOpt({ src: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Include Visual Diagrams / Video Frame markers',
        globalOpts.img,
        'yt-opt-img-checkbox',
        'Visuals Default',
        (checked) => updateGlobalOpt({ img: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Generate AI explanatory illustrations (Nano Banana)',
        globalOpts.gen,
        'yt-opt-gen-checkbox',
        'AI Illustrations Default',
        (checked) => updateGlobalOpt({ gen: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Enable Google Search grounding by default',
        globalOpts.gsearch,
        'yt-opt-gsearch-checkbox',
        'Google Search Grounding Default',
        (checked) => updateGlobalOpt({ gsearch: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Enable Google Maps grounding by default',
        globalOpts.gmaps,
        'yt-opt-gmaps-checkbox',
        'Google Maps Grounding Default',
        (checked) => updateGlobalOpt({ gmaps: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Enable Code Execution tool by default',
        globalOpts.code,
        'yt-opt-code-checkbox',
        'Code Execution Default',
        (checked) => updateGlobalOpt({ code: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Automatically fall back down model ladder if model is unavailable',
        globalOpts.fallback,
        'yt-opt-fallback-checkbox',
        'Auto Fallback Down Ladder',
        (checked) => updateGlobalOpt({ fallback: checked })
      ).row
    );
    sumSec.appendChild(
      makeToggleRow(
        'Fallback to Transcript if video duration/quota limit hit',
        globalOpts.txFallback,
        'yt-opt-txfallback-checkbox',
        'Transcript Quota Fallback',
        (checked) => updateGlobalOpt({ txFallback: checked })
      ).row
    );

    const thinkRow = h('div', { className: 'yt-key-row' });
    thinkRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Thinking Level & Media Resolution'));
    const thinkSel = h(
      'select',
      {
        className: 'yt-select yt-think-select',
        'aria-label': 'Default Thinking Level',
        onchange: (e) => updateGlobalOpt({ think: e.target.value })
      },
      h('option', { value: '' }, 'Thinking: Auto'),
      h('option', { value: 'low' }, 'Thinking: Low'),
      h('option', { value: 'medium' }, 'Thinking: Medium'),
      h('option', { value: 'high' }, 'Thinking: High')
    );
    thinkSel.value = globalOpts.think || '';
    const mresSel = h(
      'select',
      {
        className: 'yt-select yt-mres-select',
        'aria-label': 'Default Media Resolution',
        onchange: (e) => updateGlobalOpt({ mres: e.target.value })
      },
      h('option', { value: '' }, 'Media: Default'),
      h('option', { value: 'MEDIA_RESOLUTION_LOW' }, 'Media: Low'),
      h('option', { value: 'MEDIA_RESOLUTION_MEDIUM' }, 'Media: Medium'),
      h('option', { value: 'MEDIA_RESOLUTION_HIGH' }, 'Media: High')
    );
    mresSel.value = globalOpts.mres || '';
    thinkRow.appendChild(thinkSel);
    thinkRow.appendChild(mresSel);
    sumSec.appendChild(thinkRow);

    const retryFactRow = h('div', { className: 'yt-key-row' });
    retryFactRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Retries & Fact-Check Model'));
    const retrySel = h(
      'select',
      {
        className: 'yt-select yt-retry-select',
        'aria-label': 'Auto-Retry Count',
        onchange: (e) => updateGlobalOpt({ retries: parseInt(e.target.value, 10) || 0 })
      },
      ...['0', '1', '2', '3', '5', '10'].map((r) => h('option', { value: r }, `Retries: ${r}`))
    );
    retrySel.value = String(globalOpts.retries ?? 2);
    const factModelSel = h(
      'select',
      {
        className: 'yt-select yt-fact-model-select',
        'aria-label': 'Fact-Check Model',
        onchange: (e) => updateGlobalOpt({ factModel: e.target.value })
      },
      h('option', { value: '' }, 'Fact Model: Auto'),
      ...CONFIG.factPreferred.map((m) => h('option', { value: m }, m))
    );
    factModelSel.value = globalOpts.factModel || '';
    retryFactRow.appendChild(retrySel);
    retryFactRow.appendChild(factModelSel);
    sumSec.appendChild(retryFactRow);

    const imgGenRow = h('div', { className: 'yt-key-row' });
    imgGenRow.appendChild(h('span', { className: 'yt-setting-label' }, 'AI Image Model (Free Tier) & Aspect'));
    const imgModelSel = h(
      'select',
      {
        className: 'yt-select yt-img-model-select',
        'aria-label': 'AI Image Model',
        onchange: (e) => updateGlobalOpt({ imgModel: e.target.value })
      },
      ...CONFIG.imageModels.map((m) => h('option', { value: m }, CONFIG.imageModelNames[m] || m))
    );
    imgModelSel.value = CONFIG.imageModels.includes(globalOpts.imgModel) ? globalOpts.imgModel : CONFIG.imageModels[0];
    const imgAspectSel = h(
      'select',
      {
        className: 'yt-select yt-img-aspect-select',
        'aria-label': 'AI Image Aspect Ratio',
        onchange: (e) => updateGlobalOpt({ imgAspect: e.target.value })
      },
      h('option', { value: '' }, 'Aspect: Auto'),
      ...['1:1', '16:9', '4:3', '9:16', '3:2'].map((a) => h('option', { value: a }, a))
    );
    imgAspectSel.value = globalOpts.imgAspect || '';
    imgGenRow.appendChild(imgModelSel);
    imgGenRow.appendChild(imgAspectSel);
    sumSec.appendChild(imgGenRow);

    const coordRow = makeToggleRow(
      'AI Process Coordinator (gemini-decision-1 orchestrates Summary, Translation, TTS & Fact-Check with session auto-revert)',
      getDecisionCoordinatorEnabled(),
      'yt-opt-decision-coordinator-checkbox',
      'Enable gemini-decision-1 Process Coordinator',
      (checked) => {
        setDecisionCoordinatorEnabled(checked);
        refreshCoordStatus();
      }
    );
    sumSec.appendChild(coordRow.row);

    const coordStatusRow = h('div', { className: 'yt-key-row' });
    coordStatusRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Coordinator Session Status'));
    const coordStatusBadge = h('span', { className: 'yt-coord-status-badge yt-setting-val' }, '');
    function refreshCoordStatus() {
      const st = getDecisionCoordinatorSessionStatus();
      coordStatusBadge.textContent = !st.enabled
        ? 'Disabled (Using Model Ladder)'
        : st.available
        ? 'Active (gemini-decision-1)'
        : 'Reverted to Model Ladder (session)';
    }
    refreshCoordStatus();
    const coordResetBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-coord-reset-btn',
        onclick: () => {
          resetDecisionCoordinatorSession();
          refreshCoordStatus();
          showGlobalToast('gemini-decision-1 coordinator restored for this session');
        }
      },
      'Restore Coordinator'
    );
    coordStatusRow.appendChild(coordStatusBadge);
    coordStatusRow.appendChild(coordResetBtn);
    sumSec.appendChild(coordStatusRow);

    const translateDefaultsRow = h('div', { className: 'yt-key-row' });
    translateDefaultsRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Translate Model & Target Language'));
    const translateModelSel = h(
      'select',
      {
        className: 'yt-select yt-translate-model-select',
        'aria-label': 'Default Translate Model',
        onchange: (e) => setTranslateModel(e.target.value)
      },
      ...CONFIG.translateModels.map((m) => h('option', { value: m }, m))
    );
    translateModelSel.value = getTranslateModel();
    const translateLangSel = h(
      'select',
      {
        className: 'yt-select yt-translate-target-lang-select',
        'aria-label': 'Default Translate Target Language',
        onchange: (e) => setTranslateTargetLang(e.target.value)
      },
      ...TRANSLATE_TARGET_LANGUAGES.map((l) => h('option', { value: l }, l))
    );
    translateLangSel.value = getTranslateTargetLang();
    translateDefaultsRow.appendChild(translateModelSel);
    translateDefaultsRow.appendChild(translateLangSel);
    sumSec.appendChild(translateDefaultsRow);

    const liveModelRow = h('div', { className: 'yt-key-row' });
    liveModelRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Real-Time Live Follow-Up Model'));
    const liveFollowUpSel = h(
      'select',
      {
        className: 'yt-select yt-live-followup-model-select',
        'aria-label': 'Default Real-Time Live Follow-Up Model',
        onchange: (e) => setLiveFollowUpModel(e.target.value)
      },
      ...CONFIG.liveModels.map((m) => h('option', { value: m }, m))
    );
    liveFollowUpSel.value = getLiveFollowUpModel();
    liveModelRow.appendChild(liveFollowUpSel);
    sumSec.appendChild(liveModelRow);

    // --- SECTION 3: VIDEO TITLE GENERATION ---
    const titleSec = makeSection('titles', 'Video Title Generation');
    const currentAltMode = getAltTitleMode();
    const altModeRow = h('div', { className: 'yt-key-row' });
    altModeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'AI Thumbnail Title Generation Mode'));
    const altModeGroup = h('div', {
      className: 'yt-app-theme-group yt-alt-title-mode-group',
      role: 'group',
      'aria-label': 'AI Video Title Generation Mode'
    });
    for (const opt of [
      { id: 'on', label: 'On (Auto)' },
      { id: 'manual', label: 'Manual' },
      { id: 'off', label: 'Off' }
    ]) {
      const isAct = currentAltMode === opt.id;
      altModeGroup.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `yt-m3-seg-btn yt-alt-title-mode-btn ${isAct ? 'active' : ''}`,
            'data-alt-title-mode': opt.id,
            'aria-pressed': isAct ? 'true' : 'false',
            onclick: () => {
              const nextM = setAltTitleMode(opt.id);
              announceLive(`Video title generation set to ${nextM}`);
            }
          },
          opt.label
        )
      );
    }
    altModeRow.appendChild(altModeGroup);
    titleSec.appendChild(altModeRow);
    titleSec.appendChild(
      h(
        'div',
        { className: 'yt-dialog-info' },
        'Auto generates factual <=150-char titles automatically (yielding to DeArrow and Music videos). Manual disables automatic page-load fetching while keeping the title-toggle icon active.'
      )
    );

    const chRuleList = h('div', { className: 'yt-keys-list yt-channel-rules-settings-list' });
    function renderChannelRulesList() {
      clearEl(chRuleList);
      const rules = getChannelTitleRules();
      const entries = Object.entries(rules);
      if (entries.length === 0) {
        chRuleList.appendChild(h('div', { className: 'yt-no-keys' }, 'No per-channel rules saved yet.'));
        return;
      }
      for (const [ch, rule] of entries) {
        const rRow = h('div', { className: 'yt-key-row' });
        rRow.appendChild(h('span', { className: 'yt-setting-label' }, ch));
        const rSel = h(
          'select',
          {
            className: 'yt-select',
            'aria-label': `Rule for ${ch}`,
            onchange: (e) => {
              setChannelTitleRule(ch, e.target.value);
              renderChannelRulesList();
            }
          },
          h('option', { value: 'default' }, 'Default (Remove)'),
          h('option', { value: 'exempt' }, 'Exempt'),
          h('option', { value: 'force_ai' }, 'Always AI')
        );
        rSel.value = rule;
        const delR = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-del-btn',
            onclick: () => {
              setChannelTitleRule(ch, 'default');
              renderChannelRulesList();
            }
          },
          'Remove'
        );
        rRow.appendChild(rSel);
        rRow.appendChild(delR);
        chRuleList.appendChild(rRow);
      }
    }
    renderChannelRulesList();
    titleSec.appendChild(chRuleList);

    const addChRuleRow = h('div', { className: 'yt-key-row' });
    const addChName = h('input', {
      type: 'text',
      className: 'yt-input yt-add-channel-rule-input',
      style: 'flex:1;',
      placeholder: 'Channel name (e.g. Veritasium)'
    });
    const addChSel = h(
      'select',
      { className: 'yt-select yt-add-channel-rule-select', 'aria-label': 'Channel Rule Action' },
      h('option', { value: 'exempt' }, 'Exempt'),
      h('option', { value: 'force_ai' }, 'Always AI')
    );
    const addChBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn yt-add-channel-rule-btn',
        onclick: () => {
          const chVal = addChName.value.trim();
          if (!chVal) return;
          setChannelTitleRule(chVal, addChSel.value);
          addChName.value = '';
          renderChannelRulesList();
        }
      },
      'Add Rule'
    );
    addChRuleRow.appendChild(addChName);
    addChRuleRow.appendChild(addChSel);
    addChRuleRow.appendChild(addChBtn);
    titleSec.appendChild(addChRuleRow);

    const clearTitlesRow = h('div', { style: 'display:flex;justify-content:flex-end;' });
    clearTitlesRow.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-clear-alt-titles-btn',
          onclick: () => {
            const cleared = clearAltTitlesCache();
            showGlobalToast(`Cleared ${cleared} cached AI title${cleared === 1 ? '' : 's'}`);
          }
        },
        'Clear Cached AI Titles'
      )
    );
    titleSec.appendChild(clearTitlesRow);

    // --- SECTION 4: PODCAST GENERATION ---
    const podSec = makeSection('podcast', 'Podcast Generation');

    const podCountRow = h('div', { className: 'yt-key-row' });
    podCountRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Podcast Host Count'));
    const podCountSel = h(
      'select',
      {
        className: 'yt-select yt-podcast-host-count-select',
        'aria-label': 'Default Podcast Host Count',
        onchange: (e) => {
          const nextCnt = setDefaultPodcastHostCount(Number(e.target.value));
          const updatedRoster = buildDefaultPodcastHosts(nextCnt, getDefaultPodcastHostsConfig());
          setDefaultPodcastHostsConfig(updatedRoster);
          renderHostRoster();
        }
      },
      ...[2, 3, 4, 5, 6].map((n) => h('option', { value: String(n) }, `${n} Hosts`))
    );
    podCountSel.value = String(getDefaultPodcastHostCount());
    podCountRow.appendChild(podCountSel);
    podSec.appendChild(podCountRow);

    const podSynthRow = h('div', { className: 'yt-key-row' });
    podSynthRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Podcast Audio Synthesis Engine'));
    const podSynthSel = h(
      'select',
      {
        className: 'yt-select yt-podcast-synth-select',
        'aria-label': 'Podcast Audio Synthesis Engine',
        onchange: (e) => setPodcastSynthesisMode(e.target.value)
      },
      h('option', { value: 'gemini_tts' }, 'Gemini Multi-Speaker TTS Audio (with Web Speech fallback)'),
      h('option', { value: 'webspeech' }, 'Browser Web Speech API (Instant Offline)')
    );
    podSynthSel.value = getPodcastSynthesisMode();
    podSynthRow.appendChild(podSynthSel);
    podSec.appendChild(podSynthRow);

    const podRateRow = h('div', { className: 'yt-key-row' });
    const podRateVal = h('span', { className: 'yt-setting-val' }, `${getPodcastDefaultRate().toFixed(2)}x`);
    podRateRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Podcast Playback Speed'));
    const podRateRange = h('input', {
      type: 'range',
      min: '0.75',
      max: '2.0',
      step: '0.05',
      value: String(getPodcastDefaultRate()),
      className: 'yt-setting-range yt-podcast-rate-range',
      'aria-label': 'Default Podcast Playback Speed',
      oninput: (e) => {
        const saved = setPodcastDefaultRate(Number(e.target.value));
        podRateVal.textContent = `${saved.toFixed(2)}x`;
      }
    });
    podRateRow.appendChild(podRateRange);
    podRateRow.appendChild(podRateVal);
    podSec.appendChild(podRateRow);

    const hostRosterWrap = h('div', { className: 'yt-settings-host-grid' });
    function renderHostRoster() {
      clearEl(hostRosterWrap);
      const roster = getDefaultPodcastHostsConfig();
      roster.forEach((hostItem, idx) => {
        const hRow = h('div', { className: 'yt-key-row' });
        hRow.appendChild(h('span', { className: 'yt-setting-val', style: 'text-align:left;min-width:52px;' }, `Host ${idx + 1}`));
        const nameIn = h('input', {
          type: 'text',
          className: 'yt-input',
          style: 'flex:1;',
          value: hostItem.name,
          'aria-label': `Podcast Host ${idx + 1} Name`,
          onchange: (e) => {
            const cur = getDefaultPodcastHostsConfig();
            cur[idx] = Object.assign({}, cur[idx], { name: e.target.value.trim() || hostItem.name });
            setDefaultPodcastHostsConfig(cur);
          }
        });
        const vSel = h(
          'select',
          {
            className: 'yt-select',
            'aria-label': `Podcast Host ${idx + 1} Voice`,
            onchange: (e) => {
              const cur = getDefaultPodcastHostsConfig();
              cur[idx] = Object.assign({}, cur[idx], { voiceName: e.target.value });
              setDefaultPodcastHostsConfig(cur);
            }
          },
          ...['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].map((v) => h('option', { value: v }, v))
        );
        vSel.value = hostItem.voiceName;
        hRow.appendChild(nameIn);
        hRow.appendChild(vSel);
        hostRosterWrap.appendChild(hRow);
      });
    }
    renderHostRoster();
    podSec.appendChild(hostRosterWrap);
    podSec.appendChild(
      makeToggleRow(
        'Continue Podcast & TTS audio when summary window is minimized',
        getContinueAudioOnMinimize(),
        'yt-continue-audio-minimize-checkbox yt-podcast-continue-minimize-checkbox',
        'Continue audio when window is minimized (Podcast)',
        (checked) => setContinueAudioOnMinimize(checked)
      ).row
    );

    // --- SECTION 5: TRANSCRIPTION & TTS ---
    const ttsSec = makeSection('transcript_tts', 'Transcription, Voice Input & TTS');

    ttsSec.appendChild(
      makeToggleRow(
        'Continue TTS & Podcast audio when summary window is minimized',
        getContinueAudioOnMinimize(),
        'yt-continue-audio-minimize-checkbox yt-tts-continue-minimize-checkbox',
        'Continue audio when window is minimized (TTS)',
        (checked) => setContinueAudioOnMinimize(checked)
      ).row
    );
    ttsSec.appendChild(
      makeToggleRow(
        'Follow-Along Lock (auto-scroll active transcript line during playback)',
        getFollowAlongLock(),
        'yt-follow-along-setting-checkbox',
        'Follow-Along Lock',
        (checked) => setFollowAlongLock(checked)
      ).row
    );
    ttsSec.appendChild(
      makeToggleRow(
        'Skip Silence & Non-Speech Cue Brackets ([Music], [Applause])',
        globalOpts.skipSilence !== false,
        'yt-skip-silence-setting-checkbox',
        'Skip Silence',
        (checked) => updateGlobalOpt({ skipSilence: checked })
      ).row
    );

    const transcribeModelRow = h('div', { className: 'yt-key-row' });
    transcribeModelRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Transcribe & Audio Model'));
    const transcribeModelSel = h(
      'select',
      {
        className: 'yt-select yt-transcribe-model-select',
        'aria-label': 'Default Transcribe Model',
        onchange: (e) => setTranscribeModel(e.target.value)
      },
      ...CONFIG.transcribeModels.map((m) => h('option', { value: m }, m))
    );
    transcribeModelSel.value = getTranscribeModel();
    transcribeModelRow.appendChild(transcribeModelSel);
    ttsSec.appendChild(transcribeModelRow);

    ttsSec.appendChild(
      makeToggleRow(
        'Generate Translated Transcript by default (uses gemini-3.5-live-translate-preview / free translate)',
        getTranslatedTranscriptEnabled(),
        'yt-translated-transcript-setting-checkbox',
        'Default Translated Transcript',
        (checked) => setTranslatedTranscriptEnabled(checked)
      ).row
    );

    const voiceEngRow = h('div', { className: 'yt-key-row' });
    voiceEngRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Voice Question Input Engine'));
    const voiceCapNote = h('div', { className: 'yt-dialog-info yt-voice-engine-note', style: 'margin:0;' });
    const updateVoiceCapNote = (eng) => {
      const cap = resolveVoiceInputCapability({
        engine: eng,
        hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
      });
      voiceCapNote.textContent = cap.available
        ? 'Browser Web Speech Recognition is available in this browser.'
        : cap.message;
    };
    const voiceEngSel = h(
      'select',
      {
        className: 'yt-select yt-voice-engine-select',
        'aria-label': 'Voice Question Input Engine',
        onchange: (e) => {
          const nextEng = setVoiceInputEngine(e.target.value);
          updateVoiceCapNote(nextEng);
        }
      },
      h('option', { value: 'browser' }, 'Browser Web Speech Recognition'),
      h('option', { value: 'gemini' }, 'Gemini Audio Transcribe (Not yet implemented)')
    );
    voiceEngSel.value = getVoiceInputEngine();
    updateVoiceCapNote(voiceEngSel.value);
    voiceEngRow.appendChild(voiceEngSel);
    ttsSec.appendChild(voiceEngRow);
    ttsSec.appendChild(voiceCapNote);

    const ttsModelRow = h('div', { className: 'yt-key-row' });
    ttsModelRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Natural AI TTS Model'));
    const ttsModelSel = h(
      'select',
      {
        className: 'yt-select yt-tts-model-select',
        'aria-label': 'Default Natural AI TTS Model',
        onchange: (e) => setSelectedTtsModel(e.target.value)
      },
      ...CONFIG.ttsModels.map((m) => h('option', { value: m }, m))
    );
    ttsModelSel.value = getSelectedTtsModel();
    ttsModelRow.appendChild(ttsModelSel);
    ttsSec.appendChild(ttsModelRow);

    const ttsVoiceRow = h('div', { className: 'yt-key-row' });
    ttsVoiceRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Voice'));
    const ttsVoiceSel = h('select', {
      className: 'yt-select yt-default-tts-voice-select',
      'aria-label': 'Default TTS Voice',
      onchange: (e) => setLastTtsVoice(e.target.value)
    });
    function populateSettingsTtsVoiceSel() {
      const prev = ttsVoiceSel.value || getLastTtsVoice();
      clearEl(ttsVoiceSel);
      const aiGroup = h('optgroup', { label: 'Gemini Neural Voices' });
      for (const v of CONFIG.aiVoices) {
        aiGroup.appendChild(h('option', { value: v.id }, v.name));
      }
      ttsVoiceSel.appendChild(aiGroup);
      const customProfiles = getCustomVoiceProfiles();
      if (customProfiles.length > 0) {
        const designGroup = h('optgroup', { label: 'Voice Design Studio Profiles' });
        for (const prof of customProfiles) {
          designGroup.appendChild(h('option', { value: prof.id }, `${prof.name} (${prof.baseVoiceName})`));
        }
        ttsVoiceSel.appendChild(designGroup);
      }
      try {
        const rawVoices = typeof window !== 'undefined' && window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
        const ranked = rankBrowserSpeechVoices(rawVoices, getTranslateTargetLang());
        if (ranked.length > 0) {
          const bGroup = h('optgroup', { label: 'Browser Voices (Ranked)' });
          for (const bv of ranked.slice(0, 12)) {
            bGroup.appendChild(h('option', { value: bv.name }, `${bv.name} (${bv.lang})`));
          }
          ttsVoiceSel.appendChild(bGroup);
        }
      } catch (_) {}
      ttsVoiceSel.value = prev || getLastTtsVoice();
      if (!ttsVoiceSel.value) ttsVoiceSel.value = CONFIG.defaultTtsVoice;
    }
    populateSettingsTtsVoiceSel();
    ttsVoiceRow.appendChild(ttsVoiceSel);
    ttsSec.appendChild(ttsVoiceRow);

    // Voice Design Studio (AI Studio Voice Design custom style prompts)
    const vdCard = h('div', { className: 'yt-voice-design-card' });
    vdCard.appendChild(
      h('div', { className: 'yt-settings-group-title' }, 'Voice Design Studio (Natural Style Profiles)')
    );
    const vdListEl = h('div', { className: 'yt-voice-design-list' });
    function renderVoiceDesignList() {
      clearEl(vdListEl);
      const profiles = getCustomVoiceProfiles();
      if (profiles.length === 0) {
        vdListEl.appendChild(
          h('div', { className: 'yt-no-keys' }, 'No custom voice design profiles yet. Create one below:')
        );
        return;
      }
      for (const prof of profiles) {
        const row = h('div', { className: 'yt-key-row yt-voice-design-item' });
        const info = h(
          'div',
          { style: 'flex:1;min-width:0;' },
          h('div', { className: 'yt-setting-label' }, `${prof.name} (${prof.baseVoiceName})`),
          h('div', { className: 'yt-dialog-info', style: 'margin:0;' }, prof.stylePrompt)
        );
        const useBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-vd-use-btn',
            onclick: () => {
              setLastTtsVoice(prof.id);
              populateSettingsTtsVoiceSel();
              ttsVoiceSel.value = prof.id;
              showGlobalToast(`Selected Voice Design "${prof.name}"`);
            }
          },
          'Use'
        );
        const delBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-del-btn yt-vd-del-btn',
            onclick: () => {
              const remaining = getCustomVoiceProfiles().filter((p) => p.id !== prof.id);
              setCustomVoiceProfiles(remaining);
              if (getLastTtsVoice() === prof.id) setLastTtsVoice(CONFIG.defaultTtsVoice);
              populateSettingsTtsVoiceSel();
              renderVoiceDesignList();
            }
          },
          'Delete'
        );
        row.appendChild(info);
        row.appendChild(useBtn);
        row.appendChild(delBtn);
        vdListEl.appendChild(row);
      }
    }
    renderVoiceDesignList();
    vdCard.appendChild(vdListEl);

    const vdForm = h('div', { className: 'yt-voice-design-form yt-key-row', style: 'flex-wrap:wrap;gap:6px;' });
    const vdNameInput = h('input', {
      type: 'text',
      className: 'yt-input yt-vd-name-input',
      style: 'flex:1;min-width:130px;',
      placeholder: 'Profile name (e.g. Documentary)',
      'aria-label': 'Voice Design Profile Name'
    });
    const vdBaseSel = h(
      'select',
      { className: 'yt-select yt-vd-base-select', 'aria-label': 'Voice Design Base Voice' },
      ...['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].map((v) => h('option', { value: v }, v))
    );
    const vdStyleInput = h('input', {
      type: 'text',
      className: 'yt-input yt-vd-style-input',
      style: 'flex:2;min-width:190px;',
      placeholder: 'Voice direction (e.g. Warm calm narrator with clear articulation)',
      'aria-label': 'Voice Design Style Prompt'
    });
    const vdAddBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn yt-vd-add-btn',
        onclick: () => {
          const name = vdNameInput.value.trim();
          const stylePrompt = vdStyleInput.value.trim();
          if (!name || !stylePrompt) {
            showGlobalToast('Enter a voice profile name and style direction');
            return;
          }
          const nextList = [
            ...getCustomVoiceProfiles(),
            {
              id: '',
              name,
              baseVoiceName: vdBaseSel.value || 'Kore',
              stylePrompt
            }
          ];
          const saved = setCustomVoiceProfiles(nextList);
          vdNameInput.value = '';
          vdStyleInput.value = '';
          populateSettingsTtsVoiceSel();
          renderVoiceDesignList();
          const created = saved[saved.length - 1];
          if (created) {
            setLastTtsVoice(created.id);
            ttsVoiceSel.value = created.id;
          }
          showGlobalToast(`Saved Voice Design profile "${name}"`);
        }
      },
      'Save Profile'
    );
    vdForm.appendChild(vdNameInput);
    vdForm.appendChild(vdBaseSel);
    vdForm.appendChild(vdStyleInput);
    vdForm.appendChild(vdAddBtn);
    vdCard.appendChild(vdForm);
    ttsSec.appendChild(vdCard);

    const ttsRateRow = h('div', { className: 'yt-key-row' });
    const ttsRateVal = h('span', { className: 'yt-setting-val' }, `${getLastTtsRate().toFixed(2)}x`);
    ttsRateRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Speed'));
    ttsRateRow.appendChild(
      h('input', {
        type: 'range',
        min: '0.5',
        max: '2.0',
        step: '0.1',
        value: String(getLastTtsRate()),
        className: 'yt-setting-range yt-default-tts-rate-range',
        'aria-label': 'Default TTS Speed',
        oninput: (e) => {
          const val = Number(e.target.value);
          setLastTtsRate(val);
          ttsRateVal.textContent = `${val.toFixed(2)}x`;
        }
      })
    );
    ttsRateRow.appendChild(ttsRateVal);
    ttsSec.appendChild(ttsRateRow);

    const ttsPitchRow = h('div', { className: 'yt-key-row' });
    const ttsPitchVal = h('span', { className: 'yt-setting-val' }, `${getLastTtsPitch().toFixed(2)}x`);
    ttsPitchRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Pitch'));
    ttsPitchRow.appendChild(
      h('input', {
        type: 'range',
        min: '0.5',
        max: '2.0',
        step: '0.05',
        value: String(getLastTtsPitch()),
        className: 'yt-setting-range yt-default-tts-pitch-range',
        'aria-label': 'Default TTS Pitch',
        oninput: (e) => {
          const val = clampPitch(Number(e.target.value));
          setLastTtsPitch(val);
          ttsPitchVal.textContent = `${val.toFixed(2)}x`;
        }
      })
    );
    ttsPitchRow.appendChild(ttsPitchVal);
    ttsSec.appendChild(ttsPitchRow);

    const ttsVolRow = h('div', { className: 'yt-key-row' });
    const ttsVolVal = h('span', { className: 'yt-setting-val' }, `${Math.round(getLastTtsVolume() * 100)}%`);
    ttsVolRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Volume'));
    ttsVolRow.appendChild(
      h('input', {
        type: 'range',
        min: '0',
        max: '1',
        step: '0.05',
        value: String(getLastTtsVolume()),
        className: 'yt-setting-range yt-default-tts-volume-range',
        'aria-label': 'Default TTS Volume',
        oninput: (e) => {
          const val = Number(e.target.value);
          setLastTtsVolume(val);
          ttsVolVal.textContent = `${Math.round(val * 100)}%`;
        }
      })
    );
    ttsVolRow.appendChild(ttsVolVal);
    ttsSec.appendChild(ttsVolRow);

    // --- SECTION 6: HISTORY & DOCK ---
    const histSec = makeSection('history', 'History & Lower-Right Dock');

    histSec.appendChild(
      makeToggleRow(
        'Show History tab in the lower-right of the page',
        getShowHistoryBottomTab(),
        'yt-show-history-tab-checkbox',
        'Show History tab in lower-right dock',
        (checked) => setShowHistoryBottomTab(checked)
      ).row
    );

    const scopeRow = h('div', { className: 'yt-key-row' });
    scopeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'History Dock Page Scope'));
    const curScope = getHistoryPageScope();
    const scopeGroup = h('div', {
      className: 'yt-app-theme-group yt-history-scope-group',
      role: 'group',
      'aria-label': 'History Dock Page Visibility Scope'
    });
    for (const opt of [
      { id: 'all_pages', label: 'Every Page' },
      { id: 'home_only', label: 'Home Feed Only' }
    ]) {
      const isAct = curScope === opt.id;
      scopeGroup.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `yt-m3-seg-btn yt-history-scope-btn ${isAct ? 'active' : ''}`,
            'data-history-scope': opt.id,
            'aria-pressed': isAct ? 'true' : 'false',
            onclick: () => setHistoryPageScope(opt.id)
          },
          opt.label
        )
      );
    }
    scopeRow.appendChild(scopeGroup);
    histSec.appendChild(scopeRow);

    const settingsRow = h('div', { className: 'yt-key-row' });
    settingsRow.appendChild(h('span', { className: 'yt-setting-label' }, 'History dock display condition'));
    const histVisSel = h(
      'select',
      {
        className: 'yt-select yt-history-visibility-select',
        'aria-label': 'History tab visibility',
        onchange: (e) => setHistoryTabVisibility(e.target.value)
      },
      h('option', { value: 'always' }, 'Always shown'),
      h('option', { value: 'with_tabs' }, 'Only with open/minimized tabs'),
      h('option', { value: 'never' }, 'Never shown')
    );
    histVisSel.value = getHistoryTabVisibility();
    settingsRow.appendChild(histVisSel);
    histSec.appendChild(settingsRow);

    const clearHistRow = h('div', { style: 'display:flex;justify-content:flex-end;' });
    const clearHistBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-del-btn yt-settings-clear-history-btn',
        onclick: async () => {
          const confirmed = await showShadowConfirmDialog({
            title: 'Clear All Saved History?',
            message: 'Clear all cached summaries? Open windows will remain.',
            confirmLabel: 'Clear All History',
            cancelLabel: 'Cancel',
            danger: true,
            triggerEl: clearHistBtn
          });
          if (!confirmed) return;
          const clearRes = clearAllCache();
          updateDockHistoryTab();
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
      'Clear All Saved History'
    );
    clearHistRow.appendChild(clearHistBtn);
    histSec.appendChild(clearHistRow);

    // --- SECTION 7: API KEYS & CUSTOM MODELS ---
    const keysSec = makeSection('keys', 'Google AI Studio API Keys & Custom Models');
    keysSec.appendChild(
      h(
        'div',
        { className: 'yt-dialog-info' },
        'Keys are stored locally in your userscript manager storage and sent only to generativelanguage.googleapis.com.'
      )
    );

    const keysList = h('div', { className: 'yt-keys-list' });
    function renderKeys() {
      clearEl(keysList);
      const keys = getStoredKeys();
      if (keys.length === 0) {
        keysList.appendChild(h('div', { className: 'yt-no-keys' }, 'No API keys stored yet. Add one below:'));
        return;
      }
      for (const k of keys) {
        const row = h('div', { className: 'yt-key-row' });
        const nameInput = h('input', {
          className: 'yt-input yt-key-name-input',
          value: k.name,
          onchange: (e) => {
            k.name = e.target.value.trim() || 'Key';
            saveStoredKeys(keys);
          }
        });
        const last4 = k.key.length >= 4 ? k.key.slice(-4) : k.key;
        const keyMask = h('span', { className: 'yt-key-mask' }, `••••${last4}`);
        const delBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-del-btn',
            onclick: () => {
              const idx = keys.indexOf(k);
              if (idx !== -1) {
                keys.splice(idx, 1);
                saveStoredKeys(keys);
                renderKeys();
              }
            }
          },
          'Delete'
        );
        row.appendChild(nameInput);
        row.appendChild(keyMask);
        row.appendChild(delBtn);
        keysList.appendChild(row);
      }
    }
    renderKeys();
    keysSec.appendChild(keysList);

    const form = h('div', { className: 'yt-add-key-form', style: 'border-top:none;padding-top:4px;' });
    const nicknameInput = h('input', {
      className: 'yt-input',
      placeholder: 'Key Nickname (e.g. Work or Free Tier)',
      value: ''
    });
    const keyInput = h('input', {
      className: 'yt-input',
      type: 'password',
      placeholder: 'AIzaSy...'
    });
    const addBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn',
        onclick: () => {
          const rawKey = keyInput.value.trim();
          if (!rawKey) return;
          const name = nicknameInput.value.trim() || `Key ${getStoredKeys().length + 1}`;
          const keys = getStoredKeys();
          keys.push({
            id: 'k_' + Math.random().toString(36).slice(2, 8),
            name: name,
            key: rawKey
          });
          saveStoredKeys(keys);
          nicknameInput.value = '';
          keyInput.value = '';
          renderKeys();
        }
      },
      'Add Key'
    );
    form.appendChild(nicknameInput);
    form.appendChild(keyInput);
    form.appendChild(addBtn);
    keysSec.appendChild(form);

    // Custom Models Manager
    keysSec.appendChild(h('div', { className: 'yt-settings-group-title', style: 'margin-top:6px;' }, 'Custom Gemini Models'));
    const customList = h('div', { className: 'yt-keys-list' });
    function renderCustomModels() {
      clearEl(customList);
      const list = getCustomModels();
      if (list.length === 0) {
        customList.appendChild(h('div', { className: 'yt-no-keys' }, 'No custom model IDs added.'));
        return;
      }
      for (const mid of list) {
        const cRow = h('div', { className: 'yt-key-row' });
        cRow.appendChild(h('span', { className: 'yt-setting-label' }, mid));
        cRow.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'yt-sec-btn yt-del-btn',
              onclick: () => {
                removeCustomModel(mid);
                renderCustomModels();
                populateSummaryModelSel();
              }
            },
            'Remove'
          )
        );
        customList.appendChild(cRow);
      }
    }
    renderCustomModels();
    keysSec.appendChild(customList);

    const addCustomRow = h('div', { className: 'yt-key-row' });
    const customModelInput = h('input', {
      type: 'text',
      className: 'yt-input yt-custom-model-input',
      style: 'flex:1;',
      placeholder: 'Custom free model ID (e.g. gemini-3.8-flash)'
    });
    const addCustomBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-add-custom-model-btn',
        onclick: () => {
          const val = customModelInput.value.trim();
          if (!val) return;
          addCustomModel(val);
          customModelInput.value = '';
          renderCustomModels();
          populateSummaryModelSel();
        }
      },
      'Add Model'
    );
    addCustomRow.appendChild(customModelInput);
    addCustomRow.appendChild(addCustomBtn);
    keysSec.appendChild(addCustomRow);

    const maintRow = h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px;' });
    maintRow.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-refresh-models-btn',
          onclick: async () => {
            const keys = getStoredKeys();
            if (!keys.length) {
              showGlobalToast('Add an API key first to check models');
              return;
            }
            showGlobalToast('Refreshing Gemini model availability...');
            for (const k of keys) {
              await checkModelsForKey(k, true);
            }
            if (maximizedWindow) maximizedWindow.renderAll();
            showGlobalToast('Gemini model availability updated.');
          }
        },
        'Refresh Model Availability'
      )
    );
    keysSec.appendChild(maintRow);

    // Export & Import Settings
    const transferCard = h('div', {
      className: 'yt-settings-transfer-card',
      'data-setting': 'settings-transfer-card'
    });
    transferCardEl = transferCard;
    transferCard.appendChild(
      h('div', { className: 'yt-settings-group-title', style: 'margin-top:4px;' }, 'Export & Import Settings')
    );
    transferCard.appendChild(
      h(
        'div',
        { className: 'yt-dialog-info', style: 'margin:0;' },
        'Export appearance, summary, title, podcast, and TTS preferences to JSON or import them from a backup.'
      )
    );

    const includeKeysStateRow = makeToggleRow(
      'Include API keys in export (off by default)',
      false,
      'yt-export-include-keys-checkbox',
      'Include API keys in export',
      (checked) => {
        includeKeysWarning.style.display = checked ? 'block' : 'none';
      }
    );
    const includeKeysCb = includeKeysStateRow.cb;
    includeKeysCb.setAttribute('data-setting', 'export-include-keys');
    transferCard.appendChild(includeKeysStateRow.row);

    const includeKeysWarning = h(
      'div',
      {
        className: 'yt-export-keys-warning',
        style: 'display:none;'
      },
      'Warning: Exported JSON will include your Gemini API keys in plaintext. Store it safely.'
    );
    transferCard.appendChild(includeKeysWarning);

    const transferBtnsRow = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' });
    const transferStatusEl = h('div', {
      className: 'yt-settings-transfer-status',
      'data-testid': 'settings-transfer-status',
      role: 'status',
      style: 'display:none;'
    });
    function setTransferStatus(kind, msg) {
      transferStatusEl.textContent = msg;
      transferStatusEl.classList.toggle('is-error', kind === 'error');
      transferStatusEl.style.display = msg ? 'block' : 'none';
    }

    const exportJsonBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn yt-export-settings-btn',
        'data-setting': 'export-settings-btn',
        onclick: () => {
          const includeKeys = Boolean(includeKeysCb.checked);
          const payload = exportUserscriptSettings({ includeApiKeys: includeKeys });
          const jsonText = JSON.stringify(payload, null, 2);
          const dateStamp = new Date().toISOString().slice(0, 10);
          const filename = `youtube-feed-summariser-settings-${dateStamp}.json`;
          try {
            const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const dl = h('a', { href: url, download: filename, style: 'display:none;' });
            document.body.appendChild(dl);
            dl.click();
            dl.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            const keyNote = payload.includesApiKeys
              ? `${payload.apiKeys?.length || 0} API key(s) included`
              : 'API keys excluded';
            setTransferStatus('success', `Exported ${filename} (${keyNote}).`);
            showGlobalToast(`Settings exported (${keyNote})`);
          } catch (_) {
            setTransferStatus('error', 'Failed to export settings file.');
          }
        }
      },
      'Export Settings (.json)'
    );

    const copyJsonBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-copy-settings-btn',
        'data-setting': 'copy-settings-btn',
        onclick: async () => {
          const includeKeys = Boolean(includeKeysCb.checked);
          const payload = exportUserscriptSettings({ includeApiKeys: includeKeys });
          const jsonText = JSON.stringify(payload, null, 2);
          const copied = await copyTextSafely(jsonText);
          if (copied) {
            const keyNote = payload.includesApiKeys
              ? `${payload.apiKeys?.length || 0} API key(s) included`
              : 'API keys excluded';
            setTransferStatus('success', `Copied settings JSON to clipboard (${keyNote}).`);
            showGlobalToast('Settings JSON copied');
          } else {
            setTransferStatus('error', 'Clipboard blocked; use Export Settings (.json) instead.');
          }
        }
      },
      'Copy JSON'
    );

    const applyImportText = (rawText) => {
      const res = importUserscriptSettings(rawText);
      if (res.ok) {
        const parts = [];
        if (res.importedCount) parts.push(`${res.importedCount} setting(s)`);
        if (res.importedKeysCount) parts.push(`${res.importedKeysCount} API key(s)`);
        const msg = `Imported ${parts.join(' and ') || 'settings'} successfully.`;
        showGlobalToast(msg);
        announceLive(msg);
        const savedCat = activeCat;
        closeDialog({ skipRestoreFocus: true });
        openSettingsDialog(onClose, { openerEl: prevOpenerEl });
        const reopened = modalsContainer?.querySelector('.yt-settings-dialog-box');
        const tabBtn = reopened?.querySelector(`.yt-settings-tab[data-settings-tab="${savedCat}"]`);
        if (tabBtn) tabBtn.click();
        const stEl = reopened?.querySelector('.yt-settings-transfer-status');
        if (stEl) {
          stEl.textContent = msg;
          stEl.classList.remove('is-error');
          stEl.style.display = 'block';
        }
      } else {
        setTransferStatus('error', res.error || 'Could not import settings JSON.');
      }
    };

    const importFileInput = h('input', {
      type: 'file',
      accept: 'application/json,.json',
      className: 'yt-import-settings-file',
      'data-setting': 'import-settings-file',
      style: 'display:none;',
      onchange: async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          const txt = await f.text();
          applyImportText(txt);
        } catch (_) {
          setTransferStatus('error', 'Could not read selected file.');
        }
      }
    });

    const importFileBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-import-settings-btn',
        'data-setting': 'import-settings-btn',
        onclick: () => importFileInput.click()
      },
      'Import Settings (.json)'
    );

    const pasteWrap = h('div', { style: 'display:none;flex-direction:column;gap:8px;' });
    const pasteToggleBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-import-paste-toggle-btn',
        'data-setting': 'import-settings-paste-toggle',
        onclick: () => {
          const showing = pasteWrap.style.display !== 'none';
          pasteWrap.style.display = showing ? 'none' : 'flex';
          pasteToggleBtn.textContent = showing ? 'Paste JSON' : 'Hide JSON Box';
        }
      },
      'Paste JSON'
    );

    const pasteTextarea = h('textarea', {
      className: 'yt-input yt-import-settings-json-input',
      'data-setting': 'import-settings-json-input',
      rows: '4',
      style: 'width:100%;font-family:monospace;font-size:11px;min-height:76px;resize:vertical;',
      placeholder: 'Paste exported settings JSON here...'
    });
    const applyPasteBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn yt-apply-import-json-btn',
        'data-setting': 'apply-import-json-btn',
        style: 'align-self:flex-end;',
        onclick: () => applyImportText(pasteTextarea.value)
      },
      'Apply Imported JSON'
    );
    pasteWrap.appendChild(pasteTextarea);
    pasteWrap.appendChild(applyPasteBtn);

    transferBtnsRow.appendChild(exportJsonBtn);
    transferBtnsRow.appendChild(copyJsonBtn);
    transferBtnsRow.appendChild(importFileInput);
    transferBtnsRow.appendChild(importFileBtn);
    transferBtnsRow.appendChild(pasteToggleBtn);

    transferCard.appendChild(transferBtnsRow);
    transferCard.appendChild(pasteWrap);
    transferCard.appendChild(transferStatusEl);
    keysSec.appendChild(transferCard);

    scrollBody.appendChild(appSec);
    scrollBody.appendChild(sumSec);
    scrollBody.appendChild(titleSec);
    scrollBody.appendChild(podSec);
    scrollBody.appendChild(ttsSec);
    scrollBody.appendChild(histSec);
    scrollBody.appendChild(keysSec);
    box.appendChild(scrollBody);

    cleanupInteractions = attachFloatingWindowInteractions({
      box,
      headerEl: header,
      initialBounds: initBounds,
      minWidth: 360,
      minHeight: 340,
      onSaveBounds: (b) => setLastSettingsBounds(b),
      onFocus: () => {
        if (overlayReg) overlayReg.raise();
      }
    });
    scrim._ytaisCleanup = cleanupInteractions;

    overlayReg = registerOverlayDialog({
      id: 'settings',
      tier: 'settings_modal',
      kind: 'settings',
      scrimEl: scrim,
      boxEl: box,
      closeFn: closeDialog,
      openerEl: prevOpenerEl,
      trapFocus: false
    });

    scrim.appendChild(box);
    modalsContainer.appendChild(scrim);
    applyCategoryFilter(activeCat);
    const initialSettingsFocus = tabsBar.querySelector('.yt-settings-tab.active') || closeBtn;
    if (initialSettingsFocus && typeof initialSettingsFocus.focus === 'function') {
      try { initialSettingsFocus.focus(); } catch (_) {}
    }
  }
  const openKeyManagerDialog = openSettingsDialog;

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
    const searchBar = h('div', { className: 'yt-history-search-bar' });
    const searchInput = h('input', {
      type: 'text',
      className: 'yt-history-search-input',
      placeholder: 'Search previous summaries by title or content…'
    });
    searchBar.appendChild(searchInput);
    box.appendChild(searchBar);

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

    function renderList(query = '') {
      clearEl(listContainer);
      const allItems = getAllCachedSummaries();
      const q = query.toLowerCase().trim();
      const filtered = q
        ? allItems.filter(
            (it) => it.title.toLowerCase().includes(q) || (it.text || '').toLowerCase().includes(q)
          )
        : allItems;

      subtitle.textContent = `${allItems.length} previous summar${allItems.length === 1 ? 'y' : 'ies'} saved`;

      if (filtered.length === 0) {
        const empty = h(
          'div',
          { className: 'yt-history-empty' },
          q
            ? `No previous summaries match "${query}".`
            : 'No previous summaries yet. Videos you summarize will be saved here so you can access them even after closing the window.'
        );
        listContainer.appendChild(empty);
        return;
      }

      for (const item of filtered) {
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
        metaRow.appendChild(
          h('span', { className: 'yt-history-date' }, new Date(item.ts).toLocaleDateString())
        );

        const snippetText = (item.text || '')
          .replace(/[#*`_\[\]]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160);
        const snippetEl = h('div', { className: 'yt-history-snippet' }, snippetText ? `${snippetText}…` : 'Summary ready.');

        infoCol.appendChild(itemTitle);
        infoCol.appendChild(metaRow);
        infoCol.appendChild(snippetEl);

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
            className: 'yt-sec-btn yt-history-del-btn',
            title: 'Remove from history',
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
