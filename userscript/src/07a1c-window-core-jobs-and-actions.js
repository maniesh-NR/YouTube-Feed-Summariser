    onDone(expectedJob = null) {
      if (this.closed) return;
      if (expectedJob && (expectedJob.cancelled || expectedJob.abortController?.signal?.aborted || this.currentJob !== expectedJob)) {
        return;
      }
      this.status = 'done';
      this.busy = false;
      this.errMsg = '';
      this.phase = '';
      if (maximizedWindow !== this || document.hidden) {
        this.unread = true;
      }
      // Save to cache before committing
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
        fact: this.fact,
        chapters: this.chapters || []
      }, this.getSummaryPersona(), {
        expectedCacheEpoch: expectedJob?.cacheEpoch,
        expectedVideoEpoch: expectedJob?.videoEpoch
      });
      this.commit(false);
      this.renderAll();
      this.updateTtsUI();
      updateDockHistoryTab();

      // Trigger automatic fact check if requested and autoFactCheck setting is enabled
      if (
        !this.closed &&
        normalizeAutoFactCheckSetting(this.opts?.autoFactCheck) &&
        (this.opts.fc || this.opts.src) &&
        this.mode === 'summary' &&
        !this.fact
      ) {
        Promise.resolve(this.runFactCheck()).catch((err) => logAsyncUiError('runFactCheck(onDone)', err));
      }

      // If user initiated "Summarize & Generate Podcast", auto-build podcast once summary arrives
      if (!this.closed && this.podcastAutoGeneratePending && this.text) {
        this.podcastAutoGeneratePending = false;
        this.podcastSummaryText = this.text;
        this.mode = 'podcast';
        this.renderAll();
        Promise.resolve(this.generatePodcastFromSummary()).catch((err) =>
          logAsyncUiError('generatePodcastFromSummary(onDone)', err)
        );
      }
    }

    cancelFactCheck(reason = 'Fact-check cancelled') {
      this._factCheckOpSeq = (this._factCheckOpSeq || 0) + 1;
      this._factCheckActiveCtx = null;
      if (this._factCheckAbortCtrl) {
        try {
          this._factCheckAbortCtrl.abort(createAbortError(reason));
        } catch (_) {
          try { this._factCheckAbortCtrl.abort(); } catch (__) {}
        }
        this._factCheckAbortCtrl = null;
      }
      if (this.factStatus === 'loading') {
        this.factStatus = this.fact ? 'done' : 'idle';
      }
    }

    cancelTranslation(reason = 'Translation cancelled', { clearResult = false } = {}) {
      this._translateOpSeq = (this._translateOpSeq || 0) + 1;
      if (this._translateAbortCtrl) {
        try {
          this._translateAbortCtrl.abort(createAbortError(reason));
        } catch (_) {
          try { this._translateAbortCtrl.abort(); } catch (__) {}
        }
        this._translateAbortCtrl = null;
      }
      this.translating = false;
      this._translatingTargetLang = '';
      this.translateError = '';
      if (clearResult) {
        this.translatedText = '';
        this.translatedLang = '';
        this.translationActive = false;
      }
    }

    cancelAllSecondaryAsyncWorkflows(reason = 'Workflow cancelled', { includePodcast = true, keepPodcastAutoGenerate = false } = {}) {
      this.cancelFactCheck(reason);
      this.cancelTranslation(reason, { clearResult: true });
      if (includePodcast) {
        if (typeof this.cancelPodcastGeneration === 'function') {
          this.cancelPodcastGeneration(reason, { keepAutoGeneratePending: keepPodcastAutoGenerate });
        }
        if (typeof this.cancelPodcastInteraction === 'function') {
          this.cancelPodcastInteraction(reason);
        }
      }
    }

    async runFactCheck() {
      if (this.closed || !this.text || this.mode !== 'summary') return;
      const expectedCtx = {
        videoId: this.videoId,
        mode: this.mode,
        source: this.source,
        sourceText: this.text,
        persona: this.getSummaryPersona()
      };
      if (
        this.factStatus === 'loading' &&
        isAsyncContextMatch(this._factCheckActiveCtx, {
          closed: this.closed,
          videoId: this.videoId,
          mode: this.mode,
          source: this.source,
          sourceText: this.text,
          persona: this.getSummaryPersona()
        })
      ) {
        return;
      }

      const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
      if (!keyObj || !keyObj.key) {
        this.cancelFactCheck('Missing API key');
        this.factStatus = 'error';
        this.factError = 'No Gemini API key configured — add an API key to run Fact-Check & Google Search verification.';
        this.renderBody();
        return;
      }

      this.cancelFactCheck('Superseded by newer fact-check');
      const opSeq = (this._factCheckOpSeq = (this._factCheckOpSeq || 0) + 1);
      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      this._factCheckAbortCtrl = abortCtrl;
      this._factCheckActiveCtx = Object.assign({ opSeq }, expectedCtx);
      const isFactCheckCurrent = () =>
        isAsyncContextMatch(
          Object.assign({ opSeq }, expectedCtx),
          {
            closed: this.closed,
            aborted: Boolean(abortCtrl?.signal?.aborted),
            opSeq: this._factCheckOpSeq,
            videoId: this.videoId,
            mode: this.mode,
            source: this.source,
            sourceText: this.text,
            persona: this.getSummaryPersona()
          }
        );

      this.factStatus = 'loading';
      this.factError = '';
      this.renderBody();

      const cacheAsyncToken = captureCacheAsyncToken(expectedCtx.videoId);
      try {
        const factRes = await runFactCheckPass(this, expectedCtx.sourceText, {
          keyObj,
          signal: abortCtrl?.signal || null
        });
        if (!isFactCheckCurrent()) return;
        this.fact = factRes;
        this.factStatus = 'done';
        this.factError = '';
        if (factRes?.fallbackFrom && factRes?.model && factRes.fallbackFrom !== factRes.model) {
          const msg = `ℹ Fact-check model ${factRes.fallbackFrom} unavailable — automatically stepped down to ${factRes.model}.`;
          if (!this.notes.includes(msg)) this.notes.push(msg);
        }
        writeCache(expectedCtx.videoId, expectedCtx.mode, expectedCtx.source, {
          videoId: expectedCtx.videoId,
          title: this.title,
          gen: this.opts.gen,
          text: expectedCtx.sourceText,
          sources: this.sources,
          notes: this.notes,
          model: this.modelId,
          usedOpts: this.opts,
          turns: this.turns,
          images: this.images,
          fact: this.fact,
          chapters: this.chapters || []
        }, expectedCtx.persona, {
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.commit(true);
        this.renderBody();
        updateDockHistoryTab();
      } catch (err) {
        if (shouldSuppressAsyncWorkflowError(err, isFactCheckCurrent())) {
          return;
        }
        this.factStatus = 'error';
        this.factError = err?.message || 'Fact-check request failed across available models.';
        debugWarn('[YTAIS] Fact check failed:', err);
        this.renderBody();
      } finally {
        if (this._factCheckAbortCtrl === abortCtrl) {
          this._factCheckAbortCtrl = null;
        }
        if (this._factCheckOpSeq === opSeq) {
          this._factCheckActiveCtx = null;
          if (this.factStatus === 'loading') {
            this.factStatus = this.fact ? 'done' : 'idle';
          }
        }
      }
    }

    startJob(options = {}) {
      this.stopTts();
      this.stopVoiceRecognition();
      this.stopPodcastVoiceRecognition();
      this.cancelInFlightFollowUps('Job restarted');
      this.cancelAllSecondaryAsyncWorkflows('Job restarted', {
        includePodcast: true,
        keepPodcastAutoGenerate: Boolean(options?.keepPodcastAutoGenerate)
      });
      if (this.currentJob) {
        this.currentJob.abort();
      }
      const cacheToken = captureCacheAsyncToken(this.videoId);
      const job = {
        id: Math.random().toString(36).slice(2),
        cacheEpoch: cacheToken.cacheEpoch,
        videoEpoch: cacheToken.videoEpoch,
        cancelled: false,
        abortController: new AbortController(),
        abort() {
          this.cancelled = true;
          this.abortController.abort();
        }
      };
      this.currentJob = job;
      Promise.resolve(produce(this, job)).catch((err) => logAsyncUiError('produce', err));
    }
