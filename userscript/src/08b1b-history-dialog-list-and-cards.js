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
    const rawSearchQuery = String(searchInput?.value || '');
    const buildHistoryHighlightNodes = (text) => {
      const segs = splitTextByHighlightTokens(text || '', rawSearchQuery);
      if (!segs.some((s) => s.match)) return [text || ''];
      return segs.map((s) =>
        s.match ? h('mark', { className: 'yt-shortcuts-mark yt-history-mark', 'data-testid': 'history-search-highlight' }, s.text) : s.text
      );
    };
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
          ...buildHistoryHighlightNodes(item.title)
        )
      : h(
          'span',
          {
            className: 'yt-history-item-title',
            title: item.title
          },
          ...buildHistoryHighlightNodes(item.title)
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
    const snippetEl = h(
      'div',
      { className: 'yt-history-snippet' },
      ...(snippetText ? [...buildHistoryHighlightNodes(snippetText), '…'] : ['Summary ready.'])
    );

    infoCol.appendChild(itemTitle);
    infoCol.appendChild(metaRow);
    infoCol.appendChild(snippetEl);
    if (entry.qaSnippet) {
      infoCol.appendChild(
        h('div', { className: 'yt-history-qa-match' }, 'Matched in Q&A: ', ...buildHistoryHighlightNodes(entry.qaSnippet))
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
