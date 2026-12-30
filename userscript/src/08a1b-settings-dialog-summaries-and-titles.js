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

    // Custom Summary Prompt Templates & Quick Presets
    const tplWrap = h('div', { className: 'yt-template-manager' });
    const tplHeaderRow = h('div', { className: 'yt-key-row' });
    tplHeaderRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Active Prompt Template'));
    const sumTplSel = h('select', {
      className: 'yt-select yt-settings-template-select',
      'aria-label': 'Active Summary Prompt Template',
      onchange: (e) => {
        const nextId = setActivePromptTemplateId(e.target.value);
        syncTemplateManagerUi();
        const active = resolveActivePromptTemplate(nextId, getCustomPromptTemplates());
        announceLive(active ? `Prompt template set to ${active.label}` : 'Prompt template reset to Default');
      }
    });
    tplHeaderRow.appendChild(sumTplSel);
    tplWrap.appendChild(tplHeaderRow);

    const tplPresetBar = h('div', { className: 'yt-template-preset-chips', role: 'group', 'aria-label': 'Quick Prompt Presets' });
    const tplCustomList = h('div', { className: 'yt-template-custom-list' });
    const tplStatusEl = h('div', { className: 'yt-template-status', role: 'status', 'aria-live': 'polite' });
    let editingTplId = '';

    const tplNameInput = h('input', {
      type: 'text',
      className: 'yt-input yt-template-name-input',
      placeholder: 'Template name (e.g. Investor Brief)',
      maxlength: String(MAX_PROMPT_TEMPLATE_LABEL_CHARS),
      'aria-label': 'Prompt template name'
    });
    const tplDescInput = h('input', {
      type: 'text',
      className: 'yt-input yt-template-desc-input',
      placeholder: 'Optional short description',
      maxlength: String(MAX_PROMPT_TEMPLATE_DESC_CHARS),
      'aria-label': 'Prompt template description'
    });
    const tplInstrInput = h('textarea', {
      className: 'yt-input yt-template-instruction-input',
      placeholder: 'Extra prompt instructions appended when summarizing...',
      rows: '3',
      maxlength: String(MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS),
      'aria-label': 'Prompt template instructions'
    });
    const tplSaveBtn = h('button', { type: 'button', className: 'yt-btn yt-template-save-btn' }, 'Save Template');
    const tplCancelEditBtn = h('button', { type: 'button', className: 'yt-btn yt-template-cancel-btn', style: 'display:none;' }, 'Cancel');

    function setTplStatus(msg, isError = false) {
      tplStatusEl.textContent = msg || '';
      tplStatusEl.classList.toggle('is-error', Boolean(isError));
    }

    function resetTplForm() {
      editingTplId = '';
      tplNameInput.value = '';
      tplDescInput.value = '';
      tplInstrInput.value = '';
      tplSaveBtn.textContent = 'Save Template';
      tplCancelEditBtn.style.display = 'none';
    }

    function syncTemplateManagerUi() {
      const custom = getCustomPromptTemplates();
      const activeId = getActivePromptTemplateId();
      populatePromptTemplateSelectOptions(sumTplSel, activeId, custom);
      clearEl(tplPresetBar);
      tplPresetBar.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `yt-template-chip ${!activeId ? 'active' : ''}`,
            'data-template-id': '',
            'aria-pressed': !activeId ? 'true' : 'false',
            onclick: () => {
              setActivePromptTemplateId('');
              syncTemplateManagerUi();
              announceLive('Prompt template reset to Default');
            }
          },
          'Default'
        )
      );
      for (const preset of BUILTIN_PROMPT_TEMPLATES) {
        tplPresetBar.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: `yt-template-chip ${activeId === preset.id ? 'active' : ''}`,
              'data-template-id': preset.id,
              'aria-pressed': activeId === preset.id ? 'true' : 'false',
              title: preset.description,
              onclick: () => {
                setActivePromptTemplateId(preset.id);
                syncTemplateManagerUi();
                announceLive(`Applied quick preset: ${preset.label}`);
              }
            },
            preset.label
          )
        );
      }

      clearEl(tplCustomList);
      if (custom.length === 0) {
        tplCustomList.appendChild(
          h('div', { className: 'yt-template-empty' }, 'No custom prompt templates yet. Create one below or pick a quick preset above.')
        );
        return;
      }
      for (const tpl of custom) {
        const row = h('div', { className: `yt-template-item ${activeId === tpl.id ? 'active' : ''}`, 'data-template-id': tpl.id });
        const meta = h('div', { className: 'yt-template-item-meta' });
        meta.appendChild(h('strong', {}, tpl.label));
        if (tpl.description) {
          meta.appendChild(h('span', { className: 'yt-template-item-desc' }, tpl.description));
        }
        const actions = h('div', { className: 'yt-template-item-actions' });
        actions.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'yt-btn yt-template-apply-btn',
              onclick: () => {
                setActivePromptTemplateId(tpl.id);
                syncTemplateManagerUi();
                setTplStatus(`Applied "${tpl.label}".`);
              }
            },
            activeId === tpl.id ? 'Active' : 'Use'
          )
        );
        actions.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'yt-btn yt-template-edit-btn',
              onclick: () => {
                editingTplId = tpl.id;
                tplNameInput.value = tpl.label;
                tplDescInput.value = tpl.description || '';
                tplInstrInput.value = tpl.instruction;
                tplSaveBtn.textContent = 'Update Template';
                tplCancelEditBtn.style.display = 'inline-flex';
                tplNameInput.focus();
                setTplStatus(`Editing "${tpl.label}".`);
              }
            },
            'Edit'
          )
        );
        actions.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'yt-btn yt-template-delete-btn',
              onclick: async (e) => {
                const confirmed = await showShadowConfirmDialog({
                  title: 'Delete Prompt Template?',
                  message: `Remove "${tpl.label}" from your custom prompt templates?`,
                  confirmLabel: 'Delete',
                  cancelLabel: 'Cancel',
                  danger: true,
                  triggerEl: e.currentTarget,
                  afterConfirmFocusEl: tplNameInput
                });
                if (!confirmed) return;
                const nextList = deleteCustomPromptTemplate(getCustomPromptTemplates(), tpl.id);
                setCustomPromptTemplates(nextList);
                if (getActivePromptTemplateId() === tpl.id) {
                  setActivePromptTemplateId('');
                }
                if (editingTplId === tpl.id) resetTplForm();
                syncTemplateManagerUi();
                setTplStatus(`Deleted "${tpl.label}".`);
              }
            },
            'Delete'
          )
        );
        row.appendChild(meta);
        row.appendChild(actions);
        tplCustomList.appendChild(row);
      }
    }

    tplSaveBtn.onclick = () => {
      const result = upsertCustomPromptTemplate(getCustomPromptTemplates(), {
        id: editingTplId || undefined,
        label: tplNameInput.value,
        description: tplDescInput.value,
        instruction: tplInstrInput.value
      });
      if (result.error || !result.template) {
        setTplStatus(result.error || 'Could not save template.', true);
        return;
      }
      setCustomPromptTemplates(result.templates);
      setActivePromptTemplateId(result.template.id);
      const wasEdit = Boolean(editingTplId);
      resetTplForm();
      syncTemplateManagerUi();
      setTplStatus(`${wasEdit ? 'Updated' : 'Saved'} and applied "${result.template.label}".`);
    };
    tplCancelEditBtn.onclick = () => {
      resetTplForm();
      setTplStatus('');
    };

    const tplForm = h('div', { className: 'yt-template-form' });
    tplForm.appendChild(tplNameInput);
    tplForm.appendChild(tplDescInput);
    tplForm.appendChild(tplInstrInput);
    const tplFormActions = h('div', { className: 'yt-template-form-actions' });
    tplFormActions.appendChild(tplSaveBtn);
    tplFormActions.appendChild(tplCancelEditBtn);
    tplForm.appendChild(tplFormActions);
    tplForm.appendChild(tplStatusEl);

    const tplTransferWrap = h('div', {
      className: 'yt-template-transfer',
      style: 'margin-top:8px;padding-top:8px;border-top:1px solid var(--md-outline-variant, rgba(255,255,255,0.12));display:flex;flex-direction:column;gap:6px;'
    });
    const tplTransferRow = h('div', { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;' });
    const tplImportModeSel = h(
      'select',
      {
        className: 'yt-select yt-template-import-mode',
        'aria-label': 'Prompt template import mode',
        style: 'margin-left:auto;font-size:11px;padding:3px 6px;'
      },
      h('option', { value: 'merge' }, 'Import: Merge'),
      h('option', { value: 'replace' }, 'Import: Replace')
    );
    const tplPastePanel = h('div', {
      className: 'yt-template-paste-panel',
      style: 'display:none;flex-direction:column;gap:6px;'
    });
    const tplPasteInput = h('textarea', {
      className: 'yt-input yt-template-paste-input',
      rows: '3',
      placeholder: 'Paste exported JSON backup or [{"id":"brief","label":"Brief","instruction":"..."}]',
      'aria-label': 'Paste prompt templates JSON',
      style: 'font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;'
    });
    const tplPasteToggleBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-btn yt-template-paste-toggle-btn',
        'aria-expanded': 'false'
      },
      'Paste JSON'
    );

    const applyTplImportJson = (rawText) => {
      const mode = tplImportModeSel.value === 'replace' ? 'replace' : 'merge';
      const res = parseCustomPromptTemplatesImport(rawText, getCustomPromptTemplates(), mode);
      if (!res.ok) {
        setTplStatus(res.error || 'Failed to import prompt templates.', true);
        return;
      }
      setCustomPromptTemplates(res.templates);
      const curActive = getActivePromptTemplateId();
      if (curActive && !resolveActivePromptTemplate(curActive, res.templates)) {
        setActivePromptTemplateId('');
      }
      const parts = [];
      if (res.mode === 'replace') {
        parts.push(`Replaced list with ${res.importedCount} template(s)`);
      } else {
        if (res.importedCount > 0) parts.push(`imported ${res.importedCount}`);
        if (res.replacedCount > 0) parts.push(`updated ${res.replacedCount}`);
      }
      if (res.skippedCount > 0) parts.push(`skipped ${res.skippedCount}`);
      const summary = parts.length > 0 ? parts.join(', ') : 'Done';
      syncTemplateManagerUi();
      setTplStatus(`${summary.charAt(0).toUpperCase() + summary.slice(1)}.`);
      tplPasteInput.value = '';
      tplPastePanel.style.display = 'none';
      tplPasteToggleBtn.textContent = 'Paste JSON';
      tplPasteToggleBtn.setAttribute('aria-expanded', 'false');
    };

    const tplExportJsonBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-btn yt-template-export-btn',
        onclick: () => {
          const custom = getCustomPromptTemplates();
          if (custom.length === 0) {
            setTplStatus('No custom prompt templates to export yet.', true);
            return;
          }
          try {
            const payload = exportCustomPromptTemplatesBackup(custom);
            const jsonText = JSON.stringify(payload, null, 2);
            const dateStamp = new Date().toISOString().slice(0, 10);
            const filename = `prompt-templates-${dateStamp}.json`;
            const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const dl = h('a', { href: url, download: filename, style: 'display:none;' });
            document.body.appendChild(dl);
            dl.click();
            dl.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setTplStatus(`Exported ${payload.count} template(s) to ${filename}.`);
            showGlobalToast(`Exported ${payload.count} prompt template(s)`);
          } catch (_) {
            setTplStatus('Failed to export prompt templates file.', true);
          }
        }
      },
      'Export .json'
    );

    const tplCopyJsonBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-btn yt-template-copy-btn',
        onclick: async () => {
          const custom = getCustomPromptTemplates();
          if (custom.length === 0) {
            setTplStatus('No custom prompt templates to copy yet.', true);
            return;
          }
          const payload = exportCustomPromptTemplatesBackup(custom);
          const copied = await copyTextSafely(JSON.stringify(payload, null, 2));
          if (copied) {
            setTplStatus(`Copied ${payload.count} template(s) as JSON.`);
          } else {
            setTplStatus('Clipboard copy unavailable. Use Export .json instead.', true);
          }
        }
      },
      'Copy JSON'
    );

    const tplImportFileInput = h('input', {
      type: 'file',
      accept: '.json,application/json',
      className: 'yt-template-file-input',
      style: 'display:none;',
      onchange: async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 512 * 1024) {
          setTplStatus('Template JSON file is too large (max 512 KB).', true);
          return;
        }
        try {
          const text = await file.text();
          applyTplImportJson(text);
        } catch (_) {
          setTplStatus('Could not read selected file.', true);
        }
      }
    });

    const tplImportFileBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-btn yt-template-import-file-btn',
        onclick: () => tplImportFileInput.click()
      },
      'Import .json'
    );

    tplPasteToggleBtn.onclick = () => {
      const opening = tplPastePanel.style.display === 'none';
      tplPastePanel.style.display = opening ? 'flex' : 'none';
      tplPasteToggleBtn.textContent = opening ? 'Hide Paste' : 'Paste JSON';
      tplPasteToggleBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
      if (opening) tplPasteInput.focus();
    };

    const tplPasteApplyBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-btn yt-template-paste-apply-btn',
        onclick: () => applyTplImportJson(tplPasteInput.value)
      },
      'Apply JSON'
    );
    const tplPasteCancelBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-btn yt-template-paste-cancel-btn',
        onclick: () => {
          tplPasteInput.value = '';
          tplPastePanel.style.display = 'none';
          tplPasteToggleBtn.textContent = 'Paste JSON';
          tplPasteToggleBtn.setAttribute('aria-expanded', 'false');
        }
      },
      'Cancel'
    );

    tplTransferRow.appendChild(tplExportJsonBtn);
    tplTransferRow.appendChild(tplCopyJsonBtn);
    tplTransferRow.appendChild(tplImportFileBtn);
    tplTransferRow.appendChild(tplPasteToggleBtn);
    tplTransferRow.appendChild(tplImportModeSel);
    tplTransferRow.appendChild(tplImportFileInput);
    const tplPasteActions = h('div', { style: 'display:flex;align-items:center;gap:6px;' });
    tplPasteActions.appendChild(tplPasteApplyBtn);
    tplPasteActions.appendChild(tplPasteCancelBtn);
    tplPastePanel.appendChild(tplPasteInput);
    tplPastePanel.appendChild(tplPasteActions);
    tplTransferWrap.appendChild(tplTransferRow);
    tplTransferWrap.appendChild(tplPastePanel);

    tplWrap.appendChild(tplPresetBar);
    tplWrap.appendChild(tplCustomList);
    tplWrap.appendChild(tplForm);
    tplWrap.appendChild(tplTransferWrap);
    sumSec.appendChild(tplWrap);
    syncTemplateManagerUi();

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

