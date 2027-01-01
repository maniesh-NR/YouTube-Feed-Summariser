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

