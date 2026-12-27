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
