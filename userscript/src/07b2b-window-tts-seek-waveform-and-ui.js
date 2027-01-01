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

