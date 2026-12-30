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
      const isInteractive = !turn.isUser;
      const isActive = idx === curIdx;
      const tsSuffix =
        typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec)
          ? ` at ${formatSecondsToTimestamp(turn.timestampSec)}`
          : '';
      const turnAttrs = {
        className: `yt-podcast-turn ${isActive ? 'active' : ''} ${turn.isUser ? 'yt-podcast-turn-user' : ''} ${turn.isResponse ? 'yt-podcast-turn-reply' : ''}`,
        'data-turn-idx': String(idx),
        'data-speaker': turn.speaker,
        'aria-current': isActive ? 'true' : null
      };
      if (isInteractive) {
        turnAttrs.role = 'button';
        turnAttrs.tabindex = '0';
        turnAttrs['aria-label'] = `Play turn ${idx + 1} by ${turn.speaker}${tsSuffix}`;
        turnAttrs.onclick = () => {
          this.podcastActiveTurnIdx = idx;
          this.playPodcastFromTurn(idx);
        };
        turnAttrs.onkeydown = (e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.podcastActiveTurnIdx = idx;
            this.playPodcastFromTurn(idx);
          }
        };
      }
      const turnCard = h('div', turnAttrs);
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
              'aria-label': `Jump video to ${tsLabel}`,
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

    buildPodcastTurnFilterEmptyEl() {
      const resetBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-podcast-export-btn',
          onclick: () => {
            this.podcastTurnSearchQuery = '';
            this.podcastSpeakerFilter = 'all';
            const inputEl = this.bodyEl?.querySelector('.yt-podcast-search-input');
            if (inputEl) inputEl.value = '';
            const selectEl = this.bodyEl?.querySelector('.yt-podcast-speaker-filter');
            if (selectEl) selectEl.value = 'all';
            this.refreshPodcastDialogueList();
            if (inputEl && typeof inputEl.focus === 'function') {
              try { inputEl.focus(); } catch (_) {}
            }
          }
        },
        'Reset filters'
      );
      return h(
        'div',
        { className: 'yt-podcast-search-empty', role: 'status' },
        h('div', {}, 'No dialogue turns match your current search or speaker filter.'),
        resetBtn
      );
    }

    getFilteredPodcastTurnsState() {
      const turns = Array.isArray(this.podcastEpisode?.turns) ? this.podcastEpisode.turns : [];
      const query = this.podcastTurnSearchQuery || '';
      const speaker = this.podcastSpeakerFilter || 'all';
      return filterPodcastEpisodeTurns(turns, { query, speaker });
    }

    syncPodcastSearchMeta(filterState) {
      if (!this.bodyEl) return;
      const countEl = this.bodyEl.querySelector('.yt-podcast-search-count');
      if (countEl) {
        countEl.textContent = filterState.hasActiveFilter
          ? `${filterState.matchCount} of ${filterState.totalCount}`
          : `${filterState.totalCount} turn${filterState.totalCount === 1 ? '' : 's'}`;
      }
      const clearBtn = this.bodyEl.querySelector('.yt-podcast-search-clear');
      if (clearBtn) {
        clearBtn.style.display = this.podcastTurnSearchQuery ? 'inline-flex' : 'none';
      }
    }

    refreshPodcastDialogueList() {
      if (!this.bodyEl || this.mode !== 'podcast' || !this.podcastEpisode) return;
      const listEl = this.bodyEl.querySelector('.yt-podcast-dialogue-list');
      if (!listEl) return;
      const filterState = this.getFilteredPodcastTurnsState();
      this.syncPodcastSearchMeta(filterState);
      clearEl(listEl);
      if (filterState.matches.length === 0) {
        listEl.appendChild(this.buildPodcastTurnFilterEmptyEl());
        return;
      }
      const curIdx = this.podcastActiveTurnIdx || 0;
      filterState.matches.forEach(({ turn, index }) => {
        listEl.appendChild(this.buildPodcastTurnCard(turn, index, curIdx));
      });
    }

    appendPodcastTurnDom(fromIdx) {
      if (!this.bodyEl || this.mode !== 'podcast' || !this.podcastEpisode) return;
      const listEl = this.bodyEl.querySelector('.yt-podcast-dialogue-list');
      if (!listEl) return;
      const filterState = this.getFilteredPodcastTurnsState();
      this.syncPodcastSearchMeta(filterState);
      const startIdx = Math.max(0, fromIdx);
      const newMatches = filterState.matches.filter((m) => m.index >= startIdx);
      if (newMatches.length === 0) return;
      const emptyEl = listEl.querySelector('.yt-podcast-search-empty');
      if (emptyEl && typeof emptyEl.remove === 'function') emptyEl.remove();
      const curIdx = this.podcastActiveTurnIdx || 0;
      newMatches.forEach(({ turn, index }) => {
        listEl.appendChild(this.buildPodcastTurnCard(turn, index, curIdx));
      });
    }

    async exportPodcastScript(format = 'md') {
      if (!this.podcastEpisode || !Array.isArray(this.podcastEpisode.turns) || this.podcastEpisode.turns.length === 0) {
        this.showTtsFeedback('Generate a podcast episode first to export');
        return;
      }
      const meta = {
        videoId: this.videoId || '',
        videoTitle: this.title || this.podcastEpisode.title || 'Podcast Episode',
        channel: this.channel || ''
      };
      const isJson = format === 'json';
      const payload = isJson
        ? formatPodcastEpisodeJson(this.podcastEpisode, meta)
        : formatPodcastEpisodeMarkdown(this.podcastEpisode, meta);
      const filename = buildPodcastExportFilename(meta.videoTitle, isJson ? 'json' : 'md');

      if (format === 'copy') {
        let copied = false;
        if (typeof GM_setClipboard === 'function') {
          try {
            GM_setClipboard(payload, 'text');
            copied = true;
          } catch (_) {}
        }
        if (!copied && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(payload);
            copied = true;
          } catch (_) {}
        }
        const msg = copied ? 'Podcast script copied (Markdown)' : 'Copy unavailable — try Download .md';
        this.showTtsFeedback(msg);
        announceLive(msg);
        return;
      }

      try {
        const mime = isJson ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8';
        const blob = new Blob([payload], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => {
          try { URL.revokeObjectURL(url); } catch (_) {}
        }, 1500);
        const msg = `Exported ${filename}`;
        this.showTtsFeedback(msg);
        announceLive(msg);
      } catch (_) {
        this.showTtsFeedback('Could not download podcast script');
      }
    }