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
