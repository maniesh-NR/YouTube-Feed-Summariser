    buildPodcastSearchAndDialogueSection(wrap, ep, curIdx) {
      // 4. Dialogue Script Search, Speaker Filter & Interactive Q&A Feed
      const initialFilterState = this.getFilteredPodcastTurnsState();
      const speakerNames = [];
      ep.turns.forEach((t) => {
        if (t && !t.isUser && t.speaker && !speakerNames.includes(t.speaker)) {
          speakerNames.push(t.speaker);
        }
      });
      const hasUserQa = ep.turns.some((t) => t && (t.isUser || t.isResponse));

      const clearPodcastSearch = () => {
        this.podcastTurnSearchQuery = '';
        this.podcastActiveSearchMatchIdx = 0;
        searchInput.value = '';
        this.refreshPodcastDialogueList();
        if (typeof searchInput.focus === 'function') {
          try { searchInput.focus(); } catch (_) {}
        }
      };
      const searchInput = h('input', {
        type: 'text',
        className: 'yt-podcast-search-input',
        value: this.podcastTurnSearchQuery || '',
        placeholder: 'Search dialogue turns, speakers, or timestamps…',
        'aria-label': 'Search podcast dialogue turns',
        oninput: (e) => {
          this.podcastTurnSearchQuery = e.target.value;
          this.podcastActiveSearchMatchIdx = 0;
          this.refreshPodcastDialogueList();
        },
        onkeydown: (e) => {
          if (e.key === 'Escape' && this.podcastTurnSearchQuery) {
            e.preventDefault();
            e.stopPropagation();
            clearPodcastSearch();
          } else if (e.key === 'Enter' && String(this.podcastTurnSearchQuery || '').trim()) {
            e.preventDefault();
            this.stepPodcastSearchMatch(e.shiftKey ? -1 : 1);
          }
        }
      });
      searchInput._ytaisClearSearch = clearPodcastSearch;

      const clearSearchBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-podcast-search-clear',
          'data-testid': 'podcast-search-clear-btn',
          'aria-keyshortcuts': 'Escape',
          title: 'Clear search (Esc)',
          'aria-label': 'Clear dialogue search',
          style: this.podcastTurnSearchQuery ? 'display:inline-flex;' : 'display:none;',
          onclick: clearPodcastSearch
        },
        '×'
      );

      const hasInitialQuery = Boolean(String(this.podcastTurnSearchQuery || '').trim());
      const hasInitialMatches = initialFilterState.matchCount > 0;
      const initialActivePos = hasInitialMatches
        ? ((this.podcastActiveSearchMatchIdx || 0) % initialFilterState.matchCount)
        : -1;
      const matchNav = h(
        'div',
        {
          className: `yt-podcast-match-nav${hasInitialQuery && !hasInitialMatches ? ' empty' : ''}`,
          'data-testid': 'podcast-match-nav',
          role: 'group',
          'aria-label': 'Jump between matching turns',
          style: hasInitialQuery ? 'display:inline-flex;' : 'display:none;'
        },
        h('span', {
          className: 'yt-podcast-match-nav-label',
          'data-testid': 'podcast-match-nav-label',
          'aria-live': 'polite'
        },
          hasInitialMatches ? `${initialActivePos + 1}/${initialFilterState.matchCount}` : '0/0'
        ),
        h('button', {
          type: 'button',
          className: 'yt-podcast-match-nav-btn',
          'data-testid': 'podcast-match-prev',
          'aria-label': 'Previous matching turn',
          title: 'Previous match (Shift+Enter)',
          disabled: !hasInitialMatches,
          onclick: () => this.stepPodcastSearchMatch(-1)
        }, '‹'),
        h('button', {
          type: 'button',
          className: 'yt-podcast-match-nav-btn',
          'data-testid': 'podcast-match-next',
          'aria-label': 'Next matching turn',
          title: 'Next match (Enter)',
          disabled: !hasInitialMatches,
          onclick: () => this.stepPodcastSearchMatch(1)
        }, '›')
      );
      matchNav.style.display = hasInitialQuery ? 'inline-flex' : 'none';

      const activeSpeaker = this.podcastSpeakerFilter || 'all';
      const speakerSelect = h(
        'select',
        {
          className: 'yt-select yt-podcast-speaker-filter',
          'aria-label': 'Filter dialogue by speaker',
          onchange: (e) => {
            this.podcastSpeakerFilter = e.target.value;
            this.podcastActiveSearchMatchIdx = 0;
            this.refreshPodcastDialogueList();
          }
        },
        h('option', { value: 'all', selected: activeSpeaker === 'all' }, 'All speakers'),
        ...speakerNames.map((name) =>
          h('option', { value: name, selected: activeSpeaker === name }, name)
        ),
        ...(hasUserQa
          ? [h('option', { value: '__user__', selected: activeSpeaker === '__user__' }, 'Listener Q&A')]
          : [])
      );

      const availableTopics = typeof extractPodcastTopics === 'function' ? extractPodcastTopics(ep.turns) : [];
      const activeTopic = String(this.podcastTopicFilter || 'all').toLowerCase();
      const topicSelect = availableTopics.length > 0
        ? h(
            'select',
            {
              className: 'yt-select yt-podcast-topic-filter',
              'aria-label': 'Filter dialogue by topic',
              'data-testid': 'podcast-topic-filter',
              onchange: (e) => {
                this.podcastTopicFilter = e.target.value;
                this.podcastActiveSearchMatchIdx = 0;
                this.refreshPodcastDialogueList();
              }
            },
            h('option', { value: 'all', selected: activeTopic === 'all' }, 'All topics'),
            ...availableTopics.map((item) =>
              h('option', { value: item.topic, selected: activeTopic === item.topic }, `${item.label} (${item.count})`)
            )
          )
        : null;

      const sortOptions = Array.isArray(PODCAST_TURN_SORT_OPTIONS)
        ? PODCAST_TURN_SORT_OPTIONS
        : [
            { value: 'chronological', label: 'Chronological' },
            { value: 'reverse', label: 'Newest first' },
            { value: 'speaker', label: 'Speaker (A–Z)' },
            { value: 'topic', label: 'Topic (A–Z)' },
            { value: 'timestamp', label: 'Timestamp' }
          ];
      const activeSort = this.podcastSortOrder || 'chronological';
      const sortSelect = h(
        'select',
        {
          className: 'yt-select yt-podcast-sort-select',
          'aria-label': 'Sort podcast dialogue turns',
          'data-testid': 'podcast-sort-select',
          onchange: (e) => {
            this.podcastSortOrder = e.target.value;
            this.podcastActiveSearchMatchIdx = 0;
            this.refreshPodcastDialogueList();
          }
        },
        ...sortOptions.map((opt) =>
          h('option', { value: opt.value, selected: activeSort === opt.value }, opt.label)
        )
      );

      const searchCount = h(
        'span',
        {
          className: 'yt-podcast-search-count',
          'data-testid': 'podcast-search-count',
          'aria-live': 'polite'
        },
        initialFilterState.hasActiveFilter
          ? `${initialFilterState.matchCount} of ${initialFilterState.totalCount}`
          : `${initialFilterState.totalCount} turn${initialFilterState.totalCount === 1 ? '' : 's'}`
      );

      const resetFilterBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-podcast-filter-reset-btn',
          'data-testid': 'podcast-filter-reset',
          'aria-label': 'Reset podcast filters and sort order',
          style: initialFilterState.hasActiveFilter || initialFilterState.hasActiveSort ? 'display:inline-flex;' : 'display:none;',
          onclick: () => this.resetPodcastFilters()
        },
        'Reset'
      );

      const filterControlsRow = h(
        'div',
        { className: 'yt-podcast-filter-row' },
        searchInput,
        clearSearchBtn,
        matchNav,
        speakerSelect,
        ...(topicSelect ? [topicSelect] : []),
        sortSelect,
        searchCount,
        resetFilterBtn
      );

      const searchBar = h(
        'div',
        { className: 'yt-podcast-search-bar', role: 'search', 'aria-label': 'Search, filter, and sort podcast dialogue' },
        filterControlsRow
      );

      const activeCategory = typeof normalizePodcastTurnCategory === 'function'
        ? normalizePodcastTurnCategory(this.podcastCategoryFilter)
        : (this.podcastCategoryFilter || 'all');
      const categoryCounts = typeof computePodcastCategoryCounts === 'function'
        ? computePodcastCategoryCounts(ep.turns)
        : [];
      const visibleCategories = categoryCounts.filter((c) => c.value === 'all' || c.count > 0 || c.value === activeCategory);
      if (visibleCategories.length > 0) {
        const catPillsRow = h(
          'div',
          {
            className: 'yt-podcast-category-pills',
            'data-testid': 'podcast-category-pills',
            role: 'group',
            'aria-label': 'Quick filter by turn category'
          },
          ...visibleCategories.map((cat) => {
            const isCatActive = activeCategory === cat.value;
            return h(
              'button',
              {
                type: 'button',
                className: `yt-podcast-category-pill${isCatActive ? ' active' : ''}`,
                'data-category': cat.value,
                'data-testid': `podcast-category-pill-${cat.value}`,
                'aria-pressed': isCatActive ? 'true' : 'false',
                onclick: () => {
                  const cur = String(this.podcastCategoryFilter || 'all').toLowerCase();
                  this.podcastCategoryFilter = cur === cat.value && cat.value !== 'all' ? 'all' : cat.value;
                  this.podcastActiveSearchMatchIdx = 0;
                  this.refreshPodcastDialogueList();
                }
              },
              `${cat.label} ${cat.count}`
            );
          })
        );
        searchBar.appendChild(catPillsRow);
      }

      if (availableTopics.length > 0) {
        const chipsRow = h(
          'div',
          { className: 'yt-podcast-topic-chips', role: 'group', 'aria-label': 'Quick filter by discussion topic' },
          h('span', { className: 'yt-podcast-topic-chips-label' }, 'Topics'),
          ...availableTopics.map((item) => {
            const isChipActive = activeTopic !== 'all' && activeTopic === item.topic;
            return h(
              'button',
              {
                type: 'button',
                className: `yt-podcast-topic-chip ${isChipActive ? 'active' : ''}`,
                'data-topic': item.topic,
                'aria-pressed': isChipActive ? 'true' : 'false',
                onclick: () => {
                  const cur = String(this.podcastTopicFilter || 'all').toLowerCase();
                  this.podcastTopicFilter = cur === item.topic ? 'all' : item.topic;
                  this.podcastActiveSearchMatchIdx = 0;
                  this.refreshPodcastDialogueList();
                }
              },
              `${item.label} ${item.count}`
            );
          })
        );
        searchBar.appendChild(chipsRow);
      }
      wrap.appendChild(searchBar);

      const dialogueList = h('div', { className: 'yt-podcast-dialogue-list' });
      if (initialFilterState.matches.length === 0) {
        dialogueList.appendChild(this.buildPodcastTurnFilterEmptyEl());
      } else {
        initialFilterState.matches.forEach(({ turn, index, topic }, pos) => {
          dialogueList.appendChild(this.buildPodcastTurnCard(turn, index, curIdx, topic || '', hasInitialQuery && pos === initialActivePos));
        });
      }
      wrap.appendChild(dialogueList);

      return wrap;
    }
