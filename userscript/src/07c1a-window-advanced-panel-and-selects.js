    buildCheckbox(label, checked, onChange, disabled = false) {
      const wrap = h('label', { className: `yt-checkbox-label ${disabled ? 'off' : ''}` });
      const input = h('input', {
        type: 'checkbox',
        checked: checked,
        disabled: disabled,
        onchange: (e) => onChange(e.target.checked)
      });
      wrap.appendChild(input);
      wrap.appendChild(document.createTextNode(label));
      return wrap;
    }

    saveOpts() {
      saveGlobalOpts(this.opts);
      this.commit(true);
    }

    populateModelSelect(select) {
      clearEl(select);

      // 1. YouTube Ask
      const askOpt = h(
        'option',
        {
          value: 'YouTube Ask (Gemini in the page)',
          disabled: this.mode === 'transcript'
        },
        'YouTube Ask (Gemini in the page) — Free, no API limit' + (this.mode === 'transcript' ? ' (summaries only)' : '')
      );
      select.appendChild(askOpt);

      // 2. Recommended Free Models
      const recGroup = h('optgroup', { label: 'Recommended free models' });
      for (const m of CONFIG.textModels) {
        recGroup.appendChild(h('option', { value: m }, m));
      }
      select.appendChild(recGroup);

      // 2b. Transcribe / Translate models when in transcript mode
      if (this.mode === 'transcript' && Array.isArray(CONFIG.transcribeModels)) {
        const txGroup = h('optgroup', { label: 'Free transcribe & live translate' });
        for (const tm of CONFIG.transcribeModels) {
          txGroup.appendChild(h('option', { value: tm }, tm));
        }
        select.appendChild(txGroup);
      }

      // 3. Custom Group
      const customs = getCustomModels();
      if (customs.length > 0) {
        const custGroup = h('optgroup', { label: 'Custom models' });
        for (const c of customs) {
          custGroup.appendChild(h('option', { value: c }, c));
        }
        select.appendChild(custGroup);
      }

      // 4. Add custom option
      select.appendChild(h('option', { value: '__custom__' }, '+ Add custom model…'));

      select.value = this.modelId;
      if (!select.value && select.options.length > 0) {
        select.selectedIndex = 1;
        this.modelId = select.value;
      }
    }

    populateKeySelect(select) {
      clearEl(select);
      const keys = getStoredKeys();
      if (keys.length === 0) {
        select.appendChild(h('option', { value: '' }, 'No API keys configured'));
      } else {
        for (const k of keys) {
          const last4 = k.key.length >= 4 ? k.key.slice(-4) : k.key;
          select.appendChild(h('option', { value: k.id }, `${k.name} (…${last4})`));
        }
      }
      select.appendChild(h('option', { value: '__manage__' }, '⚙ Add / manage keys…'));
      select.value = this.keyId || (keys[0]?.id || '');
    }

    buildAdvancedPanel() {
      const panel = h('div', { className: 'yt-adv-panel', style: 'display:none;' });

      // Group 1: Gemini
      const g1 = h('div', { className: 'yt-adv-group' });
      g1.appendChild(h('div', { className: 'yt-adv-title' }, 'Gemini options'));
      g1.appendChild(
        this.buildSelectRow('Thinking', this.opts.think, ['', 'low', 'medium', 'high'], (v) => {
          this.opts.think = v;
          this.saveOpts();
        })
      );
      g1.appendChild(
        this.buildSelectRow(
          'Media resolution',
          this.opts.mres,
          ['', 'MEDIA_RESOLUTION_LOW', 'MEDIA_RESOLUTION_MEDIUM', 'MEDIA_RESOLUTION_HIGH'],
          (v) => {
            this.opts.mres = v;
            this.saveOpts();
          }
        )
      );
      g1.appendChild(
        this.buildCheckbox('Google Search grounding', this.opts.gsearch, (v) => {
          this.opts.gsearch = v;
          this.saveOpts();
        })
      );
      g1.appendChild(
        this.buildCheckbox('Google Maps grounding', this.opts.gmaps, (v) => {
          this.opts.gmaps = v;
          this.saveOpts();
        })
      );
      g1.appendChild(
        this.buildCheckbox('Code execution', this.opts.code, (v) => {
          this.opts.code = v;
          this.saveOpts();
        })
      );
      panel.appendChild(g1);

      // Group 2: Fact-check & sources
      const g2 = h('div', { className: 'yt-adv-group' });
      g2.appendChild(h('div', { className: 'yt-adv-title' }, 'Fact-check & sources'));
      g2.appendChild(
        this.buildSelectRow('Fact-check model', this.opts.factModel, ['', ...CONFIG.factPreferred], (v) => {
          this.opts.factModel = v;
          this.saveOpts();
        })
      );
      panel.appendChild(g2);

      // Group 3: Images (Nano Banana)
      const g3 = h('div', { className: 'yt-adv-group' });
      g3.appendChild(h('div', { className: 'yt-adv-title' }, 'Images (Nano Banana)'));
      g3.appendChild(
        this.buildSelectRow('Image model', this.opts.imgModel, ['', ...CONFIG.imageModels], (v) => {
          this.opts.imgModel = v;
          this.saveOpts();
        })
      );
      g3.appendChild(
        this.buildSelectRow(
          'Aspect ratio',
          this.opts.imgAspect,
          ['', '1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'],
          (v) => {
            this.opts.imgAspect = v;
            this.saveOpts();
          }
        )
      );
      g3.appendChild(
        this.buildSelectRow('Output mode', this.opts.imgOut, ['both', 'image'], (v) => {
          this.opts.imgOut = v;
          this.saveOpts();
        })
      );
      g3.appendChild(
        this.buildCheckbox('Image Search grounding', this.opts.imgSearch, (v) => {
          this.opts.imgSearch = v;
          this.saveOpts();
        })
      );
      panel.appendChild(g3);

      // Group 4: Reliability
      const g4 = h('div', { className: 'yt-adv-group' });
      g4.appendChild(h('div', { className: 'yt-adv-title' }, 'Reliability & Fallbacks'));
      g4.appendChild(
        this.buildSelectRow(
          'Auto-retry count',
          String(this.opts.retries),
          ['0', '1', '2', '3', '5', '10'],
          (v) => {
            this.opts.retries = parseInt(v, 10);
            this.saveOpts();
          }
        )
      );
      g4.appendChild(
        this.buildCheckbox('Fall back to next model down', this.opts.fallback, (v) => {
          this.opts.fallback = v;
          this.saveOpts();
        })
      );
      g4.appendChild(
        this.buildCheckbox('Use transcript if video limit hit', this.opts.txFallback, (v) => {
          this.opts.txFallback = v;
          this.saveOpts();
        })
      );
      const altTitleCbRow = this.buildCheckbox('Alternative AI titles for feed thumbnails (<= 150 chars, no clickbait)', getAltTitleMode() === 'on', (v) => {
        setAltTitlesEnabled(v);
      });
      const altCbInput = altTitleCbRow.querySelector('input[type="checkbox"]');
      if (altCbInput) altCbInput.classList.add('yt-alt-titles-setting-checkbox');
      g4.appendChild(altTitleCbRow);
      panel.appendChild(g4);

      // Group 5: Transcript Processing Settings
      const g5 = h('div', { className: 'yt-adv-group yt-adv-tp-group' });
      g5.appendChild(h('div', { className: 'yt-adv-title' }, 'Transcript Processing'));
      g5.appendChild(
        this.buildSelectRow(
          'Processing Mode',
          this.opts.transcriptMode || 'fast',
          ['fast', 'deep'],
          (v) => {
            this.opts.transcriptMode = v;
            this.saveOpts();
            if (this.windowBox) {
              const fBtn = this.windowBox.querySelector('.yt-tp-fast-btn');
              const dBtn = this.windowBox.querySelector('.yt-tp-deep-btn');
              if (fBtn && dBtn) {
                fBtn.classList.toggle('active', v === 'fast');
                dBtn.classList.toggle('active', v === 'deep');
              }
            }
          }
        )
      );
      const tpDesc = h(
        'div',
        { className: 'yt-adv-desc', style: 'font-size:11px; color:#aaa; margin-top:4px;' },
        'Modifies the Gemini system prompt: "Fast" creates a concise executive brief; "Deep" creates an exhaustive chronological analysis with deep technical context.'
      );
      g5.appendChild(tpDesc);
      const personaRow = h('div', { className: 'yt-adv-row', style: 'margin-top:6px;' });
      personaRow.appendChild(h('span', { className: 'yt-adv-label' }, 'Summary Persona'));
      const advPersonaSel = h(
        'select',
        {
          className: 'yt-select yt-adv-select yt-persona-select',
          'aria-label': 'Default Summary Persona',
          onchange: (e) => {
            const nextPersona = setDefaultSummaryPersona(e.target.value);
            this.opts.persona = nextPersona;
            this.saveOpts();
            this.onModeOrSourceChanged();
            announceLive(`Summary persona switched to ${SUMMARY_PERSONA_PRESETS[nextPersona].label}`);
          }
        },
        ...Object.values(SUMMARY_PERSONA_PRESETS).map((p) =>
          h('option', { value: p.id, selected: this.getSummaryPersona() === p.id }, p.label)
        )
      );
      personaRow.appendChild(advPersonaSel);
      g5.appendChild(personaRow);
      panel.appendChild(g5);

      // Group 6: Dock & Interface Settings
      const g6 = h('div', { className: 'yt-adv-group yt-adv-dock-group' });
      g6.appendChild(h('div', { className: 'yt-adv-title' }, 'Dock & Interface'));
      const visRow = h('div', { className: 'yt-adv-row' });
      visRow.appendChild(h('span', { className: 'yt-adv-label' }, 'History dock tab'));
      const visSelect = h(
        'select',
        {
          className: 'yt-select yt-adv-select yt-history-visibility-select',
          'aria-label': 'History tab visibility',
          onchange: (e) => {
            setHistoryTabVisibility(e.target.value);
          }
        },
        h('option', { value: 'always' }, 'Always shown'),
        h('option', { value: 'with_tabs' }, 'Only with open/minimized tabs'),
        h('option', { value: 'never' }, 'Never shown')
      );
      visSelect.value = getHistoryTabVisibility();
      visRow.appendChild(visSelect);
      g6.appendChild(visRow);
      panel.appendChild(g6);

      return panel;
    }

    buildSelectRow(label, currentVal, options, onChange) {
      const wrap = h('div', { className: 'yt-adv-row' });
      wrap.appendChild(h('span', { className: 'yt-adv-label' }, label));
      const sel = h('select', {
        className: 'yt-select yt-adv-select',
        onchange: (e) => onChange(e.target.value)
      });
      for (const opt of options) {
        sel.appendChild(h('option', { value: opt }, opt || 'Auto / Default'));
      }
      sel.value = currentVal;
      wrap.appendChild(sel);
      return wrap;
    }

    populateFollowUpModelSelect(select) {
      if (!select) return;
      clearEl(select);
      select.appendChild(h('option', { value: 'YouTube Ask (Gemini in the page)' }, 'YouTube Ask'));
      const seen = new Set(['YouTube Ask (Gemini in the page)']);
      for (const m of CONFIG.textModels) {
        if (!seen.has(m)) {
          seen.add(m);
          select.appendChild(h('option', { value: m }, m));
        }
      }
      if (this.followUpMode === 'live' && Array.isArray(CONFIG.liveModels)) {
        const liveGroup = h('optgroup', { label: 'Real-Time Live Conversation' });
        for (const lm of CONFIG.liveModels) {
          if (!seen.has(lm)) {
            seen.add(lm);
            liveGroup.appendChild(h('option', { value: lm }, lm));
          }
        }
        select.appendChild(liveGroup);
      }
      for (const c of getCustomModels()) {
        if (!seen.has(c)) {
          seen.add(c);
          select.appendChild(h('option', { value: c }, c));
        }
      }
      const target =
        this.followUpMode === 'live'
          ? (this.liveFollowUpModel || getLiveFollowUpModel())
          : (this.followUpModel || this.modelId || CONFIG.defaultModel);
      if (!seen.has(target)) {
        select.appendChild(h('option', { value: target }, target));
      }
      select.value = target;
      if (!select.value && select.options.length > 0) {
        select.selectedIndex = 1;
        this.followUpModel = select.value;
      }
    }

