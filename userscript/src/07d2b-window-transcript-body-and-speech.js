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
      if (typeof this.transcriptCompactDensity !== 'boolean') {
        this.transcriptCompactDensity = getTranscriptCompactDensity();
      }
      if (typeof this.transcriptFontSize !== 'number') {
        this.transcriptFontSize = getTranscriptFontSize();
      }
      const isCompactDensity = Boolean(this.transcriptCompactDensity);
      const txFontSize = normalizeTranscriptFontSize(this.transcriptFontSize);
      const container = h('div', {
        className: `yt-markdown-body yt-transcript-container yt-tx-fs-${txFontSize}${isCompactDensity ? ' yt-transcript-compact' : ''}`,
        'data-density': isCompactDensity ? 'compact' : 'comfortable',
        'data-font-size': String(txFontSize),
        tabindex: '-1',
        onkeydown: (e) => {
          const action = typeof resolveTranscriptFontShortcutAction === 'function' ? resolveTranscriptFontShortcutAction(e) : null;
          if (!action) return;
          if (typeof e.preventDefault === 'function') e.preventDefault();
          if (action === 'dec') this.stepTranscriptFontSize(-1);
          else if (action === 'inc') this.stepTranscriptFontSize(1);
          else this.setTranscriptFontSize(12, (this.transcriptFontSize || 12) > 12 ? 'dec' : 'inc');
        }
      });
      this.transcriptMarks = [];
      this.transcriptCues = [];
      this._activePlaybackLineEl = null;

      const onManualScroll = () => {
        if (this.closed || this.mode !== 'transcript') return;
        this.syncTranscriptReadingProgress?.(container);
        if (this.followAlong === false || this._followAlongPausedByScroll) return;
        if (!this.hasActiveTranscriptCue?.()) return;
        if (Date.now() - (this._lastAutoScrollAt || 0) < 350) return;
        this.pauseFollowAlongOnManualScroll?.();
      };
      if (this.bodyEl && !this.bodyEl.__ytTxScrollBound && typeof this.bodyEl.addEventListener === 'function') {
        this.bodyEl.__ytTxScrollBound = true;
        this.bodyEl.addEventListener('scroll', onManualScroll, { passive: true });
      }
      if (typeof container.addEventListener === 'function') {
        container.addEventListener('scroll', onManualScroll, { passive: true });
      }

      const query = (this.transcriptSearchQuery || '').trim();
      const queryLower = query.toLowerCase();
      const activeTxText = (this.translationActive && this.translatedText) ? this.translatedText : (this.text || '');
      const lines = activeTxText.split('\n');
      if (typeof this.transcriptHideSponsors !== 'boolean') {
        this.transcriptHideSponsors = getTranscriptHideSponsors();
      }
      const hidePromos = Boolean(this.transcriptHideSponsors);
      let sponsorCount = 0;
      const visibleLinesForStats = [];

      for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i];
        const trimmed = rawLine.trim();
        if (!trimmed) continue;

        const isSponsor = !trimmed.startsWith('#') && isSponsorOrPromoLine(trimmed);
        if (isSponsor) sponsorCount += 1;
        if (hidePromos && isSponsor) continue;

        // In filter-only mode, skip non-matching lines (unless it's the main header)
        if (this.transcriptFilterOnly && queryLower) {
          const hasMatch = typeof splitTextByHighlightTokens === 'function'
            ? splitTextByHighlightTokens(trimmed, query).some((seg) => seg.match)
            : trimmed.toLowerCase().includes(queryLower);
          if (!hasMatch && !trimmed.startsWith('## Transcript')) {
            continue;
          }
        }
        visibleLinesForStats.push(trimmed);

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
            (this.currentSpeakingCue.startSec === sec ||
              this.currentSpeakingCue.rawIndex === i ||
              this.currentSpeakingCue.lineIndex === i)
          );
          const isCurrentlyPlaying = Boolean(
            this.currentPlaybackCue &&
            (this.currentPlaybackCue.startSec === sec ||
              this.currentPlaybackCue.rawIndex === i ||
              this.currentPlaybackCue.lineIndex === i)
          );
          const isHighlighted = isCurrentlySpeaking || isCurrentlyPlaying;

          const lineEl = h('div', {
            className:
              'yt-transcript-line' +
              (isHighlighted ? ' yt-transcript-line-speaking' : '') +
              (isCurrentlyPlaying ? ' yt-transcript-line-playing' : ''),
            'data-start-sec': String(sec),
            'data-ts': tsStr,
            'data-line-idx': String(i),
            'data-scroll-synced': isHighlighted
              ? this.followAlong !== false && !this._followAlongPausedByScroll
                ? 'true'
                : 'paused'
              : 'false'
          });
          if (isCurrentlyPlaying) {
            this._activePlaybackLineEl = lineEl;
          }

          this.transcriptCues.push({
            lineEl,
            rawIndex: i,
            lineIndex: i,
            startSec: sec,
            tsStr,
            text: restText
          });

          if (isCurrentlySpeaking) {
            const badge = h('span', { className: 'yt-speaking-indicator', title: `Speaking ${tsStr}` });
            badge.appendChild(iconSpeaker(12));
            lineEl.appendChild(badge);
          } else if (isCurrentlyPlaying) {
            const badge = h(
              'span',
              { className: 'yt-playback-indicator', title: `Active playback cue ${tsStr}` },
              iconPlay(10),
              h('span', {}, 'Playing')
            );
            lineEl.appendChild(badge);
          }

          const cueJumpBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-cue-jump-btn',
              title: `Jump video to ${tsStr}`,
              'aria-label': `Jump video to ${tsStr}`,
              onclick: (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.seekPlayer(sec);
              }
            },
            iconPlay(10),
            h('span', {}, 'Jump')
          );
          lineEl.appendChild(cueJumpBtn);

          const cueCopyLabel = h('span', {}, 'Copy');
          const cueCopyBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-cue-copy-btn',
              title: `Copy cue ${tsStr} with text`,
              'aria-label': `Copy cue ${tsStr} with text`,
              onclick: (e) => {
                e.preventDefault();
                e.stopPropagation();
                copyTextSafely(`${tsStr} ${restText}`);
                cueCopyLabel.textContent = 'Copied';
                cueCopyBtn.classList?.add?.('copied');
                setTimeout(() => {
                  cueCopyLabel.textContent = 'Copy';
                  cueCopyBtn.classList?.remove?.('copied');
                }, 1400);
                showGlobalToast('Cue copied to clipboard');
                announceLive(`Copied cue ${tsStr}`);
              }
            },
            iconCopy(10),
            cueCopyLabel
          );
          lineEl.appendChild(cueCopyBtn);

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

      this.transcriptSponsorCount = sponsorCount;
      if (typeof this.syncTranscriptHideSponsorsBtn === 'function') {
        this.syncTranscriptHideSponsorsBtn(sponsorCount);
      }
      if (hidePromos && sponsorCount > 0) {
        const banner = h(
          'div',
          { className: 'yt-transcript-sponsor-banner' },
          h('span', {}, `${sponsorCount} sponsor/promo line${sponsorCount === 1 ? '' : 's'} hidden automatically`),
          h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-sponsor-show-btn',
              onclick: () => {
                this.transcriptHideSponsors = false;
                setTranscriptHideSponsors(false);
                this.transcriptMatchIdx = 0;
                this.refreshTranscriptBody();
                showGlobalToast('Showing all transcript lines');
                announceLive('Showing all transcript lines');
              }
            },
            'Show all'
          )
        );
        container.insertBefore(banner, container.firstChild || null);
      }
      if (this.transcriptStatsEl) {
        const stats = computeTranscriptStats(visibleLinesForStats.join('\n'));
        this.transcriptStatsEl.textContent = stats.label;
      }
      if (this.transcriptCopyFilteredBtn) {
        const showFilteredCopy = Boolean(query || hidePromos);
        const filteredCopy = typeof buildFilteredTranscriptCopyText === 'function'
          ? buildFilteredTranscriptCopyText(activeTxText, query, {
              filterOnly: Boolean(this.transcriptFilterOnly),
              hidePromos
            })
          : { text: '', lineCount: 0 };
        this.transcriptCopyFilteredBtn.style.display = showFilteredCopy ? 'inline-flex' : 'none';
        this.transcriptCopyFilteredBtn.disabled = filteredCopy.lineCount === 0;
        const lbl = this.transcriptCopyFilteredBtn.querySelector?.('.yt-transcript-copy-filtered-label');
        if (lbl) lbl.textContent = `Copy filtered (${filteredCopy.lineCount})`;
        const labelPlural = filteredCopy.lineCount === 1 ? '' : 's';
        this.transcriptCopyFilteredBtn.title = `Copy ${filteredCopy.lineCount} filtered transcript line${labelPlural} to clipboard`;
        this.transcriptCopyFilteredBtn.setAttribute?.('aria-label', `Copy ${filteredCopy.lineCount} filtered transcript lines to clipboard`);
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

      this.updateTranscriptSyncCueBtn?.();
      return container;
    }

