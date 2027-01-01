    syncHeaderTitleDom() {
      if (this.title && this.title !== this._lastHeaderDisplayTitle) {
        if (this.titleDisplayMode === 'ai' && this.aiTitle && this.title !== this.aiTitle) {
          this.aiTitle = this.title;
        } else if (this.title !== this.aiTitle) {
          this.originalTitle = this.title;
        }
      }
      const rawAi = this.aiTitle || getCachedAltTitle(this.videoId) || '';
      const resolvedAi = rawAi ? applyAiMadePrefix(rawAi, false) : rawAi;
      if (resolvedAi && resolvedAi !== this.aiTitle) this.aiTitle = resolvedAi;
      const state = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: resolvedAi,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });
      this._lastHeaderDisplayTitle = state.displayTitle;
      this.title = state.displayTitle;
      const linkEl = this.windowBox?.querySelector('.yt-win-title-link, .yt-win-title');
      if (linkEl) {
        linkEl.textContent = state.displayTitle;
        linkEl.title = safeWatchUrl(this.videoId)
          ? `${state.displayTitle} (Open video in new tab)`
          : state.displayTitle;
      }
      const switchBtn = this.windowBox?.querySelector('.yt-win-title-switch-btn');
      if (switchBtn) {
        clearEl(switchBtn);
        switchBtn.appendChild(iconSync(13));
        const label = this.titleSwitching ? '…' : state.mode === 'ai' ? 'Orig' : 'AI';
        switchBtn.appendChild(h('span', {}, label));
        switchBtn.classList.toggle('active-ai', state.mode === 'ai');
        switchBtn.disabled = Boolean(this.titleSwitching);
        switchBtn.title = state.mode === 'ai'
          ? `Showing AI descriptive title — click to switch to original: "${this.originalTitle}"`
          : state.hasAiTitle
            ? `Showing original title — click to switch to AI title: "${this.aiTitle}"`
            : 'Showing original title — click to generate and switch to AI descriptive title';
      }
      const regenBtn = this.windowBox?.querySelector('.yt-win-title-regen-btn');
      if (regenBtn) {
        regenBtn.disabled = Boolean(this.titleSwitching);
        regenBtn.classList.toggle('loading', Boolean(this.titleSwitching));
      }
      this.renderDockTab();
    }

    async regenerateHeaderTitle() {
      if (this.closed || !this.videoId) return null;
      const targetVideoId = this.videoId;
      const opSeq = (this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1);
      const isHeaderOpCurrent = () =>
        Boolean(!this.closed && this.videoId === targetVideoId && this._headerTitleOpSeq === opSeq);

      deleteCachedAltTitle(targetVideoId);
      invalidateFrameSelectionCacheForVideo(targetVideoId);
      this._regenTitleSeq = (this._regenTitleSeq || 0) + 1;
      this.aiTitle = '';
      this.titleSwitching = true;
      this.syncHeaderTitleDom();
      try {
        const gen = await generateAlternativeTitle(targetVideoId, this.originalTitle, {
          bypassCache: true,
          variantIndex: this._regenTitleSeq
        });
        if (!isHeaderOpCurrent()) return null;
        if (gen) {
          this.aiTitle = gen;
          this.titleDisplayMode = 'ai';
          this.commit(true);
          if (typeof document !== 'undefined') {
            document.querySelectorAll(`[data-ytais-video-id="${targetVideoId}"]`).forEach((card) => {
              if (card.dataset?.ytaisVideoId !== targetVideoId) return;
              card._aiTitle = gen;
              const titleEl = typeof getCardTitleElement === 'function' ? getCardTitleElement(card) : null;
              if (titleEl && card._currentTitleMode === 'ai' && typeof setCardTitleText === 'function') {
                setCardTitleText(card, titleEl, gen);
              }
            });
          }
          announceLive('Regenerated AI video title');
          return gen;
        } else {
          showGlobalToast('AI title unavailable — summarize video or add an API key first');
        }
      } catch (err) {
        if (!isHeaderOpCurrent()) return null;
        if (!isAbortError(err)) {
          showGlobalToast('Could not regenerate AI title right now');
        }
      } finally {
        if (this._headerTitleOpSeq === opSeq) {
          this.titleSwitching = false;
          if (!this.closed) this.syncHeaderTitleDom();
        }
      }
      return null;
    }

    async toggleHeaderTitleMode() {
      if (this.closed || !this.videoId) return;
      const targetVideoId = this.videoId;
      const cachedAi = this.aiTitle || getCachedAltTitle(targetVideoId) || '';
      if (cachedAi && !this.aiTitle) this.aiTitle = cachedAi;

      const cur = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: this.aiTitle,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });

      if (cur.mode === 'ai') {
        this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
        this.titleSwitching = false;
        this.titleDisplayMode = 'original';
        this.syncHeaderTitleDom();
        this.commit(true);
        return;
      }

      if (this.aiTitle) {
        this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
        this.titleSwitching = false;
        this.titleDisplayMode = 'ai';
        this.syncHeaderTitleDom();
        this.commit(true);
        return;
      }

      const opSeq = (this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1);
      const isHeaderOpCurrent = () =>
        Boolean(!this.closed && this.videoId === targetVideoId && this._headerTitleOpSeq === opSeq);

      this.titleSwitching = true;
      this.syncHeaderTitleDom();
      try {
        const gen = await generateAlternativeTitle(targetVideoId, this.originalTitle);
        if (!isHeaderOpCurrent()) return;
        if (gen) {
          this.aiTitle = gen;
          this.titleDisplayMode = 'ai';
          this.commit(true);
        } else {
          showGlobalToast('AI title unavailable — summarize video or add an API key first');
        }
      } catch (err) {
        if (!isHeaderOpCurrent()) return;
        if (!isAbortError(err)) {
          showGlobalToast('Could not generate AI title right now');
        }
      } finally {
        if (this._headerTitleOpSeq === opSeq) {
          this.titleSwitching = false;
          if (!this.closed) this.syncHeaderTitleDom();
        }
      }
    }

