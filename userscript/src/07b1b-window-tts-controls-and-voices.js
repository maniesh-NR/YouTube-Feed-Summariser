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
