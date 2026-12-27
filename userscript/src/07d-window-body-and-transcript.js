    computeBodyRenderSignature() {
      const richFormatting = getGeneratedTextPrefs().richFormatting !== false;
      const turnsSig = Array.isArray(this.turns)
        ? this.turns
            .map((rawTurn) => {
              const norm = normalizeFollowUpTurn(rawTurn);
              const ver = norm.versions[norm.activeVersionIndex];
              return `${norm.id || ''}:${norm.activeVersionIndex}:${norm.versions.length}:${norm.question || ''}:${ver?.answer || ''}:${ver?.status || ''}:${ver?.error || ''}:${ver?.model || ''}:${ver?.imageUri || ''}`;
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

        // FEAT-04: Clickable Chapter Navigation Bar (when >= 2 chapters or long video chunks)
        const chapters = extractSummaryChapters(this.text || '', this.chapters || []);
        if (this.text && chapters.length >= 2) {
          const chapterBar = h('div', { className: 'yt-chapter-bar' });
          const metaText = chapters.length > 0 && (this.chapters?.length >= 2 || (this.notes || []).some((n) => n.includes('>45 min')))
            ? `Chapters (${chapters.length}) · Chapter-Aware`
            : `Chapters (${chapters.length})`;
          chapterBar.appendChild(h('div', { className: 'yt-chapter-meta' }, metaText));
          const listEl = h('div', { className: 'yt-chapter-list' });
          chapters.forEach((ch) => {
            const isActive = this.lastSeekSeconds !== null && this.lastSeekSeconds >= ch.startSec &&
              (ch.endSec === null || this.lastSeekSeconds < ch.endSec);
            const cleanTs = ch.tsStr.replace(/[\[\]]/g, '');
            const btn = h(
              'button',
              {
                type: 'button',
                className: `yt-chapter-btn${isActive ? ' active' : ''}`,
                'data-chapter-sec': String(ch.startSec),
                'data-chapter-ts': ch.tsStr,
                title: `Jump player to ${cleanTs}: ${ch.title}`,
                onclick: () => this.seekPlayer(ch.startSec)
              },
              h('span', { className: 'yt-chapter-ts' }, cleanTs),
              h('span', { className: 'yt-chapter-title' }, ch.title)
            );
            listEl.appendChild(btn);
          });
          chapterBar.appendChild(listEl);
          this.bodyEl.appendChild(chapterBar);
        }

        // Translation Bar (summary or transcript)
        if (this.text && (this.mode === 'summary' || this.mode === 'transcript')) {
          const tBar = h('div', { className: 'yt-translate-bar' });
          const curTargetLang = this.translateTargetLang || getTranslateTargetLang();
          const isSameLangTranslating = Boolean(this.translating && this._translatingTargetLang === curTargetLang);
          const langSel = h(
            'select',
            {
              className: 'yt-select yt-translate-lang-select',
              'aria-label': 'Translation target language',
              onchange: (e) => {
                this.translateTargetLang = setTranslateTargetLang(e.target.value);
                if (this.translating) this.renderBody();
              }
            },
            ...TRANSLATE_TARGET_LANGUAGES.map((langName) =>
              h('option', { value: langName, selected: curTargetLang === langName }, langName)
            )
          );
          const tBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-sec-btn yt-translate-btn',
              disabled: isSameLangTranslating,
              onclick: () => this.translateCurrentContent(langSel.value)
            },
            isSameLangTranslating
              ? 'Translating…'
              : this.translating
              ? `Translate → ${curTargetLang}`
              : `Translate (${getTranslateModel().replace('gemini-', '')})`
          );
          tBar.appendChild(langSel);
          tBar.appendChild(tBtn);

          if (this.mode === 'transcript') {
            const txTransToggle = this.buildCheckbox('Translated Transcript', this.translatedTranscript, (val) => {
              this.translatedTranscript = setTranslatedTranscriptEnabled(val);
              if (val && !this.translatedText) {
                this.translateCurrentContent(langSel.value);
              } else if (!val) {
                this.translationActive = false;
                this.renderBody();
              }
            });
            tBar.appendChild(txTransToggle);
          }

          if (this.translatedText) {
            const viewSwitch = h('div', { className: 'yt-segmented-btn yt-translate-view-toggle' });
            viewSwitch.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: `yt-seg-btn yt-translate-orig-btn ${!this.translationActive ? 'active' : ''}`,
                  onclick: () => {
                    this.translationActive = false;
                    this.renderBody();
                  }
                },
                'Original'
              )
            );
            viewSwitch.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: `yt-seg-btn yt-translate-tx-btn ${this.translationActive ? 'active' : ''}`,
                  onclick: () => {
                    this.translationActive = true;
                    this.renderBody();
                  }
                },
                `Translated (${this.translatedLang || this.translateTargetLang})`
              )
            );
            tBar.appendChild(viewSwitch);
          }
          if (this.translateError) {
            tBar.appendChild(h('span', { className: 'yt-translate-error-msg' }, this.translateError));
          }
          this.bodyEl.appendChild(tBar);
        }

        // Render Markdown content / Transcript (using translated version when active)
        const activeDisplayText = (this.translationActive && this.translatedText) ? this.translatedText : this.text;
        if (activeDisplayText) {
          if (this.mode === 'transcript') {
            const searchBar = this.buildTranscriptSearch();
            this.bodyEl.appendChild(searchBar);
            const transcriptEl = this.buildTranscriptBody();
            this.bodyEl.appendChild(transcriptEl);
          } else {
            const displaySummaryText = this.opts.img
              ? ensureFallbackVisualMarkers(activeDisplayText, 3)
              : activeDisplayText;
            const mdEl = renderMarkdownToDom(displaySummaryText, this, (sec) => this.seekPlayer(sec));
            this.bodyEl.appendChild(mdEl);
          }

          const mainTargetType = this.mode === 'transcript' ? 'transcript' : 'summary';
          const ratingBar = this.buildResponseRatingBar({
            targetType: mainTargetType,
            targetId: 'main',
            label: this.mode === 'transcript' ? 'Was this transcript accurate?' : 'Rate this summary'
          });
          this.bodyEl.appendChild(ratingBar);
        }

        // Fact-check box (always rendered cleanly below summary across all states)
        if (this.mode === 'summary' && this.text) {
          const fcEnabled = Boolean(this.opts.fc || this.opts.src);
          if (this.factStatus === 'loading') {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-loading' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-status-line' }, 'Verifying claims and gathering grounding sources…')
            );
            this.bodyEl.appendChild(factBox);
          } else if (this.fact) {
            const factBox = h('div', { className: 'yt-fact-box' });
            const headerRow = h('div', { className: 'yt-fact-header-row' });
            headerRow.appendChild(h('span', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            if (this.fact.model) {
              headerRow.appendChild(
                h(
                  'span',
                  { className: 'yt-fact-model-badge' },
                  this.fact.searchGrounded === false ? `${this.fact.model}` : `${this.fact.model} · Google Search`
                )
              );
            }
            factBox.appendChild(headerRow);
            const factMd = renderMarkdownToDom(this.fact.text, this, (sec) => this.seekPlayer(sec));
            factBox.appendChild(factMd);

            if (this.fact.sources && this.fact.sources.length > 0) {
              const srcList = h('div', { className: 'yt-sources-consulted' });
              srcList.appendChild(h('div', { className: 'yt-sources-title' }, 'Sources consulted (Google Search):'));
              for (const s of this.fact.sources) {
                const safeSourceUri = safeExternalUrl(s?.uri);
                srcList.appendChild(
                  h(
                    'div',
                    { className: 'yt-source-item' },
                    safeSourceUri
                      ? h('a', { href: safeSourceUri, target: '_blank', rel: 'noopener noreferrer', className: 'yt-ext-link' }, s.title || safeSourceUri)
                      : h('span', { className: 'yt-ext-link yt-ext-link-disabled' }, s?.title || 'External source unavailable')
                  )
                );
              }
              factBox.appendChild(srcList);
            }

            const recheckBar = h('div', { className: 'yt-fact-recheck-bar' });
            const recheckBtn = h(
              'button',
              { className: 'yt-sec-btn', onclick: () => this.runFactCheck() },
              'Re-run Fact Check'
            );
            recheckBar.appendChild(recheckBtn);
            factBox.appendChild(recheckBar);
            this.bodyEl.appendChild(factBox);
          } else if (this.factStatus === 'error') {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-error' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-error-msg' }, this.factError || 'Fact-check could not be completed.')
            );
            const actionBar = h('div', { className: 'yt-fact-recheck-bar' });
            if (/API key/i.test(this.factError || '')) {
              actionBar.appendChild(
                h(
                  'button',
                  { className: 'yt-sec-btn', onclick: () => openKeyManagerDialog(() => this.runFactCheck()) },
                  'Add / manage API keys'
                )
              );
            }
            actionBar.appendChild(
              h(
                'button',
                { className: 'yt-sec-btn yt-fact-retry-btn', onclick: () => this.runFactCheck() },
                'Retry Fact-Check'
              )
            );
            factBox.appendChild(actionBar);
            this.bodyEl.appendChild(factBox);
          } else if (!fcEnabled) {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-off' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-status-line' }, 'Fact-checking is currently disabled for this window.')
            );
            const actionBar = h('div', { className: 'yt-fact-recheck-bar' });
            actionBar.appendChild(
              h(
                'button',
                {
                  className: 'yt-sec-btn yt-fact-enable-btn',
                  onclick: () => {
                    this.opts.fc = true;
                    this.opts.src = true;
                    this.saveOpts();
                    this.renderAll();
                    this.runFactCheck();
                  }
                },
                'Enable & Run Fact-Check'
              )
            );
            factBox.appendChild(actionBar);
            this.bodyEl.appendChild(factBox);
          } else {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-pending' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-status-line' }, 'Ready to verify claims in this summary.')
            );
            const actionBar = h('div', { className: 'yt-fact-recheck-bar' });
            actionBar.appendChild(
              h(
                'button',
                { className: 'yt-sec-btn yt-fact-run-btn', onclick: () => this.runFactCheck() },
                'Run Fact-Check'
              )
            );
            factBox.appendChild(actionBar);
            this.bodyEl.appendChild(factBox);
          }
        }

        // Follow-up conversation bubbles (with Question Editing, Regeneration, < 1 / N > Answer History, In-Thread Search, Single Delete & Clear All)
        if (this.turns && this.turns.length > 0) {
          const thread = h('div', { className: 'yt-thread-wrap' });
          const threadHeader = h('div', { className: 'yt-thread-header' });
          threadHeader.appendChild(
            h('span', { className: 'yt-thread-header-title' }, `Follow-up Conversation (${this.turns.length})`)
          );

          const threadActions = h('div', { className: 'yt-thread-header-actions' });
          const threadSearchBar = h('div', { className: 'yt-thread-search-bar' });
          const threadSearchInput = h('input', {
            type: 'text',
            className: 'yt-thread-search-input',
            'aria-label': 'Search follow-up conversation',
            placeholder: 'Find in Q&A…',
            value: this.threadSearchQuery || '',
            oninput: (e) => {
              this.threadSearchQuery = e.target.value;
              this.threadMatchIdx = 0;
              this.applyFollowUpThreadHighlights(thread);
            },
            onkeydown: (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                this.jumpThreadMatch(e.shiftKey ? -1 : 1);
              } else if (e.key === 'Escape' && (this.threadSearchQuery || '').trim()) {
                e.preventDefault();
                e.stopPropagation();
                this.threadSearchQuery = '';
                this.threadMatchIdx = 0;
                threadSearchInput.value = '';
                this.applyFollowUpThreadHighlights(thread);
              }
            }
          });
          const threadCountBadge = h('span', { className: 'yt-thread-search-count' }, '');
          const threadPrevBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-nav-btn yt-thread-search-prev-btn',
              title: 'Previous match (Shift+Enter)',
              'aria-label': 'Previous follow-up match',
              disabled: true,
              onclick: () => this.jumpThreadMatch(-1)
            },
            '▲'
          );
          const threadNextBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-nav-btn yt-thread-search-next-btn',
              title: 'Next match (Enter)',
              'aria-label': 'Next follow-up match',
              disabled: true,
              onclick: () => this.jumpThreadMatch(1)
            },
            '▼'
          );
          const threadClearBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-clear-btn yt-thread-search-clear-btn',
              title: 'Clear follow-up search',
              'aria-label': 'Clear follow-up search',
              style: this.threadSearchQuery ? 'display:flex;' : 'display:none;',
              onclick: () => {
                this.threadSearchQuery = '';
                this.threadMatchIdx = 0;
                threadSearchInput.value = '';
                this.applyFollowUpThreadHighlights(thread);
                threadSearchInput.focus();
              }
            },
            iconClose(12)
          );
          this.threadSearchCountEl = threadCountBadge;
          this.threadSearchPrevBtn = threadPrevBtn;
          this.threadSearchNextBtn = threadNextBtn;
          this.threadSearchClearBtn = threadClearBtn;

          threadSearchBar.appendChild(iconSearch(12));
          threadSearchBar.appendChild(threadSearchInput);
          threadSearchBar.appendChild(threadClearBtn);
          threadSearchBar.appendChild(threadCountBadge);
          threadSearchBar.appendChild(threadPrevBtn);
          threadSearchBar.appendChild(threadNextBtn);
          threadActions.appendChild(threadSearchBar);

          threadActions.appendChild(
            h(
              'button',
              {
                type: 'button',
                className: 'yt-sec-btn yt-clear-chat-btn',
                title: 'Delete entire follow-up chat history for this video',
                'aria-label': 'Clear chat history',
                onclick: () => this.clearFollowUpHistory()
              },
              'Clear Chat History'
            )
          );
          threadHeader.appendChild(threadActions);
          thread.appendChild(threadHeader);

          this.turns.forEach((rawTurn, idx) => {
            const normTurn = normalizeFollowUpTurn(rawTurn);
            const activeVer = normTurn.versions[normTurn.activeVersionIndex];
            const isEditing = this.editingTurnIdx === idx;

            const userBubble = h('div', { className: 'yt-bubble yt-user-bubble', 'data-turn-idx': String(idx) });
            if (isEditing) {
              const editBox = h('div', { className: 'yt-turn-edit-box' });
              const editTa = h('textarea', {
                className: 'yt-turn-edit-input',
                rows: 2,
                'aria-label': 'Edit follow-up question',
                value: normTurn.q,
                onkeydown: (e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.regenerateFollowUpTurn(idx, editTa.value);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.editingTurnIdx = -1;
                    this.renderBody({ restoreTurnEditBtnIdx: idx });
                  }
                }
              });
              const editActions = h(
                'div',
                { className: 'yt-turn-edit-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-sec-btn yt-turn-edit-cancel-btn',
                    onclick: () => {
                      this.editingTurnIdx = -1;
                      this.renderBody({ restoreTurnEditBtnIdx: idx });
                    }
                  },
                  'Cancel'
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-primary-btn yt-turn-edit-save-btn',
                    onclick: () => this.regenerateFollowUpTurn(idx, editTa.value)
                  },
                  'Save & Regenerate'
                )
              );
              editBox.appendChild(editTa);
              editBox.appendChild(editActions);
              userBubble.appendChild(editBox);
            } else {
              const qRow = h('div', { className: 'yt-turn-user-row' });
              qRow.appendChild(h('span', { className: 'yt-turn-user-text' }, formatMathSymbolsInText(activeVer.question)));
              qRow.appendChild(
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-edit-btn',
                    title: 'Edit question & regenerate answer with selected model',
                    'aria-label': 'Edit question',
                    disabled: this.busy,
                    onclick: () => {
                      this.editingTurnIdx = idx;
                      this.renderBody({ focusTurnEditInput: true });
                    }
                  },
                  iconPencil(12)
                )
              );
              qRow.appendChild(
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-delete-btn',
                    title: 'Delete this follow-up message',
                    'aria-label': `Delete follow-up message ${idx + 1}`,
                    disabled: this.busy,
                    onclick: () => this.deleteFollowUpTurn(idx)
                  },
                  iconClose(12)
                )
              );
              userBubble.appendChild(qRow);
            }

            const ansBubble = h('div', { className: 'yt-bubble yt-ans-bubble', 'data-turn-idx': String(idx) });
            ansBubble.appendChild(renderMarkdownToDom(activeVer.answer, this, (sec) => this.seekPlayer(sec)));

            const ansFooter = h('div', { className: 'yt-turn-ans-footer' });
            if (normTurn.versions.length > 1) {
              const pager = h(
                'div',
                { className: 'yt-turn-ver-pager', role: 'group', 'aria-label': 'Response version history' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-ver-btn yt-turn-ver-prev',
                    title: 'Previous generated answer',
                    'aria-label': 'Previous answer version',
                    disabled: this.busy || normTurn.activeVersionIndex <= 0,
                    onclick: () => this.stepTurnVersion(idx, -1)
                  },
                  iconChevronLeft(14)
                ),
                h(
                  'span',
                  { className: 'yt-turn-ver-label' },
                  `${normTurn.activeVersionIndex + 1} / ${normTurn.versions.length}`
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-ver-btn yt-turn-ver-next',
                    title: 'Next generated answer',
                    'aria-label': 'Next answer version',
                    disabled: this.busy || normTurn.activeVersionIndex >= normTurn.versions.length - 1,
                    onclick: () => this.stepTurnVersion(idx, 1)
                  },
                  iconChevronRight(14)
                )
              );
              ansFooter.appendChild(pager);
            }

            if (activeVer.model) {
              ansFooter.appendChild(
                h(
                  'span',
                  { className: 'yt-turn-model-pill' },
                  activeVer.fallbackFrom && activeVer.fallbackFrom !== activeVer.model
                    ? `${activeVer.model} (from ${activeVer.fallbackFrom})`
                    : activeVer.model
                )
              );
            }

            if (typeof activeVer.createdAt === 'number' && Number.isFinite(activeVer.createdAt) && activeVer.createdAt > 0) {
              const d = new Date(activeVer.createdAt);
              ansFooter.appendChild(
                h(
                  'time',
                  {
                    className: 'yt-turn-timestamp',
                    style: { fontSize: '10px', opacity: '0.75', marginLeft: '2px' },
                    title: d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
                  },
                  d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                )
              );
            }

            const copyAnsBtn = h(
              'button',
              {
                type: 'button',
                className: 'yt-turn-regen-btn yt-turn-copy-btn',
                title: 'Copy answer text',
                'aria-label': 'Copy follow-up answer',
                onclick: async () => {
                  await copyTextSafely(activeVer.answer || '');
                  copyAnsBtn.textContent = 'Copied';
                  setTimeout(() => {
                    copyAnsBtn.textContent = 'Copy';
                  }, 1600);
                }
              },
              'Copy'
            );
            ansFooter.appendChild(copyAnsBtn);

            const isErrorTurnAns = String(activeVer.answer || '').trim().startsWith('⚠');
            const isRegeneratingThisTurn = this.busy && this.regeneratingTurnIdx === idx;
            const regenBtnLabel = isRegeneratingThisTurn
              ? (isErrorTurnAns ? 'Retrying…' : 'Regenerating…')
              : (isErrorTurnAns ? 'Retry' : 'Regenerate');
            ansFooter.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: 'yt-turn-regen-btn',
                  title: isErrorTurnAns
                    ? 'Retry failed answer in place using currently selected model'
                    : 'Regenerate answer in place using currently selected model',
                  'aria-label': regenBtnLabel,
                  disabled: this.busy,
                  onclick: () => this.regenerateFollowUpTurn(idx)
                },
                iconRefresh(12),
                h('span', {}, regenBtnLabel)
              )
            );
            const isPlayingThisTurn = this.speakingTurnIdx === idx;
            const ttsAnsBtn = h(
              'button',
              {
                type: 'button',
                className: `yt-turn-regen-btn yt-turn-tts-btn ${isPlayingThisTurn ? 'active' : ''}`,
                title: isPlayingThisTurn ? 'Stop reading answer aloud' : 'Read answer aloud (TTS)',
                'aria-label': isPlayingThisTurn ? 'Stop reading answer aloud' : 'Read answer aloud (TTS)',
                onclick: () => this.toggleTurnSpeech(idx, activeVer.answer || '')
              },
              isPlayingThisTurn ? iconStop(12) : iconSpeaker(12),
              h('span', {}, isPlayingThisTurn ? 'Stop' : 'Read')
            );
            ansFooter.appendChild(ttsAnsBtn);

            ansBubble.appendChild(ansFooter);
            ansBubble.appendChild(
              this.buildResponseRatingBar({
                targetType: 'followup',
                targetId: `turn_${idx}`,
                label: 'Rate answer',
                compact: true
              })
            );
            thread.appendChild(userBubble);
            thread.appendChild(ansBubble);
          });
          this.applyFollowUpThreadHighlights(thread);
          this.bodyEl.appendChild(thread);
        }

        // Scroll to bottom if busy with follow-up
        if (this.busy) {
          const busySpinner = h('div', { className: 'yt-followup-busy' }, 'Gemini is typing answer…');
          this.bodyEl.appendChild(busySpinner);
          setTimeout(() => {
            if (this.bodyEl) this.bodyEl.scrollTop = this.bodyEl.scrollHeight;
          }, 10);
        }
      } finally {
        if (prevEditState && this.editingTurnIdx === prevEditState.turnIdx) {
          const newEditEl = this.bodyEl.querySelector('.yt-turn-edit-input');
          if (newEditEl) {
            if (typeof prevEditState.value === 'string' && newEditEl.value !== prevEditState.value) {
              newEditEl.value = prevEditState.value;
            }
            if (prevEditState.wasFocused || options?.focusTurnEditInput) {
              try {
                newEditEl.focus();
                if (typeof prevEditState.selStart === 'number' && typeof prevEditState.selEnd === 'number' && typeof newEditEl.setSelectionRange === 'function') {
                  newEditEl.setSelectionRange(prevEditState.selStart, prevEditState.selEnd, prevEditState.selDir || 'none');
                }
              } catch (_) {}
            }
          }
        } else if (options?.focusTurnEditInput && this.editingTurnIdx >= 0) {
          const newEditEl = this.bodyEl.querySelector('.yt-turn-edit-input');
          if (newEditEl && typeof newEditEl.focus === 'function') {
            try { newEditEl.focus(); } catch (_) {}
          }
        } else if (typeof options?.restoreTurnEditBtnIdx === 'number' && options.restoreTurnEditBtnIdx >= 0) {
          const editBtn = this.bodyEl.querySelector(
            `.yt-user-bubble[data-turn-idx="${options.restoreTurnEditBtnIdx}"] .yt-turn-edit-btn`
          );
          if (editBtn && typeof editBtn.focus === 'function') {
            try { editBtn.focus(); } catch (_) {}
          }
        }

        if (prevSearchState) {
          const newSearchEl = this.bodyEl.querySelector('.yt-transcript-search-input');
          if (newSearchEl && prevSearchState.wasFocused) {
            try {
              newSearchEl.focus();
              if (typeof prevSearchState.selStart === 'number' && typeof prevSearchState.selEnd === 'number' && typeof newSearchEl.setSelectionRange === 'function') {
                newSearchEl.setSelectionRange(prevSearchState.selStart, prevSearchState.selEnd, prevSearchState.selDir || 'none');
              }
            } catch (_) {}
          }
        }

        if (prevThreadSearchState) {
          const newThreadSearchEl = this.bodyEl.querySelector('.yt-thread-search-input');
          if (newThreadSearchEl && prevThreadSearchState.wasFocused) {
            try {
              newThreadSearchEl.focus();
              if (typeof prevThreadSearchState.selStart === 'number' && typeof prevThreadSearchState.selEnd === 'number' && typeof newThreadSearchEl.setSelectionRange === 'function') {
                newThreadSearchEl.setSelectionRange(prevThreadSearchState.selStart, prevThreadSearchState.selEnd, prevThreadSearchState.selDir || 'none');
              }
            } catch (_) {}
          }
        }

        if (prevQaState) {
          const newQaEl = this.bodyEl.querySelector('.yt-podcast-qa-input');
          if (newQaEl) {
            if (typeof newQaEl.value === 'string' && newQaEl.value !== (this.podcastQaDraft || '')) {
              newQaEl.value = this.podcastQaDraft || '';
            }
            if (prevQaState.wasFocused) {
              try {
                newQaEl.focus();
                if (typeof prevQaState.selStart === 'number' && typeof prevQaState.selEnd === 'number' && typeof newQaEl.setSelectionRange === 'function') {
                  newQaEl.setSelectionRange(prevQaState.selStart, prevQaState.selEnd, prevQaState.selDir || 'none');
                }
              } catch (_) {}
            }
          }
        }

        if (prevRatingStates.size > 0) {
          for (const bar of this.bodyEl.querySelectorAll('.yt-rating-bar[data-target-type][data-target-id]')) {
            const key = `${bar.getAttribute('data-target-type')}:${bar.getAttribute('data-target-id')}`;
            const st = prevRatingStates.get(key);
            if (!st) continue;
            const noteWrap = bar.querySelector('.yt-rating-note-wrap');
            const noteInput = bar.querySelector('.yt-rating-note-input');
            if (noteWrap && st.wasVisible && noteWrap.style.display === 'none') {
              noteWrap.style.display = 'flex';
            }
            if (noteInput) {
              if (typeof st.value === 'string' && noteInput.value !== st.value) {
                noteInput.value = st.value;
              }
              if (st.wasFocused) {
                try {
                  noteInput.focus();
                  if (typeof st.selStart === 'number' && typeof st.selEnd === 'number' && typeof noteInput.setSelectionRange === 'function') {
                    noteInput.setSelectionRange(st.selStart, st.selEnd, st.selDir || 'none');
                  }
                } catch (_) {}
              }
            }
          }
        }

        const nextScrollTop = resolvePreserveBodyScrollTop({
          prevScrollTop,
          resetScroll: Boolean(options?.resetScroll),
          scrollToBottom: Boolean(options?.scrollToBottom || this.busy)
        });
        if (nextScrollTop !== null && this.bodyEl) {
          this.bodyEl.scrollTop = nextScrollTop;
        }
      }
    }

    buildResponseRatingBar({ targetType = 'summary', targetId = 'main', label = 'Rate this summary', compact = false } = {}) {
      const existing = getResponseRating(this.videoId, targetType, targetId);
      const wrap = h('div', {
        className: `yt-rating-bar ${compact ? 'compact' : ''}`,
        'data-target-type': targetType,
        'data-target-id': targetId
      });

      const left = h('div', { className: 'yt-rating-left' });
      const labelEl = h('span', { className: 'yt-rating-label' }, label);
      const upBtn = h(
        'button',
        {
          className: `yt-rating-btn yt-rating-up-btn ${existing?.rating === 'up' ? 'active' : ''}`,
          type: 'button',
          title: 'Thumbs up (Helpful)',
          'aria-label': `${label}: Thumbs up`,
          'aria-pressed': existing?.rating === 'up' ? 'true' : 'false'
        },
        iconThumbsUp(13),
        h('span', {}, 'Helpful')
      );
      const downBtn = h(
        'button',
        {
          className: `yt-rating-btn yt-rating-down-btn ${existing?.rating === 'down' ? 'active' : ''}`,
          type: 'button',
          title: 'Thumbs down (Needs improvement)',
          'aria-label': `${label}: Thumbs down`,
          'aria-pressed': existing?.rating === 'down' ? 'true' : 'false'
        },
        iconThumbsDown(13),
        h('span', {}, 'Needs work')
      );
      const statusEl = h(
        'span',
        { className: 'yt-rating-status' },
        existing?.rating === 'up' ? 'Marked helpful' : existing?.rating === 'down' ? 'Feedback noted' : ''
      );

      const noteWrap = h('div', {
        className: 'yt-rating-note-wrap',
        style: existing?.rating === 'down' || existing?.note ? 'display:flex;' : 'display:none;'
      });
      const noteInput = h('input', {
        type: 'text',
        className: 'yt-rating-note-input',
        placeholder: 'Optional feedback note…',
        value: existing?.note || ''
      });
      const saveNoteBtn = h(
        'button',
        {
          className: 'yt-rating-note-save-btn',
          type: 'button',
          onclick: () => {
            const cur = getResponseRating(this.videoId, targetType, targetId);
            const r = cur?.rating || 'down';
            setResponseRating(this.videoId, targetType, targetId, r, noteInput.value.trim());
            statusEl.textContent = 'Feedback saved';
            announceLive('Rating feedback saved');
          }
        },
        'Save'
      );
      noteWrap.appendChild(noteInput);
      noteWrap.appendChild(saveNoteBtn);

      const syncUI = (rec) => {
        const val = rec?.rating || null;
        upBtn.classList.toggle('active', val === 'up');
        upBtn.setAttribute('aria-pressed', val === 'up' ? 'true' : 'false');
        downBtn.classList.toggle('active', val === 'down');
        downBtn.setAttribute('aria-pressed', val === 'down' ? 'true' : 'false');
        statusEl.textContent = val === 'up' ? 'Marked helpful' : val === 'down' ? 'Feedback noted' : '';
        noteWrap.style.display = val === 'down' || rec?.note ? 'flex' : 'none';
      };

      upBtn.addEventListener('click', () => {
        const rec = setResponseRating(this.videoId, targetType, targetId, 'up');
        syncUI(rec);
        announceLive(rec?.rating === 'up' ? 'Thumbs up rating saved' : 'Rating cleared');
      });
      downBtn.addEventListener('click', () => {
        const rec = setResponseRating(this.videoId, targetType, targetId, 'down');
        syncUI(rec);
        announceLive(rec?.rating === 'down' ? 'Thumbs down rating saved' : 'Rating cleared');
      });

      left.appendChild(labelEl);
      left.appendChild(upBtn);
      left.appendChild(downBtn);
      left.appendChild(statusEl);
      wrap.appendChild(left);
      if (!compact) {
        wrap.appendChild(noteWrap);
      }
      return wrap;
    }

    buildTranscriptSearch() {
      const bar = h('div', { className: 'yt-transcript-search-bar' });

      const inputWrap = h('div', { className: 'yt-transcript-input-wrap' });
      const searchIcon = iconSearch(14);
      const input = h('input', {
        type: 'text',
        className: 'yt-transcript-search-input',
        placeholder: 'Search keywords in transcript (Enter / Shift+Enter to jump)…',
        value: this.transcriptSearchQuery || '',
        oninput: (e) => {
          this.transcriptSearchQuery = e.target.value;
          this.transcriptMatchIdx = 0;
          this.clearBtnVisible();
          this.refreshTranscriptBody();
        },
        onkeydown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) {
              this.jumpTranscriptMatch(-1);
            } else {
              this.jumpTranscriptMatch(1);
            }
          } else if (e.key === 'Escape') {
            this.transcriptSearchQuery = '';
            input.value = '';
            this.clearBtnVisible();
            this.refreshTranscriptBody();
          }
        }
      });
      this.transcriptSearchInput = input;

      const clearBtn = h(
        'button',
        {
          className: 'yt-transcript-clear-btn',
          title: 'Clear search',
          style: this.transcriptSearchQuery ? 'display:flex;' : 'display:none;',
          onclick: () => {
            this.transcriptSearchQuery = '';
            input.value = '';
            this.clearBtnVisible();
            this.refreshTranscriptBody();
            input.focus();
          }
        },
        iconClose(12)
      );
      this.transcriptClearBtn = clearBtn;

      inputWrap.appendChild(searchIcon);
      inputWrap.appendChild(input);
      inputWrap.appendChild(clearBtn);

      const countBadge = h('span', { className: 'yt-transcript-match-count' }, '0 matches');
      this.transcriptCountEl = countBadge;

      const prevBtn = h(
        'button',
        {
          className: 'yt-transcript-nav-btn yt-transcript-prev-btn',
          title: 'Previous match (Shift+Enter)',
          onclick: () => this.jumpTranscriptMatch(-1)
        },
        '▲'
      );
      this.transcriptPrevBtn = prevBtn;

      const nextBtn = h(
        'button',
        {
          className: 'yt-transcript-nav-btn yt-transcript-next-btn',
          title: 'Next match (Enter)',
          onclick: () => this.jumpTranscriptMatch(1)
        },
        '▼'
      );
      this.transcriptNextBtn = nextBtn;

      const filterToggle = this.buildCheckbox('Filter lines', Boolean(this.transcriptFilterOnly), (v) => {
        this.transcriptFilterOnly = v;
        this.refreshTranscriptBody();
      });

      const followBtn = h(
        'button',
        {
          className: `yt-follow-along-btn ${this.followAlong ? 'active' : ''}`,
          type: 'button',
          'aria-pressed': this.followAlong ? 'true' : 'false',
          title: this.followAlong
            ? 'Follow-Along Lock: ON (Auto-scrolls transcript to active cue)'
            : 'Follow-Along Lock: Paused (Manual scroll locked)',
          onclick: () => {
            this.followAlong = !this.followAlong;
            followBtn.classList.toggle('active', this.followAlong);
            followBtn.setAttribute('aria-pressed', this.followAlong ? 'true' : 'false');
            followBtn.title = this.followAlong
              ? 'Follow-Along Lock: ON (Auto-scrolls transcript to active cue)'
              : 'Follow-Along Lock: Paused (Manual scroll locked)';
            clearEl(followBtn);
            followBtn.appendChild(iconSync(12));
            followBtn.appendChild(h('span', {}, this.followAlong ? 'Follow-Along: On' : 'Follow-Along: Paused'));
            this.commit(true);
            announceLive(this.followAlong ? 'Follow-along auto-scroll enabled' : 'Follow-along auto-scroll paused');
          }
        },
        iconSync(12),
        h('span', {}, this.followAlong ? 'Follow-Along: On' : 'Follow-Along: Paused')
      );
      this.transcriptFollowBtn = followBtn;

      bar.appendChild(inputWrap);
      bar.appendChild(countBadge);
      bar.appendChild(prevBtn);
      bar.appendChild(nextBtn);
      bar.appendChild(filterToggle);
      bar.appendChild(followBtn);

      return bar;
    }

    clearBtnVisible() {
      if (this.transcriptClearBtn) {
        this.transcriptClearBtn.style.display = this.transcriptSearchQuery ? 'flex' : 'none';
      }
    }

    refreshTranscriptBody() {
      const existing = this.bodyEl?.querySelector('.yt-transcript-container');
      if (existing) {
        const newBody = this.buildTranscriptBody();
        replaceDomNode(existing, newBody);
      }
    }

    buildTranscriptBody() {
      const container = h('div', { className: 'yt-markdown-body yt-transcript-container' });
      this.transcriptMarks = [];
      this.transcriptCues = [];

      const query = (this.transcriptSearchQuery || '').trim();
      const queryLower = query.toLowerCase();
      const activeTxText = (this.translationActive && this.translatedText) ? this.translatedText : (this.text || '');
      const lines = activeTxText.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i];
        const trimmed = rawLine.trim();
        if (!trimmed) continue;

        // In filter-only mode, skip non-matching lines (unless it's the main header)
        if (this.transcriptFilterOnly && queryLower) {
          if (!trimmed.toLowerCase().includes(queryLower) && !trimmed.startsWith('## Transcript')) {
            continue;
          }
        }

        // Headings like ## Transcript
        if (trimmed.startsWith('#')) {
          const level = (trimmed.match(/^#+/) || [''])[0].length;
          const text = formatMathSymbolsInText(trimmed.slice(level).trim());
          const hTag = level <= 2 ? 'h3' : 'h4';
          const heading = h(hTag, { className: `yt-md-${hTag}` });
          this.appendTranscriptHighlightedText(heading, text, query);
          container.appendChild(heading);
          continue;
        }

        // Check for timestamp format: [01:15] or [1:02:30]
        const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
        if (tsMatch) {
          const tsStr = trimmed.slice(0, trimmed.indexOf(']') + 1);
          const restText = formatMathSymbolsInText(trimmed.slice(tsStr.length).trim());

          const parts = tsStr.slice(1, -1).split(':').map(Number);
          let sec = 0;
          if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
          else sec = parts[0] * 60 + parts[1];

          const isCurrentlySpeaking = Boolean(
            (this.ttsState === 'playing' || this.ttsState === 'paused') &&
            this.currentSpeakingCue &&
            (this.currentSpeakingCue.startSec === sec || this.currentSpeakingCue.rawIndex === i)
          );

          const lineEl = h('div', {
            className: 'yt-transcript-line' + (isCurrentlySpeaking ? ' yt-transcript-line-speaking' : ''),
            'data-start-sec': String(sec),
            'data-ts': tsStr,
            'data-line-idx': String(i)
          });

          this.transcriptCues.push({
            lineEl,
            rawIndex: i,
            startSec: sec,
            tsStr,
            text: restText
          });

          if (isCurrentlySpeaking) {
            const badge = h('span', { className: 'yt-speaking-indicator', title: `Speaking ${tsStr}` });
            badge.appendChild(iconSpeaker(12));
            lineEl.appendChild(badge);
          }

          const tsLink = h(
            'a',
            {
              className: 'yt-ts-link',
              href: `/watch?v=${encodeURIComponent(this.videoId)}&t=${sec}s`,
              title: `Jump video to ${tsStr}`,
              onclick: (e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault();
                  this.seekPlayer(sec);
                }
              }
            },
            tsStr + ' '
          );
          lineEl.appendChild(tsLink);

          const textSpan = h('span', { className: 'yt-transcript-text' });
          this.appendTranscriptHighlightedText(textSpan, restText, query);
          lineEl.appendChild(textSpan);
          container.appendChild(lineEl);
          continue;
        }

        // Generic paragraph
        const p = h('p', { className: 'yt-md-p' });
        this.appendTranscriptHighlightedText(p, formatMathSymbolsInText(trimmed), query);
        container.appendChild(p);
      }

      // Update match count badge
      const total = this.transcriptMarks.length;
      this.transcriptMatchCount = total;

      if (!query) {
        if (this.transcriptCountEl) this.transcriptCountEl.textContent = '0 matches';
        if (this.transcriptPrevBtn) this.transcriptPrevBtn.disabled = true;
        if (this.transcriptNextBtn) this.transcriptNextBtn.disabled = true;
      } else if (total === 0) {
        if (this.transcriptCountEl) this.transcriptCountEl.textContent = 'No matches';
        if (this.transcriptPrevBtn) this.transcriptPrevBtn.disabled = true;
        if (this.transcriptNextBtn) this.transcriptNextBtn.disabled = true;
      } else {
        if (this.transcriptMatchIdx >= total) this.transcriptMatchIdx = 0;
        if (this.transcriptCountEl) {
          this.transcriptCountEl.textContent = `${this.transcriptMatchIdx + 1} of ${total}`;
        }
        if (this.transcriptPrevBtn) this.transcriptPrevBtn.disabled = false;
        if (this.transcriptNextBtn) this.transcriptNextBtn.disabled = false;
        this.transcriptMarks[this.transcriptMatchIdx]?.classList.add('active');
      }

      return container;
    }

    appendTranscriptHighlightedText(parent, text, query) {
      if (!query) {
        parent.appendChild(document.createTextNode(text));
        return;
      }
      const lower = text.toLowerCase();
      const qLower = query.toLowerCase();
      let start = 0;
      let idx = lower.indexOf(qLower, start);

      while (idx !== -1) {
        if (idx > start) {
          parent.appendChild(document.createTextNode(text.slice(start, idx)));
        }
        const matchText = text.slice(idx, idx + query.length);
        const mark = h('mark', { className: 'yt-transcript-highlight' }, matchText);
        parent.appendChild(mark);
        this.transcriptMarks.push(mark);
        start = idx + query.length;
        idx = lower.indexOf(qLower, start);
      }

      if (start < text.length) {
        parent.appendChild(document.createTextNode(text.slice(start)));
      }
    }

    jumpTranscriptMatch(delta) {
      if (this.transcriptMarks.length === 0) return;
      this.transcriptMarks[this.transcriptMatchIdx]?.classList.remove('active');
      this.transcriptMatchIdx =
        (this.transcriptMatchIdx + delta + this.transcriptMarks.length) % this.transcriptMarks.length;
      const target = this.transcriptMarks[this.transcriptMatchIdx];
      if (target) {
        target.classList.add('active');
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (this.transcriptCountEl) {
        this.transcriptCountEl.textContent = `${this.transcriptMatchIdx + 1} of ${this.transcriptMarks.length}`;
      }
    }

    applyFollowUpThreadHighlights(threadEl) {
      this.threadMarks = [];
      const rootEl = threadEl || this.bodyEl?.querySelector('.yt-thread-wrap');
      if (!rootEl) return;

      for (const oldMark of Array.from(rootEl.querySelectorAll('mark.yt-thread-highlight'))) {
        const parent = oldMark.parentNode;
        if (!parent) continue;
        parent.replaceChild(document.createTextNode(oldMark.textContent || ''), oldMark);
        if (typeof parent.normalize === 'function') parent.normalize();
      }

      const query = String(this.threadSearchQuery || '').trim();
      if (this.threadSearchClearBtn) {
        this.threadSearchClearBtn.style.display = query ? 'flex' : 'none';
      }

      if (query) {
        const qLower = query.toLowerCase();
        const qLen = qLower.length;
        const targets = rootEl.querySelectorAll('.yt-turn-user-text, .yt-ans-bubble .yt-markdown-body');
        for (const targetRoot of targets) {
          const walker = document.createTreeWalker(targetRoot, NodeFilter.SHOW_TEXT, null);
          const textNodes = [];
          let curNode;
          while ((curNode = walker.nextNode())) {
            if (curNode.nodeValue && curNode.nodeValue.toLowerCase().includes(qLower)) {
              textNodes.push(curNode);
            }
          }
          for (const tNode of textNodes) {
            const val = tNode.nodeValue || '';
            const lower = val.toLowerCase();
            let pos = 0;
            let idx = lower.indexOf(qLower, pos);
            if (idx === -1) continue;
            const frag = document.createDocumentFragment();
            while (idx !== -1) {
              if (idx > pos) {
                frag.appendChild(document.createTextNode(val.slice(pos, idx)));
              }
              const mark = h('mark', { className: 'yt-thread-highlight' }, val.slice(idx, idx + qLen));
              frag.appendChild(mark);
              this.threadMarks.push(mark);
              pos = idx + qLen;
              idx = lower.indexOf(qLower, pos);
            }
            if (pos < val.length) {
              frag.appendChild(document.createTextNode(val.slice(pos)));
            }
            tNode.parentNode?.replaceChild(frag, tNode);
          }
        }
      }

      const total = this.threadMarks.length;
      if (total > 0) {
        this.threadMatchIdx =
          typeof this.threadMatchIdx === 'number' && this.threadMatchIdx >= 0 && this.threadMatchIdx < total
            ? this.threadMatchIdx
            : 0;
        this.threadMarks[this.threadMatchIdx]?.classList.add('active');
      } else {
        this.threadMatchIdx = -1;
      }

      if (this.threadSearchCountEl) {
        this.threadSearchCountEl.textContent = resolveFollowUpSearchSummary(this.threadMatchIdx, total, query);
      }
      if (this.threadSearchPrevBtn) this.threadSearchPrevBtn.disabled = total === 0;
      if (this.threadSearchNextBtn) this.threadSearchNextBtn.disabled = total === 0;
    }

    jumpThreadMatch(delta) {
      const total = Array.isArray(this.threadMarks) ? this.threadMarks.length : 0;
      if (total <= 0) return;
      if (this.threadMatchIdx >= 0 && this.threadMarks[this.threadMatchIdx]) {
        this.threadMarks[this.threadMatchIdx].classList.remove('active');
      }
      this.threadMatchIdx = stepFollowUpMatchIndex(this.threadMatchIdx, total, delta);
      const target = this.threadMarks[this.threadMatchIdx];
      if (target) {
        target.classList.add('active');
        if (typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      if (this.threadSearchCountEl) {
        this.threadSearchCountEl.textContent = resolveFollowUpSearchSummary(
          this.threadMatchIdx,
          total,
          this.threadSearchQuery || ''
        );
      }
    }

    toggleTurnSpeech(turnIdx, text) {
      if (this.speakingTurnIdx === turnIdx) {
        this.stopTurnSpeech();
        return;
      }
      this.stopTurnSpeech();
      if (!text || typeof window === 'undefined' || !window.speechSynthesis) return;

      const cleaned = cleanTextForSpeech(text, { skipSilence: false });
      if (!cleaned) return;

      try {
        window.speechSynthesis.cancel();
      } catch (_) {}

      const utt = new SpeechSynthesisUtterance(cleaned);
      utt.rate = this.ttsRate || 1.0;
      utt.pitch = this.ttsPitch || 1.0;
      utt.volume = this.ttsVolume || 1.0;

      const rawVoices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const ranked = rankBrowserSpeechVoices(rawVoices);
      if (ranked[0]) {
        try {
          utt.voice = ranked[0];
        } catch (_) {}
      }

      utt.onstart = () => {
        this.speakingTurnIdx = turnIdx;
        this.renderBody();
      };
      utt.onend = () => {
        if (this.speakingTurnIdx === turnIdx) {
          this.speakingTurnIdx = -1;
          this.turnUtterance = null;
          this.renderBody();
        }
      };
      utt.onerror = () => {
        if (this.speakingTurnIdx === turnIdx) {
          this.speakingTurnIdx = -1;
          this.turnUtterance = null;
          this.renderBody();
        }
      };

      this.speakingTurnIdx = turnIdx;
      this.turnUtterance = utt;
      try {
        window.speechSynthesis.speak(utt);
      } catch (_) {
        this.speakingTurnIdx = -1;
        this.turnUtterance = null;
      }
      this.renderBody();
    }

    stopTurnSpeech() {
      if (this.speakingTurnIdx !== -1) {
        this.speakingTurnIdx = -1;
        this.turnUtterance = null;
        if (typeof window !== 'undefined' && window.speechSynthesis) {
          try {
            window.speechSynthesis.cancel();
          } catch (_) {}
        }
        this.renderBody();
      }
    }
