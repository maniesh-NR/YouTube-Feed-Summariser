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
        if (field === 'pitch') {
          const p = typeof value === 'number' ? value : parseFloat(value);
          return Number.isFinite(p) ? Object.assign({}, hItem, { pitch: Math.max(0.6, Math.min(1.4, Math.round(p * 100) / 100)) }) : hItem;
        }
        if (field === 'role') {
          const cleanRole = String(value || '').trim().slice(0, 48);
          return cleanRole ? Object.assign({}, hItem, { role: cleanRole }) : hItem;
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
