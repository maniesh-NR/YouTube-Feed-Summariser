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
