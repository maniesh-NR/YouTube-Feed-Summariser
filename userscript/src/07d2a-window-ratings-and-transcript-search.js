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

      const getSubtitleSourceText = () => {
        const activeTxText = (this.translationActive && this.translatedText) ? this.translatedText : (this.text || '');
        const q = (this.transcriptSearchQuery || '').trim().toLowerCase();
        const hidePromos = Boolean(this.transcriptHideSponsors);
        if (!hidePromos && !(this.transcriptFilterOnly && q)) return activeTxText;
        return activeTxText
          .split('\n')
          .filter((l) => {
            const t = l.trim();
            if (hidePromos && t && !t.startsWith('#') && isSponsorOrPromoLine(t)) return false;
            if (this.transcriptFilterOnly && q) {
              return l.toLowerCase().includes(q) || l.startsWith('## Transcript');
            }
            return true;
          })
          .join('\n');
      };

      const downloadSubtitles = (ext) => {
        const srcText = getSubtitleSourceText();
        const content = ext === 'vtt' ? formatTranscriptAsVtt(srcText) : formatTranscriptAsSrt(srcText);
        if (!content) {
          showGlobalToast('No timestamped cues available to export');
          return;
        }
        const safeTitle = (this.title || this.videoId || 'transcript')
          .replace(/[/\\?%*:|"<>]/g, '-')
          .slice(0, 60)
          .trim() || 'transcript';
        const mime = ext === 'vtt' ? 'text/vtt;charset=utf-8' : 'application/x-subrip;charset=utf-8';
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        let a = null;
        try {
          a = document.createElement('a');
          a.href = url;
          a.download = `${safeTitle}.${ext}`;
          document.body.appendChild(a);
          a.click();
        } finally {
          setTimeout(() => {
            try { if (a && a.parentNode) a.parentNode.removeChild(a); } catch (_) {}
            try { URL.revokeObjectURL(url); } catch (_) {}
          }, 500);
        }
        showGlobalToast(`Exported transcript as .${ext}`);
        announceLive(`Exported transcript as ${ext.toUpperCase()}`);
      };

      const copyBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-transcript-copy-btn',
          title: 'Copy transcript to clipboard',
          'aria-label': 'Copy transcript to clipboard',
          onclick: () => {
            copyTextSafely(getSubtitleSourceText());
            showGlobalToast('Transcript copied to clipboard');
            announceLive('Transcript copied to clipboard');
          }
        },
        iconCopy(12),
        h('span', {}, 'Copy')
      );

      const exportSrtBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-transcript-export-srt-btn',
          title: 'Export transcript as SRT subtitles',
          'aria-label': 'Export transcript as SRT subtitles',
          onclick: () => downloadSubtitles('srt')
        },
        iconExport(12),
        h('span', {}, 'SRT')
      );

      const exportVttBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-transcript-export-vtt-btn',
          title: 'Export transcript as WebVTT subtitles',
          'aria-label': 'Export transcript as WebVTT subtitles',
          onclick: () => downloadSubtitles('vtt')
        },
        iconExport(12),
        h('span', {}, 'VTT')
      );

      const jumpInput = h('input', {
        type: 'text',
        className: 'yt-transcript-jump-input',
        placeholder: '1:20',
        'aria-label': 'Jump to timecode',
        title: 'Jump to timecode (e.g. 1:20, 1:05:30, or 90)',
        onkeydown: (e) => {
          if (e.key === 'Escape') {
            jumpInput.value = '';
            jumpInput.blur();
          }
        }
      });

      const handleJumpToTimecode = (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        const sec = parseJumpTimecodeInput(jumpInput.value);
        if (sec === null) {
          showGlobalToast('Enter a valid timecode (e.g. 1:20, 1:05:30, or 90)');
          return;
        }
        const tsStr = formatSecondsToTimestamp(sec);
        this.seekPlayer(sec);
        const cues = Array.isArray(this.transcriptCues) ? this.transcriptCues : [];
        let bestCue = null;
        let bestSec = -1;
        for (let i = 0; i < cues.length; i++) {
          const cue = cues[i];
          if (cue && Number.isFinite(cue.startSec) && cue.startSec <= sec && cue.startSec >= bestSec) {
            bestSec = cue.startSec;
            bestCue = cue;
          }
        }
        if (!bestCue && cues.length > 0) bestCue = cues[0];
        if (bestCue && bestCue.lineEl) {
          for (let i = 0; i < cues.length; i++) {
            cues[i]?.lineEl?.classList?.remove?.('yt-transcript-jump-flash');
          }
          bestCue.lineEl.classList?.add?.('yt-transcript-jump-flash');
          if (this._txJumpFlashTimer) clearTimeout(this._txJumpFlashTimer);
          this._txJumpFlashTimer = setTimeout(() => {
            bestCue.lineEl?.classList?.remove?.('yt-transcript-jump-flash');
          }, 1600);
          try {
            const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
            bestCue.lineEl.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
          } catch (_) {}
        }
        announceLive(`Jumped to ${tsStr}`);
      };

      const jumpBtn = h(
        'button',
        {
          type: 'submit',
          className: 'yt-transcript-jump-btn',
          title: 'Jump to entered timecode'
        },
        'Go'
      );

      const jumpForm = h(
        'form',
        {
          className: 'yt-transcript-jump-form',
          onsubmit: handleJumpToTimecode
        },
        jumpInput,
        jumpBtn
      );

      const speedGroup = h('div', {
        className: 'yt-transcript-speed-group',
        role: 'group',
        'aria-label': 'Transcript playback speed presets'
      });
      this.transcriptSpeedBtns = [];
      const speedPresets = [1, 1.25, 1.5, 2];
      const activeSpeed = typeof this.transcriptSpeedRate === 'number' ? this.transcriptSpeedRate : getTranscriptSpeedRate();
      for (const spd of speedPresets) {
        const isActive = Math.abs(activeSpeed - spd) < 0.01;
        const spdBtn = h(
          'button',
          {
            type: 'button',
            className: `yt-transcript-speed-btn ${isActive ? 'active' : ''}`,
            'data-speed': String(spd),
            'data-testid': `transcript-speed-${spd}x`,
            'aria-label': `${spd}x speed`,
            'aria-pressed': isActive ? 'true' : 'false',
            title: `Set playback speed to ${spd}x`,
            onclick: () => this.setTranscriptSpeedRate(spd)
          },
          `${spd}x`
        );
        this.transcriptSpeedBtns.push(spdBtn);
        speedGroup.appendChild(spdBtn);
      }
      this.transcriptSpeedGroup = speedGroup;

      bar.appendChild(inputWrap);
      bar.appendChild(countBadge);
      bar.appendChild(statsBadge);
      bar.appendChild(jumpForm);
      bar.appendChild(speedGroup);
      bar.appendChild(prevBtn);
      bar.appendChild(nextBtn);
      bar.appendChild(filterToggle);
      bar.appendChild(hideSponsorsBtn);
      bar.appendChild(densityBtn);
      bar.appendChild(followBtn);
      bar.appendChild(syncCueBtn);
      bar.appendChild(copyBtn);
      bar.appendChild(exportSrtBtn);
      bar.appendChild(exportVttBtn);

      return bar;
    }

    setTranscriptSpeedRate(speed) {
      const num = typeof speed === 'number' ? speed : parseFloat(speed);
      const safe = isFinite(num) && num > 0 ? num : 1.0;
      this.transcriptSpeedRate = safe;
      setTranscriptSpeedRate(safe);
      this.ttsRate = safe;
      setLastTtsRate(safe);

      try {
        const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
        if (video && typeof video.playbackRate === 'number') {
          video.playbackRate = safe;
        }
      } catch (_) {}

      try {
        if (this.ttsAudioEl && typeof this.ttsAudioEl.playbackRate === 'number') {
          this.ttsAudioEl.playbackRate = safe;
        }
      } catch (_) {}

      if (Array.isArray(this.transcriptSpeedBtns)) {
        for (const btn of this.transcriptSpeedBtns) {
          if (!btn) continue;
          const btnSpeed = parseFloat(btn.getAttribute('data-speed') || '1');
          const isActive = Math.abs(btnSpeed - safe) < 0.01;
          btn.classList.toggle('active', isActive);
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        }
      }

      showGlobalToast(`Playback speed: ${safe}x`);
      announceLive(`Playback speed set to ${safe}x`);
      return safe;
    }

