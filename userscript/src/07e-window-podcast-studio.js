    switchToPodcastMode() {
      if (this.mode === 'podcast') return;
      if (this.mode === 'summary' && this.text && this.status === 'done') {
        this.podcastSummaryText = this.text;
      }
      this.stopTts();
      this.mode = 'podcast';
      this.onModeOrSourceChanged();
    }

    getResolvedSummaryForPodcast() {
      if (this.mode === 'summary' && this.text) return this.text;
      if (this.podcastSummaryText) return this.podcastSummaryText;
      const personaCached = readCache(this.videoId, 'summary', this.source, true, this.getSummaryPersona());
      if (personaCached?.text) return personaCached.text;
      const defaultCached = readCache(this.videoId, 'summary', 'video', true, 'executive');
      if (defaultCached?.text) return defaultCached.text;
      return '';
    }

    setPodcastHostCount(rawCount) {
      const nextCount = normalizePodcastHostCount(rawCount, 2, CONFIG.podcastMaxHosts || 6);
      setDefaultPodcastHostCount(nextCount);
      this.podcastHostCount = nextCount;
      this.podcastHosts = buildDefaultPodcastHosts(nextCount, this.podcastHosts);
      this.commit(true);
      this.renderBody();
      announceLive(`Podcast hosts set to ${nextCount}`);
    }

    updatePodcastHostField(hostIndex, field, value) {
      if (!Array.isArray(this.podcastHosts) || !this.podcastHosts[hostIndex]) return;
      const updated = this.podcastHosts.map((hItem, idx) => {
        if (idx !== hostIndex) return hItem;
        if (field === 'voiceName') {
          return Object.assign({}, hItem, { voiceName: value });
        }
        if (field === 'name') {
          const clean = String(value || '').trim().slice(0, 32);
          return clean ? Object.assign({}, hItem, { name: clean }) : hItem;
        }
        return hItem;
      });
      this.podcastHosts = buildDefaultPodcastHosts(this.podcastHostCount, updated);
      this.commit(true);
    }

    cancelPodcastGeneration(reason = 'Podcast generation cancelled', { keepAutoGeneratePending = false } = {}) {
      this.podcastGenToken = (this.podcastGenToken || 0) + 1;
      if (!keepAutoGeneratePending) {
        this.podcastAutoGeneratePending = false;
      }
      if (this._podcastGenAbortCtrl) {
        try {
          this._podcastGenAbortCtrl.abort(createAbortError(reason));
        } catch (_) {
          try { this._podcastGenAbortCtrl.abort(); } catch (__) {}
        }
        this._podcastGenAbortCtrl = null;
      }
      this.podcastGenerating = false;
      this.podcastGeneratingMore = false;
      this.abortPendingPodcastAudioRequests();
      this.podcastAudioPrefetch?.clear?.();
    }

    cancelPodcastInteraction(reason = 'Podcast interaction cancelled') {
      this._podcastInteractOpSeq = (this._podcastInteractOpSeq || 0) + 1;
      if (this._podcastInteractAbortCtrl) {
        try {
          this._podcastInteractAbortCtrl.abort(createAbortError(reason));
        } catch (_) {
          try { this._podcastInteractAbortCtrl.abort(); } catch (__) {}
        }
        this._podcastInteractAbortCtrl = null;
      }
      this.podcastInteracting = false;
    }

    abortPendingPodcastAudioRequests() {
      if (this._podcastPlaybackAbortCtrl) {
        try { this._podcastPlaybackAbortCtrl.abort(); } catch (_) {}
        this._podcastPlaybackAbortCtrl = null;
      }
      if (this._podcastAudioWaiters && this._podcastAudioWaiters.size > 0) {
        for (const ctrl of Array.from(this._podcastAudioWaiters)) {
          try { ctrl.abort(); } catch (_) {}
        }
        this._podcastAudioWaiters.clear();
      }
      if (this.podcastAudioPrefetch && this.podcastAudioPrefetch.size > 0) {
        for (const [k, entry] of Array.from(this.podcastAudioPrefetch.entries())) {
          if (!isPodcastPrefetchEntryInFlight(entry)) {
            continue;
          }
          if (entry && typeof entry === 'object' && entry.controller) {
            try { entry.controller.abort(); } catch (_) {}
          }
          this.podcastAudioPrefetch.delete(k);
        }
      }
    }

    prefetchPodcastTurnAudio(turn, options = {}) {
      const signal = options?.signal || null;
      if (signal?.aborted) {
        return Promise.reject(createAbortError('Podcast audio prefetch aborted'));
      }
      if (this.closed) {
        return signal ? Promise.reject(createAbortError('Podcast window closed')) : null;
      }
      if (!turn || turn.isUser) return null;
      const synthMode = getPodcastSynthesisMode();
      if (synthMode === 'webspeech') return null;
      const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
      if (!keyObj?.key || typeof Audio === 'undefined') return null;

      const expectedGenToken = options?.genToken !== undefined ? options.genToken : this.podcastGenToken;
      const expectedEpisodeId = options?.episodeId !== undefined ? options.episodeId : (this.podcastEpisode?.episodeId || '');
      const expectedVideoId = this.videoId;
      const isPrefetchOwnerValid = () =>
        Boolean(
          !this.closed &&
          this.videoId === expectedVideoId &&
          this.podcastGenToken === expectedGenToken &&
          (!expectedEpisodeId || this.podcastEpisode?.episodeId === expectedEpisodeId)
        );

      const hostNames = (this.podcastHosts || []).map((hItem) => hItem.name);
      const clean = sanitizeSpokenTurnText(turn.text || '', hostNames);
      if (!clean) return null;
      const cacheKey = `${expectedGenToken}:${expectedEpisodeId || 'none'}:${turn.voiceName || 'Kore'}:${clean.slice(0, 220)}`;

      let entry = this.podcastAudioPrefetch.get(cacheKey);
      if (!entry || !entry.promise) {
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        if (controller) {
          this._podcastAudioWaiters.add(controller);
        }
        entry = { controller, waiters: 0, inFlight: true, settled: false, episodeId: expectedEpisodeId, genToken: expectedGenToken, promise: null };
        entry.promise = generatePodcastTurnAudio(turn, this.podcastHosts, keyObj, {
          signal: controller?.signal || null
        })
          .then((audioUrl) => {
            if (!isPrefetchOwnerValid() || controller?.signal?.aborted) {
              if (this.podcastAudioPrefetch.get(cacheKey) === entry) {
                this.podcastAudioPrefetch.delete(cacheKey);
              }
              return null;
            }
            return audioUrl;
          })
          .catch(() => {
            if (this.podcastAudioPrefetch.get(cacheKey) === entry) {
              this.podcastAudioPrefetch.delete(cacheKey);
            }
            return null;
          })
          .finally(() => {
            entry.inFlight = false;
            entry.settled = true;
            if (controller) {
              this._podcastAudioWaiters.delete(controller);
            }
          });
        this.podcastAudioPrefetch.set(cacheKey, entry);
      }

      if (!signal) {
        return entry.promise;
      }

      entry.waiters += 1;
      return raceWithAbort(entry.promise, signal, 'Podcast audio prefetch aborted').finally(() => {
        entry.waiters = Math.max(0, entry.waiters - 1);
        if ((signal.aborted || !isPrefetchOwnerValid()) && entry.waiters === 0) {
          try { entry.controller?.abort?.(); } catch (_) {}
          if (entry.controller) {
            this._podcastAudioWaiters.delete(entry.controller);
          }
          if (this.podcastAudioPrefetch.get(cacheKey) === entry) {
            this.podcastAudioPrefetch.delete(cacheKey);
          }
        }
      });
    }

    prefetchUpcomingPodcastTurns(startIdx, lookahead = 3) {
      if (this.closed) return;
      const turns = this.podcastEpisode?.turns;
      if (!Array.isArray(turns) || turns.length === 0) return;
      const end = Math.min(turns.length, Math.max(0, startIdx) + Math.max(1, lookahead) + 1);
      const genToken = this.podcastGenToken;
      const episodeId = this.podcastEpisode?.episodeId || '';
      for (let i = Math.max(0, startIdx); i < end; i++) {
        this.prefetchPodcastTurnAudio(turns[i], { genToken, episodeId });
      }
    }

    async generatePodcastFromSummary() {
      if (this.closed) return;
      const summaryText = this.getResolvedSummaryForPodcast();
      if (!summaryText) {
        this.cancelPodcastInteraction('Restarting job for summary');
        this.cancelPodcastGeneration('Restarting job for summary', { keepAutoGeneratePending: true });
        this.podcastAutoGeneratePending = true;
        this.mode = 'summary';
        this.startJob({ keepPodcastAutoGenerate: true });
        return;
      }

      this.stopPodcastPlayback();
      this.cancelPodcastInteraction('Podcast episode regenerating');
      this.cancelPodcastGeneration('Podcast episode regenerating');

      const genToken = this.podcastGenToken;
      const targetVideoId = this.videoId;
      const expectedEpisodeId = createPodcastEpisodeId(genToken);
      const cacheAsyncToken = captureCacheAsyncToken(targetVideoId);
      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      this._podcastGenAbortCtrl = abortCtrl;
      const isGenCurrent = () =>
        isAsyncContextMatch(
          {
            genToken,
            videoId: targetVideoId
          },
          {
            closed: this.closed,
            aborted: Boolean(abortCtrl?.signal?.aborted),
            genToken: this.podcastGenToken,
            videoId: this.videoId
          }
        );

      this.podcastSummaryText = summaryText;
      this.podcastGenerating = true;
      this.podcastGeneratingMore = false;
      this.renderBody();

      const hosts = buildDefaultPodcastHosts(this.podcastHostCount, this.podcastHosts);
      this.podcastHosts = hosts;
      const sections = splitSummaryIntoPodcastSections(summaryText, 1400);
      const totalParts = sections.length;
      let episode = null;
      let handedOffToContinuation = false;

      try {
        try {
          const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
          if (keyObj?.key && !String(this.modelId || '').includes('Ask')) {
            const prompt = buildPodcastScriptPartPrompt({
              videoTitle: this.title,
              sectionText: sections[0],
              partIndex: 0,
              totalParts,
              hosts
            });
            const res = await callGeminiRaw(
              this.modelId || CONFIG.defaultModel,
              keyObj.key,
              {
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.7 }
              },
              90000,
              { signal: abortCtrl?.signal || null }
            );
            if (!isGenCurrent()) return;
            const rawText = res?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
            const parsed = parsePodcastScriptResponse(rawText, hosts, {
              episodeTitle: `Podcast: ${this.title}`
            });
            if (parsed.turns.length >= 2) {
              episode = {
                episodeId: expectedEpisodeId,
                title: parsed.title,
                hostCount: hosts.length,
                hosts,
                turns: parsed.turns,
                createdAt: Date.now(),
                isComplete: totalParts === 1,
                generatedParts: 1,
                totalParts
              };
            }
          }
        } catch (err) {
          if (shouldSuppressAsyncWorkflowError(err, isGenCurrent())) {
            return;
          }
          debugWarn('[YTAIS] Gemini podcast part 1 generation fallback:', err);
        }

        if (!isGenCurrent()) return;

        if (!episode) {
          const detPart = buildDeterministicPodcastEpisodePart({
            videoTitle: this.title,
            sectionText: sections[0],
            partIndex: 0,
            totalParts,
            hosts,
            startTurnNumber: 1
          });
          episode = {
            episodeId: expectedEpisodeId,
            title: detPart.title,
            hostCount: hosts.length,
            hosts,
            turns: detPart.turns,
            createdAt: Date.now(),
            isComplete: totalParts === 1,
            generatedParts: 1,
            totalParts
          };
        }

        this.podcastEpisode = episode;
        this.podcastActiveTurnIdx = 0;
        this.podcastGenerating = false;
        this.podcastGeneratingMore = totalParts > 1;
        this.status = 'done';
        writePodcastEpisode(targetVideoId, episode, {
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.commit(true);
        this.renderAll();
        this.prefetchUpcomingPodcastTurns(0, 3);
        announceLive(`Podcast Part 1 ready (${hosts.length} hosts)`);

        if (totalParts > 1) {
          handedOffToContinuation = true;
          Promise.resolve(
            this.continuePodcastGeneration(sections, hosts, genToken, expectedEpisodeId, abortCtrl, cacheAsyncToken)
          ).catch((err) => logAsyncUiError('continuePodcastGeneration', err));
        }
      } finally {
        if (!handedOffToContinuation && this._podcastGenAbortCtrl === abortCtrl) {
          this._podcastGenAbortCtrl = null;
        }
        if (this.podcastGenToken === genToken) {
          this.podcastGenerating = false;
        }
      }
    }

    async continuePodcastGeneration(sections, hosts, genToken, expectedEpisodeId = '', abortCtrl = null, cacheAsyncToken = null) {
      const totalParts = Array.isArray(sections) ? sections.length : 1;
      const targetVideoId = this.videoId;
      const episodeId = expectedEpisodeId || this.podcastEpisode?.episodeId || '';
      const resolvedEpoch = cacheAsyncToken || captureCacheAsyncToken(targetVideoId);
      const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
      const canUseGemini = Boolean(keyObj?.key && !String(this.modelId || '').includes('Ask'));
      const isContCurrent = () =>
        isAsyncContextMatch(
          {
            genToken,
            videoId: targetVideoId,
            episodeId: episodeId || undefined
          },
          {
            closed: this.closed,
            aborted: Boolean(abortCtrl?.signal?.aborted),
            genToken: this.podcastGenToken,
            videoId: this.videoId,
            episodeId: this.podcastEpisode?.episodeId || ''
          }
        );

      try {
        for (let partIdx = 1; partIdx < totalParts; partIdx++) {
          if (!isContCurrent() || !this.podcastEpisode) return;

          let partTurns = null;
          if (canUseGemini) {
            try {
              const prompt = buildPodcastContinuationPrompt({
                videoTitle: this.title,
                sectionText: sections[partIdx],
                partIndex: partIdx,
                totalParts,
                hosts,
                previousTurns: this.podcastEpisode.turns
              });
              const res = await callGeminiRaw(
                this.modelId || CONFIG.defaultModel,
                keyObj.key,
                {
                  contents: [{ role: 'user', parts: [{ text: prompt }] }],
                  generationConfig: { temperature: 0.7 }
                },
                90000,
                { signal: abortCtrl?.signal || null }
              );
              if (!isContCurrent() || !this.podcastEpisode) return;
              const rawText = res?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
              const parsed = parsePodcastScriptResponse(rawText, hosts, {
                episodeTitle: this.podcastEpisode.title
              });
              if (parsed.turns.length >= 1) {
                partTurns = parsed.turns;
              }
            } catch (err) {
              if (shouldSuppressAsyncWorkflowError(err, isContCurrent())) {
                return;
              }
              debugWarn(`[YTAIS] Gemini podcast part ${partIdx + 1} fallback:`, err);
            }
          }

          if (!isContCurrent() || !this.podcastEpisode) return;

          if (!partTurns || partTurns.length === 0) {
            const detPart = buildDeterministicPodcastEpisodePart({
              videoTitle: this.title,
              sectionText: sections[partIdx],
              partIndex: partIdx,
              totalParts,
              hosts,
              startTurnNumber: this.podcastEpisode.turns.length + 1
            });
            partTurns = detPart.turns;
          }

          const prevLen = this.podcastEpisode.turns.length;
          this.podcastEpisode = Object.assign(
            appendPodcastEpisodeTurns(this.podcastEpisode, partTurns, {
              generatedParts: partIdx + 1,
              totalParts
            }),
            episodeId ? { episodeId } : {}
          );
          writePodcastEpisode(targetVideoId, this.podcastEpisode, {
            expectedCacheEpoch: resolvedEpoch.cacheEpoch,
            expectedVideoEpoch: resolvedEpoch.videoEpoch
          });
          this.commit(true);
          this.appendPodcastTurnDom(prevLen);
          this.updatePodcastPlayerDom();
          this.prefetchUpcomingPodcastTurns(this.podcastActiveTurnIdx || 0, 3);
        }
      } finally {
        if (this._podcastGenAbortCtrl === abortCtrl) {
          this._podcastGenAbortCtrl = null;
        }
        if (genToken === this.podcastGenToken) {
          this.podcastGeneratingMore = false;
          if (!this.closed) {
            this.updatePodcastPlayerDom();
          }
        }
      }
    }

    buildPodcastTurnCard(turn, idx, curIdx) {
      const hostMeta = this.podcastHosts.find((hItem) => hItem.name === turn.speaker);
      const accent = turn.isUser ? 'var(--md-sys-color-primary, #3ea6ff)' : hostMeta?.color || '#38bdf8';
      const turnCard = h(
        'div',
        {
          className: `yt-podcast-turn ${idx === curIdx ? 'active' : ''} ${turn.isUser ? 'yt-podcast-turn-user' : ''} ${turn.isResponse ? 'yt-podcast-turn-reply' : ''}`,
          'data-turn-idx': String(idx),
          'data-speaker': turn.speaker,
          onclick: () => {
            if (!turn.isUser) {
              this.podcastActiveTurnIdx = idx;
              this.playPodcastFromTurn(idx);
            }
          }
        }
      );
      const turnHead = h(
        'div',
        { className: 'yt-podcast-turn-head' },
        h(
          'span',
          { className: 'yt-podcast-turn-speaker', style: `color:${accent};` },
          turn.speaker
        ),
        h('span', { className: 'yt-podcast-turn-role' }, turn.role)
      );
      if (typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec)) {
        const tsLabel = formatSecondsToTimestamp(turn.timestampSec);
        turnHead.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'yt-ts-link yt-podcast-ts-jump',
              onclick: (e) => {
                e.stopPropagation();
                this.seekPlayer(turn.timestampSec);
              }
            },
            `[${tsLabel}]`
          )
        );
      }
      const turnBody = h('div', { className: 'yt-podcast-turn-text' }, turn.text);
      turnCard.appendChild(turnHead);
      turnCard.appendChild(turnBody);
      return turnCard;
    }

    appendPodcastTurnDom(fromIdx) {
      if (!this.bodyEl || this.mode !== 'podcast' || !this.podcastEpisode) return;
      const listEl = this.bodyEl.querySelector('.yt-podcast-dialogue-list');
      if (!listEl) return;
      const turns = this.podcastEpisode.turns || [];
      const curIdx = this.podcastActiveTurnIdx || 0;
      for (let i = Math.max(0, fromIdx); i < turns.length; i++) {
        listEl.appendChild(this.buildPodcastTurnCard(turns[i], i, curIdx));
      }
    }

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
            utt.pitch = clampPitch(turn.pitch || 1.0);
            const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
            if (voices.length > 0) {
              const hostIdx = Math.max(0, this.podcastHosts.findIndex((h) => h.name === turn.speaker));
              const enVoices = voices.filter((v) => v.lang?.startsWith('en'));
              const pool = enVoices.length > 0 ? enVoices : voices;
              utt.voice = pool[hostIdx % pool.length];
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
        if (isActive && this.podcastStatus === 'playing') {
          try { card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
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

    buildPodcastStudioView() {
      const wrap = h('div', { className: 'yt-podcast-studio' });
      const resolvedSummary = this.getResolvedSummaryForPodcast();

      // 1. Setup & Host Configuration Card
      const setupCard = h('div', { className: 'yt-podcast-setup-card' });
      const setupTop = h('div', { className: 'yt-podcast-setup-top' });
      const heading = h(
        'div',
        { className: 'yt-podcast-heading' },
        h('div', { className: 'yt-podcast-title' }, 'Audio Overview · Interactive Podcast'),
        h(
          'div',
          { className: 'yt-podcast-subtitle' },
          resolvedSummary
            ? `Grounded in summary (${this.podcastHostCount} AI hosts · Ask via text or voice)`
            : 'Generate a video summary first, or click below to summarize & create your podcast.'
        )
      );

      const hostControls = h('div', { className: 'yt-podcast-host-controls' });
      hostControls.appendChild(h('label', { className: 'yt-podcast-host-label', for: `yt-pod-hosts-${this.videoId}` }, 'Hosts:'));

      const minusBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-podcast-count-btn yt-podcast-count-minus',
          title: 'Decrease number of hosts',
          disabled: this.podcastHostCount <= 2 || this.podcastGenerating,
          onclick: () => this.setPodcastHostCount(this.podcastHostCount - 1)
        },
        '−'
      );

      const countSel = h(
        'select',
        {
          id: `yt-pod-hosts-${this.videoId}`,
          className: 'yt-select yt-podcast-host-count-select',
          'aria-label': 'Number of podcast hosts',
          disabled: this.podcastGenerating,
          onchange: (e) => this.setPodcastHostCount(e.target.value)
        },
        ...[2, 3, 4, 5, 6].map((n) =>
          h('option', { value: String(n), selected: this.podcastHostCount === n }, `${n} Hosts`)
        )
      );

      const plusBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-podcast-count-btn yt-podcast-count-plus',
          title: 'Increase number of hosts',
          disabled: this.podcastHostCount >= (CONFIG.podcastMaxHosts || 6) || this.podcastGenerating,
          onclick: () => this.setPodcastHostCount(this.podcastHostCount + 1)
        },
        '+'
      );

      const genBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-primary-btn yt-podcast-generate-btn',
          disabled: this.podcastGenerating,
          onclick: () => this.generatePodcastFromSummary()
        },
        this.podcastGenerating
          ? 'Generating Podcast…'
          : !resolvedSummary
          ? 'Summarize & Generate Podcast'
          : this.podcastEpisode
          ? 'Regenerate Podcast'
          : 'Generate Podcast'
      );

      hostControls.appendChild(minusBtn);
      hostControls.appendChild(countSel);
      hostControls.appendChild(plusBtn);
      hostControls.appendChild(genBtn);
      setupTop.appendChild(heading);
      setupTop.appendChild(hostControls);
      setupCard.appendChild(setupTop);

      // Host Roster Grid
      const rosterGrid = h('div', { className: 'yt-podcast-hosts-grid' });
      this.podcastHosts.forEach((host, idx) => {
        const chip = h(
          'div',
          {
            className: 'yt-podcast-host-card',
            'data-host-name': host.name
          },
          h(
            'span',
            {
              className: 'yt-podcast-host-avatar',
              style: `background:${host.color}22;color:${host.color};border-color:${host.color}55;`
            },
            host.name.slice(0, 1).toUpperCase()
          ),
          h(
            'div',
            { className: 'yt-podcast-host-meta' },
            h('input', {
              type: 'text',
              className: 'yt-podcast-host-name-input',
              value: host.name,
              'aria-label': `Host ${idx + 1} name`,
              onchange: (e) => this.updatePodcastHostField(idx, 'name', e.target.value)
            }),
            h('div', { className: 'yt-podcast-host-role' }, host.role)
          ),
          h(
            'select',
            {
              className: 'yt-select yt-podcast-host-voice-select',
              'aria-label': `${host.name} voice`,
              onchange: (e) => this.updatePodcastHostField(idx, 'voiceName', e.target.value)
            },
            ...CONFIG.aiVoices.map((v) =>
              h('option', { value: v.voiceName, selected: host.voiceName === v.voiceName }, v.voiceName)
            )
          )
        );
        rosterGrid.appendChild(chip);
      });
      setupCard.appendChild(rosterGrid);
      wrap.appendChild(setupCard);

      if (this.podcastGenerating) {
        const loadingCard = h(
          'div',
          { className: 'yt-loading-view' },
          h('div', { className: 'yt-big-spinner' }),
          h('div', { className: 'yt-loading-text' }, `Composing ${this.podcastHostCount}-host podcast script…`)
        );
        wrap.appendChild(loadingCard);
        return wrap;
      }

      if (!this.podcastEpisode || !Array.isArray(this.podcastEpisode.turns) || this.podcastEpisode.turns.length === 0) {
        const emptyCard = h(
          'div',
          { className: 'yt-podcast-empty' },
          resolvedSummary
            ? `Choose 2 to 6 hosts above and click "Generate Podcast" to turn this video's summary into an interactive roundtable.`
            : `No summary cached for this video yet. Click "Summarize & Generate Podcast" to summarize the video and start the show.`
        );
        wrap.appendChild(emptyCard);
        return wrap;
      }

      // 2. Player Controls Card
      const ep = this.podcastEpisode;
      const curIdx = Math.max(0, Math.min(ep.turns.length - 1, this.podcastActiveTurnIdx || 0));
      const curTurn = ep.turns[curIdx];
      const playerCard = h('div', { className: 'yt-podcast-player-card' });

      const partSuffix =
        ep.totalParts > 1 && !ep.isComplete
          ? ` · Part ${ep.generatedParts || 1}/${ep.totalParts} (generating next part…)`
          : ep.totalParts > 1
            ? ` · Full summary (${ep.totalParts} parts)`
            : '';

      const playerInfo = h(
        'div',
        { className: 'yt-podcast-player-info' },
        h('div', { className: 'yt-podcast-ep-title' }, ep.title || `Podcast: ${this.title}`),
        h(
          'div',
          { className: 'yt-podcast-now-playing' },
          `Turn ${curIdx + 1} of ${ep.turns.length} · ${curTurn.speaker} (${curTurn.role})${partSuffix}`
        ),
        h(
          'div',
          {
            className: 'yt-podcast-gen-badge',
            style: ep.totalParts > 1 && !ep.isComplete ? 'display:inline-flex;' : 'display:none;'
          },
          ep.totalParts > 1 && !ep.isComplete
            ? `Live: Part ${ep.generatedParts || 1} of ${ep.totalParts} ready`
            : ''
        )
      );

      const controlsRow = h('div', { className: 'yt-podcast-player-controls' });
      const prevBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-tts-btn yt-podcast-prev-btn',
          title: 'Previous speaker turn',
          onclick: () => this.stepPodcastTurn(-1)
        },
        iconRewind(14),
        h('span', {}, 'Prev')
      );
      const playBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-tts-btn yt-podcast-play-btn ${this.podcastStatus === 'playing' ? 'active' : ''}`,
          onclick: () => this.togglePodcastPlayback()
        },
        this.podcastStatus === 'playing' ? iconPause(14) : iconPlay(14),
        h('span', {}, this.podcastStatus === 'playing' ? 'Pause' : this.podcastStatus === 'paused' ? 'Resume' : 'Play Episode')
      );
      const nextBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-tts-btn yt-podcast-next-btn',
          title: 'Next speaker turn',
          onclick: () => this.stepPodcastTurn(1)
        },
        iconSkip(14),
        h('span', {}, 'Next')
      );
      const stopBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-tts-btn yt-podcast-stop-btn',
          title: 'Stop podcast playback',
          onclick: () => this.stopPodcastPlayback()
        },
        iconStop(14)
      );
      const speedSel = h(
        'select',
        {
          className: 'yt-select yt-podcast-speed-select',
          'aria-label': 'Podcast playback speed',
          onchange: (e) => {
            this.podcastRate = parseFloat(e.target.value) || 1.0;
            if (this.podcastAudioEl) this.podcastAudioEl.playbackRate = this.podcastRate;
          }
        },
        ...[0.75, 1.0, 1.25, 1.5, 2.0].map((r) =>
          h('option', { value: String(r), selected: Math.abs((this.podcastRate || 1) - r) < 0.05 }, `${r}x`)
        )
      );

      controlsRow.appendChild(prevBtn);
      controlsRow.appendChild(playBtn);
      controlsRow.appendChild(nextBtn);
      controlsRow.appendChild(stopBtn);
      controlsRow.appendChild(speedSel);
      playerCard.appendChild(playerInfo);
      playerCard.appendChild(controlsRow);
      wrap.appendChild(playerCard);

      // 3. NotebookLM-Style "Join / Ask Hosts" Interactive Bar (Text + Voice)
      const qaBar = h('div', { className: 'yt-podcast-qa-bar' });
      const qaInput = h('input', {
        type: 'text',
        className: 'yt-podcast-qa-input',
        value: this.podcastQaDraft || '',
        placeholder: 'Ask or interrupt the hosts (type or use mic)…',
        disabled: this.podcastInteracting,
        oninput: (e) => {
          this.podcastQaDraft = e.target.value;
        },
        onkeydown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this.submitPodcastInteraction(qaInput.value, { isVoice: false });
          }
        }
      });
      const podVoiceCap = resolveVoiceInputCapability({
        engine: getVoiceInputEngine(),
        hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
      });
      const micBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-composer-mic-btn yt-podcast-mic-btn ${this._podcastListening ? 'yt-mic-recording' : ''} ${!podVoiceCap.available ? 'yt-mic-unavailable' : ''}`,
          title: this._podcastListening ? 'Listening to your question… Click to stop' : podVoiceCap.buttonTitle,
          'aria-label': 'Voice question to podcast hosts',
          'aria-disabled': !podVoiceCap.available ? 'true' : 'false',
          'data-voice-available': podVoiceCap.available ? 'true' : 'false',
          'data-voice-reason': podVoiceCap.reason,
          disabled: this.podcastInteracting,
          onclick: () => this.togglePodcastVoiceInput(micBtn, qaInput)
        },
        iconMic(14)
      );
      const askBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-primary-btn yt-podcast-ask-btn',
          disabled: this.podcastInteracting,
          onclick: () => this.submitPodcastInteraction(qaInput.value, { isVoice: false })
        },
        this.podcastInteracting ? 'Hosts replying…' : 'Ask Hosts'
      );
      qaBar.appendChild(qaInput);
      qaBar.appendChild(micBtn);
      qaBar.appendChild(askBtn);
      wrap.appendChild(qaBar);

      // 4. Dialogue Script & Interactive Q&A Feed
      const dialogueList = h('div', { className: 'yt-podcast-dialogue-list' });
      ep.turns.forEach((turn, idx) => {
        dialogueList.appendChild(this.buildPodcastTurnCard(turn, idx, curIdx));
      });
      wrap.appendChild(dialogueList);

      return wrap;
    }

