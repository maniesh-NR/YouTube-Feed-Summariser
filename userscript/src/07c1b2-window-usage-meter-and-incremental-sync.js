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
