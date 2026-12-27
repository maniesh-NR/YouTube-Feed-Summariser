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
