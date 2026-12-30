    _clearActiveSpeakingLineEl(lineEl) {
      if (!lineEl) return;
      lineEl.classList?.remove('yt-transcript-line-speaking');
      const ind = lineEl.querySelector?.('.yt-speaking-indicator');
      if (ind) ind.remove();
    }

    highlightActiveTranscriptLine(cue) {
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
      if (!targetEl && typeof cue.lineIndex === 'number') {
        targetEl = this.bodyEl.querySelector(`.yt-transcript-line[data-line-idx="${cue.lineIndex}"]`);
      }

      const prevEl = this._activeSpeakingLineEl;
      if (prevEl && prevEl !== targetEl) {
        this._clearActiveSpeakingLineEl(prevEl);
      } else if (!prevEl) {
        const stray = this.bodyEl.querySelector('.yt-transcript-line-speaking');
        if (stray && stray !== targetEl) {
          this._clearActiveSpeakingLineEl(stray);
        }
      }

      this._activeSpeakingLineEl = targetEl || null;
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
      if (!this.bodyEl) {
        this._activeSpeakingLineEl = null;
        return;
      }
      if (this._activeSpeakingLineEl) {
        this._clearActiveSpeakingLineEl(this._activeSpeakingLineEl);
        this._activeSpeakingLineEl = null;
      }
      const remaining = this.bodyEl.querySelectorAll('.yt-transcript-line-speaking');
      for (const line of remaining) {
        this._clearActiveSpeakingLineEl(line);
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
      if (typeof this.stopTurnSpeech === 'function' && this.speakingTurnIdx !== -1) {
        this.stopTurnSpeech();
      }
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
