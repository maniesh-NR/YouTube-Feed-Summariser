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

    async executeFollowUpQuery(qText, historyTurnsOverride = null, { signal = null } = {}) {
      if (signal?.aborted) throw createAbortError('Follow-up query aborted');
      let answerText = '';
      let answerSources = [];
      let modelFellBack = false;
      this.lastFollowUpError = null;
      const selectedFollowModel =
        this.followUpMode === 'live'
          ? (this.liveFollowUpModel || getLiveFollowUpModel() || FREE_LIVE_MODELS[0])
          : ((this.composerModelSelect && this.composerModelSelect.value) ||
              this.followUpModel ||
              this.modelId ||
              CONFIG.defaultModel);
      if (this.followUpMode !== 'live') {
        this.followUpModel = selectedFollowModel;
      }
      let resolvedModel = selectedFollowModel;
      let fellBackFrom = '';

      const historyTurns = Array.isArray(historyTurnsOverride)
        ? historyTurnsOverride
        : normalizeFollowUpTurnsList(this.turns);

      const runGeminiFollowUp = async (modelToTry) => {
        if (signal?.aborted) throw createAbortError('Follow-up query aborted');
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        if (!keyObj) throw new Error('No API key configured for follow-up');

        const activeSummaryContent = (this.translationActive && this.translatedText ? this.translatedText : this.text || '').slice(0, 8000);
        const liveInstruction = FREE_LIVE_MODELS.includes(modelToTry)
          ? (modelToTry === 'gemini-3.8-live-extended-thinking'
              ? 'Use deep step-by-step conversational reasoning in real time.'
              : 'Respond in a natural, conversational real-time dialogue tone.')
          : '';
        const followPrompt = `You are answering a user follow-up question about the YouTube video "${this.title}".
${liveInstruction ? liveInstruction + '\n' : ''}Answer accurately using the video and Google Search if available. Cite timestamps [MM:SS] when relevant.
EXCLUDE entirely: sponsor segments and self-promotion unless the user asks specifically.

${this.mode === 'transcript' ? 'TRANSCRIPT YOU WROTE:' : 'SUMMARY YOU WROTE:'}
"""
${activeSummaryContent}
"""

RECENT CONVERSATION:
${historyTurns.slice(-CONFIG.historyTurns).map((t) => `User: ${t.q}\nAssistant: ${t.a}`).join('\n\n')}

FOLLOW-UP QUESTION:
${qText}`;

        const endpointModel = FREE_LIVE_MODELS.includes(modelToTry) ? modelToTry : modelToTry;
        const result = await callGeminiWithDrops(
          endpointModel,
          keyObj.key,
          ({ dropTools, dropFileData }) => {
            const isGemma = String(endpointModel || '').toLowerCase().startsWith('gemma-');
            const isLiveText = FREE_LIVE_MODELS.includes(endpointModel);
            const parts = [];
            if (this.source === 'video' && !dropFileData && !isGemma && !isLiveText) {
              parts.push({ file_data: { file_uri: `https://www.youtube.com/watch?v=${this.videoId}` } });
            }
            parts.push({ text: followPrompt });

            const body = { contents: [{ role: 'user', parts }] };
            if (!dropTools && !isGemma && !isLiveText) {
              const tools = [];
              if (this.opts.gsearch) tools.push({ google_search: {} });
              if (this.opts.gmaps) tools.push({ google_maps: {} });
              if (tools.length > 0) body.tools = tools;
            }
            return body;
          },
          {
            signal,
            onDrop: (item, reason) => {
              this.notes.push(`ℹ Follow-up on ${modelToTry} skipped ${item}${reason ? ` (${reason})` : ''} cleanly.`);
            }
          }
        );

        const res = result.res;
        const cand = res.candidates?.[0];
        const candParts = cand?.content?.parts || [];
        const textOut = (extractGeminiNonThoughtText(candParts) || candParts.map((p) => p.text || '').join('')).trim();
        const sourcesOut = [];
        if (cand?.groundingMetadata?.groundingChunks) {
          for (const c of cand.groundingMetadata.groundingChunks) {
            if (c.web?.uri) sourcesOut.push({ uri: c.web.uri, title: c.web.title || c.web.uri });
            if (c.maps?.uri) sourcesOut.push({ uri: c.maps.uri, title: c.maps.title || c.maps.uri });
          }
        }
        return { textOut, sourcesOut };
      };

      if (selectedFollowModel.includes('Ask')) {
        const askFollowPrompt = `Earlier you wrote this summary of this video:
"""
${this.text.slice(0, 5000)}
"""
${historyTurns.slice(-3).map((t) => `Q: ${t.q}\nA: ${t.a}`).join('\n')}

Now answer this follow-up question about the video, accurately and concisely: ${qText}`;

        try {
          const res = await runYouTubeAsk(this.videoId, askFollowPrompt, { isSummary: false, signal });
          answerText = res.text;
        } catch (askErr) {
          if (signal?.aborted || isAbortError(askErr)) {
            throw isAbortError(askErr) ? askErr : createAbortError('Follow-up query aborted');
          }
          const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
          if (!keyObj || !keyObj.key) throw askErr;

          const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
          const rawCandidates = buildFollowUpModelCandidates({
            selectedModel: getNextModelDown(selectedFollowModel, available),
            fallbackLadder: CONFIG.fallbackLadder,
            availableModels: available
          });
          const coord = await coordinateWithDecisionModel(
            'followup',
            rawCandidates,
            keyObj,
            {
              fromAskFallback: true,
              turnsCount: historyTurns.length
            },
            { signal }
          );
          const candidates = coord.orderedCandidates?.length ? coord.orderedCandidates : rawCandidates;
          let lastErr = askErr;
          let succeeded = false;

          for (const curModel of candidates) {
            if (signal?.aborted) throw createAbortError('Follow-up query aborted');
            try {
              const gemRes = await runGeminiFollowUp(curModel);
              answerText = gemRes.textOut;
              answerSources = gemRes.sourcesOut;
              const firstLine = (askErr.message || 'YouTube Ask failed').split('\n')[0];
              this.notes.push(`⚠ YouTube Ask failed during follow-up (${firstLine}). Automatically answered with ${curModel}.`);
              if (this.modelId === selectedFollowModel) {
                this.modelId = curModel;
              }
              this.followUpModel = curModel;
              if (this.composerModelSelect) this.composerModelSelect.value = curModel;
              resolvedModel = curModel;
              fellBackFrom = selectedFollowModel;
              modelFellBack = true;
              succeeded = true;
              break;
            } catch (gemErr) {
              if (signal?.aborted || isAbortError(gemErr)) {
                throw isAbortError(gemErr) ? gemErr : createAbortError('Follow-up query aborted');
              }
              lastErr = gemErr;
              if (gemErr?.shouldCooldownModel !== false && (gemErr?.status === 404 || gemErr?.status === 503 || gemErr?.kind === 'QUOTA_EXHAUSTED')) {
                recordModelCooldown(curModel, gemErr);
              }
            }
          }

          if (!succeeded) throw lastErr;
        }
      } else {
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        const available = keyObj?.key ? (await checkModelsForKey(keyObj, false, { signal })) || [] : [];
        let baseCandidates = buildFollowUpModelCandidates({
          selectedModel: selectedFollowModel,
          fallbackLadder: CONFIG.fallbackLadder,
          availableModels: available
        });
        if (!baseCandidates.includes(selectedFollowModel)) {
          baseCandidates = [selectedFollowModel, ...baseCandidates];
        }
        // Keep user-chosen model first, ask gemini-decision-1 to rank backup ladder
        const backupCoord = baseCandidates.length > 1
          ? await coordinateWithDecisionModel(
              'followup',
              baseCandidates.slice(1),
              keyObj,
              {
                selectedModel: selectedFollowModel,
                turnsCount: historyTurns.length
              },
              { signal }
            )
          : { orderedCandidates: [] };
        const candidates = [selectedFollowModel, ...(backupCoord.orderedCandidates?.length ? backupCoord.orderedCandidates : baseCandidates.slice(1))];

        let firstErr = null;
        let lastErr = null;
        let succeeded = false;

        for (const candidateModel of candidates) {
          if (signal?.aborted) throw createAbortError('Follow-up query aborted');
          if (isModelInCooldown(candidateModel) && candidates.some((m) => m !== candidateModel && !isModelInCooldown(m))) {
            if (!firstErr) firstErr = new Error(`Model ${candidateModel} in cooldown`);
            continue;
          }
          try {
            const gemRes = await runGeminiFollowUp(candidateModel);
            answerText = gemRes.textOut;
            answerSources = gemRes.sourcesOut;
            resolvedModel = candidateModel;
            if (candidateModel !== selectedFollowModel) {
              const firstLine = (firstErr?.friendlyMessage || firstErr?.message || 'Model unavailable').split('\n')[0];
              this.notes.push(`⚠ Follow-up model ${selectedFollowModel} unavailable (${firstLine}). Automatically answered with ${candidateModel}.`);
              if (this.modelId === selectedFollowModel) {
                this.modelId = candidateModel;
              }
              this.followUpModel = candidateModel;
              if (this.composerModelSelect) this.composerModelSelect.value = candidateModel;
              fellBackFrom = selectedFollowModel;
              modelFellBack = true;
            }
            succeeded = true;
            break;
          } catch (gemErr) {
            if (signal?.aborted || isAbortError(gemErr)) {
              throw isAbortError(gemErr) ? gemErr : createAbortError('Follow-up query aborted');
            }
            if (!firstErr) firstErr = gemErr;
            lastErr = gemErr;
            if (gemErr?.code === 'NO_KEY' || gemErr?.status === 401 || /api key not valid/i.test(String(gemErr?.message || ''))) {
              throw gemErr;
            }
            // Only cool down for real quota exhaustion / missing / overloaded models — NEVER for rate/tool/video drops!
            if (gemErr?.shouldCooldownModel !== false && (gemErr?.status === 404 || gemErr?.status === 503 || gemErr?.kind === 'QUOTA_EXHAUSTED')) {
              recordModelCooldown(candidateModel, gemErr);
            }
          }
        }

        if (!succeeded) {
          const finalErr = lastErr || new Error('All follow-up models failed');
          this.lastFollowUpError = {
            message: finalErr.friendlyMessage || finalErr.message,
            kind: finalErr.kind || 'UNKNOWN',
            failedModel: selectedFollowModel
          };
          throw finalErr;
        }
      }

      return { answerText, answerSources, modelFellBack, resolvedModel, fellBackFrom };
    }

    async sendFollowUp() {
      if (this.closed || !this.composerTa || this.busy || this.status === 'busy') return;
      const rawDraft = this.composerTa.value || '';
      if (rawDraft.length > MAX_FOLLOWUP_DRAFT_CHARS) {
        this.showTtsFeedback(`Message exceeds ${MAX_FOLLOWUP_DRAFT_CHARS.toLocaleString()} character limit.`);
        this.updateComposerUsageMeter();
        return;
      }
      const q = rawDraft.trim();
      if (!q) return;

      const opSeq = (this._followUpOpSeq = (this._followUpOpSeq || 0) + 1);
      const jobAtStart = this.currentJob;
      const cacheAsyncToken = captureCacheAsyncToken(this.videoId);
      const followUpCtrl = new AbortController();
      this._followUpAbortCtrl = followUpCtrl;
      const isOpCurrent = () =>
        !this.closed &&
        this.currentJob === jobAtStart &&
        this._followUpOpSeq === opSeq;

      clearDraftFollowUp(this.videoId);
      if (this.composerDraftBadge) {
        this.composerDraftBadge.style.display = 'none';
      }
      this.composerTa.value = '';
      this.composerTa.style.height = '38px';
      this.updateComposerUsageMeter();
      this.lastFollowUpError = null;
      this.busy = true;
      this.status = 'busy';
      this.renderBody();

      let shouldRenderAll = false;
      try {
        let res = null;
        let wsAttempted = false;
        let wsFailedNote = '';
        const liveReady = this.followUpMode === 'live' && this.liveWs && this.liveWs.readyState === 1;

        if (liveReady) {
          wsAttempted = true;
          const liveModel = this.liveFollowUpModel || getLiveFollowUpModel() || FREE_LIVE_MODELS[0];
          const wsRef = this.liveWs;
          const sessionSeq = this._liveSessionSeq || 0;
          try {
            const replyText = await this.dispatchLiveWsTurn(q, {
              liveModel,
              opSeq,
              jobRef: jobAtStart,
              sessionSeq,
              timeoutMs: Number(this.opts?.liveTurnTimeoutMs) || 45000
            });
            if (!isOpCurrent()) return;
            res = {
              answerText: replyText,
              answerSources: [],
              modelFellBack: false,
              resolvedModel: liveModel,
              fellBackFrom: ''
            };
          } catch (wsErr) {
            if (!isOpCurrent() || isAbortError(wsErr)) return;
            this._suppressLateWsTurnForSession = sessionSeq;
            if (this.liveWs === wsRef) {
              try { wsRef.close(); } catch (_) {}
              this.liveWs = null;
            }
            if (this.liveSessionState === 'connected') {
              this.liveSessionState = 'idle';
            }
            wsFailedNote = wsErr?.message || 'Live WebSocket unavailable';
          }
        }

        if (!res) {
          if (!isOpCurrent()) return;
          res = await this.executeFollowUpQuery(q, null, { signal: followUpCtrl.signal });
          if (!isOpCurrent()) return;
          if (wsAttempted && wsFailedNote) {
            this.notes.push(`ℹ Live WebSocket fell back cleanly to REST (${wsFailedNote}).`);
          }
        }

        if (!isOpCurrent()) return;
        const turnObj = normalizeFollowUpTurn({
          q,
          a: res.answerText,
          model: res.resolvedModel,
          fallbackFrom: res.fellBackFrom || undefined,
          sources: res.answerSources
        });
        this.turns.push(Object.assign(turnObj, { sources: res.answerSources }));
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
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.commit(true);
        shouldRenderAll = Boolean(res.modelFellBack);
      } catch (err) {
        if (!isOpCurrent() || isAbortError(err)) return;
        const selectedM = (this.composerModelSelect && this.composerModelSelect.value) || this.followUpModel || CONFIG.defaultModel;
        const msg = err?.friendlyMessage || err?.message || 'Unknown error';
        this.lastFollowUpError = { message: msg, kind: err?.kind || 'UNKNOWN', failedModel: selectedM };
        this.turns.push(normalizeFollowUpTurn({ q, a: `⚠ ${msg}`, model: selectedM }));
        saveFollowUpChatHistory(this.videoId, this.turns);
        if (this.composerTa) {
          this.composerTa.value = q;
          setDraftFollowUp(this.videoId, q);
          if (this.composerDraftBadge) {
            this.composerDraftBadge.style.display = 'inline-flex';
          }
        }
        shouldRenderAll = true;
      } finally {
        if (this._followUpAbortCtrl === followUpCtrl) {
          this._followUpAbortCtrl = null;
        }
        if (isOpCurrent()) {
          this.busy = false;
          this.status = 'done';
        }
      }

      if (!isOpCurrent()) return;
      if (shouldRenderAll) {
        this.renderAll();
      } else {
        this.renderBody();
      }
    }

    async regenerateFollowUpTurn(turnIdx, overrideQuestion = null) {
      if (this.closed || this.busy || this.status === 'busy') return;
      if (!Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return;
      const existing = normalizeFollowUpTurn(this.turns[turnIdx]);
      const targetQ = String(overrideQuestion !== null ? overrideQuestion : existing.q).trim();
      if (!targetQ) return;

      const opSeq = (this._followUpOpSeq = (this._followUpOpSeq || 0) + 1);
      const jobAtStart = this.currentJob;
      const cacheAsyncToken = captureCacheAsyncToken(this.videoId);
      const followUpCtrl = new AbortController();
      this._followUpAbortCtrl = followUpCtrl;
      const isOpCurrent = () =>
        !this.closed &&
        this.currentJob === jobAtStart &&
        this._followUpOpSeq === opSeq;

      this.editingTurnIdx = -1;
      this.regeneratingTurnIdx = turnIdx;
      this.lastFollowUpError = null;
      this.busy = true;
      this.status = 'busy';
      this.renderBody();

      let shouldRenderAll = false;
      try {
        const priorTurns = normalizeFollowUpTurnsList(this.turns.slice(0, turnIdx));
        const res = await this.executeFollowUpQuery(targetQ, priorTurns, { signal: followUpCtrl.signal });
        if (!isOpCurrent()) return;
        const updated = appendFollowUpTurnVersion(existing, {
          question: targetQ,
          answer: res.answerText,
          model: res.resolvedModel,
          fallbackFrom: res.fellBackFrom || undefined,
          createdAt: Date.now()
        });
        this.turns[turnIdx] = Object.assign(updated, {
          sources: res.answerSources.length > 0 ? res.answerSources : (this.turns[turnIdx]?.sources || [])
        });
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
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.commit(true);
        shouldRenderAll = Boolean(res.modelFellBack);
      } catch (err) {
        if (!isOpCurrent() || isAbortError(err)) return;
        const selectedM = (this.composerModelSelect && this.composerModelSelect.value) || this.followUpModel || CONFIG.defaultModel;
        const msg = err?.friendlyMessage || err?.message || 'Unknown error';
        this.lastFollowUpError = { message: msg, kind: err?.kind || 'UNKNOWN', failedModel: selectedM };
        this.turns[turnIdx] = appendFollowUpTurnVersion(existing, {
          question: targetQ,
          answer: `⚠ ${msg}`,
          model: selectedM,
          createdAt: Date.now()
        });
        saveFollowUpChatHistory(this.videoId, this.turns);
        shouldRenderAll = true;
      } finally {
        if (this._followUpAbortCtrl === followUpCtrl) {
          this._followUpAbortCtrl = null;
        }
        if (isOpCurrent()) {
          this.regeneratingTurnIdx = -1;
          this.busy = false;
          this.status = 'done';
        }
      }

      if (!isOpCurrent()) return;
      if (shouldRenderAll) {
        this.renderAll();
      } else {
        this.renderBody();
      }
    }

    deleteFollowUpTurn(turnIdx) {
      if (!Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return;
      this.turns = deleteFollowUpTurnAtIndex(this.turns, turnIdx);
      if (this.editingTurnIdx === turnIdx) this.editingTurnIdx = -1;
      else if (this.editingTurnIdx > turnIdx) this.editingTurnIdx -= 1;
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
      }, this.getSummaryPersona());
      this.commit(true);
      this.renderBody();
    }

    clearFollowUpHistory() {
      this.turns = clearFollowUpTurns();
      this.editingTurnIdx = -1;
      this.lastFollowUpError = null;
      saveFollowUpChatHistory(this.videoId, []);
      writeCache(this.videoId, this.mode, this.source, {
        videoId: this.videoId,
        title: this.title,
        gen: this.opts.gen,
        text: this.text,
        sources: this.sources,
        notes: this.notes,
        model: this.modelId,
        usedOpts: this.opts,
        turns: [],
        images: this.images,
        fact: this.fact
      }, this.getSummaryPersona());
      this.commit(true);
      this.renderBody();
    }

    ensureFollowUpBranchesLoaded() {
      if (!Array.isArray(this.followUpBranches)) {
        this.followUpBranches = readFollowUpBranches(this.videoId);
      }
      return this.followUpBranches;
    }

    branchFollowUpFromTurn(turnIdx) {
      if (this.busy || !Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return null;
      let branches = this.ensureFollowUpBranchesLoaded().slice();
      const currentTurns = normalizeFollowUpTurnsList(this.turns);
      // Preserve current active thread snapshot so users can switch back effortlessly
      if (currentTurns.length > 0 && branches.length === 0) {
        const mainSnap = createFollowUpBranchSnapshot(branches, currentTurns, currentTurns.length - 1, {
          id: 'br_main',
          label: `Main (${currentTurns.length}t)`
        });
        if (mainSnap) branches = mainSnap.branches;
      } else if (this.activeFollowUpBranchId) {
        branches = branches.map((b) =>
          b.id === this.activeFollowUpBranchId
            ? Object.assign({}, b, { turns: cloneNormalizedFollowUpTurns(currentTurns) })
            : b
        );
      }
      const created = createFollowUpBranchSnapshot(branches, currentTurns, turnIdx);
      if (!created) return null;
      this.followUpBranches = saveFollowUpBranches(this.videoId, created.branches);
      this.activeFollowUpBranchId = created.branch.id;
      this.turns = cloneNormalizedFollowUpTurns(created.branch.turns);
      this.editingTurnIdx = -1;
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
      }, this.getSummaryPersona());
      this.commit(true);
      this.renderBody();
      if (typeof showGlobalToast === 'function') {
        showGlobalToast(`Branched from turn ${turnIdx + 1}.`);
      }
      return created.branch;
    }

    switchFollowUpBranch(branchId) {
      if (this.busy || !branchId) return false;
      let branches = this.ensureFollowUpBranchesLoaded().slice();
      const target = branches.find((b) => b.id === branchId);
      if (!target) return false;
      const currentTurns = normalizeFollowUpTurnsList(this.turns);
      if (this.activeFollowUpBranchId && currentTurns.length > 0) {
        branches = branches.map((b) =>
          b.id === this.activeFollowUpBranchId
            ? Object.assign({}, b, { turns: cloneNormalizedFollowUpTurns(currentTurns) })
            : b
        );
      }
      this.followUpBranches = saveFollowUpBranches(this.videoId, branches);
      const nextTarget = this.followUpBranches.find((b) => b.id === branchId) || target;
      this.activeFollowUpBranchId = nextTarget.id;
      this.turns = cloneNormalizedFollowUpTurns(nextTarget.turns);
      this.editingTurnIdx = -1;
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
      }, this.getSummaryPersona());
      this.commit(true);
      this.renderBody();
      return true;
    }

    deleteFollowUpBranch(branchId) {
      if (!branchId) return false;
      const prev = this.ensureFollowUpBranchesLoaded();
      const next = prev.filter((b) => b.id !== branchId);
      if (next.length === prev.length) return false;
      this.followUpBranches = saveFollowUpBranches(this.videoId, next);
      if (this.activeFollowUpBranchId === branchId) {
        this.activeFollowUpBranchId = null;
      }
      this.renderBody();
      return true;
    }

    toggleFollowUpTurnStar(turnIdx) {
      if (!Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return false;
      const res = toggleFollowUpTurnStarAtIndex(this.turns, turnIdx);
      if (!res.found) return false;
      this.turns = res.turns;
      const hasAnyStarred = this.turns.some((t) => Boolean(t && t.starred));
      if (!hasAnyStarred) this.showStarredTurnsOnly = false;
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
      }, this.getSummaryPersona());
      this.commit(true);
      this.renderBody();
      return res.starred;
    }

    importStarredFollowUpTurnsJson(rawJson) {
      const res = mergeStarredFollowUpTurnsFromJson(this.turns || [], rawJson);
      const summary = formatStarredFollowUpImportSummary(res);
      if (!res.ok) {
        if (typeof this.showTtsFeedback === 'function') {
          this.showTtsFeedback(summary);
        }
        return res;
      }
      this.turns = res.turns;
      saveFollowUpChatHistory(this.videoId, this.turns);
      writeCache(
        this.videoId,
        this.mode,
        this.source,
        {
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
        },
        this.getSummaryPersona()
      );
      this.commit(true);
      this.renderBody({ forceBodyRebuild: true });
      if (typeof this.showTtsFeedback === 'function') {
        this.showTtsFeedback(summary);
      }
      return res;
    }

    async translateCurrentContent(targetLang = null) {
      if (this.closed || !this.text || (this.mode !== 'summary' && this.mode !== 'transcript')) return;
      const lang = String(targetLang || this.translateTargetLang || getTranslateTargetLang() || 'Spanish').trim() || 'Spanish';
      const expectedCtx = {
        videoId: this.videoId,
        mode: this.mode,
        source: this.source,
        sourceText: this.text,
        targetLang: lang
      };

      this.cancelTranslation('Superseded by newer translation request');
      const opSeq = (this._translateOpSeq = (this._translateOpSeq || 0) + 1);
      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      this._translateAbortCtrl = abortCtrl;
      const isTranslateCurrent = () =>
        isAsyncContextMatch(
          Object.assign({ opSeq }, expectedCtx),
          {
            closed: this.closed,
            aborted: Boolean(abortCtrl?.signal?.aborted),
            opSeq: this._translateOpSeq,
            videoId: this.videoId,
            mode: this.mode,
            source: this.source,
            sourceText: this.text,
            targetLang: lang
          }
        );

      this.translateTargetLang = setTranslateTargetLang(lang);
      this.translating = true;
      this._translatingTargetLang = lang;
      this.translateError = '';
      this.renderBody();

      try {
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        const res = await translateTextWithGemini(expectedCtx.sourceText, lang, {
          keyObj,
          isTranscript: expectedCtx.mode === 'transcript',
          signal: abortCtrl?.signal || null
        });
        if (!isTranslateCurrent()) return;
        this.translatedText = res.text;
        this.translatedLang = lang;
        this.translationActive = true;
        this.translateError = '';
        const noteMsg = `Translated ${expectedCtx.mode === 'transcript' ? 'transcript' : 'summary'} to ${lang} (${res.model}).`;
        if (!this.notes.includes(noteMsg)) this.notes.push(noteMsg);
      } catch (err) {
        if (shouldSuppressAsyncWorkflowError(err, isTranslateCurrent())) {
          return;
        }
        this.translateError = err?.friendlyMessage || err?.message || 'Translation failed';
      } finally {
        if (this._translateAbortCtrl === abortCtrl) {
          this._translateAbortCtrl = null;
        }
        if (this._translateOpSeq === opSeq) {
          this.translating = false;
          this._translatingTargetLang = '';
          if (!this.closed) this.renderBody();
        }
      }
    }

    stepTurnVersion(turnIdx, delta) {
      if (!Array.isArray(this.turns) || turnIdx < 0 || turnIdx >= this.turns.length) return;
      this.turns[turnIdx] = Object.assign(stepFollowUpTurnVersion(this.turns[turnIdx], delta), {
        sources: this.turns[turnIdx]?.sources || []
      });
      saveFollowUpChatHistory(this.videoId, this.turns);
      this.commit(true);
      this.renderBody();
    }
