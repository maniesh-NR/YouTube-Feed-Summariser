    stepTranscriptFontSize(delta) {
      const current = typeof this.transcriptFontSize === 'number' ? this.transcriptFontSize : getTranscriptFontSize();
      const next = stepTranscriptFontSize(current, delta);
      const dir = delta < 0 ? 'dec' : delta > 0 ? 'inc' : '';
      return this.setTranscriptFontSize(next, dir);
    }

    setTranscriptFontSize(size, dir = '') {
      const prev = typeof this.transcriptFontSize === 'number' ? this.transcriptFontSize : getTranscriptFontSize();
      const safe = setTranscriptFontSize(size);
      const pulseDir = dir || (safe < prev ? 'dec' : safe > prev ? 'inc' : '');
      this.transcriptFontSize = safe;
      const stepIdx = Math.max(1, TRANSCRIPT_FONT_SIZE_STEPS.indexOf(safe) + 1);
      if (this.transcriptFontSizeLabel) {
        this.transcriptFontSizeLabel.textContent = `${safe}px`;
      }
      if (this.transcriptFontScale) {
        this.transcriptFontScale.setAttribute('data-step', String(stepIdx));
        this.transcriptFontScale.setAttribute('aria-valuenow', String(safe));
      }
      if (Array.isArray(this.transcriptFontScaleDots)) {
        this.transcriptFontScaleDots.forEach((dot) => {
          const stepSize = Number(dot.getAttribute('data-step-size'));
          dot.classList.toggle('filled', stepSize <= safe);
          dot.classList.toggle('current', stepSize === safe);
        });
      }
      if (this.transcriptFontDecBtn) {
        this.transcriptFontDecBtn.disabled = safe <= 11;
        this.transcriptFontDecBtn.title = safe <= 11 ? 'Minimum transcript font size (11px)' : 'Decrease transcript font size (A- or - key; 0 resets)';
      }
      if (this.transcriptFontIncBtn) {
        this.transcriptFontIncBtn.disabled = safe >= 16;
        this.transcriptFontIncBtn.title = safe >= 16 ? 'Maximum transcript font size (16px)' : 'Increase transcript font size (A+ or + key; 0 resets)';
      }
      const container = this.bodyEl?.querySelector('.yt-transcript-container');
      if (container) {
        for (const step of TRANSCRIPT_FONT_SIZE_STEPS) {
          container.classList.remove(`yt-tx-fs-${step}`);
        }
        container.classList.add(`yt-tx-fs-${safe}`);
        container.setAttribute('data-font-size', String(safe));
        container.setAttribute('data-changing', 'true');
        container.classList.add('yt-tx-fs-changing');
      }
      this.transcriptFontGroup?.setAttribute?.('data-changing', 'true');
      this.transcriptFontGroup?.setAttribute?.('data-last-dir', pulseDir);
      this.transcriptFontReadout?.setAttribute?.('data-changing', 'true');
      if (this._txFontPulseTimer) clearTimeout(this._txFontPulseTimer);
      this._txFontPulseTimer = setTimeout(() => {
        this.transcriptFontGroup?.setAttribute?.('data-changing', 'false');
        this.transcriptFontGroup?.setAttribute?.('data-last-dir', '');
        this.transcriptFontReadout?.setAttribute?.('data-changing', 'false');
        container?.setAttribute?.('data-changing', 'false');
        container?.classList?.remove?.('yt-tx-fs-changing');
      }, 260);
      const msg = `Transcript font size: ${safe}px`;
      showGlobalToast(msg);
      announceLive(msg);
      return safe;
    }

    buildTranscriptProgressBar() {
      const fill = h('div', { className: 'yt-transcript-progress-fill', style: 'width:0%;' });
      const tooltip = h('div', { className: 'yt-transcript-progress-tooltip', role: 'tooltip', 'data-testid': 'transcript-progress-tooltip', style: 'display:none;left:0%;' }, '');
      const getRatioFromClientX = (clientX) => {
        const rect = bar.getBoundingClientRect?.();
        if (!rect || rect.width <= 0) return 0;
        return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      };
      const showTooltip = (ratio) => {
        const container = this.bodyEl?.querySelector?.('.yt-transcript-container');
        const target = resolveTranscriptProgressScrubTarget({ ratio, cues: this.transcriptCues || [], scrollHeight: container?.scrollHeight || 0, clientHeight: container?.clientHeight || 0 });
        tooltip.textContent = target.tooltipLabel;
        tooltip.style.display = 'block';
        tooltip.style.left = `${Math.max(10, Math.min(90, target.percent))}%`;
        bar.setAttribute('aria-valuetext', target.tooltipLabel);
      };
      const hideTooltip = () => { tooltip.style.display = 'none'; };
      const bar = h(
        'div',
        {
          className: 'yt-transcript-progress-track', role: 'progressbar', tabindex: '0',
          'aria-label': 'Transcript reading progress', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0',
          'data-testid': 'transcript-progress-bar', title: 'Click or use arrow keys to scrub transcript progress',
          onclick: (e) => this.scrubTranscriptProgressToRatio(getRatioFromClientX(e?.clientX || 0)),
          onmousemove: (e) => showTooltip(getRatioFromClientX(e?.clientX || 0)),
          onmouseleave: hideTooltip,
          onkeydown: (e) => {
            const cur = (Number(bar.getAttribute('aria-valuenow')) || 0) / 100;
            let next = null;
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(1, cur + 0.05);
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, cur - 0.05);
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = 1;
            if (next === null) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            this.scrubTranscriptProgressToRatio(next);
          }
        },
        h('div', { className: 'yt-transcript-progress-rail' }, fill),
        tooltip
      );
      const label = h('span', { className: 'yt-transcript-progress-label', 'data-testid': 'transcript-progress-label', title: 'Transcript reading progress (click bar to scrub; -, +, 0 resize text)' }, 'Start 0%');
      const wrap = h('div', { className: 'yt-transcript-progress-wrap', 'data-testid': 'transcript-progress-wrap', 'data-progress-source': 'none' }, bar, label);
      this.transcriptProgressWrap = wrap; this.transcriptProgressBar = bar;
      this.transcriptProgressFill = fill; this.transcriptProgressTooltip = tooltip; this.transcriptProgressLabel = label;
      return wrap;
    }

    scrubTranscriptProgressToRatio(ratio) {
      const container = this.bodyEl?.querySelector?.('.yt-transcript-container');
      const cues = Array.isArray(this.transcriptCues) ? this.transcriptCues : [];
      const target = resolveTranscriptProgressScrubTarget({ ratio, cues, scrollHeight: container?.scrollHeight || 0, clientHeight: container?.clientHeight || 0 });
      if (container) container.scrollTop = target.scrollTop;
      const cueObj = target.cueIndex >= 0 ? cues[target.cueIndex] : null;
      if (cueObj) {
        if (cueObj.tsStr && typeof seekYouTubePlayer === 'function') seekYouTubePlayer(cueObj.startSec);
        if (cueObj.lineEl) {
          cueObj.lineEl.classList?.add?.('yt-transcript-jump-flash');
          if (this._txJumpFlashTimer) clearTimeout(this._txJumpFlashTimer);
          this._txJumpFlashTimer = setTimeout(() => cueObj.lineEl?.classList?.remove?.('yt-transcript-jump-flash'), 1200);
          try {
            const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
            cueObj.lineEl.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
          } catch (_) {}
        }
      }
      if (this.transcriptProgressBar) {
        this.transcriptProgressBar.setAttribute('aria-valuenow', String(target.percent));
        this.transcriptProgressBar.setAttribute('aria-valuetext', target.tooltipLabel);
      }
      if (this.transcriptProgressWrap) this.transcriptProgressWrap.setAttribute('data-progress-source', cueObj ? 'playback' : 'scroll');
      if (this.transcriptProgressFill?.style) {
        if (typeof this.transcriptProgressFill.style.setProperty === 'function') this.transcriptProgressFill.style.setProperty('width', `${target.percent}%`);
        else this.transcriptProgressFill.style.width = `${target.percent}%`;
      }
      if (this.transcriptProgressLabel) this.transcriptProgressLabel.textContent = `${cueObj ? 'Cue' : 'Scroll'} ${target.percent}%`;
      return target;
    }

    syncTranscriptReadingProgress(containerEl) {
      const container = containerEl || this.bodyEl?.querySelector?.('.yt-transcript-container');
      if (!this.transcriptProgressBar || !this.transcriptProgressFill) return { percent: 0, source: 'none' };
      const cues = Array.isArray(this.transcriptCues) ? this.transcriptCues : [];
      const activeCue = this.currentPlaybackCue || this.currentSpeakingCue || null;
      const activeCueIndex = activeCue ? cues.findIndex((c) => c && (c.startSec === activeCue.startSec || c.lineIndex === activeCue.lineIndex)) : -1;
      const progress = computeTranscriptReadingProgress({ scrollTop: container?.scrollTop || 0, scrollHeight: container?.scrollHeight || 0, clientHeight: container?.clientHeight || 0, activeCueIndex, totalCues: cues.length });
      this.transcriptProgressBar.setAttribute('aria-valuenow', String(progress.percent));
      if (this.transcriptProgressWrap) this.transcriptProgressWrap.setAttribute('data-progress-source', progress.source);
      if (this.transcriptProgressFill.style) {
        if (typeof this.transcriptProgressFill.style.setProperty === 'function') this.transcriptProgressFill.style.setProperty('width', `${progress.percent}%`);
        else this.transcriptProgressFill.style.width = `${progress.percent}%`;
      }
      if (this.transcriptProgressLabel) this.transcriptProgressLabel.textContent = `${progress.source === 'scroll' ? 'Scroll' : progress.source === 'playback' ? 'Cue' : 'Start'} ${progress.percent}%`;
      return progress;
    }

    setTranscriptSpeedRate(speed) {
      const num = typeof speed === 'number' ? speed : parseFloat(speed);
      const safe = isFinite(num) && num > 0 ? num : 1.0;
      this.transcriptSpeedRate = safe;
      setTranscriptSpeedRate(safe);
      this.ttsRate = safe;
      setLastTtsRate(safe);

      try {
        const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
        if (video && typeof video.playbackRate === 'number') {
          video.playbackRate = safe;
        }
      } catch (_) {}

      try {
        if (this.ttsAudioEl && typeof this.ttsAudioEl.playbackRate === 'number') {
          this.ttsAudioEl.playbackRate = safe;
        }
      } catch (_) {}

      if (Array.isArray(this.transcriptSpeedBtns)) {
        for (const btn of this.transcriptSpeedBtns) {
          if (!btn) continue;
          const btnSpeed = parseFloat(btn.getAttribute('data-speed') || '1');
          const isActive = Math.abs(btnSpeed - safe) < 0.01;
          btn.classList.toggle('active', isActive);
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        }
      }

      showGlobalToast(`Playback speed: ${safe}x`);
      announceLive(`Playback speed set to ${safe}x`);
      return safe;
    }

