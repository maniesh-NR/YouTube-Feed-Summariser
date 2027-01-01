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
