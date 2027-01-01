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
