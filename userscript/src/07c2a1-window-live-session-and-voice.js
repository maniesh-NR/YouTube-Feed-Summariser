    cancelPendingLiveTurn(reason = 'Live turn cancelled') {
      const waiter = this._liveTurnWaiter;
      if (!waiter) return;
      this._liveTurnWaiter = null;
      if (!waiter.settled) {
        if (typeof waiter.reject === 'function') {
          try {
            waiter.reject(new Error(reason));
          } catch (_) {}
        } else {
          waiter.settled = true;
          if (waiter.timer !== null) {
            clearTimeout(waiter.timer);
            waiter.timer = null;
          }
        }
      }
    }

    cancelInFlightFollowUps(reason = 'Follow-up cancelled') {
      this._followUpOpSeq = (this._followUpOpSeq || 0) + 1;
      if (this._followUpAbortCtrl) {
        try {
          this._followUpAbortCtrl.abort();
        } catch (_) {}
        this._followUpAbortCtrl = null;
      }
      this.cancelPendingLiveTurn(reason);
    }

    dispatchLiveWsTurn(qText, { liveModel, opSeq, jobRef, sessionSeq, timeoutMs = 45000 } = {}) {
      if (this.closed || !this.liveWs || this.liveWs.readyState !== 1) {
        return Promise.reject(new Error('Live WebSocket is not connected'));
      }
      const ws = this.liveWs;
      this.cancelPendingLiveTurn('Replaced by newer Live turn');
      this._suppressLateWsTurnForSession = 0;
      this.liveResponseBuffer = '';

      return new Promise((resolve, reject) => {
        const waiter = {
          opSeq,
          jobRef,
          sessionSeq,
          model: liveModel,
          buffer: '',
          settled: false,
          timer: null,
          resolve: (text) => {
            if (waiter.settled) return;
            waiter.settled = true;
            if (waiter.timer !== null) {
              clearTimeout(waiter.timer);
              waiter.timer = null;
            }
            if (this._liveTurnWaiter === waiter) this._liveTurnWaiter = null;
            resolve(text);
          },
          reject: (err) => {
            if (waiter.settled) return;
            waiter.settled = true;
            if (waiter.timer !== null) {
              clearTimeout(waiter.timer);
              waiter.timer = null;
            }
            if (this._liveTurnWaiter === waiter) this._liveTurnWaiter = null;
            reject(err);
          }
        };

        const waitMs = Math.max(50, Number(timeoutMs) || 45000);
        waiter.timer = setTimeout(() => {
          this._suppressLateWsTurnForSession = sessionSeq;
          waiter.reject(new Error('Live WebSocket turn timed out'));
        }, waitMs);

        this._liveTurnWaiter = waiter;
        try {
          ws.send(
            JSON.stringify({
              clientContent: {
                turns: [{ role: 'user', parts: [{ text: qText }] }],
                turnComplete: true
              }
            })
          );
        } catch (sendErr) {
          this._suppressLateWsTurnForSession = sessionSeq;
          waiter.reject(sendErr instanceof Error ? sendErr : new Error('Live WebSocket send failed'));
        }
      });
    }

    async startLiveFollowUpSession() {
      if (this.closed) return;
      const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
      if (!keyObj?.key) {
        this.liveSessionState = 'error';
        this.liveSessionError = 'Add an API key in Settings for Live voice';
        this.renderAll();
        return;
      }
      this.stopLiveFollowUpSession();
      const sessionSeq = (this._liveSessionSeq = (this._liveSessionSeq || 0) + 1);
      const liveCacheAsyncToken = captureCacheAsyncToken(this.videoId);
      this.liveSessionState = 'connecting';
      this.liveSessionError = '';
      this.renderAll();

      const liveModel = this.liveFollowUpModel || getLiveFollowUpModel();
      const summaryCtx = (this.translatedText && this.translationActive ? this.translatedText : this.text || '').slice(0, 6000);
      const setupPayload = buildLiveFollowUpSetupPayload(liveModel, {
        title: this.title,
        summaryContext: summaryCtx
      });

      // Browser WebSocket constructors cannot attach custom HTTP auth headers (such as x-goog-api-key),
      // so Gemini Multimodal Live API authenticates via the ?key= query parameter on wsUrl.
      // Never log wsUrl or leak credentials into error strings or diagnostics.
      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(keyObj.key)}`;
      try {
        if (typeof WebSocket !== 'function') {
          throw new Error('WebSocket unavailable — text Live turns active');
        }
        const ws = new WebSocket(wsUrl);
        this.liveWs = ws;
        ws.onopen = () => {
          if (this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
          this.liveSessionState = 'connected';
          this.liveSessionError = '';
          try {
            ws.send(JSON.stringify(setupPayload));
          } catch (_) {}
          this.renderAll();
        };
        ws.onmessage = async (evt) => {
          try {
            if (this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
            const raw = typeof evt.data === 'string' ? evt.data : await evt.data?.text?.();
            if (!raw || this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
            const parsed = JSON.parse(raw);
            const parts = parsed?.serverContent?.modelTurn?.parts || [];
            const turnComplete = Boolean(parsed?.serverContent?.turnComplete);
            const activeWaiter = this._liveTurnWaiter;
            const waiterIsCurrent =
              Boolean(activeWaiter) &&
              !activeWaiter.settled &&
              activeWaiter.sessionSeq === sessionSeq &&
              activeWaiter.opSeq === this._followUpOpSeq &&
              activeWaiter.jobRef === this.currentJob;

            if (!waiterIsCurrent && activeWaiter) {
              this._liveTurnWaiter = null;
            }

            if (!waiterIsCurrent && this._suppressLateWsTurnForSession === sessionSeq) {
              if (turnComplete) {
                this._suppressLateWsTurnForSession = 0;
                this.liveResponseBuffer = '';
              }
              return;
            }

            let textChunk = '';
            for (const p of parts) {
              if (p.text) {
                textChunk += p.text;
              }
              if (p.inlineData?.data && String(p.inlineData?.mimeType || '').includes('audio')) {
                const playable = ensurePlayableWavBase64(p.inlineData.data, p.inlineData.mimeType || 'audio/pcm;rate=24000');
                const audioUrl = `data:${playable.mimeType || 'audio/wav'};base64,${playable.base64}`;
                const audio = new Audio(audioUrl);
                audio.volume = this.ttsVolume;
                audio.play().catch(() => {});
              }
            }
            if (!textChunk && parsed?.serverContent?.outputTranscription?.text) {
              textChunk += String(parsed.serverContent.outputTranscription.text);
            }

            if (waiterIsCurrent) {
              if (textChunk) activeWaiter.buffer += textChunk;
              if (turnComplete) {
                const replyText = activeWaiter.buffer.trim();
                this.liveResponseBuffer = '';
                if (replyText) {
                  activeWaiter.resolve(replyText);
                } else {
                  this._suppressLateWsTurnForSession = sessionSeq;
                  activeWaiter.reject(new Error('Live WebSocket returned empty response'));
                }
              }
              return;
            }

            if (textChunk) {
              this.liveResponseBuffer += textChunk;
            }
            if (turnComplete && this.liveResponseBuffer.trim()) {
              if (this.closed || this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
              const replyText = this.liveResponseBuffer.trim();
              this.liveResponseBuffer = '';
              this.turns.push(normalizeFollowUpTurn({ q: '[Live Voice]', a: replyText, model: liveModel }));
              saveFollowUpChatHistory(this.videoId, this.turns);
              writeCache(this.videoId, this.mode, this.source, {
                videoId: this.videoId,
                title: this.title,
                gen: this.opts.gen,
                text: this.text,
                sources: this.sources,
                notes: this.notes,
                model: this.modelId,
                usedOpts: this.opts,
                turns: this.turns,
                images: this.images,
                fact: this.fact
              }, this.getSummaryPersona(), {
                expectedCacheEpoch: liveCacheAsyncToken.cacheEpoch,
                expectedVideoEpoch: liveCacheAsyncToken.videoEpoch
              });
              this.commit(true);
              this.renderBody();
            }
          } catch (_) {}
        };
        ws.onerror = () => {
          if (this.liveWs !== ws || this._liveSessionSeq !== sessionSeq) return;
          this._suppressLateWsTurnForSession = sessionSeq;
          this.cancelPendingLiveTurn('Live WebSocket error before turn completion');
          this.liveSessionState = 'error';
          this.liveSessionError = 'Live WebSocket unavailable — typed Live mode ready';
          if (!this.closed) this.renderAll();
        };
        ws.onclose = () => {
          if (this.liveWs !== ws) return;
          this.liveWs = null;
          if (this._liveSessionSeq === sessionSeq) {
            this._suppressLateWsTurnForSession = sessionSeq;
            this.cancelPendingLiveTurn('Live WebSocket closed before turn completion');
          }
          if (this.liveSessionState === 'connected') {
            this.liveSessionState = 'idle';
            if (!this.closed) this.renderAll();
          }
        };
      } catch (err) {
        this.liveSessionState = 'error';
        this.liveSessionError = err?.message || 'Live fallback active';
        if (!this.closed) this.renderAll();
      }
    }

    stopLiveFollowUpSession() {
      this._liveSessionSeq = (this._liveSessionSeq || 0) + 1;
      this._suppressLateWsTurnForSession = 0;
      this.cancelPendingLiveTurn('Live session stopped');
      if (this.liveWs) {
        const ws = this.liveWs;
        this.liveWs = null;
        try { ws.close(); } catch (_) {}
      }
      if (this.liveMicStream) {
        try {
          this.liveMicStream.getTracks().forEach((t) => t.stop());
        } catch (_) {}
        this.liveMicStream = null;
      }
      if (this.liveAudioCtx) {
        try { this.liveAudioCtx.close(); } catch (_) {}
        this.liveAudioCtx = null;
      }
      this.liveResponseBuffer = '';
      if (this.liveSessionState !== 'idle') {
        this.liveSessionState = 'idle';
      }
    }

    syncVoiceInputControls() {
      const voiceCap = resolveVoiceInputCapability({
        engine: getVoiceInputEngine(),
        hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
      });
      const applyToBtn = (btn, isListening, activeTitle) => {
        if (!btn) return;
        btn.classList.toggle('yt-mic-recording', Boolean(isListening));
        btn.classList.toggle('yt-mic-unavailable', !voiceCap.available);
        btn.setAttribute('aria-disabled', !voiceCap.available ? 'true' : 'false');
        btn.setAttribute('data-voice-available', voiceCap.available ? 'true' : 'false');
        btn.setAttribute('data-voice-reason', voiceCap.reason);
        btn.title = isListening ? activeTitle : voiceCap.buttonTitle;
      };
      applyToBtn(this.composerMicBtn, this._isListening, 'Listening… Click to stop');
      const podMicBtn = this.bodyEl?.querySelector?.('.yt-podcast-mic-btn');
      applyToBtn(podMicBtn, this._podcastListening, 'Listening to your question… Click to stop');
    }

    stopVoiceRecognition() {
      this._voiceSessionId = (this._voiceSessionId || 0) + 1;
      if (this._speechRecInstance) {
        const rec = this._speechRecInstance;
        this._speechRecInstance = null;
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
        } catch (_) {}
        try {
          if (typeof rec.abort === 'function') rec.abort();
          else if (typeof rec.stop === 'function') rec.stop();
        } catch (_) {}
      }
      this._isListening = false;
      this.syncVoiceInputControls();
    }

    toggleVoiceInput(micBtn, ta) {
      if (this.closed) return;
      if (micBtn) this.composerMicBtn = micBtn;
      if (this._isListening) {
        this.stopVoiceRecognition();
        this.showTtsFeedback('Voice input stopped');
        return;
      }

      const SpeechRec = getSpeechRecognitionConstructor();
      const cap = resolveVoiceInputCapability({
        engine: getVoiceInputEngine(),
        hasSpeechRecognition: Boolean(SpeechRec)
      });
      this.syncVoiceInputControls();

      if (!cap.available) {
        this.showTtsFeedback(cap.message);
        announceLive(cap.message);
        return;
      }

      const sessionId = (this._voiceSessionId = (this._voiceSessionId || 0) + 1);
      const isVoiceCurrent = (recInstance) =>
        !this.closed &&
        this._voiceSessionId === sessionId &&
        this._speechRecInstance === recInstance;

      try {
        const rec = new SpeechRec();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = 'en-US';
        this._speechRecInstance = rec;
        this._isListening = true;
        this.syncVoiceInputControls();

        let resultHandled = false;
        rec.onresult = (evt) => {
          if (!isVoiceCurrent(rec)) return;
          if (rec.continuous !== true && resultHandled) return;
          const resLife = resolveVoiceResultLifecycle({
            continuous: rec.continuous,
            transcript: evt?.results?.[0]?.[0]?.transcript
          });
          if (resLife.shouldFinalizeListening) {
            resultHandled = true;
            try {
              rec.onresult = null;
              rec.onerror = null;
              rec.onend = null;
            } catch (_) {}
            if (this._speechRecInstance === rec) {
              this._speechRecInstance = null;
            }
            this._isListening = false;
            this.syncVoiceInputControls();
          }
          if (!resLife.hasTranscript) {
            this.showTtsFeedback('No speech was transcribed. Please try again.');
            return;
          }
          if (ta) {
            ta.value = (ta.value ? ta.value + ' ' : '') + resLife.transcript;
            setDraftFollowUp(this.videoId, ta.value);
            if (this.composerDraftBadge) {
              this.composerDraftBadge.style.display = 'inline-flex';
            }
            ta.dispatchEvent(new Event('input', { bubbles: true }));
          }
          this.showTtsFeedback('🎤 Voice transcribed (Web Speech)');
        };

        rec.onerror = (evt) => {
          try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
          } catch (_) {}
          if (!isVoiceCurrent(rec)) return;
          this._speechRecInstance = null;
          this._isListening = false;
          this.syncVoiceInputControls();
          const cls = classifyVoiceRecognitionError(evt);
          this.showTtsFeedback(cls.message);
          announceLive(cls.message);
        };

        rec.onend = () => {
          try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
          } catch (_) {}
          if (!isVoiceCurrent(rec)) return;
          this._speechRecInstance = null;
          this._isListening = false;
          this.syncVoiceInputControls();
        };

        rec.start();
      } catch (err) {
        if (this._voiceSessionId === sessionId) {
          this._speechRecInstance = null;
          this._isListening = false;
          this.syncVoiceInputControls();
          const cls = classifyVoiceRecognitionError(err);
          this.showTtsFeedback(cls.message);
          announceLive(cls.message);
        }
      }
    }
