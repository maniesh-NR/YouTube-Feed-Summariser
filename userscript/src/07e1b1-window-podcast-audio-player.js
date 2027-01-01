
    stopPodcastPlayback(options = {}) {
      this.podcastPlaybackToken += 1;
      this.abortPendingPodcastAudioRequests();
      if (this.podcastFallbackTimer) {
        clearTimeout(this.podcastFallbackTimer);
        this.podcastFallbackTimer = null;
      }
      if (this.podcastAudioEl) {
        const audio = this.podcastAudioEl;
        this.podcastAudioEl = null;
        this._detachTtsAudioHandlers(audio);
        try {
          audio.pause();
          audio.currentTime = 0;
          audio.src = '';
          if (typeof audio.load === 'function') audio.load();
        } catch (_) {}
      }
      if (this.podcastUtterance) {
        this._detachTtsUtteranceHandlers(this.podcastUtterance);
        this.podcastUtterance = null;
      }
      if (!options?.skipGlobalSpeechCancel && typeof window !== 'undefined' && window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      this.podcastStatus = 'idle';
      if (!this.closed && !options?.skipUiUpdate) {
        this.updatePodcastPlayerDom();
      }
    }

    pausePodcastPlayback() {
      if (this.podcastStatus !== 'playing') return;
      this.podcastPlaybackToken += 1;
      this.abortPendingPodcastAudioRequests();
      if (this.podcastFallbackTimer) {
        clearTimeout(this.podcastFallbackTimer);
        this.podcastFallbackTimer = null;
      }
      if (this.podcastAudioEl) {
        try { this.podcastAudioEl.pause(); } catch (_) {}
      }
      if (this.podcastUtterance) {
        this._detachTtsUtteranceHandlers(this.podcastUtterance);
        this.podcastUtterance = null;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      this.podcastStatus = 'paused';
      if (!this.closed) {
        this.updatePodcastPlayerDom();
      }
    }

    togglePodcastPlayback() {
      if (!this.podcastEpisode || !this.podcastEpisode.turns?.length) return;
      if (this.podcastStatus === 'playing') {
        this.pausePodcastPlayback();
      } else {
        const startIdx = this.podcastStatus === 'paused' ? this.podcastActiveTurnIdx : (this.podcastActiveTurnIdx || 0);
        this.playPodcastFromTurn(startIdx);
      }
    }

    stepPodcastTurn(delta) {
      if (!this.podcastEpisode || !this.podcastEpisode.turns?.length) return;
      const maxIdx = this.podcastEpisode.turns.length - 1;
      const target = Math.max(0, Math.min(maxIdx, (this.podcastActiveTurnIdx || 0) + delta));
      this.podcastActiveTurnIdx = target;
      if (this.podcastStatus === 'playing') {
        this.playPodcastFromTurn(target);
      } else {
        this.updatePodcastPlayerDom();
      }
    }

    async playPodcastFromTurn(startIdx = 0) {
      if (this.closed || !this.podcastEpisode || !Array.isArray(this.podcastEpisode.turns) || this.podcastEpisode.turns.length === 0) return;
      enforceExclusiveWindowMediaStart(this, 'podcast');
      this.podcastPlaybackToken += 1;
      const token = this.podcastPlaybackToken;
      this.abortPendingPodcastAudioRequests();

      if (this.podcastAudioEl) {
        const oldAudio = this.podcastAudioEl;
        this.podcastAudioEl = null;
        this._detachTtsAudioHandlers(oldAudio);
        try {
          oldAudio.pause();
          oldAudio.currentTime = 0;
          oldAudio.src = '';
          if (typeof oldAudio.load === 'function') oldAudio.load();
        } catch (_) {}
      }
      if (this.podcastUtterance) {
        this._detachTtsUtteranceHandlers(this.podcastUtterance);
        this.podcastUtterance = null;
      }
      const clampedIdx = Math.max(0, Math.min(this.podcastEpisode.turns.length - 1, Math.floor(startIdx)));

      if (this.podcastFallbackTimer) {
        clearTimeout(this.podcastFallbackTimer);
        this.podcastFallbackTimer = null;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }

      const playbackAbortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      this._podcastPlaybackAbortCtrl = playbackAbortCtrl;

      // Immediately pre-warm current + next 3 turns concurrently to remove inter-speaker pauses
      this.prefetchUpcomingPodcastTurns(clampedIdx, 3);

      const advance = async (idx) => {
        if (token !== this.podcastPlaybackToken || this.closed || !this.podcastEpisode || playbackAbortCtrl?.signal?.aborted) return;
        const turns = this.podcastEpisode.turns;
        if (idx >= turns.length) {
          this.podcastStatus = 'idle';
          this.podcastActiveTurnIdx = 0;
          if (this._podcastPlaybackAbortCtrl === playbackAbortCtrl) {
            this._podcastPlaybackAbortCtrl = null;
          }
          this.updatePodcastPlayerDom();
          return;
        }
        const turn = turns[idx];
        this.podcastActiveTurnIdx = idx;
        this.podcastStatus = 'playing';
        this.updatePodcastPlayerDom();
        // Keep the next 3 upcoming turns prefetched in background while this turn plays
        this.prefetchUpcomingPodcastTurns(idx + 1, 3);

        if (turn.isUser) {
          this.podcastFallbackTimer = setTimeout(() => {
            this.podcastFallbackTimer = null;
            advance(idx + 1);
          }, 350);
          return;
        }

        // Try Gemini neural audio (awaiting pre-warmed lookahead cache for zero pause between speakers)
        const synthMode = getPodcastSynthesisMode();
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        if (synthMode !== 'webspeech' && keyObj?.key && typeof Audio !== 'undefined') {
          try {
            const prefetched = await this.prefetchPodcastTurnAudio(turn, {
              signal: playbackAbortCtrl?.signal || null
            });
            if (token !== this.podcastPlaybackToken || this.closed || playbackAbortCtrl?.signal?.aborted) return;
            const dataUrl =
              prefetched ||
              (await generatePodcastTurnAudio(turn, this.podcastHosts, keyObj, {
                signal: playbackAbortCtrl?.signal || null
              }));
            if (token !== this.podcastPlaybackToken || this.closed || playbackAbortCtrl?.signal?.aborted) return;
            const audio = new Audio(dataUrl);
            audio.preload = 'auto';
            audio.playbackRate = this.podcastRate || 1.0;
            audio.volume = this.ttsVolume ?? 1.0;
            this.podcastAudioEl = audio;
            await new Promise((resolve) => {
              let settled = false;
              const done = () => {
                if (settled) return;
                settled = true;
                this._detachTtsAudioHandlers(audio);
                resolve();
              };
              audio.onended = done;
              audio.onerror = done;
              try {
                Promise.resolve(audio.play()).catch(done);
              } catch (_) {
                done();
              }
            });
            if (this.podcastAudioEl === audio) {
              this.podcastAudioEl = null;
              this._detachTtsAudioHandlers(audio);
              try {
                audio.pause();
                audio.src = '';
              } catch (_) {}
            }
            if (token === this.podcastPlaybackToken && !this.closed && !playbackAbortCtrl?.signal?.aborted) {
              advance(idx + 1);
            }
            return;
          } catch (aiErr) {
            if (isAbortError(aiErr) || token !== this.podcastPlaybackToken || this.closed || playbackAbortCtrl?.signal?.aborted) {
              return;
            }
            // Fall through gracefully to Web Speech / timed turn progression
          }
        }

        if (token !== this.podcastPlaybackToken || this.closed || playbackAbortCtrl?.signal?.aborted) return;

        // Browser Web Speech fallback with distinct voice & pitch per host (zero self-names)
        if (typeof window !== 'undefined' && window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
          let settled = false;
          let utt = null;
          const finishTurn = () => {
            if (settled) return;
            settled = true;
            if (utt) {
              this._detachTtsUtteranceHandlers(utt);
              if (this.podcastUtterance === utt) {
                this.podcastUtterance = null;
              }
            }
            if (this.podcastFallbackTimer) {
              clearTimeout(this.podcastFallbackTimer);
              this.podcastFallbackTimer = null;
            }
            if (token === this.podcastPlaybackToken && !this.closed && !playbackAbortCtrl?.signal?.aborted) {
              advance(idx + 1);
            }
          };

          try {
            const hostNames = (this.podcastHosts || []).map((hItem) => hItem.name);
            const speechText = cleanTextForSpeech(
              sanitizeSpokenTurnText(turn.text, hostNames),
              { skipSilence: false }
            );
            utt = new SpeechSynthesisUtterance(speechText);
            utt.rate = this.podcastRate || 1.0;
            utt.volume = this.ttsVolume ?? 1.0;
            const hostObj = (this.podcastHosts || []).find((hItem) => hItem.name === turn.speaker);
            utt.pitch = clampPitch(turn.pitch ?? hostObj?.pitch ?? 1.0);
            const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
            if (voices.length > 0) {
              const matchedVoice = hostObj?.voiceName
                ? voices.find((v) => v.name.toLowerCase().includes(hostObj.voiceName.toLowerCase()))
                : null;
              if (matchedVoice) {
                utt.voice = matchedVoice;
              } else {
                const hostIdx = Math.max(0, this.podcastHosts.findIndex((h) => h.name === turn.speaker));
                const enVoices = voices.filter((v) => v.lang?.startsWith('en'));
                const pool = enVoices.length > 0 ? enVoices : voices;
                utt.voice = pool[hostIdx % pool.length];
              }
            }
            this.podcastUtterance = utt;
            utt.onend = finishTurn;
            utt.onerror = finishTurn;
            // Safety guard timer in headless browsers where speechSynthesis callbacks do not fire
            const estMs = Math.max(1100, Math.min(8000, Math.round((speechText.length / 19) * (1000 / (this.podcastRate || 1)))));
            this.podcastFallbackTimer = setTimeout(finishTurn, estMs);
            window.speechSynthesis.speak(utt);
            return;
          } catch (_) {
            if (utt) {
              this._detachTtsUtteranceHandlers(utt);
              if (this.podcastUtterance === utt) this.podcastUtterance = null;
            }
          }
        }

        const fallbackMs = Math.max(950, Math.min(4800, Math.round((turn.text.length / 21) * (1000 / (this.podcastRate || 1)))));
        this.podcastFallbackTimer = setTimeout(() => {
          this.podcastFallbackTimer = null;
          advance(idx + 1);
        }, fallbackMs);
      };

      advance(clampedIdx);
    }
