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

