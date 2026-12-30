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
          targetEl.classList.add('yt-transcript-line-playing', 'yt-transcript-line-speaking');
          targetEl.setAttribute('data-scroll-synced', this.followAlong !== false ? 'true' : 'paused');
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
          if (this.followAlong !== false && this.mode === 'transcript' && this.ttsState !== 'playing' && (cueChanged || forceScroll)) {
            const reduced =
              typeof window !== 'undefined' &&
              window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
            try {
              targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
            } catch (_) {}
          }
        }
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
        const existingPlaybackBadge = targetEl.querySelector('.yt-playback-indicator');
        if (existingPlaybackBadge) existingPlaybackBadge.remove();
        targetEl.classList.add('yt-transcript-line-speaking');
        targetEl.setAttribute('data-scroll-synced', this.followAlong !== false ? 'true' : 'paused');
        if (!targetEl.querySelector('.yt-speaking-indicator')) {
          const badge = h('span', { className: 'yt-speaking-indicator', title: `Speaking ${cue.tsStr}` });
          badge.appendChild(iconSpeaker(12));
          targetEl.insertBefore(badge, targetEl.firstChild);
        }
        if (this.followAlong !== false) {
          const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
          try {
            targetEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
          } catch (_) {}
        }
      }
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

