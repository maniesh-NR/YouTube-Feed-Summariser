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

