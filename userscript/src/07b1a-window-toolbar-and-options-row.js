    buildToolbar() {
      const toolbar = h('div', { className: 'yt-win-toolbar' });

      // Row 1
      const r1 = h('div', { className: 'yt-toolbar-row' });

      // Mode toggle
      const modeWrap = h('div', { className: 'yt-segmented-btn' });
      const sumBtn = h(
        'button',
        {
          className: `yt-seg-btn ${this.mode === 'summary' ? 'active' : ''}`,
          disabled: this.status === 'loading',
          onclick: () => {
            if (this.mode !== 'summary') {
              this.stopPodcastPlayback();
              this.mode = 'summary';
              this.onModeOrSourceChanged();
            }
          }
        },
        'Summarize'
      );
      const trnBtn = h(
        'button',
        {
          className: `yt-seg-btn ${this.mode === 'transcript' ? 'active' : ''}`,
          disabled: this.status === 'loading',
          onclick: () => {
            if (this.mode !== 'transcript') {
              this.stopPodcastPlayback();
              this.mode = 'transcript';
              this.onModeOrSourceChanged();
            }
          }
        },
        'Transcribe'
      );
      const podBtn = h(
        'button',
        {
          className: `yt-seg-btn yt-podcast-mode-btn ${this.mode === 'podcast' ? 'active' : ''}`,
          disabled: this.status === 'loading',
          title: 'Interactive multi-host NotebookLM-style podcast studio',
          onclick: () => this.switchToPodcastMode()
        },
        'Podcast'
      );
      this.sumModeBtn = sumBtn;
      this.trnModeBtn = trnBtn;
      this.podModeBtn = podBtn;
      modeWrap.appendChild(sumBtn);
      modeWrap.appendChild(trnBtn);
      modeWrap.appendChild(podBtn);
      r1.appendChild(modeWrap);

      // Source toggle
      const srcWrap = h('div', { className: 'yt-segmented-btn' });
      const vidBtn = h(
        'button',
        {
          className: `yt-seg-btn ${this.source === 'video' ? 'active' : ''}`,
          disabled: this.status === 'loading' || this.modelId.includes('Ask'),
          onclick: () => {
            if (this.source !== 'video') {
              this.source = 'video';
              setLastSource('video');
              this.onModeOrSourceChanged();
            }
          }
        },
        'Video'
      );
      const txtBtn = h(
        'button',
        {
          className: `yt-seg-btn ${this.source === 'text' ? 'active' : ''}`,
          disabled: this.status === 'loading' || this.modelId.includes('Ask'),
          onclick: () => {
            if (this.source !== 'text') {
              this.source = 'text';
              setLastSource('text');
              this.onModeOrSourceChanged();
            }
          }
        },
        'Transcript'
      );
      this.vidSrcBtn = vidBtn;
      this.txtSrcBtn = txtBtn;
      srcWrap.appendChild(vidBtn);
      srcWrap.appendChild(txtBtn);
      r1.appendChild(srcWrap);

      // Model select + recheck
      const modelWrap = h('div', { className: 'yt-control-wrap' });
      const modelSel = h('select', {
        className: 'yt-select yt-model-select',
        onchange: (e) => {
          if (e.target.value === '__custom__') {
            const custom = prompt('Enter custom Gemini model ID (e.g. gemini-3.8-flash):');
            if (custom && custom.trim()) {
              addCustomModel(custom.trim());
              this.modelId = custom.trim();
              setLastModel(this.modelId);
            }
          } else {
            this.modelId = e.target.value;
            setLastModel(this.modelId);
          }
          if (this.modelId.includes('Ask')) {
            this.source = 'video';
          }
          this.commit(true);
          if (this.status === 'loading' || this.status === 'error') {
            this.startJob();
          }
          this.renderAll();
        }
      });
      this.populateModelSelect(modelSel);
      this.toolbarModelSel = modelSel;
      this._lastToolbarModelMode = this.mode;
      this._lastCustomModelsSig = JSON.stringify(getCustomModels());
      const recheckBtn = h(
        'button',
        {
          className: 'yt-icon-tool-btn',
          title: 'Re-check models',
          onclick: async () => {
            const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
            if (keyObj) {
              await checkModelsForKey(keyObj, true);
              this.populateModelSelect(modelSel);
            }
          }
        },
        iconRefresh(16)
      );
      modelWrap.appendChild(modelSel);
      modelWrap.appendChild(recheckBtn);
      r1.appendChild(modelWrap);

      // Key select + manage keys button
      const keyWrap = h('div', { className: 'yt-control-wrap' });
      const keySel = h('select', {
        className: 'yt-select yt-key-select',
        onchange: (e) => {
          if (e.target.value === '__manage__') {
            openKeyManagerDialog(() => this.renderAll());
          } else {
            this.keyId = e.target.value;
            setLastKeyId(this.keyId);
            this.commit(true);
            if (this.status === 'loading' || this.status === 'error') {
              this.startJob();
            }
            this.renderAll();
          }
        }
      });
      this.populateKeySelect(keySel);
      this.toolbarKeySel = keySel;
      this._lastKeysSig = getStoredKeys().map((k) => `${k.id}:${k.name}:${String(k.key || '').slice(-4)}`).join('|');
      const gearBtn = h(
        'button',
        {
          className: 'yt-icon-tool-btn',
          title: 'Manage API keys',
          onclick: () => openKeyManagerDialog(() => this.renderAll())
        },
        iconGear(16)
      );
      const histBtn = h(
        'button',
        {
          className: 'yt-icon-tool-btn yt-history-btn',
          title: 'Browse previous summaries (History)',
          onclick: () => openHistoryDialog()
        },
        iconHistory(16)
      );
      keyWrap.appendChild(keySel);
      keyWrap.appendChild(gearBtn);
      keyWrap.appendChild(histBtn);
      r1.appendChild(keyWrap);

      // Spacer
      r1.appendChild(h('div', { className: 'yt-spacer' }));

      // TTS Speech Controls
      const ttsControls = this.buildTtsControls();
      r1.appendChild(ttsControls);

      // Primary Action Button
      let btnLabel = this.mode === 'transcript' ? 'Transcribe' : this.mode === 'podcast' ? (this.podcastEpisode ? 'Regenerate Podcast' : 'Generate Podcast') : 'Start';
      if (this.status === 'loading') btnLabel = 'Restart';
      else if (this.mode !== 'podcast' && this.status === 'done') btnLabel = 'Regenerate';

      const actionBtn = h(
        'button',
        {
          className: 'yt-primary-btn',
          onclick: () => {
            if (this.mode === 'podcast') {
              this.generatePodcastFromSummary();
              return;
            }
            // Regenerate preserves persistent per-video follow-up chat history
            this.startJob();
          }
        },
        btnLabel
      );
      this.toolbarActionBtn = actionBtn;
      r1.appendChild(actionBtn);

      const compactBar = h('div', { className: 'yt-compact-options-bar' });
      const compactOptsBtn = h(
        'button',
        {
          className: 'yt-link-btn yt-compact-options-btn',
          style: 'display:none;',
          onclick: () => {
            this.compactOptionsOpen = !this.compactOptionsOpen;
            this.updateAdaptiveLayout();
          }
        },
        this.compactOptionsOpen ? 'Options ▴' : 'Options ▾'
      );
      const compactAdvBtn = h(
        'button',
        {
          className: 'yt-link-btn yt-compact-adv-btn',
          onclick: () => {
            const panel = this.windowBox?.querySelector('.yt-adv-panel');
            if (panel) {
              const isHidden = panel.style.display === 'none';
              panel.style.display = isHidden ? 'grid' : 'none';
            }
          }
        },
        'Advanced ▾'
      );
      compactBar.appendChild(compactOptsBtn);
      compactBar.appendChild(compactAdvBtn);

      const r2 = this.buildOptionsRow();
      this.optionsRowEl = r2;

      toolbar.appendChild(r1);
      toolbar.appendChild(compactBar);
      toolbar.appendChild(r2);
      return toolbar;
    }

    buildOptionsRow() {
      const r2 = h('div', { className: 'yt-toolbar-row yt-options-row' });
      const isTranscribe = this.mode === 'transcript';
      const isAsk = this.modelId.includes('Ask');
      this._renderedOptionsTranscribe = isTranscribe;
      this.fcCheckboxInput = null;
      this.imgCheckboxInput = null;
      this.srcCheckboxInput = null;
      this.genCheckboxInput = null;
      this.tpFastBtn = null;
      this.tpDeepBtn = null;
      this.personaSelectEl = null;

      if (!isTranscribe) {
        const fcCheck = this.buildCheckbox('Fact-check', this.opts.fc, (v) => {
          this.opts.fc = v;
          this.saveOpts();
          if (v && this.mode === 'summary' && this.text && !this.fact) {
            this.runFactCheck();
          } else {
            this.renderBody();
          }
        });
        this.fcCheckboxInput = fcCheck.querySelector('input[type="checkbox"]');
        const imgCheck = this.buildCheckbox(
          isAsk ? 'Images & diagrams (Gemini coordinator)' : 'Images & diagrams',
          this.opts.img,
          (v) => {
            this.opts.img = v;
            this.saveOpts();
            this.renderBody();
          }
        );
        this.imgCheckboxInput = imgCheck.querySelector('input[type="checkbox"]');
        const srcCheck = this.buildCheckbox('Source links', this.opts.src, (v) => {
          this.opts.src = v;
          this.saveOpts();
          if (v && this.mode === 'summary' && this.text && !this.fact) {
            this.runFactCheck();
          } else {
            this.renderBody();
          }
        });
        this.srcCheckboxInput = srcCheck.querySelector('input[type="checkbox"]');
        const genCheck = this.buildCheckbox(
          isAsk ? 'AI images (Nano Banana)' : 'AI images',
          this.opts.gen,
          (v) => {
            this.opts.gen = v;
            this.saveOpts();
          }
        );
        this.genCheckboxInput = genCheck.querySelector('input[type="checkbox"]');

        r2.appendChild(fcCheck);
        r2.appendChild(imgCheck);
        r2.appendChild(srcCheck);
        r2.appendChild(genCheck);

        // Transcript Processing Panel
        const tpPanel = h('div', {
          className: 'yt-transcript-processing-panel',
          title: 'Transcript Processing: Choose between Fast (Concise executive brief) and Deep (Detailed exhaustive breakdown)'
        });
        const tpLabel = h('span', { className: 'yt-tp-label' }, 'Transcript Processing:');
        const tpFastBtn = h(
          'button',
          {
            className: `yt-tp-btn yt-tp-fast-btn ${this.opts.transcriptMode === 'fast' || !this.opts.transcriptMode ? 'active' : ''}`,
            title: 'Fast (Concise): Rapid executive takeaways (< 2 min read), punchy bullet points, high signal-to-noise ratio',
            onclick: () => {
              this.opts.transcriptMode = 'fast';
              this.saveOpts();
              tpFastBtn.classList.add('active');
              tpDeepBtn.classList.remove('active');
            }
          },
          '⚡ Fast (Concise)'
        );
        const tpDeepBtn = h(
          'button',
          {
            className: `yt-tp-btn yt-tp-deep-btn ${this.opts.transcriptMode === 'deep' ? 'active' : ''}`,
            title: 'Deep (Detailed): Exhaustive chronological analysis with timestamped sections, technical depth, and complete context',
            onclick: () => {
              this.opts.transcriptMode = 'deep';
              this.saveOpts();
              tpDeepBtn.classList.add('active');
              tpFastBtn.classList.remove('active');
            }
          },
          '🔍 Deep (Detailed)'
        );
        this.tpFastBtn = tpFastBtn;
        this.tpDeepBtn = tpDeepBtn;
        tpPanel.appendChild(tpLabel);
        tpPanel.appendChild(tpFastBtn);
        tpPanel.appendChild(tpDeepBtn);
        r2.appendChild(tpPanel);

        // FEAT-03: Summary Persona Preset selector
        const currentPersona = this.getSummaryPersona();
        const personaSelect = h(
          'select',
          {
            className: 'yt-select yt-persona-select',
            'aria-label': 'Summary Persona Preset',
            title: SUMMARY_PERSONA_PRESETS[currentPersona]?.description || 'Choose summary persona preset',
            onchange: (e) => {
              const nextPersona = setDefaultSummaryPersona(e.target.value);
              this.opts.persona = nextPersona;
              this.saveOpts();
              this.onModeOrSourceChanged();
              announceLive(`Summary persona switched to ${SUMMARY_PERSONA_PRESETS[nextPersona].label}`);
            }
          },
          ...Object.values(SUMMARY_PERSONA_PRESETS).map((p) =>
            h('option', { value: p.id, selected: currentPersona === p.id }, p.label)
          )
        );
        this.personaSelectEl = personaSelect;
        r2.appendChild(personaSelect);

        // Custom Summary Prompt Template & Quick Preset selector
        const tplSelect = h('select', {
          className: 'yt-select yt-prompt-template-select',
          'aria-label': 'Summary Prompt Template',
          onchange: (e) => {
            const nextId = setActivePromptTemplateId(e.target.value);
            const activeTpl = resolveActivePromptTemplate(nextId, getCustomPromptTemplates());
            announceLive(
              activeTpl
                ? `Prompt template switched to ${activeTpl.label}`
                : 'Prompt template reset to Default'
            );
          }
        });
        const customTpls = getCustomPromptTemplates();
        const activeTplId = getActivePromptTemplateId();
        const activeTpl = resolveActivePromptTemplate(activeTplId, customTpls);
        populatePromptTemplateSelectOptions(tplSelect, activeTplId, customTpls);
        tplSelect.title = activeTpl
          ? `Prompt Template: ${activeTpl.label}${activeTpl.description ? ' — ' + activeTpl.description : ''}`
          : 'Apply a quick preset or custom summary prompt template';
        this.promptTemplateSelectEl = tplSelect;
        r2.appendChild(tplSelect);
      }

      const autoCheck = this.buildCheckbox('Auto-start', getAutoStart(), (v) => {
        setAutoStart(v);
      });
      this.autoStartCheckboxInput = autoCheck.querySelector('input[type="checkbox"]');
      r2.appendChild(autoCheck);

      r2.appendChild(h('div', { className: 'yt-spacer' }));

      const advToggle = h(
        'button',
        {
          className: 'yt-link-btn',
          onclick: () => {
            const panel = this.windowBox.querySelector('.yt-adv-panel');
            if (panel) {
              const isHidden = panel.style.display === 'none';
              panel.style.display = isHidden ? 'grid' : 'none';
              advToggle.textContent = isHidden ? 'Advanced ▴' : 'Advanced ▾';
            }
          }
        },
        this.advPanelEl && this.advPanelEl.style.display !== 'none' ? 'Advanced ▴' : 'Advanced ▾'
      );
      r2.appendChild(advToggle);
      return r2;
    }

