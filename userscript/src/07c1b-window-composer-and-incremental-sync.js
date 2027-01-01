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

