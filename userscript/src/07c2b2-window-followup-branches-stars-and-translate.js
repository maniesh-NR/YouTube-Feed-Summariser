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
