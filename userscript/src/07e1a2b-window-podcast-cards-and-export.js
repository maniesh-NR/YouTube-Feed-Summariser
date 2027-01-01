    buildPodcastTurnCard(turn, idx, curIdx, topicLabel = '', isActiveMatch = false) {
      const hostMeta = this.podcastHosts.find((hItem) => hItem.name === turn.speaker);
      const accent = turn.isUser ? 'var(--md-sys-color-primary, #3ea6ff)' : hostMeta?.color || '#38bdf8';
      const q = String(this.podcastTurnSearchQuery || '').trim();
      const mkHighlight = (tag, attrs, rawText) => {
        const node = h(tag, attrs);
        const segs = typeof splitPodcastTextByQuery === 'function' ? splitPodcastTextByQuery(rawText, q) : [{ text: rawText, match: false }];
        segs.forEach((seg) => node.appendChild(seg.match ? h('mark', { className: 'yt-podcast-search-mark', 'data-testid': 'podcast-search-highlight' }, seg.text) : document.createTextNode(seg.text)));
        return node;
      };
      const isActive = idx === curIdx;
      const isSpkFiltered = turn.isUser ? this.podcastSpeakerFilter === '__user__' : String(this.podcastSpeakerFilter || '').toLowerCase() === String(turn.speaker || '').toLowerCase();
      const tsSuffix = typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec) ? ` at ${formatSecondsToTimestamp(turn.timestampSec)}` : '';
      const turnAttrs = {
        className: `yt-podcast-turn ${isActive ? 'active' : ''} ${isActiveMatch ? 'yt-podcast-search-active-match' : ''} ${turn.isUser ? 'yt-podcast-turn-user' : ''} ${turn.isResponse ? 'yt-podcast-turn-reply' : ''}`,
        'data-turn-idx': String(idx),
        'data-speaker': turn.speaker,
        'data-topic': topicLabel ? topicLabel.toLowerCase() : null,
        'data-active-match': isActiveMatch ? 'true' : null,
        'aria-current': isActive ? 'true' : null
      };
      if (!turn.isUser) {
        turnAttrs.role = 'button';
        turnAttrs.tabindex = '0';
        turnAttrs['aria-label'] = `Play turn ${idx + 1} by ${turn.speaker}${tsSuffix}`;
        turnAttrs.onclick = () => { this.podcastActiveTurnIdx = idx; this.playPodcastFromTurn(idx); };
        turnAttrs.onkeydown = (e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.podcastActiveTurnIdx = idx; this.playPodcastFromTurn(idx); }
        };
      }
      const turnCard = h('div', turnAttrs);
      const spkBtn = mkHighlight('button', {
        type: 'button',
        className: `yt-podcast-turn-speaker yt-podcast-speaker-quick-btn${isSpkFiltered ? ' active' : ''}`,
        style: `color:${accent};`,
        'aria-pressed': isSpkFiltered ? 'true' : 'false',
        title: isSpkFiltered ? 'Clear speaker filter' : `Filter dialogue to ${turn.speaker}`,
        onclick: (e) => {
          e.stopPropagation();
          this.podcastSpeakerFilter = isSpkFiltered ? 'all' : (turn.isUser ? '__user__' : turn.speaker);
          this.podcastActiveSearchMatchIdx = 0;
          const spkEl = this.bodyEl?.querySelector('.yt-podcast-speaker-filter');
          if (spkEl) spkEl.value = this.podcastSpeakerFilter;
          this.refreshPodcastDialogueList();
        }
      }, turn.speaker);
      const turnHead = h(
        'div',
        { className: 'yt-podcast-turn-head' },
        spkBtn,
        mkHighlight('span', { className: 'yt-podcast-turn-role' }, turn.role),
        ...(topicLabel ? [mkHighlight('span', { className: 'yt-podcast-turn-topic' }, topicLabel)] : [])
      );
      if (typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec)) {
        const tsLabel = formatSecondsToTimestamp(turn.timestampSec);
        turnHead.appendChild(h('button', {
          type: 'button', className: 'yt-ts-link yt-podcast-ts-jump', 'aria-label': `Jump video to ${tsLabel}`,
          onclick: (e) => { e.stopPropagation(); this.seekPlayer(turn.timestampSec); }
        }, `[${tsLabel}]`));
      }
      turnCard.appendChild(turnHead);
      turnCard.appendChild(mkHighlight('div', { className: 'yt-podcast-turn-text' }, turn.text));
      return turnCard;
    }

    stepPodcastSearchMatch(delta) {
      const state = this.getFilteredPodcastTurnsState();
      if (!state.matchCount) return;
      this.podcastActiveSearchMatchIdx = ((this.podcastActiveSearchMatchIdx || 0) + delta + state.matchCount) % state.matchCount;
      this.refreshPodcastDialogueList();
      const targetIdx = state.matches[this.podcastActiveSearchMatchIdx]?.index;
      const card = typeof targetIdx === 'number' ? this.bodyEl?.querySelector(`.yt-podcast-turn[data-turn-idx="${targetIdx}"]`) : null;
      if (card && typeof card.scrollIntoView === 'function') {
        const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        try { card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' }); } catch (_) {}
      }
    }

    resetPodcastFilters() {
      this.podcastTurnSearchQuery = '';
      this.podcastCategoryFilter = 'all';
      this.podcastSpeakerFilter = 'all';
      this.podcastTopicFilter = 'all';
      this.podcastSortOrder = 'chronological';
      this.podcastActiveSearchMatchIdx = 0;
      const setVal = (sel, val) => { const el = this.bodyEl?.querySelector(sel); if (el) el.value = val; };
      setVal('.yt-podcast-search-input', '');
      setVal('.yt-podcast-speaker-filter', 'all');
      setVal('.yt-podcast-topic-filter', 'all');
      setVal('.yt-podcast-sort-select', 'chronological');
      this.refreshPodcastDialogueList();
      const inputEl = this.bodyEl?.querySelector('.yt-podcast-search-input');
      if (inputEl && typeof inputEl.focus === 'function') { try { inputEl.focus(); } catch (_) {} }
    }

    buildPodcastTurnFilterEmptyEl() {
      return h('div', { className: 'yt-podcast-search-empty', role: 'status' },
        h('div', {}, 'No dialogue turns match your current search, category, speaker, or topic filter.'),
        h('button', { type: 'button', className: 'yt-sec-btn yt-podcast-export-btn', onclick: () => this.resetPodcastFilters() }, 'Reset filters')
      );
    }

    getFilteredPodcastTurnsState() {
      const turns = Array.isArray(this.podcastEpisode?.turns) ? this.podcastEpisode.turns : [];
      return filterPodcastEpisodeTurns(turns, {
        query: this.podcastTurnSearchQuery || '',
        category: this.podcastCategoryFilter || 'all',
        speaker: this.podcastSpeakerFilter || 'all',
        topic: this.podcastTopicFilter || 'all',
        sortBy: this.podcastSortOrder || 'chronological'
      });
    }

    syncPodcastSearchMeta(filterState) {
      if (!this.bodyEl) return;
      const countEl = this.bodyEl.querySelector('.yt-podcast-search-count');
      if (countEl) countEl.textContent = filterState.hasActiveFilter ? `${filterState.matchCount} of ${filterState.totalCount}` : `${filterState.totalCount} turn${filterState.totalCount === 1 ? '' : 's'}`;
      const clearBtn = this.bodyEl.querySelector('.yt-podcast-search-clear');
      if (clearBtn) clearBtn.style.display = this.podcastTurnSearchQuery ? 'inline-flex' : 'none';
      const resetBtn = this.bodyEl.querySelector('.yt-podcast-filter-reset-btn');
      if (resetBtn) resetBtn.style.display = filterState.hasActiveFilter || filterState.hasActiveSort ? 'inline-flex' : 'none';
      const hasQuery = Boolean(String(this.podcastTurnSearchQuery || '').trim());
      const navEl = this.bodyEl.querySelector('.yt-podcast-match-nav');
      if (navEl) {
        navEl.style.display = hasQuery ? 'inline-flex' : 'none';
        navEl.classList?.toggle?.('empty', hasQuery && filterState.matchCount === 0);
        const navLabel = navEl.querySelector('.yt-podcast-match-nav-label');
        if (navLabel) {
          navLabel.textContent = filterState.matchCount > 0
            ? `${((this.podcastActiveSearchMatchIdx || 0) % filterState.matchCount) + 1}/${filterState.matchCount}`
            : '0/0';
        }
        const prevBtn = navEl.querySelector('[data-testid="podcast-match-prev"]');
        const nextBtn = navEl.querySelector('[data-testid="podcast-match-next"]');
        if (prevBtn) prevBtn.disabled = filterState.matchCount === 0;
        if (nextBtn) nextBtn.disabled = filterState.matchCount === 0;
      }
      const activeCat = String(this.podcastCategoryFilter || 'all').toLowerCase();
      (this.bodyEl.querySelectorAll?.('.yt-podcast-category-pill') || []).forEach((pill) => {
        const on = String(pill.getAttribute('data-category') || '').toLowerCase() === activeCat;
        pill.classList?.toggle?.('active', on);
        pill.setAttribute?.('aria-pressed', on ? 'true' : 'false');
      });
      const activeTopic = String(this.podcastTopicFilter || 'all').toLowerCase();
      (this.bodyEl.querySelectorAll?.('.yt-podcast-topic-chip') || []).forEach((chip) => {
        const on = activeTopic !== 'all' && String(chip.getAttribute('data-topic') || '').toLowerCase() === activeTopic;
        chip.classList?.toggle?.('active', on);
        chip.setAttribute?.('aria-pressed', on ? 'true' : 'false');
      });
      const topEl = this.bodyEl.querySelector('.yt-podcast-topic-filter');
      if (topEl) topEl.value = this.podcastTopicFilter || 'all';
    }

    refreshPodcastDialogueList() {
      if (!this.bodyEl || this.mode !== 'podcast' || !this.podcastEpisode) return;
      const listEl = this.bodyEl.querySelector('.yt-podcast-dialogue-list');
      if (!listEl) return;
      const filterState = this.getFilteredPodcastTurnsState();
      this.syncPodcastSearchMeta(filterState);
      clearEl(listEl);
      if (filterState.matches.length === 0) { listEl.appendChild(this.buildPodcastTurnFilterEmptyEl()); return; }
      const curIdx = this.podcastActiveTurnIdx || 0;
      const hasQuery = Boolean(String(this.podcastTurnSearchQuery || '').trim());
      const activePos = filterState.matchCount > 0 ? (this.podcastActiveSearchMatchIdx || 0) % filterState.matchCount : -1;
      filterState.matches.forEach(({ turn, index, topic }, pos) => {
        listEl.appendChild(this.buildPodcastTurnCard(turn, index, curIdx, topic || '', hasQuery && pos === activePos));
      });
    }

    appendPodcastTurnDom(fromIdx) {
      if (!this.bodyEl || this.mode !== 'podcast' || !this.podcastEpisode) return;
      const listEl = this.bodyEl.querySelector('.yt-podcast-dialogue-list');
      if (!listEl) return;
      const filterState = this.getFilteredPodcastTurnsState();
      this.syncPodcastSearchMeta(filterState);
      const newMatches = filterState.matches.filter((m) => m.index >= Math.max(0, fromIdx));
      if (newMatches.length === 0) return;
      const emptyEl = listEl.querySelector('.yt-podcast-search-empty');
      if (emptyEl && typeof emptyEl.remove === 'function') emptyEl.remove();
      const curIdx = this.podcastActiveTurnIdx || 0;
      newMatches.forEach(({ turn, index, topic }) => { listEl.appendChild(this.buildPodcastTurnCard(turn, index, curIdx, topic || '', false)); });
    }

    async exportPodcastScript(format = 'md') {
      if (!this.podcastEpisode || !Array.isArray(this.podcastEpisode.turns) || this.podcastEpisode.turns.length === 0) {
        this.showTtsFeedback('Generate a podcast episode first to export');
        return;
      }
      const meta = {
        videoId: this.videoId || '',
        videoTitle: this.title || this.podcastEpisode.title || 'Podcast Episode',
        channel: this.channel || ''
      };
      const isJson = format === 'json';
      const payload = isJson
        ? formatPodcastEpisodeJson(this.podcastEpisode, meta)
        : formatPodcastEpisodeMarkdown(this.podcastEpisode, meta);
      const filename = buildPodcastExportFilename(meta.videoTitle, isJson ? 'json' : 'md');

      if (format === 'copy') {
        let copied = false;
        if (typeof GM_setClipboard === 'function') {
          try {
            GM_setClipboard(payload, 'text');
            copied = true;
          } catch (_) {}
        }
        if (!copied && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(payload);
            copied = true;
          } catch (_) {}
        }
        const msg = copied ? 'Podcast script copied (Markdown)' : 'Copy unavailable — try Download .md';
        this.showTtsFeedback(msg);
        announceLive(msg);
        return;
      }

      try {
        const mime = isJson ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8';
        const blob = new Blob([payload], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => {
          try { URL.revokeObjectURL(url); } catch (_) {}
        }, 1500);
        const msg = `Exported ${filename}`;
        this.showTtsFeedback(msg);
        announceLive(msg);
      } catch (_) {
        this.showTtsFeedback('Could not download podcast script');
      }
    }
