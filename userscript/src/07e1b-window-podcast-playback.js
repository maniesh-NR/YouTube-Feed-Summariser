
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

    updatePodcastPlayerDom() {
      this.renderDockTab();
      if (!this.bodyEl || this.mode !== 'podcast') return;
      const playBtn = this.bodyEl.querySelector('.yt-podcast-play-btn');
      if (playBtn) {
        clearEl(playBtn);
        playBtn.appendChild(this.podcastStatus === 'playing' ? iconPause(14) : iconPlay(14));
        playBtn.appendChild(h('span', {}, this.podcastStatus === 'playing' ? 'Pause' : this.podcastStatus === 'paused' ? 'Resume' : 'Play Episode'));
        playBtn.classList.toggle('active', this.podcastStatus === 'playing');
      }
      const statusLabel = this.bodyEl.querySelector('.yt-podcast-now-playing');
      const curTurn = this.podcastEpisode?.turns?.[this.podcastActiveTurnIdx || 0];
      if (statusLabel && curTurn && this.podcastEpisode) {
        const partSuffix =
          this.podcastEpisode.totalParts > 1 && !this.podcastEpisode.isComplete
            ? ` · Part ${this.podcastEpisode.generatedParts || 1}/${this.podcastEpisode.totalParts} (generating next part…)`
            : this.podcastEpisode.totalParts > 1
              ? ` · Full summary (${this.podcastEpisode.totalParts} parts)`
              : '';
        statusLabel.textContent = `Turn ${(this.podcastActiveTurnIdx || 0) + 1} of ${this.podcastEpisode.turns.length} · ${curTurn.speaker} (${curTurn.role})${partSuffix}`;
      }
      const genBadge = this.bodyEl.querySelector('.yt-podcast-gen-badge');
      if (genBadge) {
        if (this.podcastEpisode && !this.podcastEpisode.isComplete && this.podcastEpisode.totalParts > 1) {
          genBadge.style.display = 'inline-flex';
          genBadge.textContent = `Live: Part ${this.podcastEpisode.generatedParts || 1} of ${this.podcastEpisode.totalParts} ready`;
        } else {
          genBadge.style.display = 'none';
        }
      }
      const turnCards = Array.from(this.bodyEl.querySelectorAll('.yt-podcast-turn'));
      turnCards.forEach((card) => {
        const idx = parseInt(card.getAttribute('data-turn-idx') || '-1', 10);
        const isActive = idx === (this.podcastActiveTurnIdx || 0);
        card.classList.toggle('active', isActive);
        if (isActive) {
          card.setAttribute('aria-current', 'true');
        } else {
          card.removeAttribute('aria-current');
        }
        if (isActive && this.podcastStatus === 'playing') {
          try { card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
        }
      });

      const curSpeaker = curTurn?.speaker;
      const waveformPreset = typeof getPodcastWaveformPreset === 'function' ? getPodcastWaveformPreset() : 'bars';
      const presetMeta = (typeof PODCAST_WAVEFORM_PRESETS === 'object' && PODCAST_WAVEFORM_PRESETS?.[waveformPreset]) || { barCount: 16 };
      const isPlaying = this.podcastStatus === 'playing';
      const hostsList = Array.isArray(this.podcastHosts) && this.podcastHosts.length > 0 ? this.podcastHosts : [];
      const speakerTracks = hostsList.map((host, chIdx) => ({
        speakerId: host.id || `host_${chIdx}`,
        name: host.name,
        voiceName: host.voiceName,
        color: host.color || '#38bdf8',
        pitch: host.pitch || 1.0,
        isSpeaking: isPlaying && host.name === curSpeaker
      }));
      const waveResults = typeof computeMultiSpeakerWaveformAmplitudes === 'function'
        ? computeMultiSpeakerWaveformAmplitudes({
            speakers: speakerTracks,
            isPlaying,
            playbackRate: this.podcastRate || 1.0,
            timestamp: Date.now(),
            barCount: presetMeta.barCount || 16
          })
        : [];
      const channels = Array.from(this.bodyEl.querySelectorAll('.yt-podcast-speaker-channel'));
      channels.forEach((ch, chIdx) => {
        const cv = ch.querySelector('.yt-speaker-waveform-canvas');
        const spkName = cv?.getAttribute('data-speaker') || '';
        const isSpeaking = isPlaying && spkName === curSpeaker;
        ch.classList.toggle('yt-channel-speaking', isSpeaking);
        const ctx = cv && typeof cv.getContext === 'function' ? cv.getContext('2d') : null;
        if (ctx && typeof renderMultiSpeakerWaveformPresetCanvas === 'function') {
          const host = hostsList[chIdx] || { color: '#38bdf8' };
          const res = waveResults[chIdx] || { amplitudes: new Array(presetMeta.barCount || 16).fill(0.08) };
          renderMultiSpeakerWaveformPresetCanvas({
            ctx,
            width: cv.width || 260,
            height: cv.height || 24,
            preset: waveformPreset,
            amplitudes: res.amplitudes,
            isSpeaking,
            isPlaying,
            baseColor: host.color || '#38bdf8',
            idleColor: 'rgba(148, 163, 184, 0.22)'
          });
        }
      });
    }

    stopPodcastVoiceRecognition() {
      this._podcastVoiceSessionId = (this._podcastVoiceSessionId || 0) + 1;
      if (this._podcastSpeechRec) {
        const rec = this._podcastSpeechRec;
        this._podcastSpeechRec = null;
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
      this._podcastListening = false;
      this.syncVoiceInputControls();
    }

    togglePodcastVoiceInput(micBtn, inputEl) {
      if (this.closed) return;
      if (this._podcastListening) {
        this.stopPodcastVoiceRecognition();
        this.showTtsFeedback('Voice question cancelled');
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

      // Pause active episode immediately while listener speaks (NotebookLM style)
      if (shouldPausePodcastForVoiceInput(this.podcastStatus)) {
        this.pausePodcastPlayback();
      }

      const sessionId = (this._podcastVoiceSessionId = (this._podcastVoiceSessionId || 0) + 1);
      const isPodVoiceCurrent = (recInstance) =>
        !this.closed &&
        this._podcastVoiceSessionId === sessionId &&
        this._podcastSpeechRec === recInstance;

      try {
        const rec = new SpeechRec();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = 'en-US';
        this._podcastSpeechRec = rec;
        this._podcastListening = true;
        this.syncVoiceInputControls();
        if (micBtn) {
          micBtn.classList.add('yt-mic-recording');
          micBtn.title = 'Listening to your question… Click to stop';
        }
        let resultHandled = false;
        rec.onresult = (evt) => {
          if (!isPodVoiceCurrent(rec)) return;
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
            if (this._podcastSpeechRec === rec) {
              this._podcastSpeechRec = null;
            }
            this._podcastListening = false;
            this.syncVoiceInputControls();
          }
          if (!resLife.hasTranscript) {
            this.showTtsFeedback('No speech was transcribed. Please try again.');
            return;
          }
          this.podcastQaDraft = resLife.transcript;
          if (inputEl) inputEl.value = this.podcastQaDraft;
          this.showTtsFeedback('🎤 Voice question captured (Web Speech)');
          this.submitPodcastInteraction(this.podcastQaDraft, { isVoice: true });
        };
        rec.onerror = (evt) => {
          try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
          } catch (_) {}
          if (!isPodVoiceCurrent(rec)) return;
          this._podcastSpeechRec = null;
          this._podcastListening = false;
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
          if (!isPodVoiceCurrent(rec)) return;
          this._podcastSpeechRec = null;
          this._podcastListening = false;
          this.syncVoiceInputControls();
        };
        rec.start();
      } catch (err) {
        if (this._podcastVoiceSessionId === sessionId) {
          this._podcastSpeechRec = null;
          this._podcastListening = false;
          this.syncVoiceInputControls();
          const cls = classifyVoiceRecognitionError(err);
          this.showTtsFeedback(cls.message);
          announceLive(cls.message);
        }
      }
    }

    async submitPodcastInteraction(rawQuery, { isVoice = false } = {}) {
      const q = String(rawQuery ?? this.podcastQaDraft ?? '').trim();
      if (this.closed || !q || !this.podcastEpisode || this.mode !== 'podcast') return;

      this.cancelPodcastInteraction('Superseded by newer podcast question');
      const opSeq = (this._podcastInteractOpSeq = (this._podcastInteractOpSeq || 0) + 1);
      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      this._podcastInteractAbortCtrl = abortCtrl;
      const expectedVideoId = this.videoId;
      const expectedGenToken = this.podcastGenToken;
      const expectedEpisodeId = this.podcastEpisode.episodeId || '';
      const cacheAsyncToken = captureCacheAsyncToken(expectedVideoId);
      const isInteractCurrent = () =>
        isAsyncContextMatch(
          {
            opSeq,
            videoId: expectedVideoId,
            genToken: expectedGenToken,
            mode: 'podcast',
            episodeId: expectedEpisodeId || undefined
          },
          {
            closed: this.closed,
            aborted: Boolean(abortCtrl?.signal?.aborted),
            opSeq: this._podcastInteractOpSeq,
            videoId: this.videoId,
            genToken: this.podcastGenToken,
            mode: this.mode,
            episodeId: this.podcastEpisode?.episodeId || ''
          }
        );

      this.pausePodcastPlayback();
      this.podcastInteracting = true;
      this.podcastQaDraft = '';
      this.renderBody();

      const summaryText = this.getResolvedSummaryForPodcast();
      const hosts = this.podcastHosts;
      const insertAfterIdx = this.podcastStatus === 'idle' && this.podcastActiveTurnIdx === 0
        ? this.podcastEpisode.turns.length - 1
        : this.podcastActiveTurnIdx;

      let result = null;
      try {
        try {
          const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
          if (keyObj?.key && !String(this.modelId || '').includes('Ask')) {
            const prompt = buildPodcastInteractionPrompt({
              videoTitle: this.title,
              summaryText,
              hosts,
              recentTurns: this.podcastEpisode.turns.slice(Math.max(0, insertAfterIdx - 3), insertAfterIdx + 1),
              listenerQuery: q,
              isVoice
            });
            const res = await callGeminiRaw(
              this.modelId || CONFIG.defaultModel,
              keyObj.key,
              {
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.7 }
              },
              60000,
              { signal: abortCtrl?.signal || null }
            );
            if (!isInteractCurrent() || !this.podcastEpisode) return;
            const rawOut = res?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
            const parsed = parsePodcastScriptResponse(rawOut, hosts, { markAsResponse: true });
            if (parsed.turns.length > 0) {
              result = {
                userTurn: {
                  id: `pod_user_${Date.now().toString(36)}`,
                  speaker: 'You (Listener)',
                  role: isVoice ? 'Voice Question' : 'Text Question',
                  voiceName: 'Kore',
                  pitch: 1.0,
                  text: q,
                  isUser: true,
                  isVoiceInput: Boolean(isVoice),
                  timestampSec: null
                },
                responseTurns: parsed.turns
              };
            }
          }
        } catch (err) {
          if (shouldSuppressAsyncWorkflowError(err, isInteractCurrent())) {
            return;
          }
          debugWarn('[YTAIS] Gemini podcast interaction fallback:', err);
        }

        if (!isInteractCurrent() || !this.podcastEpisode) return;

        if (!result) {
          result = buildDeterministicPodcastInteractionResponse({
            videoTitle: this.title,
            summaryText,
            hosts,
            listenerQuery: q,
            isVoice
          });
        }

        const spliced = splicePodcastInteractionTurns(
          this.podcastEpisode.turns,
          insertAfterIdx,
          result.userTurn,
          result.responseTurns
        );
        this.podcastEpisode = Object.assign({}, this.podcastEpisode, {
          turns: spliced.nextTurns,
          updatedAt: Date.now()
        });
        this.podcastActiveTurnIdx = spliced.firstResponseIndex;
        this.podcastInteracting = false;
        writePodcastEpisode(expectedVideoId, this.podcastEpisode, {
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.renderBody();
        announceLive('Podcast hosts answered your question');
        if (
          canPodcastInteractionPlayOnCompletion({
            closed: this.closed,
            mode: this.mode,
            isOpen: this.isOpen,
            continueAudioOnMinimize: getContinueAudioOnMinimize()
          })
        ) {
          this.playPodcastFromTurn(spliced.firstResponseIndex);
        }
      } finally {
        if (this._podcastInteractAbortCtrl === abortCtrl) {
          this._podcastInteractAbortCtrl = null;
        }
        if (this._podcastInteractOpSeq === opSeq) {
          this.podcastInteracting = false;
        }
      }
    }

