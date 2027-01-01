  const MAX_PINNED_HISTORY_IDS = 200;

  function normalizePinnedHistoryIds(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = new Set();
    for (const entry of raw) {
      const clean = typeof entry === 'string' ? entry.trim() : '';
      if (!clean || clean === '__proto__' || clean === 'constructor' || clean === 'prototype') continue;
      if (!seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
        if (out.length >= MAX_PINNED_HISTORY_IDS) break;
      }
    }
    return out;
  }

  function togglePinnedHistoryId(pinnedIds, videoId) {
    const current = normalizePinnedHistoryIds(pinnedIds);
    const id = typeof videoId === 'string' ? videoId.trim() : '';
    if (!id) return { pinnedIds: current, pinned: false };
    if (current.includes(id)) {
      return {
        pinnedIds: current.filter((x) => x !== id),
        pinned: false
      };
    }
    return {
      pinnedIds: [id, ...current].slice(0, MAX_PINNED_HISTORY_IDS),
      pinned: true
    };
  }

  function resolveHistoryItemTimestamp(item) {
    if (!item || typeof item !== 'object') return 0;
    const candidates = [item.timestamp, item.ts, item.updatedAt];
    for (const cand of candidates) {
      if (typeof cand === 'number' && Number.isFinite(cand) && cand > 0) {
        return cand;
      }
    }
    return 0;
  }

  function resolveHistoryItemQaCount(item) {
    if (!item || typeof item !== 'object') return 0;
    return collectNormalizedHistoryTurns(item).length;
  }

  function sortHistoryEntriesWithPins(entries, pinnedIds, options) {
    const list = Array.isArray(entries) ? entries : [];
    const pinSet = new Set(normalizePinnedHistoryIds(pinnedIds));
    const pinned = [];
    const unpinned = [];
    for (const entry of list) {
      if (!entry || !entry.item) continue;
      const itemId = String(entry.item.id || entry.item.videoId || '').trim();
      const isPinned = Boolean(itemId && pinSet.has(itemId));
      const withPin = Object.assign({}, entry, { pinned: isPinned });
      if (isPinned) pinned.push(withPin);
      else unpinned.push(withPin);
    }
    const hasExplicitSort = Boolean(options && (options.sortBy !== undefined || options.sortOrder !== undefined));
    if (hasExplicitSort) {
      const sortMode = normalizeHistorySortOrder(options.sortBy ?? options.sortOrder);
      const hasQuery = Boolean(options.hasQuery);
      const compareEntries = (a, b) => {
        const tsA = resolveHistoryItemTimestamp(a.item);
        const tsB = resolveHistoryItemTimestamp(b.item);
        const titleA = String(a.item?.title || '');
        const titleB = String(b.item?.title || '');
        const titleCmp = titleA.localeCompare(titleB, undefined, { sensitivity: 'base' });
        if (sortMode === 'oldest') {
          return tsA - tsB || titleCmp;
        }
        if (sortMode === 'title_asc') {
          return titleCmp || tsB - tsA;
        }
        if (sortMode === 'most_qa') {
          const qaDiff = resolveHistoryItemQaCount(b.item) - resolveHistoryItemQaCount(a.item);
          return qaDiff || b.matchScore - a.matchScore || tsB - tsA || titleCmp;
        }
        if (hasQuery) {
          return b.matchScore - a.matchScore || tsB - tsA || titleCmp;
        }
        return tsB - tsA || titleCmp;
      };
      pinned.sort(compareEntries);
      unpinned.sort(compareEntries);
    }
    return [...pinned, ...unpinned];
  }

  function resolveHistoryBulkTargets(items, selectedIds) {
    const list = Array.isArray(items) ? items : [];
    const selectedSet = new Set(normalizePinnedHistoryIds(selectedIds));
    if (selectedSet.size === 0) {
      return { targets: list.slice(), mode: 'all_filtered', selectedCount: 0 };
    }
    const selectedItems = list.filter((item) => {
      const itemId = String(item?.id || item?.videoId || '').trim();
      return Boolean(itemId && selectedSet.has(itemId));
    });
    if (selectedItems.length > 0) {
      return {
        targets: selectedItems,
        mode: 'selected',
        selectedCount: selectedItems.length
      };
    }
    return { targets: list.slice(), mode: 'all_filtered', selectedCount: 0 };
  }

  function stepHistorySelectionIndex(currentIndex, itemCount, delta) {
    const count = Math.max(0, Math.floor(Number(itemCount) || 0));
    if (count <= 0) return -1;
    const step = Math.trunc(Number(delta) || 0);
    const cur = Number.isFinite(currentIndex) ? Math.trunc(currentIndex) : -1;
    if (step === 0) {
      return cur >= 0 && cur < count ? cur : 0;
    }
    if (cur < 0 || cur >= count) {
      return step > 0 ? 0 : count - 1;
    }
    return (((cur + step) % count) + count) % count;
  }

  function resolveHistoryKeyboardNavAction(ev) {
    if (
      !ev ||
      ev.defaultPrevented ||
      ev.isComposing ||
      ev.ctrlKey ||
      ev.metaKey ||
      ev.altKey ||
      ev.isGripOrResizeTarget
    ) {
      return { action: 'none' };
    }
    const key = String(ev.key || '');
    const tag = String(ev.targetTagName || '').toLowerCase();
    const inputType = String(ev.targetInputType || '').toLowerCase();

    if (tag === 'select') {
      return { action: 'none' };
    }
    if (key === 'ArrowDown') {
      return { action: 'move', delta: 1 };
    }
    if (key === 'ArrowUp') {
      return { action: 'move', delta: -1 };
    }
    if (key === 'Enter') {
      if (tag === 'button' || tag === 'a') return { action: 'none' };
      if (tag === 'input' && inputType === 'checkbox') return { action: 'none' };
      return { action: 'activate' };
    }
    return { action: 'none' };
  }

  function formatHistorySearchCountBadge(opts) {
    const filtered = Math.max(0, Math.floor(Number(opts?.filteredCount) || 0));
    const total = Math.max(filtered, Math.floor(Number(opts?.totalCount) || 0));
    if (!opts?.isFiltering) {
      return `${total} saved`;
    }
    if (filtered === 0) {
      return '0 matches';
    }
    return `${filtered} of ${total}`;
  }
