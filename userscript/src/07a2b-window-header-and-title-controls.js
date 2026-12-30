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

    buildHeader() {
      const header = h('div', { className: 'yt-win-header', title: 'Drag header to move window' });
      const titleCol = h('div', { className: 'yt-win-title-col' });
      const titleRow = h('div', { className: 'yt-win-title-row' });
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
      const titleState = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: resolvedAi,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });
      this._lastHeaderDisplayTitle = titleState.displayTitle;
      this.title = titleState.displayTitle;
      const safeTitleWatchUrl = safeWatchUrl(this.videoId);
      const titleEl = safeTitleWatchUrl
        ? h(
            'a',
            {
              className: 'yt-win-title yt-win-title-link',
              href: safeTitleWatchUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              title: `${titleState.displayTitle} (Open video in new tab)`
            },
            titleState.displayTitle
          )
        : h(
            'span',
            {
              className: 'yt-win-title',
              title: titleState.displayTitle
            },
            titleState.displayTitle
          );
      const titleSwitchBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-win-title-switch-btn ${titleState.mode === 'ai' ? 'active-ai' : ''}`,
          'aria-label': titleState.mode === 'ai' ? 'Switch to original video title' : 'Switch to AI-generated title',
          title:
            titleState.mode === 'ai'
              ? `Showing AI title — click for original: "${this.originalTitle}"`
              : titleState.hasAiTitle
                ? `Showing original title — click for AI: "${this.aiTitle}"`
                : 'Generate & switch to AI descriptive title',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.toggleHeaderTitleMode();
          }
        },
        iconSync(13),
        h('span', {}, this.titleSwitching ? '…' : titleState.mode === 'ai' ? 'Orig' : 'AI')
      );
      const titleRegenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-win-title-regen-btn',
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.regenerateHeaderTitle();
          }
        },
        iconRefresh(13)
      );
      const statusLine = h('div', { className: 'yt-win-status-line' });
      this.statusLineEl = statusLine;
      const headerTtsProgressFill = h('div', { className: 'yt-header-tts-progress-fill', style: 'width:0%;' });
      const headerTtsProgressBar = h(
        'div',
        {
          className: 'yt-header-tts-progress-track',
          role: 'progressbar',
          'aria-label': 'Translated transcript TTS progress',
          'aria-valuemin': '0',
          'aria-valuemax': '0',
          'aria-valuenow': '0'
        },
        headerTtsProgressFill
      );
      const headerTtsProgressLabel = h('span', { className: 'yt-header-tts-progress-label' }, '0/0');
      const headerTtsProgressWrap = h(
        'div',
        {
          className: 'yt-header-tts-progress',
          style: 'display:none;',
          'data-testid': 'header-translated-tts-progress'
        },
        headerTtsProgressBar,
        headerTtsProgressLabel
      );
      this.headerTtsProgressWrap = headerTtsProgressWrap;
      this.headerTtsProgressBarEl = headerTtsProgressBar;
      this.headerTtsProgressFillEl = headerTtsProgressFill;
      this.headerTtsProgressLabelEl = headerTtsProgressLabel;
      titleRow.appendChild(titleEl);
      titleRow.appendChild(titleSwitchBtn);
      titleRow.appendChild(titleRegenBtn);
      titleCol.appendChild(titleRow);
      titleCol.appendChild(statusLine);
      titleCol.appendChild(headerTtsProgressWrap);

      const btnGroup = h('div', { className: 'yt-win-header-btns' });

      const readabilityBtn = h(
        'button',
        {
          className: `yt-win-btn yt-win-readability-btn ${this.readabilityMode ? 'active' : ''}`,
          title: this.readabilityMode
            ? 'Exit Readability Mode (Return to standard interactive view)'
            : 'Readability Mode (Clean, centered distraction-free reader)',
          onclick: () => this.toggleReadability()
        },
        iconBook(18)
      );
      this.headerReadabilityBtn = readabilityBtn;

      const settingsBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-settings-btn',
          title: 'Settings, Theme & Typography Formatting',
          'aria-label': 'Settings',
          onclick: (e) => {
            e.stopPropagation();
            openSettingsDialog(() => this.renderAll());
          }
        },
        iconGear(18)
      );

      const exportBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-export-btn yt-win-secondary-btn',
          title: 'Export summary / transcript (.txt, .pdf, or .json)',
          onclick: (e) => {
            e.stopPropagation();
            this.openExportMenu(exportBtn);
          }
        },
        iconExport(18)
      );

      const historyBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-history-btn yt-win-secondary-btn',
          title: 'Browse previous summaries (History)',
          onclick: () => openHistoryDialog()
        },
        iconHistory(18)
      );

      const copyUrlBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-copy-btn yt-win-secondary-btn',
          title: 'Copy video URL',
          onclick: () => {
            const videoUrl = safeWatchUrl(this.videoId);
            if (!videoUrl) return;
            copyTextSafely(videoUrl);
            copyUrlBtn.classList.add('copied');
            clearEl(copyUrlBtn);
            copyUrlBtn.appendChild(iconCheck(18));
            copyUrlBtn.title = 'Copied video URL!';
            setTimeout(() => {
              copyUrlBtn.classList.remove('copied');
              clearEl(copyUrlBtn);
              copyUrlBtn.appendChild(iconCopy(18));
              copyUrlBtn.title = 'Copy video URL';
            }, 1800);
          }
        },
        iconCopy(18)
      );

      const openUrlBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-open-btn yt-win-secondary-btn',
          title: 'Open video in new tab',
          onclick: () => {
            openSafeExternalWindow(window, safeWatchUrl(this.videoId));
          }
        },
        iconExternal(18)
      );

      const overflowBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-overflow-btn',
          title: 'More actions',
          'aria-label': 'More window actions',
          onclick: (e) => {
            e.stopPropagation();
            this.openHeaderOverflowMenu(overflowBtn);
          }
        },
        iconMoreVert(18)
      );

      const minBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-min-btn',
          title: 'Minimize (Esc)',
          onclick: () => this.minimize()
        },
        iconMinimize(20)
      );
      const closeBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-close-btn',
          title: 'Close window',
          onclick: () => this.close()
        },
        iconClose(20)
      );

      btnGroup.appendChild(readabilityBtn);
      btnGroup.appendChild(settingsBtn);
      btnGroup.appendChild(exportBtn);
      btnGroup.appendChild(historyBtn);
      btnGroup.appendChild(copyUrlBtn);
      btnGroup.appendChild(openUrlBtn);
      btnGroup.appendChild(overflowBtn);
      btnGroup.appendChild(minBtn);
      btnGroup.appendChild(closeBtn);

      const dragGrip = h(
        'button',
        {
          className: 'yt-win-drag-grip',
          type: 'button',
          tabindex: '0',
          'aria-label': 'Move summary window with arrow keys',
          title: 'Drag or press Arrow keys (Shift for larger steps) to move window'
        },
        iconDragGrip(16)
      );

      header.appendChild(dragGrip);
      header.appendChild(titleCol);
      header.appendChild(btnGroup);
      this.renderStatus();
      return header;
    }

    renderStatus() {
      if (!this.statusLineEl) return;

      let text = 'Idle';
      if (this.status === 'loading') {
        text = this.owner === TAB_ID ? (this.phase || 'Working…') : 'Working in another tab…';
      } else if (this.status === 'done') {
        text = this.cacheDate ? `Cached from ${new Date(this.cacheDate).toLocaleDateString()}` : 'Completed';
      } else if (this.status === 'error') {
        text = `Error: ${this.errMsg}`;
      }
      if (this.statusLineEl.textContent !== text) {
        this.statusLineEl.textContent = text;
      }
      this.updateHeaderTranslatedTtsProgress();
      this.renderDockTab();
    }

    updateHeaderTranslatedTtsProgress() {
      if (!this.headerTtsProgressWrap || !this.headerTtsProgressBarEl || !this.headerTtsProgressFillEl || !this.headerTtsProgressLabelEl) {
        return;
      }
      const prog = computeTranslatedTranscriptTtsProgress({
        mode: this.mode,
        translationActive: this.translationActive,
        translatedText: this.translatedText,
        ttsStatus: this.ttsState,
        activeLineIndex: typeof this.currentSpeakingCue?.lineIndex === 'number' ? this.currentSpeakingCue.lineIndex : null,
        activeTimestamp: this.currentSpeakingCue?.tsStr || null,
        cues: this.mode === 'transcript' && this.translationActive && Array.isArray(this.transcriptCues) && this.transcriptCues.length > 0 ? this.transcriptCues : null,
        targetLanguage: this.translatedLang || this.translateTargetLang,
        skipSilence: this.skipSilence !== false
      });
      if (!prog.visible) {
        this.headerTtsProgressWrap.style.display = 'none';
        return;
      }
      this.headerTtsProgressWrap.style.display = 'flex';
      this.headerTtsProgressWrap.setAttribute('data-tts-status', String(this.ttsState || 'idle'));
      this.headerTtsProgressWrap.setAttribute('data-current-segment', String(prog.currentSegment));
      this.headerTtsProgressWrap.setAttribute('data-total-segments', String(prog.totalSegments));
      this.headerTtsProgressWrap.setAttribute('data-progress-percent', String(prog.percent));
      this.headerTtsProgressWrap.classList.toggle('playing', prog.isPlaying);
      this.headerTtsProgressWrap.classList.toggle('paused', prog.isPaused);
      this.headerTtsProgressBarEl.setAttribute('aria-label', prog.ariaLabel);
      this.headerTtsProgressBarEl.setAttribute('aria-valuemax', String(prog.totalSegments));
      this.headerTtsProgressBarEl.setAttribute('aria-valuenow', String(prog.currentSegment));
      this.headerTtsProgressBarEl.setAttribute(
        'aria-valuetext',
        `${prog.currentSegment} of ${prog.totalSegments} segments (${prog.percent}%)`
      );
      this.headerTtsProgressFillEl.style.width = `${prog.percent}%`;
      this.headerTtsProgressLabelEl.textContent = `${prog.summaryText} · ${prog.percent}%`;
    }
