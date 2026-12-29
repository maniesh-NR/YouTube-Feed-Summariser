  // --- MARKDOWN RENDERER (DOM-BUILDING, NO INNERHTML) ---
  function renderMarkdownToDom(text, win, onSeek) {
    const richEnabled = getGeneratedTextPrefs().richFormatting !== false;
    const container = h('div', { className: `yt-markdown-body ${richEnabled ? 'yt-md-rich' : 'yt-md-plain'}` });
    if (!text) return container;

    // Normalise visual markers onto their own lines
    const normalised = text.replace(/(\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]+\]\])/g, '\n$1\n');
    const lines = normalised.split('\n');

    let currentList = null;
    let listType = null;
    let visualCount = 0;
    let genCount = 0;

    function flushList() {
      if (currentList) {
        container.appendChild(currentList);
        currentList = null;
        listType = null;
      }
    }

    function parseInline(str) {
      const frag = document.createDocumentFragment();
      const rawFormatted = formatMathSymbolsInText(str || '');
      if (!richEnabled) {
        const plainTsRegex = /\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g;
        let pLastIdx = 0;
        let pMatch;
        const stripped = rawFormatted
          .replace(/\*\*([^*]+)\*\*/g, '$1')
          .replace(/\*([^*]+)\*/g, '$1')
          .replace(/~~([^~]+)~~/g, '$1')
          .replace(/`([^`]+)`/g, '$1');
        while ((pMatch = plainTsRegex.exec(stripped)) !== null) {
          if (pMatch.index > pLastIdx) {
            frag.appendChild(document.createTextNode(stripped.slice(pLastIdx, pMatch.index)));
          }
          const fullTs = pMatch[0];
          const tsText = fullTs.slice(1, -1);
          const parts = tsText.split(':').map(Number);
          const sec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
          const validTsVid = sanitizeYouTubeVideoId(win.videoId);
          frag.appendChild(
            h(
              'a',
              {
                className: 'yt-ts-link',
                'data-seek-sec': String(sec),
                href: validTsVid ? `/watch?v=${encodeURIComponent(validTsVid)}&t=${sec}s` : '#yt-seek',
                title: `Jump to ${tsText}`,
                onclick: (e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    if (onSeek) onSeek(sec);
                  }
                }
              },
              fullTs
            )
          );
          pLastIdx = plainTsRegex.lastIndex;
        }
        if (pLastIdx < stripped.length) {
          frag.appendChild(document.createTextNode(stripped.slice(pLastIdx)));
        }
        return frag;
      }
      const formatted = rawFormatted;
      // Match inline tokens: bold, italic, strikethrough, code, timestamp [mm:ss], link [text](url)
      const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|`[^`]+`|\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]|\[([^\]]+)\]\(((?:https?:\/\/|javascript:|vbscript:|data:|file:|blob:|about:|\/\/)[^\s)]*)\))/gi;
      let lastIdx = 0;
      let match;

      while ((match = tokenRegex.exec(formatted)) !== null) {
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(formatted.slice(lastIdx, match.index)));
        }
        const full = match[0];
        if (full.startsWith('**') && full.endsWith('**')) {
          frag.appendChild(h('strong', {}, full.slice(2, -2)));
        } else if (full.startsWith('*') && full.endsWith('*')) {
          frag.appendChild(h('em', {}, full.slice(1, -1)));
        } else if (full.startsWith('~~') && full.endsWith('~~')) {
          frag.appendChild(h('del', { className: 'yt-md-strike' }, full.slice(2, -2)));
        } else if (full.startsWith('`') && full.endsWith('`')) {
          frag.appendChild(h('code', {}, full.slice(1, -1)));
        } else if (match[2] !== undefined || (match[3] !== undefined && match[4] !== undefined)) {
          // Timestamp [mm:ss] or [h:mm:ss]
          const tsText = full.slice(1, -1);
          const parts = tsText.split(':').map(Number);
          let sec = 0;
          if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
          else sec = parts[0] * 60 + parts[1];
          const validTsVid = sanitizeYouTubeVideoId(win.videoId);

          const a = h(
            'a',
            {
              className: 'yt-ts-link',
              'data-seek-sec': String(sec),
              href: validTsVid ? `/watch?v=${encodeURIComponent(validTsVid)}&t=${sec}s` : '#yt-seek',
              title: `Jump to ${tsText}`,
              onclick: (e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault();
                  if (onSeek) onSeek(sec);
                }
              }
            },
            full
          );
          frag.appendChild(a);
        } else if (match[5] && match[6]) {
          // Link [text](url) — strictly allow http/https URLs without embedded credentials
          const safeHref = safeExternalUrl(match[6]);
          if (safeHref) {
            frag.appendChild(
              h(
                'a',
                {
                  href: safeHref,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'yt-ext-link'
                },
                match[5]
              )
            );
          } else {
            frag.appendChild(h('span', { className: 'yt-ext-link yt-ext-link-disabled' }, match[5]));
          }
        }
        lastIdx = tokenRegex.lastIndex;
      }

      if (lastIdx < formatted.length) {
        frag.appendChild(document.createTextNode(formatted.slice(lastIdx)));
      }
      return frag;
    }

    function splitTableCells(rawRow) {
      let s = String(rawRow || '').trim();
      if (s.startsWith('|')) s = s.slice(1);
      if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
      const cells = [];
      let cur = '';
      let inCode = false;
      for (let k = 0; k < s.length; k += 1) {
        const ch = s[k];
        if (ch === '\\' && s[k + 1] === '|') {
          cur += '|';
          k += 1;
          continue;
        }
        if (ch === '`') {
          inCode = !inCode;
          cur += ch;
          continue;
        }
        if (ch === '|' && !inCode) {
          cells.push(cur.trim());
          cur = '';
          continue;
        }
        cur += ch;
      }
      cells.push(cur.trim());
      return cells;
    }

    function parseTableSeparator(rawSep, expectedCols) {
      const sepTrim = String(rawSep || '').trim();
      if (!sepTrim.includes('|') || !sepTrim.includes('-')) return null;
      const cells = splitTableCells(sepTrim);
      if (cells.length !== expectedCols || cells.length === 0) return null;
      const aligns = [];
      for (const cell of cells) {
        if (!/^:?-{2,}:?$/.test(cell)) return null;
        const left = cell.startsWith(':');
        const right = cell.endsWith(':');
        if (left && right) aligns.push('center');
        else if (left) aligns.push('left');
        else if (right) aligns.push('right');
        else aligns.push('left');
      }
      return aligns;
    }

    const appendVisualCard = (marker) => {
      if (!marker) return false;
      if (marker.kind === 'frame') {
        if (!win.opts.img || visualCount >= CONFIG.maxVisuals) return false;
        visualCount++;
        const tsText = marker.tsStr;
        const sec = marker.seconds;
        const caption = marker.caption || `Video frame at ${tsText}`;

        const card = h('div', { className: 'yt-visual-card yt-frame-card' });
        const previewBox = h('div', {
          className: 'yt-frame-preview',
          title: `Play at ${tsText}`,
          onclick: () => onSeek && onSeek(sec)
        });

        // Always render public YouTube frame still immediately so the 16:9 card never appears blank
        const fallbackUrl = getVideoThumbnailFallbackUrl(win.videoId, sec);
        let fallbackImg = null;
        if (fallbackUrl) {
          fallbackImg = h('img', {
            src: fallbackUrl,
            alt: caption,
            className: 'yt-frame-fallback-img',
            loading: 'lazy',
            onerror: () => {
              const validFrameId = sanitizeYouTubeVideoId(win.videoId);
              if (fallbackImg && !fallbackImg.dataset.retried && validFrameId) {
                fallbackImg.dataset.retried = '1';
                fallbackImg.src = `https://i.ytimg.com/vi/${encodeURIComponent(validFrameId)}/hqdefault.jpg`;
              }
            }
          });
          previewBox.appendChild(fallbackImg);
        }

        const badge = h('div', { className: 'yt-frame-badge' }, `▶ ${tsText}`);
        previewBox.appendChild(badge);
        card.appendChild(previewBox);
        card.appendChild(h('div', { className: 'yt-visual-caption' }, caption));
        container.appendChild(card);

        // Upgrade preview box with exact timestamp frame from storyboard sprite if available
        fetchStoryboardSpec(win.videoId).then((cfg) => {
          if (!cfg) return;
          const info = getFrameUrlAndOffset(cfg, sec);
          const safeStoryboardUrl = safeExternalUrl(info?.url);
          if (!safeStoryboardUrl) return;
          const probe = new Image();
          probe.onload = () => {
            previewBox.style.backgroundImage = `url("${safeStoryboardUrl}")`;
            previewBox.style.backgroundSize = info.bgSize;
            previewBox.style.backgroundPosition = `${info.bgPosX} ${info.bgPosY}`;
            previewBox.style.backgroundRepeat = 'no-repeat';
            if (fallbackImg) {
              fallbackImg.style.opacity = '0';
              fallbackImg.style.pointerEvents = 'none';
            }
          };
          probe.src = safeStoryboardUrl;
        });
        return true;
      }

      if (marker.kind === 'img') {
        if (!win.opts.img || visualCount >= CONFIG.maxVisuals) return false;
        visualCount++;
        const terms = marker.terms;
        const caption = marker.caption || terms;
        const searchPageUrl = buildCommonsSearchUrl(terms);

        const card = h('div', { className: 'yt-visual-card yt-commons-card' });
        const imgWrap = h('div', { className: 'yt-commons-loading' }, 'Loading reference diagram…');
        card.appendChild(imgWrap);
        const captionEl = h('div', { className: 'yt-visual-caption' }, caption);
        card.appendChild(captionEl);
        container.appendChild(card);

        const renderCommonsFallback = () => {
          clearEl(imgWrap);
          imgWrap.className = 'yt-commons-fallback';
          imgWrap.appendChild(buildCommonsSchematicSvg(caption));
          clearEl(captionEl);
          captionEl.appendChild(document.createTextNode(caption + ' — '));
          captionEl.appendChild(
            h(
              'a',
              { href: searchPageUrl, target: '_blank', rel: 'noopener noreferrer', className: 'yt-ext-link' },
              'Search Wikimedia Commons'
            )
          );
        };

        searchCommons(terms).then((res) => {
          const asset = resolveCommonsVisualAsset(res, terms);
          if (!asset.ok || !asset.thumbUrl) {
            renderCommonsFallback();
            return;
          }
          clearEl(imgWrap);
          imgWrap.className = 'yt-commons-img-wrap';
          const img = h('img', {
            src: asset.thumbUrl,
            alt: caption,
            className: 'yt-commons-img',
            loading: 'lazy',
            referrerPolicy: 'no-referrer',
            onerror: () => renderCommonsFallback(),
            onclick: () => openSafeExternalWindow(window, asset.fileUrl)
          });
          imgWrap.appendChild(img);
          clearEl(captionEl);
          captionEl.appendChild(document.createTextNode(caption + ' — '));
          captionEl.appendChild(
            h(
              'a',
              { href: asset.fileUrl, target: '_blank', rel: 'noopener noreferrer', className: 'yt-ext-link' },
              `${asset.artist} (${asset.license})`
            )
          );
        });
        return true;
      }

      if (marker.kind === 'image') {
        const imgData = win.images && win.images['i' + marker.index];
        if (!imgData) return false;
        const caption = marker.caption || imgData.prompt || 'AI-generated illustration';
        const modelName = CONFIG.imageModelNames[imgData.model] || imgData.model || 'Nano Banana';
        const preview = resolveImagePreviewState(imgData.url, { caption });
        const card = h('div', { className: 'yt-visual-card yt-ai-image-card' });
        const renderImageFallback = (msg) => {
          clearEl(card);
          card.appendChild(
            h(
              'div',
              { className: 'yt-ai-image-fallback', 'data-ytais-image-fallback': preview.reason || 'error' },
              msg
            )
          );
          card.appendChild(h('div', { className: 'yt-visual-caption' }, caption));
        };
        if (!preview.valid || !preview.src) {
          renderImageFallback('Generated image preview unavailable (invalid or blocked image source).');
          container.appendChild(card);
          return true;
        }
        const img = h('img', {
          src: preview.src,
          alt: caption,
          className: 'yt-ai-img',
          referrerPolicy: 'no-referrer',
          tabIndex: 0,
          role: 'button',
          'aria-label': `Open larger preview: ${caption}`,
          onerror: () => renderImageFallback('Generated image preview could not be loaded.'),
          onclick: () =>
            openImageLightbox({
              src: preview.src,
              caption,
              modelLabel: modelName,
              triggerEl: img
            }),
          onkeydown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openImageLightbox({
                src: preview.src,
                caption,
                modelLabel: modelName,
                triggerEl: img
              });
            }
          }
        });
        card.appendChild(img);
        card.appendChild(h('div', { className: 'yt-visual-caption' }, `${caption} [AI-generated illustration (${modelName}) · may contain inaccuracies]`));
        container.appendChild(card);
        return true;
      }

      // [[GEN ...]] markers are skipped here when not converted to [[IMAGE N]]
      return marker.kind === 'gen';
    };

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

  // --- FACT-CHECK PASS (§10) ---
  async function runFactCheckPass(win, summaryText, { keyObj, modelId = '', signal = null } = {}) {
    if (signal?.aborted) throw createAbortError('Fact check cancelled');
    const key = keyObj?.key;
    if (!key) throw new Error('No API key provided for fact check');

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (signal?.aborted) throw createAbortError('Fact check cancelled');
    const requestedPrimary = String(
      modelId || win.opts.factModel || (CONFIG.factPreferred && CONFIG.factPreferred[0]) || win.modelId || CONFIG.defaultModel
    ).trim();
    const candidateModels = buildFactCheckModelCandidates({
      explicitModel: modelId,
      factModel: win.opts.factModel,
      primaryModel: win.modelId,
      defaultModel: CONFIG.defaultModel,
      factPreferred: CONFIG.factPreferred,
      fallbackLadder: CONFIG.fallbackLadder,
      textModels: CONFIG.textModels,
      availableModels: available
    });

    const orderedCandidates = await (async () => {
      if (modelId || win.opts.factModel || !win.opts.fallback) return candidateModels;
      const coord = await coordinateWithDecisionModel(
        'fact_check',
        candidateModels,
        keyObj,
        {
          hasGrounding: Boolean(win.opts.fc || win.opts.src),
          summaryLength: String(summaryText || '').length
        },
        { signal }
      );
      return coord.orderedCandidates && coord.orderedCandidates.length ? coord.orderedCandidates : candidateModels;
    })();

    const clippedSummary = String(summaryText || '').slice(0, 30000);
    const includeClaims = Boolean(win.opts.fc || !win.opts.src);
    const includeSources = Boolean(win.opts.src || win.opts.fc);
    const prompt = `You are checking a summary of a YouTube video titled "${win.title}".
Use Google Search when available to verify key objective claims. Sections:
${includeClaims ? '## Fact-check\n(claims with [MM:SS], verdicts ✅ Supported / ⚠️ Partly true / ❌ Contradicted / ❓ Unverifiable, 1–2 sentences evidence; skip opinions)\n' : ''}
${includeSources ? '## Further reading\n(3–8 authoritative links as Markdown links)\n' : ''}
Do not repeat the summary.

SUMMARY TO CHECK:
"""
${clippedSummary}
"""`;

    const buildBody = (withSearch, modelName) => {
      const b = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }]
      };
      if (withSearch && !String(modelName || '').toLowerCase().startsWith('gemma-')) {
        b.tools = [{ google_search: {} }];
      }
      return b;
    };

    let res = null;
    let targetModel = orderedCandidates[0] || CONFIG.defaultModel;
    let firstErr = null;
    let lastErr = null;
    let usedSearch = true;
    const hasNonCooldownCandidate = orderedCandidates.some((m) => !isModelInCooldown(m));

    for (const model of orderedCandidates) {
      if (signal?.aborted) throw createAbortError('Fact check cancelled');
      if (hasNonCooldownCandidate && isModelInCooldown(model)) {
        if (!firstErr) firstErr = new Error(`Model ${model} in cooldown`);
        continue;
      }
      try {
        res = await callGeminiRaw(model, key, buildBody(true, model), 120000, { signal });
        targetModel = model;
        break;
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Fact check cancelled');
        }
        if (!firstErr) firstErr = err;
        lastErr = err;
        if (err?.shouldCooldownModel !== false && (err?.status === 404 || err?.status === 503 || err?.kind === 'QUOTA_EXHAUSTED')) {
          recordModelCooldown(model, err);
        }
        debugWarn(`[YTAIS] Fact check on ${model} failed, trying next:`, err.message || err);
      }
    }

    // Fallback without google_search grounding tool if search tool is unavailable on key tier
    if (!res && orderedCandidates.length > 0) {
      usedSearch = false;
      for (const model of orderedCandidates.slice(0, 4)) {
        if (signal?.aborted) throw createAbortError('Fact check cancelled');
        try {
          res = await callGeminiRaw(model, key, buildBody(false, model), 90000, { signal });
          targetModel = model;
          break;
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Fact check cancelled');
          }
          if (!firstErr) firstErr = err;
          lastErr = err;
          if (err?.shouldCooldownModel !== false && (err?.status === 404 || err?.status === 503 || err?.kind === 'QUOTA_EXHAUSTED')) {
            recordModelCooldown(model, err);
          }
        }
      }
    }

    if (!res) {
      throw lastErr || new Error('Fact check failed across available models');
    }

    const candidate = res.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const text = extractGeminiNonThoughtText(parts) || parts.map((p) => p?.text || '').join('').trim();
    if (!text) {
      throw new Error('Model returned empty fact-check response');
    }

    const sources = [];
    if (candidate?.groundingMetadata?.groundingChunks) {
      for (const c of candidate.groundingMetadata.groundingChunks) {
        if (c.web?.uri) {
          sources.push({ uri: c.web.uri, title: c.web.title || c.web.uri });
        }
      }
    }

    // Dedupe sources
    const seen = new Set();
    const uniqueSources = [];
    for (const s of sources) {
      if (!seen.has(s.uri)) {
        seen.add(s.uri);
        uniqueSources.push(s);
      }
    }

    const steppedDownFrom =
      requestedPrimary &&
      requestedPrimary !== targetModel &&
      !requestedPrimary.toLowerCase().includes('ask') &&
      (targetModel !== requestedPrimary + '-preview')
        ? requestedPrimary
        : '';

    return {
      text,
      sources: uniqueSources,
      model: targetModel,
      fallbackFrom: steppedDownFrom || undefined,
      searchGrounded: usedSearch,
      ts: Date.now()
    };
  }

  // --- INDEPENDENT VISUAL COORDINATOR PASS ---
  // Coordinates video frame screenshots, Wikimedia Commons diagrams, and AI illustration prompts
  // to illustrate summaries (both YouTube Ask and Gemini summaries without visual markers).
  async function coordinateVisualsForSummary(win, summaryText, keyObj, job) {
    const signal = job?.abortController?.signal || null;
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Visual coordination cancelled');
    }
    if (!summaryText || !keyObj?.key) return { text: summaryText };
    const key = keyObj.key;

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Visual coordination cancelled');
    }
    const candidateModels = buildFactCheckModelCandidates({
      primaryModel: win.modelId,
      defaultModel: CONFIG.defaultModel,
      fallbackLadder: CONFIG.fallbackLadder,
      textModels: CONFIG.textModels,
      availableModels: available
    });

    const prompt = `You are an expert visual coordinator enriching a YouTube video summary titled "${win.title}".
Analyze the summary and identify up to 5 key moments and concepts that strongly benefit from visual accompaniment:

1. VIDEO FRAMES / SCREENSHOTS:
For moments where the video itself demonstrated a diagram, graph, chart, slide, software demo, physical hardware, or map, insert:
[[FRAME MM:SS | Descriptive caption of what is shown in the video]]
Use timestamps matching the video's timeline discussed in that paragraph (e.g. [[FRAME 02:45 | Architecture diagram of the system]]).

2. SEARCH IMAGES & DIAGRAMS (from Wikimedia Commons / web search):
For core concepts, scientific principles, circuit topologies, or entities where an authoritative reference diagram or photo exists, insert:
[[IMG generic search query | Descriptive caption]]
Use clear, generic English search terms (e.g. [[IMG solar cell layer structure | Perovskite silicon tandem cell layers]]).

${win.opts.gen ? `3. AI GENERATED ILLUSTRATIONS (Nano Banana):
For abstract concepts or complex mechanisms needing a clean custom diagram, insert:
[[GEN clean flat educational diagram of ... | Descriptive caption]] (max 2)` : ''}

SUMMARY TO ENRICH:
"""
${summaryText.slice(0, 30000)}
"""

INSTRUCTIONS:
- Insert the visual markers on their own separate lines directly AFTER the paragraph they illustrate.
- Preserve all existing headings, text, and bullet points verbatim. Do not delete or summarize the text.
- Do NOT place more than 5 total visual markers.
- Return the full summary with the markers inserted.`;

    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2
      }
    };

    let res = null;
    let modelToUse = candidateModels[0] || CONFIG.defaultModel;
    let lastErr = null;
    for (const model of candidateModels.slice(0, 4)) {
      if (job?.cancelled || signal?.aborted) {
        throw createAbortError('Visual coordination cancelled');
      }
      try {
        res = await callGeminiRaw(model, key, body, 120000, { signal });
        modelToUse = model;
        break;
      } catch (err) {
        if (job?.cancelled || signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Visual coordination cancelled');
        }
        lastErr = err;
      }
    }
    if (!res) {
      throw lastErr || new Error('Visual coordinator failed across available models');
    }

    const candidate = res.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const enrichedText = extractGeminiNonThoughtText(parts) || parts.map((p) => p?.text || '').join('');

    if (
      enrichedText.trim() &&
      (enrichedText.includes('[[FRAME') ||
        enrichedText.includes('[[IMG') ||
        enrichedText.includes('[[GEN') ||
        enrichedText.includes('[[IMAGE'))
    ) {
      return {
        text: enrichedText.trim(),
        note: `ℹ Visuals & diagrams coordinated by ${modelToUse}`
      };
    }

    return { text: ensureFallbackVisualMarkers(summaryText, 3) };
  }
