    appendTranscriptHighlightedText(parent, text, query) {
      if (!query) {
        parent.appendChild(document.createTextNode(text));
        return;
      }
      const segs = typeof splitTextByHighlightTokens === 'function'
        ? splitTextByHighlightTokens(text, query)
        : [{ text: String(text ?? ''), match: false }];
      for (const seg of segs) {
        if (seg.match) {
          const mark = h('mark', {
            className: 'yt-transcript-highlight',
            'data-testid': 'transcript-search-highlight'
          }, seg.text);
          parent.appendChild(mark);
          this.transcriptMarks.push(mark);
        } else {
          parent.appendChild(document.createTextNode(seg.text));
        }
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
          const showText = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4;
          const walker = document.createTreeWalker(targetRoot, showText, null);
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
              const mark = h('mark', { className: 'yt-thread-highlight', 'data-testid': 'followup-search-highlight' }, val.slice(idx, idx + qLen));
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
        this.threadSearchCountEl.style.display = query ? 'inline-flex' : 'none';
        this.threadSearchCountEl.classList?.toggle?.('active', Boolean(query && total > 0));
        this.threadSearchCountEl.classList?.toggle?.('empty', Boolean(query && total === 0));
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
        const q = String(this.threadSearchQuery || '').trim();
        this.threadSearchCountEl.textContent = resolveFollowUpSearchSummary(this.threadMatchIdx, total, q);
        this.threadSearchCountEl.style.display = q ? 'inline-flex' : 'none';
        this.threadSearchCountEl.classList?.toggle?.('active', Boolean(q && total > 0));
        this.threadSearchCountEl.classList?.toggle?.('empty', Boolean(q && total === 0));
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
