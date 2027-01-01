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

      const initialFilteredCopy = typeof buildFilteredTranscriptCopyText === 'function'
        ? buildFilteredTranscriptCopyText(
            (this.translationActive && this.translatedText) ? this.translatedText : (this.text || ''),
            this.transcriptSearchQuery || '',
            { filterOnly: Boolean(this.transcriptFilterOnly), hidePromos: Boolean(this.transcriptHideSponsors) }
          )
        : { text: '', lineCount: 0 };
      const showInitialFilteredCopy = Boolean(String(this.transcriptSearchQuery || '').trim() || this.transcriptHideSponsors);
      const copyFilteredBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-transcript-copy-filtered-btn',
          'data-testid': 'transcript-copy-filtered-btn',
          title: `Copy ${initialFilteredCopy.lineCount} filtered transcript line${initialFilteredCopy.lineCount === 1 ? '' : 's'} to clipboard`,
          'aria-label': `Copy ${initialFilteredCopy.lineCount} filtered transcript lines to clipboard`,
          disabled: initialFilteredCopy.lineCount === 0,
          style: showInitialFilteredCopy ? 'display:inline-flex;' : 'display:none;',
          onclick: () => {
            const activeTxText = (this.translationActive && this.translatedText) ? this.translatedText : (this.text || '');
            const res = buildFilteredTranscriptCopyText(activeTxText, this.transcriptSearchQuery || '', {
              filterOnly: Boolean(this.transcriptFilterOnly),
              hidePromos: Boolean(this.transcriptHideSponsors)
            });
            if (!res.lineCount) {
              showGlobalToast('No filtered transcript lines to copy');
              return;
            }
            copyTextSafely(res.text);
            const msg = `Copied ${res.lineCount} filtered transcript line${res.lineCount === 1 ? '' : 's'}`;
            showGlobalToast(msg);
            announceLive(msg);
          }
        },
        iconCopy(12),
        h('span', { className: 'yt-transcript-copy-filtered-label' }, `Copy filtered (${initialFilteredCopy.lineCount})`)
      );
      this.transcriptCopyFilteredBtn = copyFilteredBtn;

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

      if (typeof this.transcriptFontSize !== 'number') {
        this.transcriptFontSize = getTranscriptFontSize();
      }
      const initialTxFontSize = normalizeTranscriptFontSize(this.transcriptFontSize);
      const fontDecBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-transcript-font-btn yt-transcript-font-dec-btn',
          'data-testid': 'transcript-font-dec',
          'aria-label': 'Decrease transcript font size',
          title: initialTxFontSize <= 11 ? 'Minimum transcript font size (11px)' : 'Decrease transcript font size (A- or - key; 0 resets)',
          disabled: initialTxFontSize <= 11,
          onclick: () => this.stepTranscriptFontSize(-1)
        },
        'A-'
      );
      const initialStepIdx = Math.max(1, TRANSCRIPT_FONT_SIZE_STEPS.indexOf(initialTxFontSize) + 1);
      const fontSizeLabel = h(
        'span',
        {
          className: 'yt-transcript-font-size-label',
          'data-testid': 'transcript-font-size-label',
          'aria-live': 'polite'
        },
        `${initialTxFontSize}px`
      );
      const fontScaleDots = TRANSCRIPT_FONT_SIZE_STEPS.map((step, i) =>
        h('span', {
          className: `yt-transcript-font-scale-dot${step <= initialTxFontSize ? ' filled' : ''}${step === initialTxFontSize ? ' current' : ''}`,
          'data-step-size': String(step),
          style: `height:${3 + i}px;`
        })
      );
      const fontScale = h(
        'span',
        {
          className: 'yt-transcript-font-scale',
          'data-testid': 'transcript-font-scale',
          'data-step': String(initialStepIdx),
          role: 'meter',
          'aria-label': 'Transcript text size scale',
          'aria-valuemin': '11',
          'aria-valuemax': '16',
          'aria-valuenow': String(initialTxFontSize)
        },
        ...fontScaleDots
      );
      const fontReadout = h(
        'div',
        {
          className: 'yt-transcript-font-readout',
          'data-changing': 'false'
        },
        fontSizeLabel,
        fontScale
      );
      const fontIncBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-transcript-font-btn yt-transcript-font-inc-btn',
          'data-testid': 'transcript-font-inc',
          'aria-label': 'Increase transcript font size',
          title: initialTxFontSize >= 16 ? 'Maximum transcript font size (16px)' : 'Increase transcript font size (A+ or + key; 0 resets)',
          disabled: initialTxFontSize >= 16,
          onclick: () => this.stepTranscriptFontSize(1)
        },
        'A+'
      );
      const fontGroup = h(
        'div',
        {
          className: 'yt-transcript-font-group',
          role: 'group',
          'aria-label': 'Transcript font size',
          'data-contrast': 'high',
          'data-changing': 'false',
          'data-last-dir': ''
        },
        fontDecBtn,
        fontReadout,
        fontIncBtn
      );
      this.transcriptFontGroup = fontGroup;
      this.transcriptFontReadout = fontReadout;
      this.transcriptFontScale = fontScale;
      this.transcriptFontScaleDots = fontScaleDots;
      this.transcriptFontDecBtn = fontDecBtn;
      this.transcriptFontIncBtn = fontIncBtn;
      this.transcriptFontSizeLabel = fontSizeLabel;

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
      bar.appendChild(fontGroup);
      bar.appendChild(followBtn);
      bar.appendChild(syncCueBtn);
      bar.appendChild(copyBtn);
      bar.appendChild(copyFilteredBtn);
      bar.appendChild(exportSrtBtn);
      bar.appendChild(exportVttBtn);

      return bar;
    }

