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

