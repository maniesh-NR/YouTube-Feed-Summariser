    const inlineVisualRegex = /\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/gi;

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      // Fenced code blocks (```lang ... ```) — DOM-built with safe Copy + Wrap buttons
      const fenceOpen = /^\s*```([a-zA-Z0-9_+#.-]*)\s*$/.exec(rawLine);
      if (fenceOpen) {
        flushList();
        const lang = fenceOpen[1] || '';
        const codeLines = [];
        let j = i + 1;
        while (j < lines.length && !/^\s*```\s*$/.test(lines[j])) {
          codeLines.push(lines[j]);
          j++;
        }
        i = j;
        const codeText = codeLines.join('\n');
        const lineCount = codeLines.length;
        const pre = h('pre', { className: 'yt-md-code-pre' }, h('code', {}, codeText));
        let wrapped = false;
        const wrapBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-md-code-wrap-btn',
            title: 'Toggle code line wrapping',
            'aria-pressed': 'false',
            onclick: () => {
              wrapped = !wrapped;
              pre.classList.toggle('yt-md-code-wrapped', wrapped);
              wrapBtn.setAttribute('aria-pressed', wrapped ? 'true' : 'false');
              wrapBtn.textContent = wrapped ? 'Wrapped' : 'Wrap';
            }
          },
          'Wrap'
        );
        const copyBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-md-code-copy',
            title: 'Copy code block',
            onclick: async () => {
              await copyTextSafely(codeText);
              copyBtn.textContent = 'Copied';
              setTimeout(() => {
                copyBtn.textContent = 'Copy';
              }, 1600);
            }
          },
          'Copy'
        );
        const metaText = `${lang || 'code'}${lineCount > 0 ? ` · ${lineCount} ${lineCount === 1 ? 'line' : 'lines'}` : ''}`;
        const header = h('div', { className: 'yt-md-code-header' }, [
          h('span', { className: 'yt-md-code-lang' }, metaText),
          h('div', { className: 'yt-md-code-actions' }, [wrapBtn, copyBtn])
        ]);
        container.appendChild(h('div', { className: 'yt-md-code-wrap' }, [header, pre]));
        continue;
      }

      // GFM Pipe Tables
      if (richEnabled && i + 1 < lines.length && trimmed.includes('|')) {
        const headers = splitTableCells(trimmed);
        const aligns =
          headers.length > 0 && headers.some((c) => c !== '')
            ? parseTableSeparator(lines[i + 1], headers.length)
            : null;
        if (aligns) {
          flushList();
          const theadRow = h('tr', {});
          headers.forEach((hdr, colIdx) => {
            theadRow.appendChild(
              h('th', { style: { textAlign: aligns[colIdx] || 'left' } }, parseInline(hdr))
            );
          });
          const tbody = h('tbody', {});
          let rowCursor = i + 2;
          while (rowCursor < lines.length) {
            const rowTrim = lines[rowCursor].trim();
            if (!rowTrim || !rowTrim.includes('|')) break;
            if (/^\s*```/.test(lines[rowCursor]) || /^(?:#{1,3}\s+|[-*_]{3,}$)/.test(rowTrim)) break;
            const cells = splitTableCells(rowTrim);
            const tr = h('tr', {});
            headers.forEach((_, colIdx) => {
              tr.appendChild(
                h('td', { style: { textAlign: aligns[colIdx] || 'left' } }, parseInline(cells[colIdx] || ''))
              );
            });
            tbody.appendChild(tr);
            rowCursor += 1;
          }
          i = rowCursor - 1;
          const table = h('table', { className: 'yt-md-table' }, [h('thead', {}, theadRow), tbody]);
          container.appendChild(h('div', { className: 'yt-md-table-wrap' }, table));
          continue;
        }
      }

      if (!trimmed) {
        flushList();
        continue;
      }

      // Blockquotes (> ...)
      if (/^>\s?/.test(trimmed)) {
        flushList();
        const quoteLines = [];
        let q = i;
        while (q < lines.length && /^>\s?/.test(lines[q].trim())) {
          quoteLines.push(lines[q].trim().replace(/^>\s?/, ''));
          q++;
        }
        i = q - 1;
        const bq = h('blockquote', { className: 'yt-md-blockquote' });
        for (const ql of quoteLines) {
          bq.appendChild(h('p', { className: 'yt-md-p' }, parseInline(ql)));
        }
        container.appendChild(bq);
        continue;
      }

      // Check for standalone or bullet/bold-wrapped visual markers
      const standaloneMarker = parseVisualMarkerFromLine(trimmed);
      if (standaloneMarker) {
        flushList();
        appendVisualCard(standaloneMarker);
        continue;
      }

      // Check for inline visual markers embedded inside a paragraph
      inlineVisualRegex.lastIndex = 0;
      if (inlineVisualRegex.test(rawLine)) {
        inlineVisualRegex.lastIndex = 0;
        let cursor = 0;
        let leftover = '';
        let m;
        const inlineMarkers = [];
        while ((m = inlineVisualRegex.exec(rawLine)) !== null) {
          leftover += rawLine.slice(cursor, m.index);
          const parsed = parseVisualMarkerToken(m[0]);
          if (parsed) inlineMarkers.push(parsed);
          else leftover += m[0];
          cursor = inlineVisualRegex.lastIndex;
        }
        leftover += rawLine.slice(cursor);
        const cleanLeft = leftover.replace(/\s{2,}/g, ' ').trim();
        if (cleanLeft && !/^[-*•]$/.test(cleanLeft)) {
          flushList();
          container.appendChild(h('p', { className: 'yt-md-p' }, parseInline(cleanLeft)));
        }
        if (inlineMarkers.length > 0) {
          flushList();
          for (const mk of inlineMarkers) appendVisualCard(mk);
        }
        continue;
      }

      // Headings
      if (trimmed.startsWith('#')) {
        flushList();
        const level = (trimmed.match(/^#+/) || [''])[0].length;
        const hText = trimmed.slice(level).trim();
        if (!richEnabled) {
          container.appendChild(h('p', { className: 'yt-md-p' }, parseInline(hText)));
          continue;
        }
        const hTag = level <= 2 ? 'h3' : 'h4';
        const hTsMatch = /\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(hText);
        const hProps = { className: `yt-md-${hTag}` };
        if (hTsMatch) {
          hProps['data-chapter-sec'] = String(parseTimestampToSeconds(hTsMatch[1]));
        }
        container.appendChild(h(hTag, hProps, parseInline(hText)));
        continue;
      }

      // Horizontal Rule
      if (/^[-*_]{3,}$/.test(trimmed)) {
        flushList();
        if (richEnabled) container.appendChild(h('hr', { className: 'yt-md-hr' }));
        continue;
      }

      // Lists (including GFM task checklists - [ ] / - [x])
      const listMatch = /^(\s*)([-*•]|\d+\.)\s+(.+)$/.exec(rawLine);
      if (listMatch) {
        if (!richEnabled) {
          flushList();
          container.appendChild(h('p', { className: 'yt-md-p' }, parseInline(`${listMatch[2]} ${listMatch[3]}`)));
          continue;
        }
        const indent = listMatch[1].length;
        const bullet = listMatch[2];
        const itemContent = listMatch[3];
        const isNum = /\d+\./.test(bullet);

        if (!currentList || (listType === 'ol') !== isNum) {
          flushList();
          listType = isNum ? 'ol' : 'ul';
          currentList = h(listType, { className: 'yt-md-list' });
        }

        const taskMatch = !isNum ? /^\[([ xX])\]\s+(.*)$/.exec(itemContent) : null;
        if (taskMatch) {
          const isChecked = taskMatch[1].toLowerCase() === 'x';
          const li = h('li', {
            className: `yt-md-checklist-li${indent >= 2 ? ' yt-md-nested-li' : ''}`
          }, [
            h(
              'span',
              {
                className: `yt-md-check-box${isChecked ? ' checked' : ''}`,
                'aria-hidden': 'true'
              },
              isChecked ? '✓' : ''
            ),
            h('span', { className: isChecked ? 'yt-md-check-done' : '' }, parseInline(taskMatch[2]))
          ]);
          currentList.appendChild(li);
          continue;
        }

        const li = h('li', { className: indent >= 2 ? 'yt-md-nested-li' : '' }, parseInline(itemContent));
        currentList.appendChild(li);
        continue;
      }

      // Regular paragraph
      flushList();
      container.appendChild(h('p', { className: 'yt-md-p' }, parseInline(trimmed)));
    }

    flushList();
    return container;
  }

