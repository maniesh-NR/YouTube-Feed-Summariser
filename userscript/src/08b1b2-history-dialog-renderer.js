  // --- PREVIOUS SUMMARIES & HISTORY DIALOG (LIST RENDERER) ---
  function createHistoryDialogListRenderer(ctx) {
    const {
      filterState,
      selectedIds,
      listState,
      HISTORY_MODE_TABS,
      searchInput,
      searchClearBtn,
      searchCountEl,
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
      if (searchClearBtn) {
        searchClearBtn.style.display = String(filterState.query || '').length > 0 ? 'inline-flex' : 'none';
      }
      if (searchCountEl) {
        searchCountEl.textContent = typeof formatHistorySearchCountBadge === 'function'
          ? formatHistorySearchCountBadge({
              isFiltering: activeFilters,
              filteredCount: filteredEntries.length,
              totalCount: allItems.length
            })
          : `${filteredEntries.length} of ${allItems.length}`;
        searchCountEl.classList?.toggle?.('active', activeFilters);
      }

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
