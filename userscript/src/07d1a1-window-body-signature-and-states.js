    computeBodyRenderSignature() {
      const richFormatting = getGeneratedTextPrefs().richFormatting !== false;
      const turnsSig = Array.isArray(this.turns)
        ? this.turns
            .map((rawTurn) => {
              const norm = normalizeFollowUpTurn(rawTurn);
              const ver = norm.versions[norm.activeVersionIndex];
              return `${norm.id || ''}:${norm.starred ? 1 : 0}:${norm.activeVersionIndex}:${norm.versions.length}:${norm.question || ''}:${ver?.answer || ''}:${ver?.status || ''}:${ver?.error || ''}:${ver?.model || ''}:${ver?.imageUri || ''}`;
            })
            .join('|')
        : '';
      const podEp = this.podcastEpisode;
      const podSig =
        this.mode === 'podcast'
          ? `${this.podcastStatus || ''}|${Boolean(this.podcastGenerating)}|${Boolean(this.podcastGeneratingMore)}|${Boolean(this.podcastInteracting)}|${Boolean(this.podcastQaLoading)}|${this.podcastError || ''}|${this.podcastQaError || ''}|${this.podcastActiveTurnIdx ?? -1}|${this.podcastHostCount || 2}|${this.podcastSynthesisMode || ''}|${getPodcastSynthesisMode()}|${podEp?.episodeId || ''}:${podEp?.turns?.length || 0}`
          : '';
      const loadingSig = this.status === 'loading' ? `${this.phase || ''}` : '';
      const notesSig = Array.isArray(this.notes) ? this.notes.join('\n') : '';
      const factSig = `${this.factStatus || ''}|${this.factError || ''}|${this.fact?.model || ''}|${this.fact?.searchGrounded !== false}|${this.fact?.text || ''}|${(this.fact?.sources || []).length}`;
      const txSig = `${this.translateTargetLang || ''}|${this._translatingTargetLang || ''}|${Boolean(this.translating)}|${Boolean(this.translationActive)}|${Boolean(this.translatedTranscript)}|${this.translatedLang || ''}|${this.translateError || ''}|${getTranslateModel()}|${this.translatedText || ''}`;
      const imgKeys = this.images ? Object.keys(this.images).join(',') : '';
      const mainRating = getResponseRating(this.videoId, this.mode === 'transcript' ? 'transcript' : 'summary', 'main');
      const readabilitySig = this.readabilityMode
        ? `${this.readabilityTheme || ''}|${this.readabilityFont || ''}|${this.readabilitySize || 17}|${Boolean(this.syncYouTubeTheme)}`
        : '';
      return JSON.stringify([
        this.status,
        this.mode,
        this.source,
        loadingSig,
        this.errCode || '',
        this.errMsg || '',
        this.status === 'error' ? getLastModel() : '',
        Boolean(this.readabilityMode),
        readabilitySig,
        richFormatting,
        this.opts?.fc ? 1 : 0,
        this.opts?.img ? 1 : 0,
        this.opts?.src ? 1 : 0,
        this.opts?.gen ? 1 : 0,
        this.chapters?.length || 0,
        this.lastSeekSeconds ?? null,
        this.editingTurnIdx ?? -1,
        this.text || '',
        notesSig,
        txSig,
        factSig,
        turnsSig,
        this.showStarredTurnsOnly ? 1 : 0,
        this.ensureFollowUpBranchesLoaded ? this.ensureFollowUpBranchesLoaded().length : 0,
        this.activeFollowUpBranchId || '',
        podSig,
        imgKeys,
        mainRating?.rating || '',
        mainRating?.note || '',
        this.transcriptFilterOnly ? 1 : 0,
        this.transcriptSearchQuery || '',
        this.threadSearchQuery || '',
        this.speakingTurnIdx ?? -1
      ]);
    }

    renderBody(options = {}) {
      this.updateHeaderTranslatedTtsProgress();
      if (!this.bodyEl) return;

      const bodySig = this.computeBodyRenderSignature();
      const canSkipBodyRebuild =
        this.bodyEl.childNodes &&
        this.bodyEl.childNodes.length > 0 &&
        this._lastBodyRenderSig === bodySig &&
        !options?.forceRebuild &&
        !options?.forceBodyRebuild &&
        !options?.scrollToBottom &&
        !options?.focusTurnEditInput &&
        typeof options?.restoreTurnEditBtnIdx !== 'number';
      if (canSkipBodyRebuild) {
        this.bodyEl.classList.toggle('yt-gen-plain-text', getGeneratedTextPrefs().richFormatting === false);
        return;
      }
      this._lastBodyRenderSig = bodySig;

      const prevScrollTop = this.bodyEl.scrollTop || 0;
      const deepActive = getDeepActiveElement();

      const prevEditEl = this.bodyEl.querySelector('.yt-turn-edit-input');
      const prevEditState = prevEditEl
        ? {
            turnIdx: Number(prevEditEl.closest('.yt-user-bubble')?.getAttribute('data-turn-idx') ?? this.editingTurnIdx),
            value: prevEditEl.value,
            wasFocused: deepActive === prevEditEl,
            selStart: prevEditEl.selectionStart,
            selEnd: prevEditEl.selectionEnd,
            selDir: prevEditEl.selectionDirection
          }
        : null;

      const prevSearchEl = this.bodyEl.querySelector('.yt-transcript-search-input');
      if (prevSearchEl && typeof prevSearchEl.value === 'string') {
        this.transcriptSearchQuery = prevSearchEl.value;
      }
      const prevSearchState = prevSearchEl
        ? {
            wasFocused: deepActive === prevSearchEl,
            selStart: prevSearchEl.selectionStart,
            selEnd: prevSearchEl.selectionEnd,
            selDir: prevSearchEl.selectionDirection
          }
        : null;

      const prevThreadSearchEl = this.bodyEl.querySelector('.yt-thread-search-input');
      if (prevThreadSearchEl && typeof prevThreadSearchEl.value === 'string') {
        this.threadSearchQuery = prevThreadSearchEl.value;
      }
      const prevThreadSearchState = prevThreadSearchEl
        ? {
            wasFocused: deepActive === prevThreadSearchEl,
            selStart: prevThreadSearchEl.selectionStart,
            selEnd: prevThreadSearchEl.selectionEnd,
            selDir: prevThreadSearchEl.selectionDirection
          }
        : null;

      const prevQaEl = this.bodyEl.querySelector('.yt-podcast-qa-input');
      if (prevQaEl && typeof prevQaEl.value === 'string') {
        this.podcastQaDraft = prevQaEl.value;
      }
      const prevQaState = prevQaEl
        ? {
            wasFocused: deepActive === prevQaEl,
            selStart: prevQaEl.selectionStart,
            selEnd: prevQaEl.selectionEnd,
            selDir: prevQaEl.selectionDirection
          }
        : null;

      const prevRatingStates = new Map();
      for (const bar of this.bodyEl.querySelectorAll('.yt-rating-bar[data-target-type][data-target-id]')) {
        const key = `${bar.getAttribute('data-target-type')}:${bar.getAttribute('data-target-id')}`;
        const noteInput = bar.querySelector('.yt-rating-note-input');
        const noteWrap = bar.querySelector('.yt-rating-note-wrap');
        if (noteInput) {
          prevRatingStates.set(key, {
            value: noteInput.value,
            wasVisible: Boolean(noteWrap && noteWrap.style.display !== 'none'),
            wasFocused: deepActive === noteInput,
            selStart: noteInput.selectionStart,
            selEnd: noteInput.selectionEnd,
            selDir: noteInput.selectionDirection
          });
        }
      }

      clearEl(this.bodyEl);
      this.bodyEl.classList.toggle('yt-gen-plain-text', getGeneratedTextPrefs().richFormatting === false);

      try {
        // Loading View
        if (this.status === 'loading') {
          const loadBox = h('div', { className: 'yt-loading-view' });
          loadBox.appendChild(h('div', { className: 'yt-big-spinner' }));
          const label = this.source === 'video' ? 'Gemini is watching the video…' : 'Reading the transcript…';
          loadBox.appendChild(h('div', { className: 'yt-loading-text' }, label));
          if (this.phase) {
            loadBox.appendChild(h('div', { className: 'yt-loading-phase' }, this.phase));
          }
          loadBox.appendChild(
            h(
              'div',
              { className: 'yt-loading-tip' },
              'Tip: You can minimize this window to the dock while it runs and keep browsing YouTube!'
            )
          );
          this.bodyEl.appendChild(loadBox);
          return;
        }

        // Error View
        if (this.status === 'error') {
          const errBox = h('div', { className: 'yt-error-view' });
          errBox.appendChild(h('div', { className: 'yt-error-title' }, 'Operation failed'));
          errBox.appendChild(h('div', { className: 'yt-error-msg' }, this.errMsg));

          const actions = h('div', { className: 'yt-error-actions' });
          const retryBtn = h('button', { className: 'yt-primary-btn', onclick: () => this.startJob() }, 'Retry');
          actions.appendChild(retryBtn);

          if (this.errCode === 'NO_KEY') {
            actions.appendChild(
              h(
                'button',
                { className: 'yt-sec-btn', onclick: () => openKeyManagerDialog(() => this.renderAll()) },
                'Add / manage API keys'
              )
            );
          }

          if (this.errCode === 'QUOTA' || this.errCode === 'RATE_LIMIT' || this.errCode === 'ASK') {
            const next = getNextModelDown(this.modelId, []);
            if (next) {
              actions.appendChild(
                h(
                  'button',
                  {
                    className: 'yt-sec-btn',
                    onclick: () => {
                      this.modelId = next;
                      setLastModel(next);
                      this.startJob();
                    }
                  },
                  `Try ${next}`
                )
              );
            }
          }

          // YouTube Ask Quota Bypass Option (Free • No API Limit / 8-hour daily video limit bypass)
          if (
            this.mode === 'summary' &&
            (this.errCode === 'QUOTA' || /quota|limit|8.?hour|exhausted/i.test(this.errMsg || '')) &&
            !this.modelId.includes('Ask')
          ) {
            actions.appendChild(
              h(
                'button',
                {
                  className: 'yt-primary-btn yt-ask-fallback-btn',
                  onclick: () => {
                    this.modelId = 'YouTube Ask (Gemini in the page)';
                    this.source = 'video';
                    setLastModel(this.modelId);
                    setLastSource('video');
                    this.startJob();
                  }
                },
                'Summarize with YouTube Ask (Free • No API Limit)'
              )
            );
          }

          if (this.source === 'video') {
            actions.appendChild(
              h(
                'button',
                {
                  className: 'yt-sec-btn',
                  onclick: () => {
                    this.source = 'text';
                    setLastSource('text');
                    this.startJob();
                  }
                },
                'Summarize transcript instead'
              )
            );
          }

          const cached = readCache(this.videoId, this.mode, this.source, false, this.getSummaryPersona());
          if (cached) {
            actions.appendChild(
              h(
                'button',
                {
                  className: 'yt-sec-btn',
                  onclick: () => {
                    this.loadFromCache(cached);
                    this.renderAll();
                  }
                },
                'Show previous cached summary'
              )
            );
          }

          errBox.appendChild(actions);
          this.bodyEl.appendChild(errBox);
          return;
        }

        // Readability Mode View: If active, render the clean centered typography reader view
        if (this.readabilityMode && this.text) {
          const readerView = this.buildReadabilityView();
          this.bodyEl.appendChild(readerView);
          return;
        }

        // Notes (Warnings & Infos)
        if (this.notes && this.notes.length > 0) {
          const notesWrap = h('div', { className: 'yt-notes-wrap' });
          for (const note of this.notes) {
            notesWrap.appendChild(h('div', { className: 'yt-note-line' }, note));
          }
          this.bodyEl.appendChild(notesWrap);
        }

        // Summary page top action bar (Quick video link, Readability toggle, Export & history browser)
        const pageBar = h('div', { className: 'yt-summary-page-bar' });
        const safeBarWatchUrl = safeWatchUrl(this.videoId);
        const openVideoPill = safeBarWatchUrl
          ? h(
              'a',
              {
                className: 'yt-action-pill yt-open-video-pill',
                href: safeBarWatchUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                title: 'Open this YouTube video in a new tab'
              },
              iconExternal(13),
              h('span', {}, 'Open video in new tab')
            )
          : h(
              'span',
              {
                className: 'yt-action-pill yt-open-video-pill yt-ext-link-disabled',
                title: 'Video link unavailable'
              },
              iconExternal(13),
              h('span', {}, 'Video link unavailable')
            );
        const readabilityPill = h(
          'button',
          {
            className: `yt-action-pill yt-readability-pill ${this.readabilityMode ? 'active' : ''}`,
            title: 'Switch to clean distraction-free reader view',
            onclick: () => this.toggleReadability()
          },
          iconBook(13),
          h('span', {}, 'Readability')
        );
        const exportPill = h(
          'button',
          {
            className: 'yt-action-pill yt-export-pill',
            title: 'Export formatted summary or transcript (.txt or .pdf)',
            onclick: (e) => {
              e.stopPropagation();
              this.openExportMenu(exportPill);
            }
          },
          iconExport(13),
          h('span', {}, 'Export')
        );
        const historyPill = h(
          'button',
          {
            className: 'yt-action-pill yt-history-pill',
            title: 'Browse previous summaries that were closed',
            onclick: () => openHistoryDialog({ openerEl: historyPill })
          },
          iconHistory(13),
          h('span', {}, 'Previous summaries')
        );
        pageBar.appendChild(openVideoPill);
        pageBar.appendChild(readabilityPill);
        pageBar.appendChild(exportPill);
        pageBar.appendChild(historyPill);
        this.bodyEl.appendChild(pageBar);

        // FEAT-07: Interactive Multi-Host Podcast Studio Mode
        if (this.mode === 'podcast') {
          const podcastEl = this.buildPodcastStudioView();
          this.bodyEl.appendChild(podcastEl);
          return;
        }