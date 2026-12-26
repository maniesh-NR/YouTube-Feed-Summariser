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

