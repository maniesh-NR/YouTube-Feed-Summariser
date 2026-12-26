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

    buildComposerRecoveryBarEl() {
      if (!this.lastFollowUpError?.message) return null;
      const recBar = h('div', { className: 'yt-composer-recovery-bar' });
      recBar.appendChild(h('span', { className: 'yt-composer-recovery-msg' }, this.lastFollowUpError.message));
      recBar.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-composer-retry-btn',
            onclick: () => {
              this.lastFollowUpError = null;
              this.sendFollowUp();
            }
          },
          'Retry'
        )
      );
      recBar.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-composer-next-model-btn',
            onclick: () => {
              const cur = this.composerModelSelect?.value || this.followUpModel || CONFIG.defaultModel;
              const next = getNextModelDown(cur, []) || CONFIG.textModels[0];
              if (next) {
                this.followUpModel = next;
                if (this.composerModelSelect) this.composerModelSelect.value = next;
              }
              this.lastFollowUpError = null;
              this.renderAll();
            }
          },
          'Try Next Free Model'
        )
      );
      recBar.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-composer-clear-cd-btn',
            onclick: () => {
              modelCooldowns.clear();
              this.lastFollowUpError = null;
              this.renderAll();
            }
          },
          'Reset Cooldowns'
        )
      );
      return recBar;
    }

    buildComposerLiveBarEl() {
      const liveBar = h('div', { className: 'yt-composer-live-bar' });
      const modeToggle = h('div', { className: 'yt-segmented-btn yt-followup-mode-toggle', role: 'group', 'aria-label': 'Follow-up mode' });
      const stdBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-seg-btn yt-followup-mode-std ${this.followUpMode !== 'live' ? 'active' : ''}`,
          onclick: () => {
            if (this.followUpMode !== 'standard') {
              this.stopLiveFollowUpSession();
              this.followUpMode = 'standard';
              this.commit(true);
              this.renderAll();
            }
          }
        },
        'Standard Q&A'
      );
      const liveBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-seg-btn yt-followup-mode-live ${this.followUpMode === 'live' ? 'active' : ''}`,
          title: 'Real-time conversational follow-up using gemini-3.8-live / gemini-3.8-live-extended-thinking',
          onclick: () => {
            if (this.followUpMode !== 'live') {
              this.followUpMode = 'live';
              this.liveFollowUpModel = this.liveFollowUpModel || getLiveFollowUpModel();
              this.commit(true);
              this.renderAll();
            }
          }
        },
        'Live Conversation'
      );
      modeToggle.appendChild(stdBtn);
      modeToggle.appendChild(liveBtn);
      liveBar.appendChild(modeToggle);

      if (this.followUpMode === 'live') {
        const liveModelSel = h(
          'select',
          {
            className: 'yt-select yt-live-model-select',
            'aria-label': 'Live conversation model',
            onchange: (e) => {
              this.liveFollowUpModel = setLiveFollowUpModel(e.target.value);
              this.commit(true);
            }
          },
          ...(CONFIG.liveModels || FREE_LIVE_MODELS).map((lm) =>
            h('option', { value: lm, selected: (this.liveFollowUpModel || getLiveFollowUpModel()) === lm }, lm)
          )
        );
        liveBar.appendChild(liveModelSel);

        const isConnected = this.liveSessionState === 'connected' || this.liveSessionState === 'connecting';
        const liveConnBtn = h(
          'button',
          {
            type: 'button',
            className: `yt-sec-btn yt-live-connect-btn ${isConnected ? 'active' : ''}`,
            disabled: this.status !== 'done',
            onclick: () => {
              if (isConnected) this.stopLiveFollowUpSession();
              else Promise.resolve(this.startLiveFollowUpSession()).catch((err) => logAsyncUiError('startLiveFollowUpSession', err));
            }
          },
          isConnected ? 'End Live Session' : 'Start Live Voice'
        );
        liveBar.appendChild(liveConnBtn);
        liveBar.appendChild(
          h(
            'span',
            { className: `yt-live-status-pill yt-live-status-${this.liveSessionState || 'idle'}` },
            this.liveSessionState === 'connected'
              ? `Live · ${this.liveFollowUpModel}`
              : this.liveSessionState === 'connecting'
              ? 'Connecting…'
              : this.liveSessionState === 'error'
              ? (this.liveSessionError || 'Live fallback active')
              : 'Ready for Live'
          )
        );
      }
      return liveBar;
    }

    buildComposer() {
      const wrap = h('div', { className: 'yt-composer-wrap' });
      const savedDraft = getDraftFollowUp(this.videoId);

      // Recovery Banner if a prior follow-up encountered an error (composer remains interactive)
      const recBar = this.buildComposerRecoveryBarEl();
      this.composerRecoveryBarEl = recBar;
      this._lastFollowUpErrorMsg = this.lastFollowUpError?.message || '';
      if (recBar) wrap.appendChild(recBar);

      // Live Conversation / Standard Mode bar
      const liveBar = this.buildComposerLiveBarEl();
      this.composerLiveBarEl = liveBar;
      this._lastLiveBarSig = `${this.followUpMode}|${this.liveSessionState || 'idle'}|${this.liveFollowUpModel || ''}|${this.liveSessionError || ''}|${this.status}`;
      wrap.appendChild(liveBar);

      const inputRow = h('div', { className: 'yt-composer-input-row' });
      const ta = h('textarea', {
        className: 'yt-composer-textarea',
        placeholder:
          this.status === 'done'
            ? (this.followUpMode === 'live'
                ? 'Speak live or type a real-time follow-up (Enter to send)…'
                : 'Ask a follow-up question (Enter to send)…')
            : 'Summarise first to ask follow-up questions',
        disabled: this.status !== 'done' || this.busy,
        rows: 1,
        oninput: () => {
          ta.style.height = 'auto';
          ta.style.height = Math.min(120, Math.max(38, ta.scrollHeight)) + 'px';
          setDraftFollowUp(this.videoId, ta.value);
          if (this.composerDraftBadge) {
            this.composerDraftBadge.style.display = ta.value.trim() ? 'inline-flex' : 'none';
          }
          this.updateComposerUsageMeter();
        },
        onkeydown: (e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this.sendFollowUp();
          }
        }
      });
      if (savedDraft) {
        ta.value = savedDraft;
        setTimeout(() => {
          if (ta) {
            ta.style.height = 'auto';
            ta.style.height = Math.min(120, Math.max(38, ta.scrollHeight)) + 'px';
          }
        }, 10);
      }
      this.composerTa = ta;

      // Never lock model selector on transient errors: only disable before summary completes
      const followModelSelect = h('select', {
        className: 'yt-select yt-composer-model-select',
        title: 'Model for follow-up questions (auto-falls back down ladder if unavailable)',
        'aria-label': 'Follow-up question model',
        disabled: this.status !== 'done',
        onchange: (e) => {
          const val = e.target.value;
          if (this.followUpMode === 'live' && FREE_LIVE_MODELS.includes(val)) {
            this.liveFollowUpModel = setLiveFollowUpModel(val);
          } else {
            this.followUpModel = val;
          }
          this.lastFollowUpError = null;
          this.updateComposerUsageMeter();
          this.commit(true);
        }
      });
      this.populateFollowUpModelSelect(followModelSelect);
      this.composerModelSelect = followModelSelect;
      this._lastComposerModelSig = `${this.followUpMode}|${this.followUpModel}|${this.liveFollowUpModel}|${JSON.stringify(getCustomModels())}`;

      const draftBadge = h(
        'span',
        {
          className: 'yt-composer-draft-badge',
          title: 'Unfinished question auto-saved to local storage (persists if window closes)',
          style: { display: savedDraft ? 'inline-flex' : 'none' }
        },
        'Draft auto-saved'
      );
      this.composerDraftBadge = draftBadge;

      const voiceCap = resolveVoiceInputCapability({
        engine: getVoiceInputEngine(),
        hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
      });
      const micBtn = h(
        'button',
        {
          className: `yt-composer-mic-btn ${this._isListening ? 'yt-mic-recording' : ''} ${!voiceCap.available ? 'yt-mic-unavailable' : ''}`,
          title: this._isListening ? 'Listening… Click to stop' : voiceCap.buttonTitle,
          'aria-label': 'Voice input',
          'aria-disabled': !voiceCap.available ? 'true' : 'false',
          'data-voice-available': voiceCap.available ? 'true' : 'false',
          'data-voice-reason': voiceCap.reason,
          disabled: this.status !== 'done' || this.busy,
          onclick: () => this.toggleVoiceInput(micBtn, ta)
        },
        iconMic(14)
      );
      this.composerMicBtn = micBtn;

      const sendBtn = h(
        'button',
        {
          className: 'yt-composer-send-btn',
          disabled: this.status !== 'done' || this.busy,
          onclick: () => this.sendFollowUp()
        },
        this.busy ? 'Sending…' : 'Send'
      );
      this.composerBtn = sendBtn;

      inputRow.appendChild(ta);
      inputRow.appendChild(followModelSelect);
      inputRow.appendChild(draftBadge);
      inputRow.appendChild(micBtn);
      inputRow.appendChild(sendBtn);
      wrap.appendChild(inputRow);

      const usageStatsEl = h('span', { className: 'yt-composer-usage-stats' });
      const usageStatusEl = h('span', { className: 'yt-composer-usage-status' }, 'Ready');
      const usageRow = h('div', { className: 'yt-composer-usage-row' }, usageStatsEl, usageStatusEl);
      const usageFillEl = h('div', { className: 'yt-composer-usage-fill', style: { width: '0%' } });
      const usageTrackEl = h('div', { className: 'yt-composer-usage-track' }, usageFillEl);
      const usageMeter = h(
        'div',
        {
          className: 'yt-composer-usage-meter level-normal',
          role: 'meter',
          'aria-label': 'Follow-up prompt usage',
          'aria-valuemin': '0',
          'aria-valuemax': '100',
          'aria-valuenow': '0'
        },
        usageRow,
        usageTrackEl
      );
      this.composerUsageMeterEl = usageMeter;
      this.composerUsageStatsEl = usageStatsEl;
      this.composerUsageStatusEl = usageStatusEl;
      this.composerUsageFillEl = usageFillEl;
      wrap.appendChild(usageMeter);
      this.updateComposerUsageMeter();

      return wrap;
    }

    updateComposerUsageMeter() {
      if (!this.composerUsageMeterEl) return null;
      const activeModel =
        this.followUpMode === 'live'
          ? (this.liveFollowUpModel || getLiveFollowUpModel() || FREE_LIVE_MODELS[0])
          : ((this.composerModelSelect && this.composerModelSelect.value) ||
              this.followUpModel ||
              this.modelId ||
              CONFIG.defaultModel);
      const summaryText =
        this.translationActive && this.translatedText ? this.translatedText : this.text || '';
      const metrics = computeFollowUpUsageMetrics({
        draftText: this.composerTa ? this.composerTa.value : '',
        summaryText,
        turns: normalizeFollowUpTurnsList(this.turns),
        historyLimit: CONFIG.historyTurns,
        modelId: activeModel
      });
      this.composerUsageMeterEl.className = `yt-composer-usage-meter level-${metrics.level}`;
      this.composerUsageMeterEl.setAttribute('aria-valuenow', String(metrics.budgetPct));
      this.composerUsageMeterEl.setAttribute(
        'aria-valuetext',
        `${metrics.draftChars} of ${metrics.maxDraftChars} chars, ~${metrics.totalPromptTokens} tokens (${metrics.statusLabel})`
      );
      if (this.composerUsageStatsEl) {
        const budgetLabel = metrics.budgetTokens >= 1000 ? `${Math.round(metrics.budgetTokens / 1000)}k` : String(metrics.budgetTokens);
        this.composerUsageStatsEl.textContent = `${metrics.draftChars.toLocaleString()}/${metrics.maxDraftChars.toLocaleString()} ch · ~${metrics.totalPromptTokens.toLocaleString()}/${budgetLabel} tok (${metrics.budgetPct}%)`;
      }
      if (this.composerUsageStatusEl) {
        this.composerUsageStatusEl.textContent = metrics.statusLabel;
      }
      if (this.composerUsageFillEl) {
        this.composerUsageFillEl.style.width = `${Math.max(metrics.draftChars > 0 || metrics.totalPromptTokens > 0 ? 2 : 0, metrics.budgetPct)}%`;
      }
      if (this.composerBtn) {
        this.composerBtn.disabled = this.status !== 'done' || this.busy || metrics.draftOverLimit;
      }
      return metrics;
    }

    updateHeaderIncremental() {
      this.syncHeaderTitleDom();
      this.renderStatus();
      if (this.headerReadabilityBtn) {
        this.headerReadabilityBtn.classList.toggle('active', Boolean(this.readabilityMode));
        this.headerReadabilityBtn.title = this.readabilityMode
          ? 'Exit Readability Mode (Return to standard interactive view)'
          : 'Readability Mode (Clean, centered distraction-free reader)';
      }
      this.updateHeaderTranslatedTtsProgress();
    }

    updateToolbarIncremental() {
      if (!this.toolbarEl) return;
      const isLoading = this.status === 'loading';
      const isAsk = this.modelId.includes('Ask');
      const activeEl = getDeepActiveElement();

      if (this.sumModeBtn) {
        this.sumModeBtn.classList.toggle('active', this.mode === 'summary');
        this.sumModeBtn.disabled = isLoading;
      }
      if (this.trnModeBtn) {
        this.trnModeBtn.classList.toggle('active', this.mode === 'transcript');
        this.trnModeBtn.disabled = isLoading;
      }
      if (this.podModeBtn) {
        this.podModeBtn.classList.toggle('active', this.mode === 'podcast');
        this.podModeBtn.disabled = isLoading;
      }
      if (this.vidSrcBtn) {
        this.vidSrcBtn.classList.toggle('active', this.source === 'video');
        this.vidSrcBtn.disabled = isLoading || isAsk;
      }
      if (this.txtSrcBtn) {
        this.txtSrcBtn.classList.toggle('active', this.source === 'text');
        this.txtSrcBtn.disabled = isLoading || isAsk;
      }

      if (this.toolbarModelSel && activeEl !== this.toolbarModelSel) {
        const customSig = JSON.stringify(getCustomModels());
        if (this._lastToolbarModelMode !== this.mode || this._lastCustomModelsSig !== customSig) {
          this.populateModelSelect(this.toolbarModelSel);
          this._lastToolbarModelMode = this.mode;
          this._lastCustomModelsSig = customSig;
        } else if (this.toolbarModelSel.value !== this.modelId) {
          this.toolbarModelSel.value = this.modelId;
        }
      }

      if (this.toolbarKeySel && activeEl !== this.toolbarKeySel) {
        const keysSig = getStoredKeys().map((k) => `${k.id}:${k.name}:${String(k.key || '').slice(-4)}`).join('|');
        if (this._lastKeysSig !== keysSig) {
          this.populateKeySelect(this.toolbarKeySel);
          this._lastKeysSig = keysSig;
        } else if (this.toolbarKeySel.value !== (this.keyId || '')) {
          this.toolbarKeySel.value = this.keyId || (getStoredKeys()[0]?.id || '');
        }
      }

      this.updateTtsUI();

      if (this.toolbarActionBtn) {
        let btnLabel =
          this.mode === 'transcript'
            ? 'Transcribe'
            : this.mode === 'podcast'
            ? (this.podcastEpisode ? 'Regenerate Podcast' : 'Generate Podcast')
            : 'Start';
        if (this.status === 'loading') btnLabel = 'Restart';
        else if (this.mode !== 'podcast' && this.status === 'done') btnLabel = 'Regenerate';
        if (this.toolbarActionBtn.textContent !== btnLabel) {
          this.toolbarActionBtn.textContent = btnLabel;
        }
      }

      const needTranscribeRow = this.mode === 'transcript';
      if (this.optionsRowEl && this._renderedOptionsTranscribe !== needTranscribeRow) {
        const nextRow = this.buildOptionsRow();
        replaceDomNode(this.optionsRowEl, nextRow);
        this.optionsRowEl = nextRow;
        this.updateAdaptiveLayout();
      } else {
        if (this.fcCheckboxInput) this.fcCheckboxInput.checked = Boolean(this.opts.fc);
        if (this.imgCheckboxInput) this.imgCheckboxInput.checked = Boolean(this.opts.img);
        if (this.srcCheckboxInput) this.srcCheckboxInput.checked = Boolean(this.opts.src);
        if (this.genCheckboxInput) this.genCheckboxInput.checked = Boolean(this.opts.gen);
        if (this.tpFastBtn && this.tpDeepBtn) {
          const isDeep = this.opts.transcriptMode === 'deep';
          this.tpFastBtn.classList.toggle('active', !isDeep);
          this.tpDeepBtn.classList.toggle('active', isDeep);
        }
        if (this.personaSelectEl && activeEl !== this.personaSelectEl) {
          this.personaSelectEl.value = this.getSummaryPersona();
        }
        if (this.autoStartCheckboxInput) this.autoStartCheckboxInput.checked = getAutoStart();
      }
    }

    updateComposerIncremental() {
      if (!this.composerWrapEl) return;
      const activeEl = getDeepActiveElement();

      const nextErrMsg = this.lastFollowUpError?.message || '';
      if (nextErrMsg !== this._lastFollowUpErrorMsg) {
        this._lastFollowUpErrorMsg = nextErrMsg;
        if (this.composerRecoveryBarEl) {
          this.composerRecoveryBarEl.remove();
          this.composerRecoveryBarEl = null;
        }
        const nextRec = this.buildComposerRecoveryBarEl();
        if (nextRec) {
          this.composerRecoveryBarEl = nextRec;
          const anchor = this.composerLiveBarEl || this.composerWrapEl.firstChild;
          if (anchor) this.composerWrapEl.insertBefore(nextRec, anchor);
          else this.composerWrapEl.appendChild(nextRec);
        }
      }

      const nextLiveSig = `${this.followUpMode}|${this.liveSessionState || 'idle'}|${this.liveFollowUpModel || ''}|${this.liveSessionError || ''}|${this.status}`;
      const liveSelEl = this.composerLiveBarEl?.querySelector('.yt-live-model-select');
      if (
        this.composerLiveBarEl &&
        nextLiveSig !== this._lastLiveBarSig &&
        (!liveSelEl || activeEl !== liveSelEl)
      ) {
        this._lastLiveBarSig = nextLiveSig;
        const nextLiveBar = this.buildComposerLiveBarEl();
        replaceDomNode(this.composerLiveBarEl, nextLiveBar);
        this.composerLiveBarEl = nextLiveBar;
      }

      if (this.composerTa) {
        this.composerTa.disabled = this.status !== 'done' || this.busy;
        const nextPh =
          this.status === 'done'
            ? (this.followUpMode === 'live'
                ? 'Speak live or type a real-time follow-up (Enter to send)…'
                : 'Ask a follow-up question (Enter to send)…')
            : 'Summarise first to ask follow-up questions';
        if (this.composerTa.placeholder !== nextPh) {
          this.composerTa.placeholder = nextPh;
        }
      }

      if (this.composerModelSelect && activeEl !== this.composerModelSelect) {
        this.composerModelSelect.disabled = this.status !== 'done';
        const nextModelSig = `${this.followUpMode}|${this.followUpModel}|${this.liveFollowUpModel}|${JSON.stringify(getCustomModels())}`;
        if (this._lastComposerModelSig !== nextModelSig) {
          this._lastComposerModelSig = nextModelSig;
          this.populateFollowUpModelSelect(this.composerModelSelect);
        }
      }

      if (this.composerDraftBadge && this.composerTa) {
        this.composerDraftBadge.style.display = this.composerTa.value.trim() ? 'inline-flex' : 'none';
      }

      if (this.composerMicBtn) {
        const voiceCap = resolveVoiceInputCapability({
          engine: getVoiceInputEngine(),
          hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
        });
        this.composerMicBtn.disabled = this.status !== 'done' || this.busy;
        this.composerMicBtn.classList.toggle('yt-mic-recording', Boolean(this._isListening));
        this.composerMicBtn.classList.toggle('yt-mic-unavailable', !voiceCap.available);
        this.composerMicBtn.title = this._isListening ? 'Listening… Click to stop' : voiceCap.buttonTitle;
        this.composerMicBtn.setAttribute('aria-disabled', !voiceCap.available ? 'true' : 'false');
        this.composerMicBtn.setAttribute('data-voice-available', voiceCap.available ? 'true' : 'false');
        this.composerMicBtn.setAttribute('data-voice-reason', voiceCap.reason);
      }

      if (this.composerBtn) {
        const sendLabel = this.busy ? 'Sending…' : 'Send';
        if (this.composerBtn.textContent !== sendLabel) {
          this.composerBtn.textContent = sendLabel;
        }
      }
      this.updateComposerUsageMeter();
    }

    cancelPendingLiveTurn(reason = 'Live turn cancelled') {
      const waiter = this._liveTurnWaiter;
      if (!waiter) return;
      this._liveTurnWaiter = null;
      if (!waiter.settled) {
        if (typeof waiter.reject === 'function') {
          try {
            waiter.reject(new Error(reason));
          } catch (_) {}
        } else {
          waiter.settled = true;
          if (waiter.timer !== null) {
            clearTimeout(waiter.timer);
            waiter.timer = null;
          }
        }
      }
    }

    cancelInFlightFollowUps(reason = 'Follow-up cancelled') {
      this._followUpOpSeq = (this._followUpOpSeq || 0) + 1;
      if (this._followUpAbortCtrl) {
        try {
          this._followUpAbortCtrl.abort();
        } catch (_) {}
        this._followUpAbortCtrl = null;
      }
      this.cancelPendingLiveTurn(reason);
    }

    dispatchLiveWsTurn(qText, { liveModel, opSeq, jobRef, sessionSeq, timeoutMs = 45000 } = {}) {
      if (this.closed || !this.liveWs || this.liveWs.readyState !== 1) {
        return Promise.reject(new Error('Live WebSocket is not connected'));
      }
      const ws = this.liveWs;
      this.cancelPendingLiveTurn('Replaced by newer Live turn');
      this._suppressLateWsTurnForSession = 0;
      this.liveResponseBuffer = '';

      return new Promise((resolve, reject) => {
        const waiter = {
          opSeq,
          jobRef,
          sessionSeq,
          model: liveModel,
          buffer: '',
          settled: false,
          timer: null,
          resolve: (text) => {
            if (waiter.settled) return;
            waiter.settled = true;
            if (waiter.timer !== null) {
              clearTimeout(waiter.timer);
              waiter.timer = null;
            }
            if (this._liveTurnWaiter === waiter) this._liveTurnWaiter = null;
            resolve(text);
          },
          reject: (err) => {
            if (waiter.settled) return;
            waiter.settled = true;
            if (waiter.timer !== null) {
              clearTimeout(waiter.timer);
              waiter.timer = null;
            }
            if (this._liveTurnWaiter === waiter) this._liveTurnWaiter = null;
            reject(err);
          }
        };

        const waitMs = Math.max(50, Number(timeoutMs) || 45000);
        waiter.timer = setTimeout(() => {
          this._suppressLateWsTurnForSession = sessionSeq;
          waiter.reject(new Error('Live WebSocket turn timed out'));
        }, waitMs);

        this._liveTurnWaiter = waiter;
        try {
          ws.send(
            JSON.stringify({
              clientContent: {
                turns: [{ role: 'user', parts: [{ text: qText }] }],
                turnComplete: true
              }
            })
          );
        } catch (sendErr) {
          this._suppressLateWsTurnForSession = sessionSeq;
          waiter.reject(sendErr instanceof Error ? sendErr : new Error('Live WebSocket send failed'));
        }
      });
    }

    async startLiveFollowUpSession() {
      if (this.closed) return;
      const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
      if (!keyObj?.key) {
        this.liveSessionState = 'error';
        this.liveSessionError = 'Add an API key in Settings for Live voice';
        this.renderAll();
        return;
      }
      this.stopLiveFollowUpSession();
      const sessionSeq = (this._liveSessionSeq = (this._liveSessionSeq || 0) + 1);
      const liveCacheAsyncToken = captureCacheAsyncToken(this.videoId);
      this.liveSessionState = 'connecting';
      this.liveSessionError = '';
      this.renderAll();

      const liveModel = this.liveFollowUpModel || getLiveFollowUpModel();
      const summaryCtx = (this.translatedText && this.translationActive ? this.translatedText : this.text || '').slice(0, 6000);
      const setupPayload = buildLiveFollowUpSetupPayload(liveModel, {
        title: this.title,
        summaryContext: summaryCtx
      });

      // Browser WebSocket constructors cannot attach custom HTTP auth headers (such as x-goog-api-key),
      // so Gemini Multimodal Live API authenticates via the ?key= query parameter on wsUrl.
      // Never log wsUrl or leak credentials into error strings or diagnostics.
      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(keyObj.key)}`;
      try {
        if (typeof WebSocket !== 'function') {
          throw new Error('WebSocket unavailable — text Live turns active');
        }
        const ws = new WebSocket(wsUrl);
        this.liveWs = ws;
        ws.onopen = () => {
          if (this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
          this.liveSessionState = 'connected';
          this.liveSessionError = '';
          try {
            ws.send(JSON.stringify(setupPayload));
          } catch (_) {}
          this.renderAll();
        };
        ws.onmessage = async (evt) => {
          try {
            if (this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
            const raw = typeof evt.data === 'string' ? evt.data : await evt.data?.text?.();
            if (!raw || this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
            const parsed = JSON.parse(raw);
            const parts = parsed?.serverContent?.modelTurn?.parts || [];
            const turnComplete = Boolean(parsed?.serverContent?.turnComplete);
            const activeWaiter = this._liveTurnWaiter;
            const waiterIsCurrent =
              Boolean(activeWaiter) &&
              !activeWaiter.settled &&
              activeWaiter.sessionSeq === sessionSeq &&
              activeWaiter.opSeq === this._followUpOpSeq &&
              activeWaiter.jobRef === this.currentJob;

            if (!waiterIsCurrent && activeWaiter) {
              this._liveTurnWaiter = null;
            }

            if (!waiterIsCurrent && this._suppressLateWsTurnForSession === sessionSeq) {
              if (turnComplete) {
                this._suppressLateWsTurnForSession = 0;
                this.liveResponseBuffer = '';
              }
              return;
            }

            let textChunk = '';
            for (const p of parts) {
              if (p.text) {
                textChunk += p.text;
              }
              if (p.inlineData?.data && String(p.inlineData?.mimeType || '').includes('audio')) {
                const playable = ensurePlayableWavBase64(p.inlineData.data, p.inlineData.mimeType || 'audio/pcm;rate=24000');
                const audioUrl = `data:${playable.mimeType || 'audio/wav'};base64,${playable.base64}`;
                const audio = new Audio(audioUrl);
                audio.volume = this.ttsVolume;
                audio.play().catch(() => {});
              }
            }
            if (!textChunk && parsed?.serverContent?.outputTranscription?.text) {
              textChunk += String(parsed.serverContent.outputTranscription.text);
            }

            if (waiterIsCurrent) {
              if (textChunk) activeWaiter.buffer += textChunk;
              if (turnComplete) {
                const replyText = activeWaiter.buffer.trim();
                this.liveResponseBuffer = '';
                if (replyText) {
                  activeWaiter.resolve(replyText);
                } else {
                  this._suppressLateWsTurnForSession = sessionSeq;
                  activeWaiter.reject(new Error('Live WebSocket returned empty response'));
                }
              }
              return;
            }

            if (textChunk) {
              this.liveResponseBuffer += textChunk;
            }
            if (turnComplete && this.liveResponseBuffer.trim()) {
              if (this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
              const replyText = this.liveResponseBuffer.trim();
              this.liveResponseBuffer = '';
              this.turns.push(normalizeFollowUpTurn({ q: '[Live Voice]', a: replyText, model: liveModel }));
              saveFollowUpChatHistory(this.videoId, this.turns);
              writeCache(this.videoId, this.mode, this.source, {
                videoId: this.videoId,
                title: this.title,
                gen: this.opts.gen,
                text: this.text,
                sources: this.sources,
                notes: this.notes,
                model: this.modelId,
                usedOpts: this.opts,
                turns: this.turns,
                images: this.images,
                fact: this.fact
              }, this.getSummaryPersona(), {
                expectedCacheEpoch: liveCacheAsyncToken.cacheEpoch,
                expectedVideoEpoch: liveCacheAsyncToken.videoEpoch
              });
              this.commit(true);
              this.renderBody();
            }
          } catch (_) {}
        };
        ws.onerror = () => {
          if (this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
          this._suppressLateWsTurnForSession = sessionSeq;
          this.cancelPendingLiveTurn('Live WebSocket error before turn completion');
          this.liveSessionState = 'error';
          this.liveSessionError = 'Live WebSocket unavailable — typed Live mode ready';
          if (!this.closed) this.renderAll();
        };
        ws.onclose = () => {
          if (this.liveWs !== ws) return;
          this.liveWs = null;
          if (this._liveSessionSeq === sessionSeq) {
            this._suppressLateWsTurnForSession = sessionSeq;
            this.cancelPendingLiveTurn('Live WebSocket closed before turn completion');
          }
          if (this.liveSessionState === 'connected') {
            this.liveSessionState = 'idle';
            if (!this.closed) this.renderAll();
          }
        };
      } catch (err) {
        this.liveSessionState = 'error';
        this.liveSessionError = err?.message || 'Live fallback active';
        if (!this.closed) this.renderAll();
      }
    }

    stopLiveFollowUpSession() {
      this._liveSessionSeq = (this._liveSessionSeq || 0) + 1;
      this._suppressLateWsTurnForSession = 0;
      this.cancelPendingLiveTurn('Live session stopped');
      if (this.liveWs) {
        const ws = this.liveWs;
        this.liveWs = null;
        try { ws.close(); } catch (_) {}
      }
      if (this.liveMicStream) {
        try {
          this.liveMicStream.getTracks().forEach((t) => t.stop());
        } catch (_) {}
        this.liveMicStream = null;
      }
      if (this.liveAudioCtx) {
        try { this.liveAudioCtx.close(); } catch (_) {}
        this.liveAudioCtx = null;
      }
      this.liveResponseBuffer = '';
      if (this.liveSessionState !== 'idle') {
        this.liveSessionState = 'idle';
      }
    }

    syncVoiceInputControls() {
      const voiceCap = resolveVoiceInputCapability({
        engine: getVoiceInputEngine(),
        hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
      });
      const applyToBtn = (btn, isListening, activeTitle) => {
        if (!btn) return;
        btn.classList.toggle('yt-mic-recording', Boolean(isListening));
        btn.classList.toggle('yt-mic-unavailable', !voiceCap.available);
        btn.setAttribute('aria-disabled', !voiceCap.available ? 'true' : 'false');
        btn.setAttribute('data-voice-available', voiceCap.available ? 'true' : 'false');
        btn.setAttribute('data-voice-reason', voiceCap.reason);
        btn.title = isListening ? activeTitle : voiceCap.buttonTitle;
      };
      applyToBtn(this.composerMicBtn, this._isListening, 'Listening… Click to stop');
      const podMicBtn = this.bodyEl?.querySelector?.('.yt-podcast-mic-btn');
      applyToBtn(podMicBtn, this._podcastListening, 'Listening to your question… Click to stop');
    }

    stopVoiceRecognition() {
      this._voiceSessionId = (this._voiceSessionId || 0) + 1;
      if (this._speechRecInstance) {
        const rec = this._speechRecInstance;
        this._speechRecInstance = null;
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
        } catch (_) {}
        try {
          if (typeof rec.abort === 'function') rec.abort();
          else if (typeof rec.stop === 'function') rec.stop();
        } catch (_) {}
      }
      this._isListening = false;
      this.syncVoiceInputControls();
    }

    toggleVoiceInput(micBtn, ta) {
      if (this.closed) return;
      if (micBtn) this.composerMicBtn = micBtn;
      if (this._isListening) {
        this.stopVoiceRecognition();
        this.showTtsFeedback('Voice input stopped');
        return;
      }

      const SpeechRec = getSpeechRecognitionConstructor();
      const cap = resolveVoiceInputCapability({
        engine: getVoiceInputEngine(),
        hasSpeechRecognition: Boolean(SpeechRec)
      });
      this.syncVoiceInputControls();

      if (!cap.available) {
        this.showTtsFeedback(cap.message);
        announceLive(cap.message);
        return;
      }

      const sessionId = (this._voiceSessionId = (this._voiceSessionId || 0) + 1);
      const isVoiceCurrent = (recInstance) =>
        !this.closed &&
        this._voiceSessionId === sessionId &&
        this._speechRecInstance === recInstance;

      try {
        const rec = new SpeechRec();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = 'en-US';
        this._speechRecInstance = rec;
        this._isListening = true;
        this.syncVoiceInputControls();

        let resultHandled = false;
        rec.onresult = (evt) => {
          if (!isVoiceCurrent(rec)) return;
          if (rec.continuous !== true && resultHandled) return;
          const resLife = resolveVoiceResultLifecycle({
            continuous: rec.continuous,
            transcript: evt?.results?.[0]?.[0]?.transcript
          });
          if (resLife.shouldFinalizeListening) {
            resultHandled = true;
            try {
              rec.onresult = null;
              rec.onerror = null;
              rec.onend = null;
            } catch (_) {}
            if (this._speechRecInstance === rec) {
              this._speechRecInstance = null;
            }
            this._isListening = false;
            this.syncVoiceInputControls();
          }
          if (!resLife.hasTranscript) {
            this.showTtsFeedback('No speech was transcribed. Please try again.');
            return;
          }
          if (ta) {
            ta.value = (ta.value ? ta.value + ' ' : '') + resLife.transcript;
            setDraftFollowUp(this.videoId, ta.value);
            if (this.composerDraftBadge) {
              this.composerDraftBadge.style.display = 'inline-flex';
            }
            ta.dispatchEvent(new Event('input', { bubbles: true }));
          }
          this.showTtsFeedback('🎤 Voice transcribed (Web Speech)');
        };

        rec.onerror = (evt) => {
          try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
          } catch (_) {}
          if (!isVoiceCurrent(rec)) return;
          this._speechRecInstance = null;
          this._isListening = false;
          this.syncVoiceInputControls();
          const cls = classifyVoiceRecognitionError(evt);
          this.showTtsFeedback(cls.message);
          announceLive(cls.message);
        };

        rec.onend = () => {
          try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
          } catch (_) {}
          if (!isVoiceCurrent(rec)) return;
          this._speechRecInstance = null;
          this._isListening = false;
          this.syncVoiceInputControls();
        };

        rec.start();
      } catch (err) {
        if (this._voiceSessionId === sessionId) {
          this._speechRecInstance = null;
          this._isListening = false;
          this.syncVoiceInputControls();
          const cls = classifyVoiceRecognitionError(err);
          this.showTtsFeedback(cls.message);
          announceLive(cls.message);
        }
      }
    }

    async executeFollowUpQuery(qText, historyTurnsOverride = null, { signal = null } = {}) {
      if (signal?.aborted) throw createAbortError('Follow-up query aborted');
      let answerText = '';
      let answerSources = [];
      let modelFellBack = false;
      this.lastFollowUpError = null;
      const selectedFollowModel =
        this.followUpMode === 'live'
          ? (this.liveFollowUpModel || getLiveFollowUpModel() || FREE_LIVE_MODELS[0])
          : ((this.composerModelSelect && this.composerModelSelect.value) ||
              this.followUpModel ||
              this.modelId ||
              CONFIG.defaultModel);
      if (this.followUpMode !== 'live') {
        this.followUpModel = selectedFollowModel;
      }
      let resolvedModel = selectedFollowModel;
      let fellBackFrom = '';

      const historyTurns = Array.isArray(historyTurnsOverride)
        ? historyTurnsOverride
        : normalizeFollowUpTurnsList(this.turns);

      const runGeminiFollowUp = async (modelToTry) => {
        if (signal?.aborted) throw createAbortError('Follow-up query aborted');
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        if (!keyObj) throw new Error('No API key configured for follow-up');

        const activeSummaryContent = (this.translationActive && this.translatedText ? this.translatedText : this.text || '').slice(0, 8000);
        const liveInstruction = FREE_LIVE_MODELS.includes(modelToTry)
          ? (modelToTry === 'gemini-3.8-live-extended-thinking'
              ? 'Use deep step-by-step conversational reasoning in real time.'
              : 'Respond in a natural, conversational real-time dialogue tone.')
          : '';
        const followPrompt = `You are answering a user follow-up question about the YouTube video "${this.title}".
${liveInstruction ? liveInstruction + '\n' : ''}Answer accurately using the video and Google Search if available. Cite timestamps [MM:SS] when relevant.
EXCLUDE entirely: sponsor segments and self-promotion unless the user asks specifically.

${this.mode === 'transcript' ? 'TRANSCRIPT YOU WROTE:' : 'SUMMARY YOU WROTE:'}
"""
${activeSummaryContent}
"""

RECENT CONVERSATION:
${historyTurns.slice(-CONFIG.historyTurns).map((t) => `User: ${t.q}\nAssistant: ${t.a}`).join('\n\n')}

FOLLOW-UP QUESTION:
${qText}`;

        const endpointModel = FREE_LIVE_MODELS.includes(modelToTry) ? modelToTry : modelToTry;
        const result = await callGeminiWithDrops(
          endpointModel,
          keyObj.key,
          ({ dropTools, dropFileData }) => {
            const isGemma = String(endpointModel || '').toLowerCase().startsWith('gemma-');
            const isLiveText = FREE_LIVE_MODELS.includes(endpointModel);
            const parts = [];
            if (this.source === 'video' && !dropFileData && !isGemma && !isLiveText) {
              parts.push({ file_data: { file_uri: `https://www.youtube.com/watch?v=${this.videoId}` } });
            }
            parts.push({ text: followPrompt });

            const body = { contents: [{ role: 'user', parts }] };
            if (!dropTools && !isGemma && !isLiveText) {
              const tools = [];
              if (this.opts.gsearch) tools.push({ google_search: {} });
              if (this.opts.gmaps) tools.push({ google_maps: {} });
              if (tools.length > 0) body.tools = tools;
            }
            return body;
          },
          {
            signal,
            onDrop: (item, reason) => {
              this.notes.push(`ℹ Follow-up on ${modelToTry} skipped ${item}${reason ? ` (${reason})` : ''} cleanly.`);
            }
          }
        );

        const res = result.res;
        const cand = res.candidates?.[0];
        const candParts = cand?.content?.parts || [];
        const textOut = (extractGeminiNonThoughtText(candParts) || candParts.map((p) => p.text || '').join('')).trim();
        const sourcesOut = [];
        if (cand?.groundingMetadata?.groundingChunks) {
          for (const c of cand.groundingMetadata.groundingChunks) {
            if (c.web?.uri) sourcesOut.push({ uri: c.web.uri, title: c.web.title || c.web.uri });
            if (c.maps?.uri) sourcesOut.push({ uri: c.maps.uri, title: c.maps.title || c.maps.uri });
          }
        }
        return { textOut, sourcesOut };
      };

      if (selectedFollowModel.includes('Ask')) {
        const askFollowPrompt = `Earlier you wrote this summary of this video:
"""
${this.text.slice(0, 5000)}
"""
${historyTurns.slice(-3).map((t) => `Q: ${t.q}\nA: ${t.a}`).join('\n')}

Now answer this follow-up question about the video, accurately and concisely: ${qText}`;

        try {
          const res = await runYouTubeAsk(this.videoId, askFollowPrompt, { isSummary: false, signal });
          answerText = res.text;
        } catch (askErr) {
          if (signal?.aborted || isAbortError(askErr)) {
            throw isAbortError(askErr) ? askErr : createAbortError('Follow-up query aborted');
          }
          const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
          if (!keyObj || !keyObj.key) throw askErr;

          const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
          const rawCandidates = buildFollowUpModelCandidates({
            selectedModel: getNextModelDown(selectedFollowModel, available),
            fallbackLadder: CONFIG.fallbackLadder,
            availableModels: available
          });
          const coord = await coordinateWithDecisionModel(
            'followup',
            rawCandidates,
            keyObj,
            {
              fromAskFallback: true,
              turnsCount: historyTurns.length
            },
            { signal }
          );
          const candidates = coord.orderedCandidates?.length ? coord.orderedCandidates : rawCandidates;
          let lastErr = askErr;
          let succeeded = false;

          for (const curModel of candidates) {
            if (signal?.aborted) throw createAbortError('Follow-up query aborted');
            try {
              const gemRes = await runGeminiFollowUp(curModel);
              answerText = gemRes.textOut;
              answerSources = gemRes.sourcesOut;
              const firstLine = (askErr.message || 'YouTube Ask failed').split('\n')[0];
              this.notes.push(`⚠ YouTube Ask failed during follow-up (${firstLine}). Automatically answered with ${curModel}.`);
              if (this.modelId === selectedFollowModel) {
                this.modelId = curModel;
              }
              this.followUpModel = curModel;
              if (this.composerModelSelect) this.composerModelSelect.value = curModel;
              resolvedModel = curModel;
              fellBackFrom = selectedFollowModel;
              modelFellBack = true;
              succeeded = true;
              break;
            } catch (gemErr) {
              if (signal?.aborted || isAbortError(gemErr)) {
                throw isAbortError(gemErr) ? gemErr : createAbortError('Follow-up query aborted');
              }
              lastErr = gemErr;
              if (gemErr?.shouldCooldownModel !== false && (gemErr?.status === 404 || gemErr?.status === 503 || gemErr?.kind === 'QUOTA_EXHAUSTED')) {
                recordModelCooldown(curModel, gemErr);
              }
            }
          }

          if (!succeeded) throw lastErr;
        }
      } else {
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        const available = keyObj?.key ? (await checkModelsForKey(keyObj, false, { signal })) || [] : [];
        let baseCandidates = buildFollowUpModelCandidates({
          selectedModel: selectedFollowModel,
          fallbackLadder: CONFIG.fallbackLadder,
          availableModels: available
        });
        if (!baseCandidates.includes(selectedFollowModel)) {
          baseCandidates = [selectedFollowModel, ...baseCandidates];
        }
        // Keep user-chosen model first, ask gemini-decision-1 to rank backup ladder
        const backupCoord = baseCandidates.length > 1
          ? await coordinateWithDecisionModel(
              'followup',
              baseCandidates.slice(1),
              keyObj,
              {
                selectedModel: selectedFollowModel,
                turnsCount: historyTurns.length
              },
              { signal }
            )
          : { orderedCandidates: [] };
        const candidates = [selectedFollowModel, ...(backupCoord.orderedCandidates?.length ? backupCoord.orderedCandidates : baseCandidates.slice(1))];

        let firstErr = null;
        let lastErr = null;
        let succeeded = false;

        for (const candidateModel of candidates) {
          if (signal?.aborted) throw createAbortError('Follow-up query aborted');
          if (isModelInCooldown(candidateModel) && candidates.some((m) => m !== candidateModel && !isModelInCooldown(m))) {
            if (!firstErr) firstErr = new Error(`Model ${candidateModel} in cooldown`);
            continue;
          }
          try {
            const gemRes = await runGeminiFollowUp(candidateModel);
            answerText = gemRes.textOut;
            answerSources = gemRes.sourcesOut;
            resolvedModel = candidateModel;
            if (candidateModel !== selectedFollowModel) {
              const firstLine = (firstErr?.friendlyMessage || firstErr?.message || 'Model unavailable').split('\n')[0];
              this.notes.push(`⚠ Follow-up model ${selectedFollowModel} unavailable (${firstLine}). Automatically answered with ${candidateModel}.`);
              if (this.modelId === selectedFollowModel) {
                this.modelId = candidateModel;
              }
              this.followUpModel = candidateModel;
              if (this.composerModelSelect) this.composerModelSelect.value = candidateModel;
              fellBackFrom = selectedFollowModel;
              modelFellBack = true;
            }
            succeeded = true;
            break;
          } catch (gemErr) {
            if (signal?.aborted || isAbortError(gemErr)) {
              throw isAbortError(gemErr) ? gemErr : createAbortError('Follow-up query aborted');
            }
            if (!firstErr) firstErr = gemErr;
            lastErr = gemErr;
            if (gemErr?.code === 'NO_KEY' || gemErr?.status === 401 || /api key not valid/i.test(String(gemErr?.message || ''))) {
              throw gemErr;
            }
            // Only cool down for real quota exhaustion / missing / overloaded models — NEVER for rate/tool/video drops!
            if (gemErr?.shouldCooldownModel !== false && (gemErr?.status === 404 || gemErr?.status === 503 || gemErr?.kind === 'QUOTA_EXHAUSTED')) {
              recordModelCooldown(candidateModel, gemErr);
            }
          }
        }

        if (!succeeded) {
          const finalErr = lastErr || new Error('All follow-up models failed');
          this.lastFollowUpError = {
            message: finalErr.friendlyMessage || finalErr.message,
            kind: finalErr.kind || 'UNKNOWN',
            failedModel: selectedFollowModel
          };
          throw finalErr;
        }
      }

      return { answerText, answerSources, modelFellBack, resolvedModel, fellBackFrom };
    }

    async sendFollowUp() {
      if (this.closed || !this.composerTa || this.busy || this.status === 'busy') return;
      const rawDraft = this.composerTa.value || '';
      if (rawDraft.length > MAX_FOLLOWUP_DRAFT_CHARS) {
        this.showTtsFeedback(`Message exceeds ${MAX_FOLLOWUP_DRAFT_CHARS.toLocaleString()} character limit.`);
        this.updateComposerUsageMeter();
        return;
      }
      const q = rawDraft.trim();
      if (!q) return;

      const opSeq = (this._followUpOpSeq = (this._followUpOpSeq || 0) + 1);
      const jobAtStart = this.currentJob;
      const cacheAsyncToken = captureCacheAsyncToken(this.videoId);
      const followUpCtrl = new AbortController();
      this._followUpAbortCtrl = followUpCtrl;
      const isOpCurrent = () =>
        !this.closed &&
        this.currentJob === jobAtStart &&
        this._followUpOpSeq === opSeq;

      clearDraftFollowUp(this.videoId);
      if (this.composerDraftBadge) {
        this.composerDraftBadge.style.display = 'none';
      }
      this.composerTa.value = '';
      this.composerTa.style.height = '38px';
      this.updateComposerUsageMeter();
      this.lastFollowUpError = null;
      this.busy = true;
      this.status = 'busy';
      this.renderBody();

      let shouldRenderAll = false;
      try {
        let res = null;
        let wsAttempted = false;
        let wsFailedNote = '';
        const liveReady = this.followUpMode === 'live' && this.liveWs && this.liveWs.readyState === 1;

        if (liveReady) {
          wsAttempted = true;
          const liveModel = this.liveFollowUpModel || getLiveFollowUpModel() || FREE_LIVE_MODELS[0];
          const wsRef = this.liveWs;
          const sessionSeq = this._liveSessionSeq || 0;
          try {
            const replyText = await this.dispatchLiveWsTurn(q, {
              liveModel,
              opSeq,
              jobRef: jobAtStart,
              sessionSeq,
              timeoutMs: Number(this.opts?.liveTurnTimeoutMs) || 45000
            });
            if (!isOpCurrent()) return;
            res = {
              answerText: replyText,
              answerSources: [],
              modelFellBack: false,
              resolvedModel: liveModel,
              fellBackFrom: ''
            };
          } catch (wsErr) {
            if (!isOpCurrent() || isAbortError(wsErr)) return;
            this._suppressLateWsTurnForSession = sessionSeq;
            if (this.liveWs === wsRef) {
              try { wsRef.close(); } catch (_) {}
              this.liveWs = null;
            }
            if (this.liveSessionState === 'connected') {
              this.liveSessionState = 'idle';
            }
            wsFailedNote = wsErr?.message || 'Live WebSocket unavailable';
          }
        }

        if (!res) {
          if (!isOpCurrent()) return;
          res = await this.executeFollowUpQuery(q, null, { signal: followUpCtrl.signal });
          if (!isOpCurrent()) return;
          if (wsAttempted && wsFailedNote) {
            this.notes.push(`ℹ Live WebSocket fell back cleanly to REST (${wsFailedNote}).`);
          }
        }

        if (!isOpCurrent()) return;
        const turnObj = normalizeFollowUpTurn({
          q,
          a: res.answerText,
          model: res.resolvedModel,
          fallbackFrom: res.fellBackFrom || undefined,
          sources: res.answerSources
        });
        this.turns.push(Object.assign(turnObj, { sources: res.answerSources }));
        saveFollowUpChatHistory(this.videoId, this.turns);

        writeCache(this.videoId, this.mode, this.source, {
          videoId: this.videoId,
          title: this.title,
          gen: this.opts.gen,
          text: this.text,
          sources: this.sources,
          notes: this.notes,
          model: this.modelId,
          usedOpts: this.opts,
          turns: this.turns,
          images: this.images,
          fact: this.fact
        }, this.getSummaryPersona(), {
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.commit(true);
        shouldRenderAll = Boolean(res.modelFellBack);
      } catch (err) {
        if (!isOpCurrent() || isAbortError(err)) return;
        const selectedM = (this.composerModelSelect && this.composerModelSelect.value) || this.followUpModel || CONFIG.defaultModel;
        const msg = err?.friendlyMessage || err?.message || 'Unknown error';
        this.lastFollowUpError = { message: msg, kind: err?.kind || 'UNKNOWN', failedModel: selectedM };
        this.turns.push(normalizeFollowUpTurn({ q, a: `⚠ ${msg}`, model: selectedM }));
        saveFollowUpChatHistory(this.videoId, this.turns);
        if (this.composerTa) {
          this.composerTa.value = q;
          setDraftFollowUp(this.videoId, q);
          if (this.composerDraftBadge) {
            this.composerDraftBadge.style.display = 'inline-flex';
          }
        }
        shouldRenderAll = true;
      } finally {
        if (this._followUpAbortCtrl === followUpCtrl) {
          this._followUpAbortCtrl = null;
        }
        if (isOpCurrent()) {
          this.busy = false;
          this.status = 'done';
        }
      }

      if (!isOpCurrent()) return;
      if (shouldRenderAll) {
        this.renderAll();
      } else {
        this.renderBody();
      }
    }

    async regenerateFollowUpTurn(turnIdx, overrideQuestion = null) {
      if (this.closed || this.busy || this.status === 'busy') return;
      if (!Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return;
      const existing = normalizeFollowUpTurn(this.turns[turnIdx]);
      const targetQ = String(overrideQuestion !== null ? overrideQuestion : existing.q).trim();
      if (!targetQ) return;

      const opSeq = (this._followUpOpSeq = (this._followUpOpSeq || 0) + 1);
      const jobAtStart = this.currentJob;
      const cacheAsyncToken = captureCacheAsyncToken(this.videoId);
      const followUpCtrl = new AbortController();
      this._followUpAbortCtrl = followUpCtrl;
      const isOpCurrent = () =>
        !this.closed &&
        this.currentJob === jobAtStart &&
        this._followUpOpSeq === opSeq;

      this.editingTurnIdx = -1;
      this.regeneratingTurnIdx = turnIdx;
      this.lastFollowUpError = null;
      this.busy = true;
      this.status = 'busy';
      this.renderBody();

      let shouldRenderAll = false;
      try {
        const priorTurns = normalizeFollowUpTurnsList(this.turns.slice(0, turnIdx));
        const res = await this.executeFollowUpQuery(targetQ, priorTurns, { signal: followUpCtrl.signal });
        if (!isOpCurrent()) return;
        const updated = appendFollowUpTurnVersion(existing, {
          question: targetQ,
          answer: res.answerText,
          model: res.resolvedModel,
          fallbackFrom: res.fellBackFrom || undefined,
          createdAt: Date.now()
        });
        this.turns[turnIdx] = Object.assign(updated, {
          sources: res.answerSources.length > 0 ? res.answerSources : (this.turns[turnIdx]?.sources || [])
        });
        saveFollowUpChatHistory(this.videoId, this.turns);
        writeCache(this.videoId, this.mode, this.source, {
          videoId: this.videoId,
          title: this.title,
          gen: this.opts.gen,
          text: this.text,
          sources: this.sources,
          notes: this.notes,
          model: this.modelId,
          usedOpts: this.opts,
          turns: this.turns,
          images: this.images,
          fact: this.fact
        }, this.getSummaryPersona(), {
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.commit(true);
        shouldRenderAll = Boolean(res.modelFellBack);
      } catch (err) {
        if (!isOpCurrent() || isAbortError(err)) return;
        const selectedM = (this.composerModelSelect && this.composerModelSelect.value) || this.followUpModel || CONFIG.defaultModel;
        const msg = err?.friendlyMessage || err?.message || 'Unknown error';
        this.lastFollowUpError = { message: msg, kind: err?.kind || 'UNKNOWN', failedModel: selectedM };
        this.turns[turnIdx] = appendFollowUpTurnVersion(existing, {
          question: targetQ,
          answer: `⚠ ${msg}`,
          model: selectedM,
          createdAt: Date.now()
        });
        saveFollowUpChatHistory(this.videoId, this.turns);
        shouldRenderAll = true;
      } finally {
        if (this._followUpAbortCtrl === followUpCtrl) {
          this._followUpAbortCtrl = null;
        }
        if (isOpCurrent()) {
          this.regeneratingTurnIdx = -1;
          this.busy = false;
          this.status = 'done';
        }
      }

      if (!isOpCurrent()) return;
      if (shouldRenderAll) {
        this.renderAll();
      } else {
        this.renderBody();
      }
    }

    deleteFollowUpTurn(turnIdx) {
      if (!Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return;
      this.turns = deleteFollowUpTurnAtIndex(this.turns, turnIdx);
      if (this.editingTurnIdx === turnIdx) this.editingTurnIdx = -1;
      else if (this.editingTurnIdx > turnIdx) this.editingTurnIdx -= 1;
      saveFollowUpChatHistory(this.videoId, this.turns);
      writeCache(this.videoId, this.mode, this.source, {
        videoId: this.videoId,
        title: this.title,
        gen: this.opts.gen,
        text: this.text,
        sources: this.sources,
        notes: this.notes,
        model: this.modelId,
        usedOpts: this.opts,
        turns: this.turns,
        images: this.images,
        fact: this.fact
      }, this.getSummaryPersona());
      this.commit(true);
      this.renderBody();
    }

    clearFollowUpHistory() {
      this.turns = clearFollowUpTurns();
      this.editingTurnIdx = -1;
      this.lastFollowUpError = null;
      saveFollowUpChatHistory(this.videoId, []);
      writeCache(this.videoId, this.mode, this.source, {
        videoId: this.videoId,
        title: this.title,
        gen: this.opts.gen,
        text: this.text,
        sources: this.sources,
        notes: this.notes,
        model: this.modelId,
        usedOpts: this.opts,
        turns: [],
        images: this.images,
        fact: this.fact
      }, this.getSummaryPersona());
      this.commit(true);
      this.renderBody();
    }

    async translateCurrentContent(targetLang = null) {
      if (this.closed || !this.text || (this.mode !== 'summary' && this.mode !== 'transcript')) return;
      const lang = String(targetLang || this.translateTargetLang || getTranslateTargetLang() || 'Spanish').trim() || 'Spanish';
      const expectedCtx = {
        videoId: this.videoId,
        mode: this.mode,
        source: this.source,
        sourceText: this.text,
        targetLang: lang
      };

      this.cancelTranslation('Superseded by newer translation request');
      const opSeq = (this._translateOpSeq = (this._translateOpSeq || 0) + 1);
      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      this._translateAbortCtrl = abortCtrl;
      const isTranslateCurrent = () =>
        isAsyncContextMatch(
          Object.assign({ opSeq }, expectedCtx),
          {
            closed: this.closed,
            aborted: Boolean(abortCtrl?.signal?.aborted),
            opSeq: this._translateOpSeq,
            videoId: this.videoId,
            mode: this.mode,
            source: this.source,
            sourceText: this.text,
            targetLang: lang
          }
        );

      this.translateTargetLang = setTranslateTargetLang(lang);
      this.translating = true;
      this._translatingTargetLang = lang;
      this.translateError = '';
      this.renderBody();

      try {
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        const res = await translateTextWithGemini(expectedCtx.sourceText, lang, {
          keyObj,
          isTranscript: expectedCtx.mode === 'transcript',
          signal: abortCtrl?.signal || null
        });
        if (!isTranslateCurrent()) return;
        this.translatedText = res.text;
        this.translatedLang = lang;
        this.translationActive = true;
        this.translateError = '';
        const noteMsg = `Translated ${expectedCtx.mode === 'transcript' ? 'transcript' : 'summary'} to ${lang} (${res.model}).`;
        if (!this.notes.includes(noteMsg)) this.notes.push(noteMsg);
      } catch (err) {
        if (shouldSuppressAsyncWorkflowError(err, isTranslateCurrent())) {
          return;
        }
        this.translateError = err?.friendlyMessage || err?.message || 'Translation failed';
      } finally {
        if (this._translateAbortCtrl === abortCtrl) {
          this._translateAbortCtrl = null;
        }
        if (this._translateOpSeq === opSeq) {
          this.translating = false;
          this._translatingTargetLang = '';
          if (!this.closed) this.renderBody();
        }
      }
    }

    stepTurnVersion(turnIdx, delta) {
      if (!Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return;
      this.turns[turnIdx] = Object.assign(stepFollowUpTurnVersion(this.turns[turnIdx], delta), {
        sources: this.turns[turnIdx]?.sources || []
      });
      saveFollowUpChatHistory(this.videoId, this.turns);
      this.commit(true);
      this.renderBody();
    }
