    _clearActiveSpeakingLineEl(lineEl) {
      if (!lineEl) return;
      const ind = lineEl.querySelector?.('.yt-speaking-indicator');
      if (ind) ind.remove();
      if (!lineEl.classList?.contains('yt-transcript-line-playing')) {
        lineEl.classList?.remove('yt-transcript-line-speaking');
        lineEl.setAttribute?.('data-scroll-synced', 'false');
      }
    }

    _clearActivePlaybackLineEl(lineEl) {
      if (!lineEl) return;
      lineEl.classList?.remove('yt-transcript-line-playing');
      const ind = lineEl.querySelector?.('.yt-playback-indicator');
      if (ind) ind.remove();
      if (!lineEl.querySelector?.('.yt-speaking-indicator')) {
        lineEl.classList?.remove('yt-transcript-line-speaking');
        lineEl.setAttribute?.('data-scroll-synced', 'false');
      }
    }

    highlightActiveTranscriptLine(cue, options = {}) {
      const kind = options && options.kind === 'playback' ? 'playback' : 'tts';
      const forceScroll = Boolean(options && options.forceScroll);

      if (kind === 'playback') {
        const prevCue = this.currentPlaybackCue;
        this.currentPlaybackCue = cue || null;
        if (!this.bodyEl) return;

        if (!cue) {
          if (this._activePlaybackLineEl) {
            this._clearActivePlaybackLineEl(this._activePlaybackLineEl);
            this._activePlaybackLineEl = null;
          }
          return;
        }

        let targetEl = cue.lineEl && cue.lineEl.isConnected ? cue.lineEl : null;
        if (!targetEl) {
          targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-start-sec="${cue.startSec}"]`);
        }
        if (!targetEl && cue.tsStr) {
          targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-ts="${cue.tsStr}"]`);
        }
        if (!targetEl && typeof (cue.lineIndex ?? cue.rawIndex) === 'number') {
          const idx = typeof cue.lineIndex === 'number' ? cue.lineIndex : cue.rawIndex;
          targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-line-idx="${idx}"]`);
        }

        const prevEl = this._activePlaybackLineEl;
        if (prevEl && prevEl !== targetEl) {
          this._clearActivePlaybackLineEl(prevEl);
        } else if (!prevEl) {
          const stray = this.bodyEl.querySelector('.yt-transcript-line-playing');
          if (stray && stray !== targetEl) {
            this._clearActivePlaybackLineEl(stray);
          }
        }

        this._activePlaybackLineEl = targetEl || null;
        if (targetEl) {
          const isFollowActive = this.followAlong !== false && !this._followAlongPausedByScroll;
          targetEl.classList.add('yt-transcript-line-playing', 'yt-transcript-line-speaking');
          targetEl.setAttribute('data-scroll-synced', isFollowActive ? 'true' : 'paused');
          if (!targetEl.querySelector('.yt-speaking-indicator') && !targetEl.querySelector('.yt-playback-indicator')) {
            const badge = h(
              'span',
              { className: 'yt-playback-indicator', title: `Active playback cue ${cue.tsStr || ''}`.trim() },
              iconPlay(10),
              h('span', {}, 'Playing')
            );
            targetEl.insertBefore(badge, targetEl.firstChild);
          }
          const cueChanged =
            !prevCue ||
            prevCue.startSec !== cue.startSec ||
            (prevCue.rawIndex ?? prevCue.lineIndex) !== (cue.rawIndex ?? cue.lineIndex);
          if (isFollowActive && this.mode === 'transcript' && this.ttsState !== 'playing' && (cueChanged || forceScroll)) {
            this._lastAutoScrollAt = Date.now();
            const reduced =
              typeof window !== 'undefined' &&
              window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
            try {
              targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
            } catch (_) {}
          }
        }
        this.updateTranscriptSyncCueBtn?.();
        return;
      }

      this.currentSpeakingCue = cue;
      this.updateHeaderTranslatedTtsProgress();
      if (!this.bodyEl) return;

      if (!cue) {
        if (this._activeSpeakingLineEl) {
          this._clearActiveSpeakingLineEl(this._activeSpeakingLineEl);
          this._activeSpeakingLineEl = null;
        }
        this.updateTranscriptSyncCueBtn?.();
        return;
      }

      let targetEl = cue.lineEl && cue.lineEl.isConnected ? cue.lineEl : null;
      if (!targetEl) {
        targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-start-sec="${cue.startSec}"]`);
      }
      if (!targetEl && cue.tsStr) {
        targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-ts="${cue.tsStr}"]`);
      }
      if (!targetEl && typeof (cue.lineIndex ?? cue.rawIndex) === 'number') {
        const idx = typeof cue.lineIndex === 'number' ? cue.lineIndex : cue.rawIndex;
        targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-line-idx="${idx}"]`);
      }

      const prevEl = this._activeSpeakingLineEl;
      if (prevEl && prevEl !== targetEl) {
        this._clearActiveSpeakingLineEl(prevEl);
      } else if (!prevEl) {
        const stray = this.bodyEl.querySelector('.yt-transcript-line-speaking:not(.yt-transcript-line-playing)');
        if (stray && stray !== targetEl) {
          this._clearActiveSpeakingLineEl(stray);
        }
      }

      this._activeSpeakingLineEl = targetEl || null;
      if (targetEl) {
        const isFollowActive = this.followAlong !== false && !this._followAlongPausedByScroll;
        const existingPlaybackBadge = targetEl.querySelector('.yt-playback-indicator');
        if (existingPlaybackBadge) existingPlaybackBadge.remove();
        targetEl.classList.add('yt-transcript-line-speaking');
        targetEl.setAttribute('data-scroll-synced', isFollowActive ? 'true' : 'paused');
        if (!targetEl.querySelector('.yt-speaking-indicator')) {
          const badge = h('span', { className: 'yt-speaking-indicator', title: `Speaking ${cue.tsStr}` });
          badge.appendChild(iconSpeaker(12));
          targetEl.insertBefore(badge, targetEl.firstChild);
        }
        if (isFollowActive) {
          this._lastAutoScrollAt = Date.now();
          const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
          try {
            targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
          } catch (_) {}
        }
      }
      this.updateTranscriptSyncCueBtn?.();
    }

    hasActiveTranscriptCue() {
      if ((this.ttsState === 'playing' || this.ttsState === 'paused') && this.currentSpeakingCue) {
        return true;
      }
      return Boolean(this.currentPlaybackCue);
    }

    updateTranscriptSyncCueBtn() {
      const btn = this.transcriptSyncCueBtn;
      if (!btn) return;
      const hasCue = this.hasActiveTranscriptCue();
      const isPaused = this.followAlong === false || Boolean(this._followAlongPausedByScroll);
      const show = this.mode === 'transcript' && hasCue && isPaused;
      btn.style.display = show ? 'inline-flex' : 'none';
      btn.setAttribute('data-paused-by-scroll', this._followAlongPausedByScroll ? 'true' : 'false');
      const activeCue =
        (this.ttsState === 'playing' || this.ttsState === 'paused') && this.currentSpeakingCue
          ? this.currentSpeakingCue
          : this.currentPlaybackCue;
      const tsHint = activeCue?.tsStr ? ` (${activeCue.tsStr})` : '';
      btn.title = this._followAlongPausedByScroll
        ? `Manual scroll paused auto-scroll — click to sync to active cue${tsHint}`
        : `Sync transcript to active cue${tsHint} and resume follow-along`;
    }

    pauseFollowAlongOnManualScroll() {
      if (this.closed || this.mode !== 'transcript') return false;
      if (!this.hasActiveTranscriptCue()) return false;
      if (this.followAlong === false && this._followAlongPausedByScroll) return false;
      this._followAlongPausedByScroll = true;
      this.followAlong = false;
      if (this.transcriptFollowBtn) {
        this.transcriptFollowBtn.classList.remove('active');
        this.transcriptFollowBtn.setAttribute('aria-pressed', 'false');
        this.transcriptFollowBtn.title = 'Follow-Along Lock: Paused by manual scroll';
        clearEl(this.transcriptFollowBtn);
        this.transcriptFollowBtn.appendChild(iconSync(12));
        this.transcriptFollowBtn.appendChild(h('span', {}, 'Follow-Along: Paused'));
      }
      if (this.bodyEl) {
        for (const line of this.bodyEl.querySelectorAll('.yt-transcript-line[data-scroll-synced="true"]')) {
          line.setAttribute('data-scroll-synced', 'paused');
        }
      }
      this.updateTranscriptSyncCueBtn();
      announceLive('Follow-along auto-scroll paused after manual scroll');
      return true;
    }

    syncToActiveTranscriptCue() {
      if (this.closed || this.mode !== 'transcript') return false;
      this._followAlongPausedByScroll = false;
      this.followAlong = true;
      if (this.transcriptFollowBtn) {
        this.transcriptFollowBtn.classList.add('active');
        this.transcriptFollowBtn.setAttribute('aria-pressed', 'true');
        this.transcriptFollowBtn.title = 'Follow-Along Lock: ON (Auto-scrolls transcript to active cue)';
        clearEl(this.transcriptFollowBtn);
        this.transcriptFollowBtn.appendChild(iconSync(12));
        this.transcriptFollowBtn.appendChild(h('span', {}, 'Follow-Along: On'));
      }
      this.commit(true);
      const isTts = (this.ttsState === 'playing' || this.ttsState === 'paused') && Boolean(this.currentSpeakingCue);
      const targetCue = isTts ? this.currentSpeakingCue : this.currentPlaybackCue;
      if (targetCue) {
        this.highlightActiveTranscriptLine(targetCue, {
          kind: isTts ? 'tts' : 'playback',
          forceScroll: true
        });
        const lineEl =
          (targetCue.lineEl && targetCue.lineEl.isConnected ? targetCue.lineEl : null) ||
          this.bodyEl?.querySelector(`.yt-transcript-line[data-start-sec="${targetCue.startSec}"]`);
        if (lineEl) {
          lineEl.classList?.add('yt-transcript-jump-flash');
          setTimeout(() => lineEl.classList?.remove('yt-transcript-jump-flash'), 1200);
        }
      }
      this.updateTranscriptSyncCueBtn();
      showGlobalToast('Synced to active cue');
      announceLive('Synced to active cue');
      return true;
    }

    clearTranscriptHighlight(options = {}) {
      this.currentSpeakingCue = null;
      if (this.ttsProgressTimer) {
        clearInterval(this.ttsProgressTimer);
        this.ttsProgressTimer = null;
      }
      this.updateHeaderTranslatedTtsProgress();
      if (this.bodyEl) {
        if (this._activeSpeakingLineEl) {
          this._clearActiveSpeakingLineEl(this._activeSpeakingLineEl);
          this._activeSpeakingLineEl = null;
        }
        const remaining = this.bodyEl.querySelectorAll('.yt-transcript-line-speaking');
        for (const line of remaining) {
          this._clearActiveSpeakingLineEl(line);
        }
      } else {
        this._activeSpeakingLineEl = null;
      }

      if (options && options.clearPlayback) {
        this.currentPlaybackCue = null;
        if (this.bodyEl) {
          if (this._activePlaybackLineEl) {
            this._clearActivePlaybackLineEl(this._activePlaybackLineEl);
            this._activePlaybackLineEl = null;
          }
          const remainingPlay = this.bodyEl.querySelectorAll('.yt-transcript-line-playing');
          for (const line of remainingPlay) {
            this._clearActivePlaybackLineEl(line);
          }
        } else {
          this._activePlaybackLineEl = null;
        }
      } else if (options && options.keepPlayback && this.currentPlaybackCue) {
        this.highlightActiveTranscriptLine(this.currentPlaybackCue, { kind: 'playback', forceScroll: false });
      }
      this.updateTranscriptSyncCueBtn?.();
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

