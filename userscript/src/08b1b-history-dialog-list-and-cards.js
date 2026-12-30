  // --- PREVIOUS SUMMARIES & HISTORY DIALOG (LIST RENDERER & CARD BUILDER) ---
  function buildHistoryDialogCard(ctx, entry, entryIdx, onRerender) {
    const {
      selectedIds,
      listState,
      tagShortLabelMap,
      dateFormatter,
      searchInput,
      closeHistory
    } = ctx;
    const item = entry.item;
    const isPinned = Boolean(entry.pinned);
    const isKeyboardActive = entryIdx === listState.activeKeyboardIdx;
    const card = h('div', {
      id: `yt-us-history-card-${item.videoId}`,
      className: `yt-history-card${isPinned ? ' is-pinned' : ''}${isKeyboardActive ? ' is-keyboard-active' : ''}`,
      'data-history-card-id': item.videoId,
      'data-history-pinned': isPinned ? 'true' : 'false',
      'data-history-keyboard-active': isKeyboardActive ? 'true' : 'false'
    });

    const selectCheckbox = h('input', {
      type: 'checkbox',
      className: 'yt-history-select-checkbox',
      'data-history-select': item.videoId,
      'aria-label': `Select ${item.title}`,
      checked: selectedIds.has(item.videoId),
      onchange: () => {
        if (selectCheckbox.checked) selectedIds.add(item.videoId);
        else selectedIds.delete(item.videoId);
        onRerender();
      }
    });
    card.appendChild(selectCheckbox);

    // Left: Thumbnail preview
    const thumbWrap = h(
      'div',
      {
        className: 'yt-history-thumb-wrap',
        onclick: () => {
          closeHistory({ skipRestoreFocus: true });
          openForVideo({ videoId: item.videoId, title: item.title, mode: item.mode });
        }
      },
      h('img', {
        src: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
        alt: item.title,
        className: 'yt-history-thumb',
        onerror: (e) => {
          e.target.style.display = 'none';
        }
      })
    );

    // Middle: Info & snippet
    const infoCol = h('div', { className: 'yt-history-info' });
    const safeHistoryWatchUrl = safeWatchUrl(item.videoId);
    const itemTitle = safeHistoryWatchUrl
      ? h(
          'a',
          {
            className: 'yt-history-item-title',
            href: safeHistoryWatchUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            title: `${item.title} (Open video in new tab)`
          },
          item.title
        )
      : h(
          'span',
          {
            className: 'yt-history-item-title',
            title: item.title
          },
          item.title
        );

    const metaRow = h('div', { className: 'yt-history-item-meta' });
    if (isPinned) {
      metaRow.appendChild(
        h(
          'span',
          { className: 'yt-history-pinned-badge', 'data-history-pinned-badge': item.videoId },
          iconPin(10, true),
          h('span', {}, 'Pinned')
        )
      );
    }
    metaRow.appendChild(
      h(
        'span',
        { className: 'yt-history-badge mode' },
        item.mode === 'transcript' ? 'Transcript' : item.mode === 'podcast' ? 'Podcast' : 'Summary'
      )
    );
    if (item.model) {
      metaRow.appendChild(h('span', { className: 'yt-history-badge model' }, item.model));
    }
    if (item.persona && SUMMARY_PERSONA_PRESETS[item.persona]) {
      metaRow.appendChild(
        h('span', { className: 'yt-history-badge persona' }, SUMMARY_PERSONA_PRESETS[item.persona].shortLabel)
      );
    }
    const tsValid = typeof item.ts === 'number' && Number.isFinite(item.ts) && item.ts > 0;
    const tsDate = tsValid ? new Date(item.ts) : null;
    metaRow.appendChild(
      h(
        'span',
        {
          className: 'yt-history-date',
          title: tsDate ? tsDate.toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : ''
        },
        tsDate
          ? dateFormatter
            ? dateFormatter.format(tsDate)
            : tsDate.toLocaleString()
          : ''
      )
    );
    for (const tagId of entry.tags) {
      metaRow.appendChild(
        h(
          'span',
          { className: 'yt-history-trait-badge', 'data-history-card-tag': tagId },
          tagShortLabelMap.get(tagId) || tagId
        )
      );
    }

    const snippetText = (item.text || '')
      .replace(/[#*`_\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    const snippetEl = h('div', { className: 'yt-history-snippet' }, snippetText ? `${snippetText}…` : 'Summary ready.');

    infoCol.appendChild(itemTitle);
    infoCol.appendChild(metaRow);
    infoCol.appendChild(snippetEl);
    if (entry.qaSnippet) {
      infoCol.appendChild(
        h('div', { className: 'yt-history-qa-match' }, `Matched in Q&A: ${entry.qaSnippet}`)
      );
    }

    // Right: Actions
    const actionsCol = h('div', { className: 'yt-history-actions' });
    const pinBtn = h(
      'button',
      {
        type: 'button',
        className: `yt-sec-btn yt-history-pin-btn${isPinned ? ' is-pinned' : ''}`,
        'data-history-pin-btn': item.videoId,
        'aria-pressed': isPinned ? 'true' : 'false',
        title: isPinned ? 'Unpin from top' : 'Pin to top',
        'aria-label': isPinned ? `Unpin ${item.title}` : `Pin ${item.title} to top`,
        onclick: () => {
          const res = togglePinnedHistoryVideoId(item.videoId);
          onRerender();
          announceLive(res.pinned ? `Pinned ${item.title}` : `Unpinned ${item.title}`);
        }
      },
      iconPin(13, isPinned)
    );
    const reopenBtn = h(
      'button',
      {
        className: 'yt-primary-btn yt-history-reopen-btn',
        title: 'Re-open this summary in dock',
        onclick: () => {
          closeHistory({ skipRestoreFocus: true });
          openForVideo({ videoId: item.videoId, title: item.title, mode: item.mode });
        }
      },
      'Open Summary'
    );

    const openVideoBtn = safeHistoryWatchUrl
      ? h(
          'a',
          {
            className: 'yt-sec-btn yt-history-video-btn',
            href: safeHistoryWatchUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            title: 'Open video in new tab'
          },
          iconExternal(12),
          h('span', {}, 'Watch video')
        )
      : h(
          'span',
          {
            className: 'yt-sec-btn yt-history-video-btn yt-ext-link-disabled',
            title: 'Video URL unavailable'
          },
          iconExternal(12),
          h('span', {}, 'Unavailable')
        );

    const delBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-history-del-btn',
        title: 'Remove from history',
        'aria-label': `Remove ${item.title} from history`,
        onclick: () => {
          selectedIds.delete(item.videoId);
          deleteCachedVideo(item.videoId);
          updateDockHistoryTab();
          onRerender(searchInput.value);
        }
      },
      iconClose(12)
    );

    actionsCol.appendChild(pinBtn);
    actionsCol.appendChild(reopenBtn);
    actionsCol.appendChild(openVideoBtn);
    actionsCol.appendChild(delBtn);

    card.appendChild(thumbWrap);
    card.appendChild(infoCol);
    card.appendChild(actionsCol);
    return card;
  }

  function createHistoryDialogListRenderer(ctx) {
    const {
      filterState,
      selectedIds,
      listState,
      HISTORY_MODE_TABS,
      searchInput,
      listContainer,
      modeBtns,
      tagBtns,
      personaOptions,
      personaSelect,
      sortSelect,
      resetFiltersBtn,
      subtitle,
      selectionBar,
      selectAllBtn,
      selectedCountEl,
      clearSelectionBtn,
      bulkDeleteBtn,
      batchCountEl,
      batchMdBtn,
      batchJsonBtn,
      batchCopyBtn,
      clearAllBtn,
      syncActiveHistoryCardHighlight
    } = ctx;

    function renderList(explicitQuery) {
      if (typeof explicitQuery === 'string') {
        filterState.query = explicitQuery;
      } else {
        filterState.query = searchInput.value || '';
      }

      clearEl(listContainer);
      const allItems = getAllCachedSummaries();
      const allIdSet = new Set(allItems.map((it) => it.videoId).filter(Boolean));
      for (const sid of Array.from(selectedIds)) {
        if (!allIdSet.has(sid)) selectedIds.delete(sid);
      }

      const pinnedIds = getPinnedHistoryIds();
      const counts = computeHistoryFacetCounts(allItems);
      const baseFiltered = filterHistoryItems(allItems, filterState);
      const filteredEntries = sortHistoryEntriesWithPins(baseFiltered, pinnedIds, {
        sortBy: filterState.sortBy,
        hasQuery: Boolean(String(filterState.query || '').trim())
      });
      listState.currentFilteredItems = filteredEntries.map((entry) => entry.item);
      listState.renderedCards = [];
      const curSig = `${String(filterState.query || '').trim().toLowerCase()}|${filterState.mode}|${filterState.persona}|${filterState.tags.join(',')}|${filterState.sortBy}`;
      if (listState.currentFilteredItems.length === 0) {
        listState.activeKeyboardIdx = -1;
        listState.lastFilterSig = curSig;
      } else if (curSig !== listState.lastFilterSig) {
        listState.lastFilterSig = curSig;
        listState.activeKeyboardIdx = 0;
      } else if (listState.activeKeyboardIdx < 0) {
        listState.activeKeyboardIdx = 0;
      } else if (listState.activeKeyboardIdx >= listState.currentFilteredItems.length) {
        listState.activeKeyboardIdx = listState.currentFilteredItems.length - 1;
      }
      const activeFilters = hasActiveHistoryFilters(filterState);
      sortSelect.value = normalizeHistorySortOrder(filterState.sortBy);

      for (const m of HISTORY_MODE_TABS) {
        const btn = modeBtns.get(m.id);
        if (!btn) continue;
        const cnt = m.id === 'all' ? counts.total : counts.modes[m.id] || 0;
        btn.textContent = `${m.label} (${cnt})`;
        const isOn = filterState.mode === m.id;
        btn.classList.toggle('active', isOn);
        btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }

      for (const tagDef of HISTORY_FILTER_TAGS) {
        const btn = tagBtns.get(tagDef.id);
        if (!btn) continue;
        const cnt = counts.tags[tagDef.id] || 0;
        btn.textContent = cnt > 0 ? `${tagDef.label} (${cnt})` : tagDef.label;
        const isOn = filterState.tags.includes(tagDef.id);
        btn.classList.toggle('active', isOn);
        btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }

      for (const [presetId, opt] of personaOptions.entries()) {
        const preset = SUMMARY_PERSONA_PRESETS[presetId];
        const baseLabel = preset ? preset.shortLabel : presetId;
        const pCount = counts.personas[presetId] || 0;
        opt.textContent = pCount > 0 ? `${baseLabel} (${pCount})` : baseLabel;
      }

      resetFiltersBtn.style.display = activeFilters ? '' : 'none';

      subtitle.textContent = activeFilters
        ? `${filteredEntries.length} of ${allItems.length} saved summar${allItems.length === 1 ? 'y' : 'ies'} match`
        : `${allItems.length} previous summar${allItems.length === 1 ? 'y' : 'ies'} saved`;

      const bulkInfo = resolveHistoryBulkTargets(listState.currentFilteredItems, Array.from(selectedIds));
      const allVisibleSelected =
        listState.currentFilteredItems.length > 0 && listState.currentFilteredItems.every((it) => selectedIds.has(it.videoId));

      selectionBar.style.display = listState.currentFilteredItems.length > 0 ? '' : 'none';
      selectAllBtn.textContent = allVisibleSelected ? 'Deselect All' : `Select All (${listState.currentFilteredItems.length})`;
      selectedCountEl.textContent = `${bulkInfo.selectedCount} selected`;
      selectedCountEl.style.display = bulkInfo.selectedCount > 0 ? '' : 'none';
      clearSelectionBtn.style.display = bulkInfo.selectedCount > 0 ? '' : 'none';
      bulkDeleteBtn.style.display = bulkInfo.selectedCount > 0 ? '' : 'none';
      const bulkDeleteLabelEl = bulkDeleteBtn.querySelector('.yt-history-bulk-delete-label');
      if (bulkDeleteLabelEl) {
        bulkDeleteLabelEl.textContent = `Delete Selected (${bulkInfo.selectedCount})`;
      }

      batchCountEl.textContent =
        bulkInfo.selectedCount > 0
          ? `${bulkInfo.selectedCount} selected (of ${listState.currentFilteredItems.length})`
          : activeFilters
          ? `${listState.currentFilteredItems.length} matched`
          : `${listState.currentFilteredItems.length} saved`;
      const batchMdLabelEl = batchMdBtn.querySelector('.yt-history-batch-md-label');
      if (batchMdLabelEl) {
        batchMdLabelEl.textContent =
          bulkInfo.selectedCount > 0
            ? `Export Selected (${bulkInfo.selectedCount}) (.md)`
            : activeFilters
            ? 'Export Filtered (.md)'
            : 'Export (.md)';
      }
      const noTargets = bulkInfo.targets.length === 0;
      batchMdBtn.disabled = noTargets;
      batchJsonBtn.disabled = noTargets;
      batchCopyBtn.disabled = noTargets;
      clearAllBtn.disabled = allItems.length === 0;

      if (filteredEntries.length === 0) {
        syncActiveHistoryCardHighlight(false);
        const rawQ = String(filterState.query || '').trim();
        const empty = h(
          'div',
          { className: 'yt-history-empty' },
          h(
            'div',
            {},
            activeFilters
              ? rawQ
                ? `No previous summaries match "${filterState.query}".`
                : 'No previous summaries match the active filters.'
              : 'No previous summaries yet. Videos you summarize will be saved here so you can access them even after closing the window.'
          ),
          activeFilters
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'yt-sec-btn yt-history-empty-reset-btn',
                  style: 'margin-top:8px;',
                  onclick: () => {
                    searchInput.value = '';
                    filterState.query = '';
                    filterState.mode = 'all';
                    filterState.persona = 'all';
                    filterState.tags = [];
                    filterState.sortBy = 'newest';
                    personaSelect.value = 'all';
                    sortSelect.value = 'newest';
                    renderList();
                  }
                },
                'Clear active filters'
              )
            : null
        );
        listContainer.appendChild(empty);
        return;
      }

      for (let entryIdx = 0; entryIdx < filteredEntries.length; entryIdx++) {
        const card = buildHistoryDialogCard(ctx, filteredEntries[entryIdx], entryIdx, renderList);
        listState.renderedCards.push(card);
        listContainer.appendChild(card);
      }
      syncActiveHistoryCardHighlight(false);
    }

    return renderList;
  }
