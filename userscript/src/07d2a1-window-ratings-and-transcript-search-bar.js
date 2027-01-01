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
          } else if (e.key === 'Escape' && (this.transcriptSearchQuery || input.value)) {
            e.preventDefault?.();
            e.stopPropagation?.();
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
          type: 'button',
          className: 'yt-transcript-clear-btn',
          'data-testid': 'transcript-search-clear-btn',
          'aria-keyshortcuts': 'Escape',
          'aria-label': 'Clear transcript search',
          title: 'Clear search (Esc)',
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

      const statsTxText = (this.translationActive && this.translatedText) ? this.translatedText : (this.text || '');
      const initialStats = computeTranscriptStats(statsTxText);
      const statsBadge = h(
        'span',
        {
          className: 'yt-transcript-stats-badge',
          title: 'Estimated word count and reading time for the currently visible transcript lines (200 wpm)'
        },
        initialStats.label
      );
      this.transcriptStatsEl = statsBadge;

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
            this._followAlongPausedByScroll = false;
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
            if (this.followAlong && this.mode === 'transcript') {
              if (this.currentSpeakingCue && (this.ttsState === 'playing' || this.ttsState === 'paused')) {
                this.highlightActiveTranscriptLine(this.currentSpeakingCue, { kind: 'tts', forceScroll: true });
              } else if (this.currentPlaybackCue) {
                this.highlightActiveTranscriptLine(this.currentPlaybackCue, { kind: 'playback', forceScroll: true });
              }
            } else if (!this.followAlong && this.bodyEl) {
              for (const line of this.bodyEl.querySelectorAll('.yt-transcript-line[data-scroll-synced="true"]')) {
                line.setAttribute('data-scroll-synced', 'paused');
              }
            }
            this.updateTranscriptSyncCueBtn?.();
            announceLive(this.followAlong ? 'Follow-along auto-scroll enabled' : 'Follow-along auto-scroll paused');
          }
        },
        iconSync(12),
        h('span', {}, this.followAlong ? 'Follow-Along: On' : 'Follow-Along: Paused')
      );
      this.transcriptFollowBtn = followBtn;

      const syncCueBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-transcript-sync-cue-btn',
          'data-testid': 'transcript-sync-cue-btn',
          'data-paused-by-scroll': this._followAlongPausedByScroll ? 'true' : 'false',
          'aria-label': 'Sync transcript to active cue',
          title: 'Sync transcript to active cue and resume follow-along',
          style: 'display:none;',
          onclick: () => this.syncToActiveTranscriptCue?.()
        },
        iconSync(12),
        h('span', {}, 'Sync to cue')
      );
      this.transcriptSyncCueBtn = syncCueBtn;
      this.updateTranscriptSyncCueBtn?.();

      if (typeof this.transcriptHideSponsors !== 'boolean') {
        this.transcriptHideSponsors = getTranscriptHideSponsors();
      }

      const syncHideSponsorsBtn = (count) => {
        if (!this.transcriptHideSponsorsBtn) return;
        const active = Boolean(this.transcriptHideSponsors);
        this.transcriptHideSponsorsBtn.classList.toggle('active', active);
        this.transcriptHideSponsorsBtn.setAttribute('aria-checked', active ? 'true' : 'false');
        const labelText = active
          ? count > 0
            ? `Promos hidden (${count})`
            : 'Promos hidden'
          : count > 0
            ? `Hide promos (${count})`
            : 'Hide promos';
        const spanEl = this.transcriptHideSponsorsBtn.querySelector('.yt-transcript-hide-sponsors-label');
        if (spanEl) spanEl.textContent = labelText;
      };
      this.syncTranscriptHideSponsorsBtn = syncHideSponsorsBtn;

      const activeTxForCount = (this.translationActive && this.translatedText) ? this.translatedText : (this.text || '');
      const initialSponsorCount = activeTxForCount.split('\n').reduce((acc, rawLine) => {
        const t = rawLine.trim();
        return acc + (t && !t.startsWith('#') && isSponsorOrPromoLine(t) ? 1 : 0);
      }, 0);

      const switchTrack = h(
        'span',
        { className: 'yt-transcript-switch-track', 'aria-hidden': 'true' },
        h('span', { className: 'yt-transcript-switch-thumb' })
      );

      const hideSponsorsBtn = h(
        'button',
        {
          type: 'button',
          role: 'switch',
          className: `yt-sec-btn yt-transcript-hide-sponsors-btn ${this.transcriptHideSponsors ? 'active' : ''}`,
          'aria-checked': this.transcriptHideSponsors ? 'true' : 'false',
          title: 'Automatically hide detected sponsor segments and promo lines (saved across videos; applies to Copy, SRT, and VTT)',
          'aria-label': 'Automatically hide sponsor segments and promo lines',
          onclick: () => {
            this.transcriptHideSponsors = !this.transcriptHideSponsors;
            setTranscriptHideSponsors(this.transcriptHideSponsors);
            this.transcriptMatchIdx = 0;
            this.refreshTranscriptBody();
            const curCount = this.transcriptSponsorCount || 0;
            const msg = this.transcriptHideSponsors
              ? curCount > 0
                ? `Hid ${curCount} sponsor/promo line${curCount === 1 ? '' : 's'}`
                : 'Auto-hide sponsors & promos enabled'
              : 'Showing all transcript lines';
            showGlobalToast(msg);
            announceLive(msg);
          }
        },
        switchTrack,
        h('span', { className: 'yt-transcript-hide-sponsors-label' }, this.transcriptHideSponsors
          ? initialSponsorCount > 0
            ? `Promos hidden (${initialSponsorCount})`
            : 'Promos hidden'
          : initialSponsorCount > 0
            ? `Hide promos (${initialSponsorCount})`
            : 'Hide promos')
      );
      this.transcriptHideSponsorsBtn = hideSponsorsBtn;

      if (typeof this.transcriptCompactDensity !== 'boolean') {
        this.transcriptCompactDensity = getTranscriptCompactDensity();
      }
      const densityBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-sec-btn yt-transcript-density-btn ${this.transcriptCompactDensity ? 'active' : ''}`,
          'aria-pressed': this.transcriptCompactDensity ? 'true' : 'false',
          'data-density': this.transcriptCompactDensity ? 'compact' : 'comfortable',
          'data-testid': 'transcript-density-toggle',
          title: this.transcriptCompactDensity
            ? 'Line spacing: Compact (click for Comfortable)'
            : 'Line spacing: Comfortable (click for Compact)',
          'aria-label': 'Toggle transcript compact or comfortable line spacing',
          onclick: () => {
            this.transcriptCompactDensity = !this.transcriptCompactDensity;
            setTranscriptCompactDensity(this.transcriptCompactDensity);
            const isCompact = Boolean(this.transcriptCompactDensity);
            densityBtn.classList.toggle('active', isCompact);
            densityBtn.setAttribute('aria-pressed', isCompact ? 'true' : 'false');
            densityBtn.setAttribute('data-density', isCompact ? 'compact' : 'comfortable');
            densityBtn.title = isCompact
              ? 'Line spacing: Compact (click for Comfortable)'
              : 'Line spacing: Comfortable (click for Compact)';
            const labelEl = densityBtn.querySelector('.yt-transcript-density-label');
            if (labelEl) {
              labelEl.textContent = isCompact ? 'Spacing: Compact' : 'Spacing: Comfort';
            }
            const container = this.bodyEl?.querySelector('.yt-transcript-container');
            if (container) {
              container.classList.toggle('yt-transcript-compact', isCompact);
              container.setAttribute('data-density', isCompact ? 'compact' : 'comfortable');
            }
            const msg = isCompact ? 'Transcript spacing: Compact' : 'Transcript spacing: Comfortable';
            showGlobalToast(msg);
            announceLive(msg);
          }
        },
        h('span', { className: 'yt-transcript-density-label' }, this.transcriptCompactDensity ? 'Spacing: Compact' : 'Spacing: Comfort')
      );
      this.transcriptDensityBtn = densityBtn;
