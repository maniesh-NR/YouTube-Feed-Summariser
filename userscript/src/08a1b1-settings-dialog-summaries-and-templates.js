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
