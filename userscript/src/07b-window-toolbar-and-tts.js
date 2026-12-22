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

    highlightActiveTranscriptLine(cue) {
      this.currentSpeakingCue = cue;
      this.updateHeaderTranslatedTtsProgress();
      if (!this.bodyEl) return;
      const allLines = this.bodyEl.querySelectorAll('.yt-transcript-line');
      for (const line of allLines) {
        line.classList.remove('yt-transcript-line-speaking');
        const ind = line.querySelector('.yt-speaking-indicator');
        if (ind) ind.remove();
      }

      if (!cue) return;
      let targetEl = cue.lineEl && cue.lineEl.isConnected ? cue.lineEl : null;
      if (!targetEl) {
        targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-start-sec="${cue.startSec}"]`);
      }
      if (!targetEl && cue.tsStr) {
        targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-ts="${cue.tsStr}"]`);
      }
      if (!targetEl && typeof cue.lineIndex === 'number') {
        targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-line-idx="${cue.lineIndex}"]`);
      }
      if (targetEl) {
        targetEl.classList.add('yt-transcript-line-speaking');
        targetEl.setAttribute('data-scroll-synced', this.followAlong !== false ? 'true' : 'false');
        if (!targetEl.querySelector('.yt-speaking-indicator')) {
          const badge = h('span', { className: 'yt-speaking-indicator', title: `Speaking ${cue.tsStr}` });
          badge.appendChild(iconSpeaker(12));
          targetEl.insertBefore(badge, targetEl.firstChild);
        }
        if (this.followAlong !== false) {
          try {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          } catch (_) {}
        }
      }
    }

    clearTranscriptHighlight() {
      this.currentSpeakingCue = null;
      if (this.ttsProgressTimer) {
        clearInterval(this.ttsProgressTimer);
        this.ttsProgressTimer = null;
      }
      this.updateHeaderTranslatedTtsProgress();
      if (!this.bodyEl) return;
      const allLines = this.bodyEl.querySelectorAll('.yt-transcript-line');
      for (const line of allLines) {
        line.classList.remove('yt-transcript-line-speaking');
        const ind = line.querySelector('.yt-speaking-indicator');
        if (ind) ind.remove();
      }
    }

    _detachTtsAudioHandlers(audio) {
      if (!audio) return;
      try {
        audio.ontimeupdate = null;
        audio.onended = null;
        audio.onerror = null;
        audio.onpause = null;
        audio.onplay = null;
      } catch (_) {}
    }

    _detachTtsUtteranceHandlers(utt) {
      if (!utt) return;
      try {
        utt.onboundary = null;
        utt.onend = null;
        utt.onerror = null;
        utt.onstart = null;
      } catch (_) {}
    }

    _startWebSpeechProgressTimer(sessionId, utt, transcriptCues, fullSpokenLen, initialElapsedMs = 0) {
      if (this.ttsProgressTimer) {
        clearInterval(this.ttsProgressTimer);
        this.ttsProgressTimer = null;
      }
      if (!transcriptCues || transcriptCues.length === 0) {
        this._ttsProgressState = null;
        return;
      }
      const totalChars = transcriptCues[transcriptCues.length - 1].charEnd || fullSpokenLen || 1;
      const rate = Math.max(0.5, Math.min(2.0, this.ttsRate || 1.0));
      const estTotalDurationMs = Math.max(1000, (totalChars / 14) * (1000 / rate));
      const baseElapsed = Math.max(0, Number(initialElapsedMs) || 0);
      const startedAt = Date.now();
      this._ttsProgressState = {
        transcriptCues,
        totalChars,
        fullSpokenLen,
        estTotalDurationMs,
        elapsedBeforePauseMs: baseElapsed,
        startedAt,
        rate
      };
      this.ttsProgressTimer = setInterval(() => {
        if (
          !isTtsPlaybackSessionCurrent({
            sessionId,
            activeSessionId: this._ttsSessionId,
            closed: this.closed,
            utterance: utt,
            activeUtterance: this.ttsUtterance
          }) ||
          this.ttsState !== 'playing'
        ) {
          if (this.ttsProgressTimer) {
            clearInterval(this.ttsProgressTimer);
            this.ttsProgressTimer = null;
          }
          return;
        }
        const st = this._ttsProgressState;
        if (!st) return;
        const elapsed =
          (st.elapsedBeforePauseMs || 0) +
          (st.startedAt > 0 ? Math.max(0, Date.now() - st.startedAt) : 0);
        const progress = Math.min(1, elapsed / (st.estTotalDurationMs || 1000));
        const estChar = Math.round(progress * (st.totalChars || totalChars));
        const cue = findActiveCueByCharIndex(st.transcriptCues || transcriptCues, estChar);
        if (cue && this.currentSpeakingCue !== cue) {
          this.highlightActiveTranscriptLine(cue);
        }
      }, 250);
    }

    getActiveTtsSourceText() {
      return resolveActiveTtsSourceText({
        text: this.text,
        translatedText: this.translatedText,
        translationActive: this.translationActive
      });
    }

    _buildTtsPlaybackPlan(spokenSourceText) {
      const clean = cleanTextForSpeech(spokenSourceText, { skipSilence: this.skipSilence });
      let fullBase = clean;
      let transcriptCues = null;
      if (this.mode === 'transcript' && clean) {
        const parsed = parseTranscriptCues(spokenSourceText, { skipSilence: this.skipSilence });
        transcriptCues = parsed.cues;
        if (parsed.fullSpokenText) fullBase = parsed.fullSpokenText;
      }
      const sentences = splitTextIntoTtsSentences(fullBase);
      const sentenceOffsets = computeTtsSentenceOffsets(fullBase, sentences);
      return { clean, fullBase, transcriptCues, sentences, sentenceOffsets };
    }

    async startTts() {
      if (this.closed) return;
      const spokenSourceText = this.getActiveTtsSourceText();
      if (!spokenSourceText || this.status !== 'done') return;

      this.stopTts();
      enforceExclusiveWindowMediaStart(this, 'tts');

      const plan = this._buildTtsPlaybackPlan(spokenSourceText);
      if (!plan.clean) return;
      const transcriptCues = plan.transcriptCues;
      const fullSpoken = plan.fullBase;
      const sentenceOffsets = plan.sentenceOffsets;

      this.clearTranscriptHighlight();
      this.ttsSentenceIndex = 0;

      const sessionId = (this._ttsSessionId = (this._ttsSessionId || 0) + 1);
      const isSessionCurrent = (extra = {}) =>
        isTtsPlaybackSessionCurrent({
          sessionId,
          activeSessionId: this._ttsSessionId,
          closed: this.closed,
          ...extra
        });

      if (this.mode === 'transcript') {
        this.transcriptCues = transcriptCues;
        if (transcriptCues && transcriptCues.length > 0) {
          this.highlightActiveTranscriptLine(transcriptCues[0]);
        }
      }

      const voiceChoice = this.getTtsVoice();

      // Path 1: Google AI Studio Neural Voice or Custom Voice Design profile
      if (voiceChoice.startsWith('ai:') || voiceChoice.startsWith('design:')) {
        const displayLabel = voiceChoice.startsWith('design:')
          ? (resolveAiVoiceSpec(voiceChoice).displayName || 'Custom Voice')
          : voiceChoice.slice(3);
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];

        if (keyObj?.key) {
          const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          this._ttsAbortCtrl = abortCtrl;
          try {
            this.ttsState = 'loading';
            this.updateTtsUI();

            const dataUrl = await generateAiSpeech(fullSpoken, voiceChoice, keyObj, {
              signal: abortCtrl?.signal || null
            });
            if (this._ttsAbortCtrl === abortCtrl) {
              this._ttsAbortCtrl = null;
            }
            if (!isSessionCurrent()) return;

            const audio = new Audio(dataUrl);
            audio.playbackRate = this.ttsRate;
            audio.volume = this.ttsVolume;

            if (transcriptCues && transcriptCues.length > 0) {
              audio.ontimeupdate = () => {
                if (!isSessionCurrent({ audioEl: audio, activeAudioEl: this.ttsAudioEl })) return;
                if (this.mode !== 'transcript' || !audio.duration) return;
                const cue = findActiveCueByTime(transcriptCues, audio.currentTime, audio.duration);
                if (cue && this.currentSpeakingCue !== cue) {
                  this.highlightActiveTranscriptLine(cue);
                }
              };
            }

            audio.onended = () => {
              this._detachTtsAudioHandlers(audio);
              if (!isSessionCurrent({ audioEl: audio, activeAudioEl: this.ttsAudioEl })) return;
              this.clearTranscriptHighlight();
              this.ttsState = 'idle';
              this.ttsAudioEl = null;
              this.updateTtsUI();
            };
            audio.onerror = (e) => {
              this._detachTtsAudioHandlers(audio);
              if (!isSessionCurrent({ audioEl: audio, activeAudioEl: this.ttsAudioEl })) return;
              debugWarn('[YTAIS] AI Audio playback error:', e);
              this.clearTranscriptHighlight();
              this.ttsState = 'idle';
              this.ttsAudioEl = null;
              this.updateTtsUI();
              this.showTtsFeedback('⚠ AI audio playback failed');
            };

            this.ttsAudioEl = audio;
            this.ttsState = 'playing';
            this.updateTtsUI();

            try {
              await audio.play();
            } catch (err) {
              this._detachTtsAudioHandlers(audio);
              if (!isSessionCurrent({ audioEl: audio, activeAudioEl: this.ttsAudioEl })) {
                try { audio.pause(); } catch (_) {}
                return;
              }
              debugWarn('[YTAIS] Audio play rejected:', err);
              try {
                audio.pause();
                audio.src = '';
              } catch (_) {}
              this.clearTranscriptHighlight();
              this.ttsState = 'idle';
              this.ttsAudioEl = null;
              this.updateTtsUI();
              this.showTtsFeedback('⚠ Audio playback blocked or failed');
            }
            return;
          } catch (aiErr) {
            if (this._ttsAbortCtrl === abortCtrl) {
              this._ttsAbortCtrl = null;
            }
            if (!isSessionCurrent() || isAbortError(aiErr)) {
              if (isSessionCurrent()) {
                this.clearTranscriptHighlight();
                this.ttsState = 'idle';
                this.ttsAudioEl = null;
                this.updateTtsUI();
              }
              return;
            }
            this.ttsState = 'idle';
            this.updateTtsUI();
            debugWarn('[YTAIS] AI Studio TTS generation failed, falling back to ranked Web Speech:', aiErr);
            if (!this.notes.some((n) => n.includes('AI Studio TTS'))) {
              this.notes.push(`ℹ AI Studio TTS (${displayLabel}) unavailable (${aiErr.message || 'error'}), using browser voice.`);
              this.renderBody();
            }
          }
        } else {
          if (!this.notes.some((n) => n.includes('AI Studio Neural voices require'))) {
            this.notes.push('ℹ Google AI Studio Neural voices require an API key (⚙ in toolbar). Using browser voice.');
            this.renderBody();
          }
        }
      }

      if (!isSessionCurrent()) return;

      // Path 2: Browser Web Speech API (ranked natural voices first; Microsoft Desktop robotic voices last)
      if (!window.speechSynthesis) {
        this.clearTranscriptHighlight();
        this.ttsState = 'idle';
        this.updateTtsUI();
        this.showTtsFeedback('⚠ Speech Synthesis is unsupported in this browser');
        return;
      }
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}

      if (!isSessionCurrent()) return;

      const utt = new SpeechSynthesisUtterance(fullSpoken);
      utt.rate = this.ttsRate;
      utt.volume = this.ttsVolume;
      utt.pitch = this.ttsPitch;

      const rawVoices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const rankedVoices = rankBrowserSpeechVoices(rawVoices);
      let targetVoice = null;
      if (voiceChoice.startsWith('browser:')) {
        const vName = voiceChoice.slice(8);
        targetVoice = rankedVoices.find((v) => v.name === vName);
      }
      if (!targetVoice) {
        targetVoice = rankedVoices[0] || rawVoices[0] || null;
      }
      if (targetVoice) {
        try {
          utt.voice = targetVoice;
        } catch (_) {}
      }

      utt.onboundary = (e) => {
        if (!isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) return;
        this.ttsBoundaryPulse = 1.0;
        const absChar = typeof e?.charIndex === 'number' ? e.charIndex : 0;
        if (sentenceOffsets.length > 0) {
          this.ttsSentenceIndex = findSentenceIndexForCharOffset(sentenceOffsets, absChar);
        }
        if (this.mode === 'transcript' && transcriptCues && transcriptCues.length > 0) {
          const cue = findActiveCueByCharIndex(transcriptCues, absChar);
          if (cue && this.currentSpeakingCue !== cue) {
            this.highlightActiveTranscriptLine(cue);
          }
        }
      };

      utt.onend = () => {
        this._detachTtsUtteranceHandlers(utt);
        if (!isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) return;
        this._ttsProgressState = null;
        this.clearTranscriptHighlight();
        this.ttsState = 'idle';
        this.ttsUtterance = null;
        this.updateTtsUI();
      };
      utt.onerror = (e) => {
        this._detachTtsUtteranceHandlers(utt);
        if (!isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) return;
        const errDecision = resolveTtsSpeechErrorDisplay({ errorOrEvent: e, isCurrentSession: true });
        if (!errDecision.isCancellation) {
          debugWarn('TTS error:', e);
        }
        this._ttsProgressState = null;
        this.clearTranscriptHighlight();
        this.ttsState = 'idle';
        this.ttsUtterance = null;
        this.updateTtsUI();
        if (errDecision.shouldSurface) {
          this.showTtsFeedback(errDecision.toastMessage);
        }
      };

      this.ttsUtterance = utt;
      this.ttsState = 'playing';
      if (transcriptCues && transcriptCues.length > 0) {
        this.highlightActiveTranscriptLine(transcriptCues[0]);
        this._startWebSpeechProgressTimer(sessionId, utt, transcriptCues, fullSpoken.length, 0);
      } else {
        this._ttsProgressState = null;
      }
      try {
        window.speechSynthesis.speak(utt);
      } catch (speakErr) {
        this._detachTtsUtteranceHandlers(utt);
        if (isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) {
          this._ttsProgressState = null;
          this.clearTranscriptHighlight();
          this.ttsState = 'idle';
          this.ttsUtterance = null;
          this.showTtsFeedback('⚠ Failed to start browser speech');
        }
      }
      if (!this.closed) this.updateTtsUI();
    }

    pauseTts() {
      if (this.closed || this.ttsState !== 'playing') return;
      if (this._ttsProgressState) {
        this._ttsProgressState.elapsedBeforePauseMs =
          (this._ttsProgressState.elapsedBeforePauseMs || 0) +
          (this._ttsProgressState.startedAt > 0
            ? Math.max(0, Date.now() - this._ttsProgressState.startedAt)
            : 0);
        this._ttsProgressState.startedAt = 0;
      }
      if (this.ttsProgressTimer) {
        clearInterval(this.ttsProgressTimer);
        this.ttsProgressTimer = null;
      }
      if (this.ttsAudioEl) {
        try {
          this.ttsAudioEl.pause();
          this.ttsState = 'paused';
          this.updateTtsUI();
          this.showTtsFeedback('⏸ Paused');
        } catch (_) {
          this.stopTts();
          this.showTtsFeedback('⚠ Audio pause failed');
        }
      } else if (window.speechSynthesis) {
        try {
          window.speechSynthesis.pause();
          this.ttsState = 'paused';
          this.updateTtsUI();
          this.showTtsFeedback('⏸ Paused');
        } catch (_) {
          this.stopTts();
          this.showTtsFeedback('⚠ Could not pause browser speech');
        }
      } else {
        this.stopTts();
      }
    }

    resumeTts() {
      if (this.closed || this.ttsState !== 'paused') return;
      if (this._ttsPendingRestart) {
        const pending = this._ttsPendingRestart;
        this._ttsPendingRestart = null;
        const currentSource = this.getActiveTtsSourceText();
        if (pending.spokenSourceText === currentSource) {
          this.speakFromSentence(pending.sentences, pending.startIndex, {
            sentenceOffsets: pending.sentenceOffsets,
            transcriptCues: pending.transcriptCues,
            fullBase: pending.fullBase,
            charOffset: pending.charOffset,
            initialElapsedMs: pending.initialElapsedMs
          });
        } else {
          const refreshedPlan = this._buildTtsPlaybackPlan(currentSource);
          const clamped = computeSteppedTtsSentenceIndex({
            sentenceCount: refreshedPlan.sentences.length,
            currentIndex: pending.startIndex,
            delta: 0
          });
          const idx = clamped.targetIndex;
          const charOffset = refreshedPlan.sentenceOffsets[idx] ?? 0;
          const totalChars =
            refreshedPlan.transcriptCues && refreshedPlan.transcriptCues.length > 0
              ? refreshedPlan.transcriptCues[refreshedPlan.transcriptCues.length - 1].charEnd || refreshedPlan.fullBase.length
              : Math.max(1, refreshedPlan.fullBase.length);
          const estMs = Math.max(1000, (totalChars / 14) * (1000 / Math.max(0.5, this.ttsRate || 1.0)));
          const initMs = totalChars > 0 ? (charOffset / totalChars) * estMs : 0;
          this.speakFromSentence(refreshedPlan.sentences, idx, {
            sentenceOffsets: refreshedPlan.sentenceOffsets,
            transcriptCues: refreshedPlan.transcriptCues,
            fullBase: refreshedPlan.fullBase,
            charOffset,
            initialElapsedMs: initMs
          });
        }
        if (this.ttsState === 'playing') {
          this.showTtsFeedback('▶ Playing');
        }
        return;
      }
      enforceExclusiveWindowMediaStart(this, 'tts', { skipGlobalSpeechCancel: true });
      const sessionId = this._ttsSessionId;
      if (this.ttsAudioEl) {
        const audio = this.ttsAudioEl;
        this.ttsState = 'playing';
        this.updateTtsUI();
        this.showTtsFeedback('▶ Playing');
        try {
          Promise.resolve(audio.play()).catch(() => {
            if (
              !isTtsPlaybackSessionCurrent({
                sessionId,
                activeSessionId: this._ttsSessionId,
                closed: this.closed,
                audioEl: audio,
                activeAudioEl: this.ttsAudioEl
              })
            ) {
              return;
            }
            this.stopTts();
            this.showTtsFeedback('⚠ Audio playback blocked or failed');
          });
        } catch (_) {
          this.stopTts();
          this.showTtsFeedback('⚠ Audio resume failed');
        }
      } else if (window.speechSynthesis) {
        try {
          window.speechSynthesis.resume();
          this.ttsState = 'playing';
          if (this._ttsProgressState && this._ttsProgressState.transcriptCues?.length) {
            this._startWebSpeechProgressTimer(
              sessionId,
              this.ttsUtterance,
              this._ttsProgressState.transcriptCues,
              this._ttsProgressState.fullSpokenLen,
              this._ttsProgressState.elapsedBeforePauseMs || 0
            );
          }
          this.updateTtsUI();
          this.showTtsFeedback('▶ Playing');
        } catch (_) {
          this.stopTts();
          this.showTtsFeedback('⚠ Could not resume browser speech');
        }
      } else {
        this.stopTts();
      }
    }

    stopTts(options = {}) {
      this._ttsSessionId = (this._ttsSessionId || 0) + 1;
      if (this._ttsAbortCtrl) {
        try {
          this._ttsAbortCtrl.abort();
        } catch (_) {}
        this._ttsAbortCtrl = null;
      }
      this._ttsProgressState = null;
      this._ttsPendingRestart = null;
      this.clearTranscriptHighlight();
      if (this.ttsProgressTimer) {
        clearInterval(this.ttsProgressTimer);
        this.ttsProgressTimer = null;
      }
      if (this._ttsFeedbackTimer) {
        clearTimeout(this._ttsFeedbackTimer);
        this._ttsFeedbackTimer = null;
      }
      this.stopWaveformAnimation();
      if (this.ttsAudioEl) {
        const audio = this.ttsAudioEl;
        this.ttsAudioEl = null;
        this._detachTtsAudioHandlers(audio);
        try {
          audio.pause();
          audio.currentTime = 0;
          audio.src = '';
          if (typeof audio.load === 'function') audio.load();
        } catch (_) {}
      }
      if (this.ttsUtterance) {
        this._detachTtsUtteranceHandlers(this.ttsUtterance);
        this.ttsUtterance = null;
      }
      if (!options?.skipGlobalSpeechCancel && typeof window !== 'undefined' && window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
        } catch (_) {}
      }
      this.ttsState = 'idle';
      if (!this.closed && !options?.skipUiUpdate) {
        this.updateTtsUI();
      }
    }

    _stepTtsPlayback(dir, sec = 5) {
      const spokenSourceText = this.getActiveTtsSourceText();
      if (this.closed || this.status !== 'done' || !spokenSourceText) return;
      const isRewind = dir < 0;

      if (this.ttsAudioEl) {
        const cur = this.ttsAudioEl.currentTime || 0;
        const dur = this.ttsAudioEl.duration || Infinity;
        const target = isRewind ? Math.max(0, cur - sec) : Math.min(dur, cur + sec);
        this.ttsAudioEl.currentTime = target;
        if (this.transcriptCues && this.transcriptCues.length > 0 && this.mode === 'transcript' && Number.isFinite(dur) && dur > 0) {
          const cue = findActiveCueByTime(this.transcriptCues, target, dur);
          if (cue) this.highlightActiveTranscriptLine(cue);
        }
        const s = Math.round(target);
        const m = Math.floor(s / 60);
        const secRem = s % 60;
        this.showTtsFeedback(
          `${isRewind ? `⏪ Rewind ${sec}s` : `⏩ Skip ${sec}s`} (${m}:${secRem < 10 ? '0' : ''}${secRem})`
        );
        return;
      }

      if (window.speechSynthesis) {
        const plan = this._buildTtsPlaybackPlan(spokenSourceText);
        if (!plan.clean || plan.sentences.length === 0) return;

        if (this.ttsState === 'idle') {
          this.startTts();
          this.showTtsFeedback(isRewind ? `⏪ Rewind ${sec}s` : `⏩ Skip ${sec}s`);
          return;
        }

        const step = computeSteppedTtsSentenceIndex({
          sentenceCount: plan.sentences.length,
          currentIndex: this.ttsSentenceIndex || 0,
          delta: dir
        });
        const targetIdx = step.targetIndex;
        const targetCharOffset = plan.sentenceOffsets[targetIdx] ?? 0;
        const totalChars =
          plan.transcriptCues && plan.transcriptCues.length > 0
            ? plan.transcriptCues[plan.transcriptCues.length - 1].charEnd || plan.fullBase.length
            : Math.max(1, plan.fullBase.length);
        const rate = Math.max(0.5, Math.min(2.0, this.ttsRate || 1.0));
        const estTotalDurationMs = Math.max(1000, (totalChars / 14) * (1000 / rate));
        const nextElapsedMs = totalChars > 0 ? (targetCharOffset / totalChars) * estTotalDurationMs : 0;

        this.ttsSentenceIndex = targetIdx;
        if (this.mode === 'transcript' && plan.transcriptCues && plan.transcriptCues.length > 0) {
          this.transcriptCues = plan.transcriptCues;
          const cue = findActiveCueByCharIndex(plan.transcriptCues, targetCharOffset) || plan.transcriptCues[0];
          if (cue) this.highlightActiveTranscriptLine(cue);
        }

        if (this.ttsState === 'paused') {
          this._ttsSessionId = (this._ttsSessionId || 0) + 1;
          if (this.ttsProgressTimer) {
            clearInterval(this.ttsProgressTimer);
            this.ttsProgressTimer = null;
          }
          if (this.ttsUtterance) {
            this._detachTtsUtteranceHandlers(this.ttsUtterance);
            this.ttsUtterance = null;
          }
          try {
            window.speechSynthesis.cancel();
          } catch (_) {}
          this._ttsProgressState =
            plan.transcriptCues && plan.transcriptCues.length > 0
              ? {
                  transcriptCues: plan.transcriptCues,
                  totalChars,
                  fullSpokenLen: plan.fullBase.length,
                  estTotalDurationMs,
                  elapsedBeforePauseMs: nextElapsedMs,
                  startedAt: 0,
                  rate
                }
              : null;
          this._ttsPendingRestart = {
            spokenSourceText,
            sentences: plan.sentences,
            sentenceOffsets: plan.sentenceOffsets,
            transcriptCues: plan.transcriptCues,
            fullBase: plan.fullBase,
            startIndex: targetIdx,
            charOffset: targetCharOffset,
            initialElapsedMs: nextElapsedMs
          };
          this.ttsState = 'paused';
          this.updateTtsUI();
          this.showTtsFeedback(
            `${isRewind ? '⏪ Rewind' : '⏩ Skipped'} (${targetIdx + 1}/${plan.sentences.length})`
          );
          return;
        }

        this.speakFromSentence(plan.sentences, targetIdx, {
          sentenceOffsets: plan.sentenceOffsets,
          transcriptCues: plan.transcriptCues,
          fullBase: plan.fullBase,
          charOffset: targetCharOffset,
          initialElapsedMs: nextElapsedMs
        });
        this.showTtsFeedback(
          `${isRewind ? '⏪ Rewind' : '⏩ Skipped'} (${targetIdx + 1}/${plan.sentences.length})`
        );
      }
    }

    rewindTts(sec = 5) {
      this._stepTtsPlayback(-1, sec);
    }

    skipTts(sec = 5) {
      this._stepTtsPlayback(1, sec);
    }

    speakFromSentence(sentences, startIndex, playbackMeta = {}) {
      if (this.closed) return;
      this.stopTts();
      enforceExclusiveWindowMediaStart(this, 'tts');

      if (!window.speechSynthesis) {
        this.showTtsFeedback('⚠ Speech Synthesis is unsupported in this browser');
        return;
      }

      const validated = validateSentencePlaybackInput(sentences, startIndex);
      if (!validated.valid || !validated.remainingText) {
        this.ttsSentenceIndex = 0;
        this.ttsState = 'idle';
        this.ttsUtterance = null;
        this.updateTtsUI();
        return;
      }

      const spokenSourceText = this.getActiveTtsSourceText();
      const fullBase =
        typeof playbackMeta.fullBase === 'string' && playbackMeta.fullBase
          ? playbackMeta.fullBase
          : Array.isArray(sentences)
            ? sentences.map((s) => String(s || '').trim()).filter(Boolean).join(' ')
            : validated.remainingText;
      const sentenceOffsets = Array.isArray(playbackMeta.sentenceOffsets)
        ? playbackMeta.sentenceOffsets
        : computeTtsSentenceOffsets(fullBase, sentences);
      const baseCharOffset =
        typeof playbackMeta.charOffset === 'number' && Number.isFinite(playbackMeta.charOffset)
          ? playbackMeta.charOffset
          : sentenceOffsets[validated.startIndex] ?? 0;
      const transcriptCues = Array.isArray(playbackMeta.transcriptCues)
        ? playbackMeta.transcriptCues
        : this.mode === 'transcript' && spokenSourceText
          ? parseTranscriptCues(spokenSourceText, { skipSilence: this.skipSilence }).cues
          : null;

      this.ttsSentenceIndex = validated.startIndex;
      if (this.mode === 'transcript' && transcriptCues && transcriptCues.length > 0) {
        this.transcriptCues = transcriptCues;
        const initCue = findActiveCueByCharIndex(transcriptCues, baseCharOffset) || transcriptCues[0];
        if (initCue) this.highlightActiveTranscriptLine(initCue);
      }

      const sessionId = (this._ttsSessionId = (this._ttsSessionId || 0) + 1);
      const isSessionCurrent = (extra = {}) =>
        isTtsPlaybackSessionCurrent({
          sessionId,
          activeSessionId: this._ttsSessionId,
          closed: this.closed,
          ...extra
        });

      const utt = new SpeechSynthesisUtterance(validated.remainingText);
      utt.rate = this.ttsRate;
      utt.volume = this.ttsVolume;
      utt.pitch = this.ttsPitch;

      const voiceChoice = this.getTtsVoice();
      const rawVoices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const rankedVoices = rankBrowserSpeechVoices(rawVoices);
      let targetVoice = null;
      if (voiceChoice.startsWith('browser:')) {
        const vName = voiceChoice.slice(8);
        targetVoice = rankedVoices.find((v) => v.name === vName);
      }
      if (!targetVoice) {
        targetVoice = rankedVoices[0] || rawVoices[0] || null;
      }
      if (targetVoice) {
        try { utt.voice = targetVoice; } catch (_) {}
      }

      utt.onboundary = (e) => {
        if (!isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) return;
        this.ttsBoundaryPulse = 1.0;
        const absChar = baseCharOffset + (typeof e?.charIndex === 'number' ? e.charIndex : 0);
        if (sentenceOffsets.length > 0) {
          this.ttsSentenceIndex = findSentenceIndexForCharOffset(sentenceOffsets, absChar);
        }
        if (this.mode === 'transcript' && transcriptCues && transcriptCues.length > 0) {
          const cue = findActiveCueByCharIndex(transcriptCues, absChar);
          if (cue && this.currentSpeakingCue !== cue) {
            this.highlightActiveTranscriptLine(cue);
          }
        }
      };

      utt.onend = () => {
        this._detachTtsUtteranceHandlers(utt);
        if (!isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) return;
        this._ttsProgressState = null;
        this.clearTranscriptHighlight();
        this.ttsState = 'idle';
        this.ttsUtterance = null;
        this.updateTtsUI();
      };
      utt.onerror = (e) => {
        this._detachTtsUtteranceHandlers(utt);
        if (!isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) return;
        const errDecision = resolveTtsSpeechErrorDisplay({ errorOrEvent: e, isCurrentSession: true });
        if (!errDecision.isCancellation) {
          debugWarn('TTS error:', e);
        }
        this._ttsProgressState = null;
        this.clearTranscriptHighlight();
        this.ttsState = 'idle';
        this.ttsUtterance = null;
        this.updateTtsUI();
        if (errDecision.shouldSurface) {
          this.showTtsFeedback(errDecision.toastMessage);
        }
      };

      this.ttsUtterance = utt;
      this.ttsState = 'playing';
      if (transcriptCues && transcriptCues.length > 0) {
        const totalChars = transcriptCues[transcriptCues.length - 1].charEnd || fullBase.length || 1;
        const estMs = Math.max(1000, (totalChars / 14) * (1000 / Math.max(0.5, this.ttsRate || 1.0)));
        const initElapsedMs =
          typeof playbackMeta.initialElapsedMs === 'number' && Number.isFinite(playbackMeta.initialElapsedMs)
            ? playbackMeta.initialElapsedMs
            : totalChars > 0 && baseCharOffset > 0
              ? (baseCharOffset / totalChars) * estMs
              : 0;
        this._startWebSpeechProgressTimer(sessionId, utt, transcriptCues, fullBase.length, initElapsedMs);
      } else {
        this._ttsProgressState = null;
      }
      try {
        window.speechSynthesis.speak(utt);
      } catch (_) {
        this._detachTtsUtteranceHandlers(utt);
        if (isSessionCurrent({ utterance: utt, activeUtterance: this.ttsUtterance })) {
          this._ttsProgressState = null;
          this.clearTranscriptHighlight();
          this.ttsState = 'idle';
          this.ttsUtterance = null;
          this.showTtsFeedback('⚠ Failed to start browser speech');
        }
      }
      if (!this.closed) this.updateTtsUI();
    }

    stepTtsRate(dir) {
      const rates = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
      const curIdx = rates.findIndex((r) => Math.abs(r - this.ttsRate) < 0.05);
      let nextIdx = curIdx === -1 ? 2 : curIdx + dir;
      nextIdx = Math.max(0, Math.min(rates.length - 1, nextIdx));
      this.setTtsRate(rates[nextIdx]);
      this.showTtsFeedback(`⚡ Speed: ${rates[nextIdx]}x`);
    }

    toggleTtsMute() {
      if (this.ttsAudioEl) {
        this.ttsAudioEl.muted = !this.ttsAudioEl.muted;
        this.showTtsFeedback(this.ttsAudioEl.muted ? '🔇 Muted' : `🔊 Volume: ${Math.round(this.ttsVolume * 100)}%`);
      } else {
        if (this.ttsVolume > 0) {
          this._prevTtsVolume = this.ttsVolume;
          this.setTtsVolume(0);
          this.showTtsFeedback('🔇 Muted');
        } else {
          const restore = this._prevTtsVolume || 1.0;
          this.setTtsVolume(restore);
          this.showTtsFeedback(`🔊 Volume: ${Math.round(restore * 100)}%`);
        }
      }
    }

    showTtsFeedback(msg) {
      const container = this.windowBox || this.el || this.modalScrim || modalsContainer;
      if (!container) return;
      let toast = container.querySelector('.yt-tts-toast');
      if (!toast) {
        toast = h('div', { className: 'yt-tts-toast' });
        container.appendChild(toast);
      }
      toast.textContent = msg;
      toast.classList.remove('yt-tts-toast-show');
      void toast.offsetWidth; // trigger reflow
      toast.classList.add('yt-tts-toast-show');

      if (this._ttsFeedbackTimer) clearTimeout(this._ttsFeedbackTimer);
      this._ttsFeedbackTimer = setTimeout(() => {
        toast?.classList.remove('yt-tts-toast-show');
      }, 1200);
    }

    cycleTtsRate() {
      const rates = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
      const curIdx = rates.findIndex((r) => Math.abs(r - this.ttsRate) < 0.05);
      const nextIdx = curIdx === -1 ? 2 : (curIdx + 1) % rates.length;
      this.setTtsRate(rates[nextIdx]);
    }

    startWaveformAnimation() {
      if (this.waveformAnimId) return;

      const render = () => {
        const isPlaying = this.ttsState === 'playing';
        const amps = computeWaveformAmplitudes({
          isPlaying,
          volume: this.ttsVolume,
          pitch: this.ttsPitch,
          rate: this.ttsRate,
          timestamp: Date.now(),
          barCount: 12,
          boundaryPulse: this.ttsBoundaryPulse || 0
        });

        if (this.ttsBoundaryPulse > 0.05) {
          this.ttsBoundaryPulse *= 0.88;
        } else {
          this.ttsBoundaryPulse = 0;
        }

        // Draw on canvas
        if (this.ttsWaveformCanvas) {
          const cvs = this.ttsWaveformCanvas;
          const ctx = cvs.getContext ? cvs.getContext('2d') : null;
          if (ctx) {
            const w = cvs.width || 68;
            const h = cvs.height || 18;
            ctx.clearRect(0, 0, w, h);

            const numBars = amps.length;
            const gap = 2;
            const totalGap = gap * (numBars - 1);
            const barW = Math.max(2, (w - totalGap) / numBars);

            const grad = ctx.createLinearGradient(0, h, 0, 0);
            grad.addColorStop(0, '#0284c7');
            grad.addColorStop(0.5, '#38bdf8');
            grad.addColorStop(1, '#c084fc');

            for (let i = 0; i < numBars; i++) {
              const a = amps[i];
              const barH = Math.max(2, a * (h - 2));
              const x = i * (barW + gap);
              const y = (h - barH) / 2;

              ctx.fillStyle = isPlaying ? grad : 'rgba(255, 255, 255, 0.2)';
              ctx.beginPath();
              if (ctx.roundRect) {
                ctx.roundRect(x, y, barW, barH, 1.5);
              } else {
                ctx.rect(x, y, barW, barH);
              }
              ctx.fill();
            }
          }
        }

        // Also update DOM bars for accessibility and test verification
        if (this.ttsWaveformBars && this.ttsWaveformBars.length) {
          for (let i = 0; i < this.ttsWaveformBars.length; i++) {
            const bar = this.ttsWaveformBars[i];
            const a = amps[i] || 0.08;
            bar.style.height = `${Math.round(a * 16)}px`;
            bar.setAttribute('data-amp', String(a));
          }
        }

        if (this.ttsState === 'playing') {
          this.waveformAnimId = requestAnimationFrame(render);
        } else {
          this.waveformAnimId = null;
        }
      };

      this.waveformAnimId = requestAnimationFrame(render);
    }

    stopWaveformAnimation() {
      if (this.waveformAnimId) {
        cancelAnimationFrame(this.waveformAnimId);
        this.waveformAnimId = null;
      }
      this.ttsBoundaryPulse = 0;
      if (this.ttsWaveformCanvas) {
        const cvs = this.ttsWaveformCanvas;
        const ctx = cvs.getContext ? cvs.getContext('2d') : null;
        if (ctx) {
          const w = cvs.width || 68;
          const h = cvs.height || 18;
          ctx.clearRect(0, 0, w, h);
          const numBars = 12;
          const gap = 2;
          const barW = Math.max(2, (w - gap * (numBars - 1)) / numBars);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
          for (let i = 0; i < numBars; i++) {
            const x = i * (barW + gap);
            const y = (h - 2) / 2;
            ctx.fillRect(x, y, barW, 2);
          }
        }
      }
      if (this.ttsWaveformBars) {
        for (const bar of this.ttsWaveformBars) {
          bar.style.height = '2px';
          bar.setAttribute('data-amp', '0.08');
        }
      }
    }

    updateTtsUI() {
      this.renderDockTab();
      this.updateHeaderTranslatedTtsProgress();
      if (!this.ttsPlayBtn || !this.ttsStopBtn) return;
      const canPlay = this.status === 'done' && Boolean(this.getActiveTtsSourceText());

      if (this.ttsState === 'playing') {
        this.startWaveformAnimation();
      } else {
        this.stopWaveformAnimation();
      }
      if (this.ttsWaveformWrap) {
        this.ttsWaveformWrap.classList.toggle('playing', this.ttsState === 'playing');
      }

      this.ttsPlayBtn.disabled = !canPlay || this.ttsState === 'loading';
      const nextPlayClass = `yt-tts-btn yt-tts-play-btn ${this.ttsState === 'playing' ? 'active' : ''}`;
      if (this.ttsPlayBtn.className !== nextPlayClass) this.ttsPlayBtn.className = nextPlayClass;
      this.ttsPlayBtn.title =
        this.ttsState === 'loading'
          ? 'Generating AI Studio neural speech…'
          : this.ttsState === 'playing'
          ? 'Pause speech'
          : this.ttsState === 'paused'
          ? 'Resume speech'
          : 'Listen to summary (Google AI Studio neural speech or browser voice)';
      if (this._lastTtsBtnState !== this.ttsState || !this.ttsPlayBtn.childNodes?.length) {
        this._lastTtsBtnState = this.ttsState;
        clearEl(this.ttsPlayBtn);
        this.ttsPlayBtn.appendChild(
          this.ttsState === 'loading'
            ? h('div', { className: 'yt-spinner', style: 'width:12px;height:12px;margin-right:2px;' })
            : this.ttsState === 'playing'
            ? iconPause(14)
            : this.ttsState === 'paused'
            ? iconPlay(14)
            : iconSpeaker(14)
        );
        this.ttsPlayBtn.appendChild(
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
      }

      this.ttsStopBtn.disabled = !canPlay || (this.ttsState === 'idle' && !this.ttsAudioEl && !this.ttsUtterance);
      if (this.ttsRewindBtn) {
        this.ttsRewindBtn.disabled = !canPlay || (this.ttsState === 'idle' && !this.ttsAudioEl && !this.ttsUtterance);
      }
      if (this.ttsSkipBtn) {
        this.ttsSkipBtn.disabled = !canPlay || (this.ttsState === 'idle' && !this.ttsAudioEl && !this.ttsUtterance);
      }

      if (this.ttsSpeedSlider) {
        this.ttsSpeedSlider.disabled = !canPlay;
        this.ttsSpeedSlider.value = String(this.ttsRate);
        this.ttsSpeedSlider.title = `Playback speed: ${this.ttsRate}x`;
      }
      const nextRateTxt = `${this.ttsRate}x`;
      if (this.ttsSpeedLabel && this.ttsSpeedLabel.textContent !== nextRateTxt) {
        this.ttsSpeedLabel.textContent = nextRateTxt;
      }
      if (this.ttsSpeedBtns && this.ttsSpeedBtns.length) {
        for (const b of this.ttsSpeedBtns) {
          const br = parseFloat(b.getAttribute('data-rate'));
          b.classList.toggle('active', Math.abs(br - this.ttsRate) < 0.01);
          b.disabled = !canPlay;
        }
      }
      if (this.ttsRateBtn) {
        this.ttsRateBtn.disabled = !canPlay;
        this.ttsRateBtn.title = `Playback speed: ${this.ttsRate}x (click to cycle 0.25x steps)`;
        let ind = this.ttsRateBtn.querySelector('.yt-tts-speed-indicator');
        let txt = this.ttsRateBtn.querySelector('.yt-tts-speed-text');
        if (!ind || !txt) {
          clearEl(this.ttsRateBtn);
          ind = h('span', {
            className: `yt-tts-speed-indicator ${this.ttsRate > 1.0 ? 'speed-boost' : this.ttsRate < 1.0 ? 'speed-slow' : 'speed-normal'}`
          });
          txt = h('span', { className: 'yt-tts-speed-text' }, nextRateTxt);
          this.ttsRateBtn.appendChild(ind);
          this.ttsRateBtn.appendChild(txt);
        } else {
          ind.className = `yt-tts-speed-indicator ${this.ttsRate > 1.0 ? 'speed-boost' : this.ttsRate < 1.0 ? 'speed-slow' : 'speed-normal'}`;
          if (txt.textContent !== nextRateTxt) txt.textContent = nextRateTxt;
        }
      }

      if (this.ttsVolumeSlider) {
        this.ttsVolumeSlider.value = String(this.ttsVolume);
        this.ttsVolumeSlider.title = `Speech volume: ${Math.round(this.ttsVolume * 100)}%`;
      }
      const nextVolTxt = `${Math.round(this.ttsVolume * 100)}%`;
      if (this.ttsVolumeLabel && this.ttsVolumeLabel.textContent !== nextVolTxt) {
        this.ttsVolumeLabel.textContent = nextVolTxt;
      }
      if (this.ttsVolumeWrap) {
        this.ttsVolumeWrap.title = `Speech volume: ${Math.round(this.ttsVolume * 100)}%`;
      }

      if (this.ttsPitchSlider) {
        this.ttsPitchSlider.disabled = !canPlay;
        this.ttsPitchSlider.value = String(this.ttsPitch);
        this.ttsPitchSlider.title = `Voice pitch: ${this.ttsPitch}x`;
      }
      if (this.ttsPitchLabel) {
        this.ttsPitchLabel.textContent = `${this.ttsPitch}x`;
      }
      if (this.ttsPitchWrap) {
        this.ttsPitchWrap.title = `Voice pitch: ${this.ttsPitch}x`;
      }

      if (this.ttsVoiceSelect) {
        this.ttsVoiceSelect.value = this.getTtsVoice();
      }

      if (this.ttsSkipSilenceBtn) {
        this.ttsSkipSilenceBtn.disabled = !canPlay;
        this.ttsSkipSilenceBtn.classList.toggle('active', Boolean(this.skipSilence));
        this.ttsSkipSilenceBtn.title = this.skipSilence
          ? 'Skip Silence: ON (Automatically detecting and skipping long pauses or gap segments in transcript)'
          : 'Skip Silence: OFF (Click to automatically detect and skip segments with long pauses)';
      }
    }
