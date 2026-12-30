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

    buildTtsControls() {
      const wrap = h('div', { className: 'yt-tts-group' });
      const canPlay = this.status === 'done' && Boolean(this.getActiveTtsSourceText());

      const playBtn = h(
        'button',
        {
          className: `yt-tts-btn yt-tts-play-btn ${this.ttsState === 'playing' ? 'active' : ''}`,
          title:
            this.ttsState === 'loading'
              ? 'Generating AI Studio neural speech…'
              : this.ttsState === 'playing'
              ? 'Pause speech'
              : this.ttsState === 'paused'
              ? 'Resume speech'
              : 'Listen to summary (Google AI Studio neural speech or browser voice)',
          disabled: !canPlay || this.ttsState === 'loading',
          onclick: () => this.toggleTts()
        },
        this.ttsState === 'loading'
          ? h('div', { className: 'yt-spinner', style: 'width:12px;height:12px;margin-right:2px;' })
          : this.ttsState === 'playing'
          ? iconPause(14)
          : this.ttsState === 'paused'
          ? iconPlay(14)
          : iconSpeaker(14),
        h(
          'span',
          {},
          this.ttsState === 'loading'
            ? 'Generating…'
            : this.ttsState === 'playing'
            ? 'Pause'
            : this.ttsState === 'paused'
            ? 'Resume'
            : 'Listen'
        )
      );
      this.ttsPlayBtn = playBtn;

      const rewindBtn = h(
        'button',
        {
          className: 'yt-tts-btn yt-tts-rewind-btn',
          title: 'Rewind 5s (Left Arrow or J)',
          disabled: !canPlay || (this.ttsState === 'idle' && !this.ttsAudioEl && !this.ttsUtterance),
          onclick: () => this.rewindTts(5)
        },
        iconRewind(12),
        h('span', {}, '5s')
      );
      this.ttsRewindBtn = rewindBtn;

      const skipBtn = h(
        'button',
        {
          className: 'yt-tts-btn yt-tts-skip-btn',
          title: 'Skip 5s (Right Arrow or L)',
          disabled: !canPlay || (this.ttsState === 'idle' && !this.ttsAudioEl && !this.ttsUtterance),
          onclick: () => this.skipTts(5)
        },
        iconSkip(12),
        h('span', {}, '5s')
      );
      this.ttsSkipBtn = skipBtn;

      const stopBtn = h(
        'button',
        {
          className: 'yt-tts-btn yt-tts-stop-btn',
          title: 'Stop speech',
          disabled: !canPlay || (this.ttsState === 'idle' && !this.ttsAudioEl && !this.ttsUtterance),
          onclick: () => this.stopTts()
        },
        iconStop(12),
        h('span', {}, 'Stop')
      );
      this.ttsStopBtn = stopBtn;

      // Predefined buttons (0.5x, 0.75x, 1x, 1.25x, 1.5x, 1.75x, 2x) & speed slider
      const rateIndicator = h('span', {
        className: `yt-tts-speed-indicator ${this.ttsRate > 1.0 ? 'speed-boost' : this.ttsRate < 1.0 ? 'speed-slow' : 'speed-normal'}`
      });
      const rateText = h('span', { className: 'yt-tts-speed-text' }, `${this.ttsRate}x`);
      const rateBtn = h(
        'button',
        {
          className: 'yt-tts-btn yt-tts-speed-btn',
          title: `Playback speed: ${this.ttsRate}x (click to cycle 0.25x steps)`,
          disabled: !canPlay,
          onclick: () => this.cycleTtsRate()
        },
        rateIndicator,
        rateText
      );
      this.ttsRateBtn = rateBtn;

      const speedWrap = h('div', {
        className: 'yt-tts-speed-wrap',
        title: `Playback speed: ${this.ttsRate}x`
      });

      const speedBtnsWrap = h('div', { className: 'yt-tts-speed-btns' });
      this.ttsSpeedBtns = [];
      const presetRates = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
      for (const r of presetRates) {
        const label = `${r}x`;
        const btn = h(
          'button',
          {
            className: `yt-tts-rate-pill yt-tts-rate-btn ${Math.abs(this.ttsRate - r) < 0.01 ? 'active' : ''}`,
            title: `Set playback speed to ${label}`,
            'data-rate': String(r),
            disabled: !canPlay,
            onclick: () => this.setTtsRate(r)
          },
          label
        );
        this.ttsSpeedBtns.push(btn);
        speedBtnsWrap.appendChild(btn);
      }

      const speedSliderRow = h('div', { className: 'yt-tts-slider-row yt-tts-speed-slider-row' });
      const speedSlider = h('input', {
        type: 'range',
        className: 'yt-tts-speed-slider',
        min: '0.5',
        max: '2',
        step: '0.05',
        value: String(this.ttsRate),
        title: `Playback speed: ${this.ttsRate}x`,
        disabled: !canPlay,
        oninput: (e) => {
          this.setTtsRate(parseFloat(e.target.value));
        }
      });
      const speedLabel = h('span', { className: 'yt-tts-speed-label' }, `${this.ttsRate}x`);
      speedSliderRow.appendChild(speedSlider);
      speedSliderRow.appendChild(speedLabel);

      speedWrap.appendChild(speedBtnsWrap);
      speedWrap.appendChild(speedSliderRow);

      this.ttsSpeedWrap = speedWrap;
      this.ttsSpeedSlider = speedSlider;
      this.ttsSpeedLabel = speedLabel;

      // Voice Selector dropdown (Google AI Studio neural voices + Browser voices)
      const voiceSelect = h('select', {
        className: 'yt-select yt-tts-voice-select',
        title: 'Choose speech voice: Google AI Studio Neural Voices (natural) or Browser Voices',
        onchange: (e) => {
          this.setTtsVoice(e.target.value);
          if (this.ttsState === 'playing') {
            this.stopTts();
            this.startTts();
          } else if (this.ttsState === 'paused' || this.ttsState === 'loading') {
            this.stopTts();
          }
        }
      });
      this.ttsVoiceSelect = voiceSelect;
      this.populateTtsVoices(voiceSelect);

      // Volume control slider alongside speed controls
      const volWrap = h('div', {
        className: 'yt-tts-volume-wrap',
        title: `Speech volume: ${Math.round(this.ttsVolume * 100)}%`
      });
      const volIcon = h('span', { className: 'yt-tts-volume-icon' }, iconSpeaker(12));
      const volSlider = h('input', {
        type: 'range',
        className: 'yt-tts-volume-slider',
        min: '0',
        max: '1',
        step: '0.05',
        value: String(this.ttsVolume),
        title: `Speech volume: ${Math.round(this.ttsVolume * 100)}%`,
        oninput: (e) => {
          this.setTtsVolume(parseFloat(e.target.value));
        }
      });
      const volLabel = h('span', { className: 'yt-tts-volume-label' }, `${Math.round(this.ttsVolume * 100)}%`);

      volWrap.appendChild(volIcon);
      volWrap.appendChild(volSlider);
      volWrap.appendChild(volLabel);

      this.ttsVolumeWrap = volWrap;
      this.ttsVolumeSlider = volSlider;
      this.ttsVolumeLabel = volLabel;

      // Pitch control slider (0.5x - 2.0x) to customize voice character
      const pitchWrap = h('div', {
        className: 'yt-tts-pitch-wrap',
        title: `Voice pitch: ${this.ttsPitch}x`
      });
      const pitchIcon = h('span', { className: 'yt-tts-pitch-icon', title: 'Voice pitch character' }, iconMusic(12));
      const pitchSlider = h('input', {
        type: 'range',
        className: 'yt-tts-pitch-slider',
        min: '0.5',
        max: '2',
        step: '0.05',
        value: String(this.ttsPitch),
        title: `Voice pitch: ${this.ttsPitch}x`,
        disabled: !canPlay,
        oninput: (e) => {
          this.setTtsPitch(parseFloat(e.target.value));
        }
      });
      const pitchLabel = h('span', { className: 'yt-tts-pitch-label' }, `${this.ttsPitch}x`);

      pitchWrap.appendChild(pitchIcon);
      pitchWrap.appendChild(pitchSlider);
      pitchWrap.appendChild(pitchLabel);

      this.ttsPitchWrap = pitchWrap;
      this.ttsPitchSlider = pitchSlider;
      this.ttsPitchLabel = pitchLabel;

      // Skip Silence toggle button
      const skipSilenceBtn = h(
        'button',
        {
          className: `yt-tts-btn yt-tts-skip-silence-btn ${this.skipSilence ? 'active' : ''}`,
          title: this.skipSilence
            ? 'Skip Silence: ON (Automatically detecting and skipping long pauses or gap segments in transcript)'
            : 'Skip Silence: OFF (Click to automatically detect and skip segments with long pauses)',
          disabled: !canPlay,
          onclick: () => this.setSkipSilence(!this.skipSilence)
        },
        iconSkipSilence(12),
        h('span', { className: 'yt-tts-skip-silence-label' }, 'Skip Silence')
      );
      this.ttsSkipSilenceBtn = skipSilenceBtn;

      // Dynamic audio waveform visualizer (reflects real-time speech amplitude & frequencies)
      const waveformWrap = h('div', {
        className: 'yt-tts-waveform-wrap',
        title: 'Dynamic audio waveform reflecting real-time speech synthesis amplitude'
      });
      const waveformCanvas = h('canvas', {
        className: 'yt-tts-waveform-canvas',
        width: 68,
        height: 18
      });
      const waveformBars = h('div', { className: 'yt-tts-waveform-bars' });
      const barCount = 12;
      this.ttsWaveformBars = [];
      for (let i = 0; i < barCount; i++) {
        const bar = h('span', { className: 'yt-tts-waveform-bar' });
        this.ttsWaveformBars.push(bar);
        waveformBars.appendChild(bar);
      }
      waveformWrap.appendChild(waveformCanvas);
      waveformWrap.appendChild(waveformBars);
      this.ttsWaveformWrap = waveformWrap;
      this.ttsWaveformCanvas = waveformCanvas;

      wrap.appendChild(playBtn);
      wrap.appendChild(rewindBtn);
      wrap.appendChild(skipBtn);
      wrap.appendChild(stopBtn);
      wrap.appendChild(waveformWrap);
      wrap.appendChild(rateBtn);
      wrap.appendChild(speedWrap);
      wrap.appendChild(volWrap);
      wrap.appendChild(pitchWrap);
      wrap.appendChild(skipSilenceBtn);
      wrap.appendChild(voiceSelect);
      const shortcutsHint = h(
        'span',
        {
          className: 'yt-tts-shortcuts-hint',
          title: 'Global TTS Shortcuts:\n• Space or K: Play / Pause\n• ← or J: Rewind 5s / 10s\n• → or L: Skip 5s / 10s\n• ↑ / ↓: Volume Up / Down\n• [ / ]: Speed Down / Up\n• M: Mute / Unmute'
        },
        '⌨ Space • ← • →'
      );
      wrap.appendChild(shortcutsHint);
      return wrap;
    }

    setSkipSilence(val) {
      const s = Boolean(val);
      this.skipSilence = s;
      this.opts.skipSilence = s;
      this.saveOpts();
      if (this.ttsSkipSilenceBtn) {
        this.ttsSkipSilenceBtn.classList.toggle('active', s);
        this.ttsSkipSilenceBtn.title = s
          ? 'Skip Silence: ON (Automatically detecting and skipping long pauses or gap segments in transcript)'
          : 'Skip Silence: OFF (Click to automatically detect and skip segments with long pauses)';
      }
      this.showTtsFeedback(s ? '⚡ Skip Silence: ON' : '⏸ Skip Silence: OFF');
      if (this.ttsState === 'playing') {
        this.stopTts();
        this.startTts();
      } else if (this.ttsState === 'paused' || this.ttsState === 'loading') {
        this.stopTts();
      }
    }

    setTtsRate(val) {
      const r = typeof val === 'number' && !isNaN(val) ? Math.max(0.5, Math.min(2.0, val)) : 1.0;
      if (this._ttsProgressState) {
        const recalc = recalculateTtsProgressOnRateChange({
          totalChars: this._ttsProgressState.totalChars || 1,
          previousRate: this._ttsProgressState.rate || this.ttsRate || 1.0,
          nextRate: r,
          elapsedBeforePauseMs: this._ttsProgressState.elapsedBeforePauseMs || 0,
          segmentStartedAt: this._ttsProgressState.startedAt || 0,
          nowMs: Date.now(),
          isPlaying: this.ttsState === 'playing'
        });
        this._ttsProgressState.estTotalDurationMs = recalc.estMs;
        this._ttsProgressState.elapsedBeforePauseMs = recalc.elapsedBeforePauseMs;
        this._ttsProgressState.startedAt = recalc.segmentStartedAt;
        this._ttsProgressState.rate = r;
        if (this._ttsPendingRestart) {
          this._ttsPendingRestart.initialElapsedMs = recalc.elapsedBeforePauseMs;
        }
      }
      this.ttsRate = r;
      setLastTtsRate(r);
      if (this.ttsUtterance) {
        this.ttsUtterance.rate = r;
      }
      if (this.ttsAudioEl) {
        this.ttsAudioEl.playbackRate = r;
      }
      this.updateTtsUI();
    }

    setTtsVolume(val) {
      const v = typeof val === 'number' && !isNaN(val) ? Math.max(0, Math.min(1, val)) : 1.0;
      this.ttsVolume = v;
      setLastTtsVolume(v);
      if (this.ttsAudioEl) {
        this.ttsAudioEl.volume = v;
      }
      if (this.ttsVolumeSlider && this.ttsVolumeSlider.value !== String(v)) {
        this.ttsVolumeSlider.value = String(v);
      }
      if (this.ttsVolumeSlider) {
        this.ttsVolumeSlider.title = `Speech volume: ${Math.round(v * 100)}%`;
      }
      if (this.ttsVolumeLabel) {
        this.ttsVolumeLabel.textContent = `${Math.round(v * 100)}%`;
      }
      if (this.ttsVolumeWrap) {
        this.ttsVolumeWrap.title = `Speech volume: ${Math.round(v * 100)}%`;
      }
    }

    setTtsPitch(val) {
      const p = typeof val === 'number' && !isNaN(val) ? Math.max(0.5, Math.min(2.0, val)) : 1.0;
      this.ttsPitch = Math.round(p * 100) / 100;
      setLastTtsPitch(this.ttsPitch);
      if (this.ttsUtterance) {
        this.ttsUtterance.pitch = this.ttsPitch;
      }
      if (this.ttsPitchSlider && Math.abs(parseFloat(this.ttsPitchSlider.value) - this.ttsPitch) > 0.01) {
        this.ttsPitchSlider.value = String(this.ttsPitch);
      }
      if (this.ttsPitchSlider) {
        this.ttsPitchSlider.title = `Voice pitch: ${this.ttsPitch}x`;
      }
      if (this.ttsPitchLabel) {
        this.ttsPitchLabel.textContent = `${this.ttsPitch}x`;
      }
      if (this.ttsPitchWrap) {
        this.ttsPitchWrap.title = `Voice pitch: ${this.ttsPitch}x`;
      }
      this.commit(true);
    }

    getTtsVoice() {
      return this.ttsVoice || getLastTtsVoice() || CONFIG.defaultTtsVoice;
    }

    setTtsVoice(v) {
      this.ttsVoice = v;
      setLastTtsVoice(v);
      this.commit(true);
    }

    populateTtsVoices(select) {
      if (!select) return;
      clearEl(select);
      const currentVoice = this.getTtsVoice();

      // 1. Google AI Studio Neural Voices (Human-like, non-robotic!)
      const aiGroup = h('optgroup', { label: 'Google AI Studio (Neural AI Voices)' });
      for (const v of CONFIG.aiVoices) {
        aiGroup.appendChild(h('option', { value: v.id }, v.name));
      }
      select.appendChild(aiGroup);

      // 2. Voice Design Custom Profiles
      const customProfiles = getCustomVoiceProfiles();
      if (customProfiles.length > 0) {
        const designGroup = h('optgroup', { label: 'Voice Design (Custom AI Voices)' });
        for (const prof of customProfiles) {
          designGroup.appendChild(
            h('option', { value: `design:${prof.id}` }, `✦ ${prof.name} (${prof.prebuiltVoice})`)
          );
        }
        select.appendChild(designGroup);
      }

      // 3. Browser Voices Group (ranked natural/Google voices first, Microsoft desktop last)
      const browserGroup = h('optgroup', { label: 'Browser Voices' });
      const browserVoices = typeof window !== 'undefined' && window.speechSynthesis?.getVoices
        ? window.speechSynthesis.getVoices()
        : [];
      const sorted = rankBrowserSpeechVoices(browserVoices);

      for (const bv of sorted) {
        const opt = h('option', { value: 'browser:' + bv.name }, bv.name + (bv.lang ? ` (${bv.lang})` : ''));
        browserGroup.appendChild(opt);
      }

      if (sorted.length > 0) {
        select.appendChild(browserGroup);
      }

      select.value = currentVoice;
      if (!select.value && select.options.length > 0) {
        select.selectedIndex = 0;
      }
    }

    toggleTts() {
      if (this.ttsState === 'playing') {
        this.pauseTts();
      } else if (this.ttsState === 'paused') {
        this.resumeTts();
      } else {
        this.startTts();
      }
    }
