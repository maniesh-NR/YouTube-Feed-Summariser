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
        container.appendChild(h(hTag, { className: `yt-md-${hTag}` }, parseInline(hText)));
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

  // --- AI STUDIO NEURAL TTS PIPELINE ---
  const ttsAudioCache = createBoundedMap(30);

  function resolveAiVoiceSpec(voiceChoice, fallbackStyle = 'Natural, clear and engaging narrator') {
    const raw = String(voiceChoice || '').trim();
    if (raw.startsWith('design:')) {
      const id = raw.slice(7);
      const profiles = getCustomVoiceProfiles();
      const prof = profiles.find((p) => p.id === id) || profiles[0];
      if (prof) {
        const styleParts = [prof.style, prof.accent ? `Accent: ${prof.accent}.` : '', prof.emotion ? `Delivery/Emotion: ${prof.emotion}.` : '']
          .filter(Boolean)
          .join(' ')
          .trim();
        return {
          prebuiltVoice: prof.prebuiltVoice || 'Kore',
          stylePrompt: styleParts || fallbackStyle,
          profileId: prof.id,
          displayName: prof.name
        };
      }
    }
    const cleanPrebuilt = raw.startsWith('ai:') ? raw.slice(3) : raw || 'Kore';
    return {
      prebuiltVoice: cleanPrebuilt || 'Kore',
      stylePrompt: fallbackStyle,
      profileId: '',
      displayName: cleanPrebuilt || 'Kore'
    };
  }

  async function requestTtsFromModelLadder(cleanText, voiceSpec, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const key = keyObj?.key;
    if (!key) throw new Error('No API key configured for AI Studio TTS');

    const preferredTts = getSelectedTtsModel();
    const baseCandidates = [preferredTts, ...(CONFIG.ttsModels || FREE_TTS_MODELS)].filter(
      (m, idx, arr) => m && arr.indexOf(m) === idx
    );
    const coord = await coordinateWithDecisionModel('tts', baseCandidates, keyObj, {
      voice: voiceSpec.prebuiltVoice,
      hasCustomStyle: Boolean(voiceSpec.profileId)
    }, { signal });
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const orderedModels = coord.orderedCandidates?.length ? coord.orderedCandidates : baseCandidates;

    let lastErr = null;
    for (const ttsModel of orderedModels) {
      if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
      let res = null;
      try {
        const bodyWithMeta = buildTtsRequestBody(ttsModel, cleanText, {
          voiceName: voiceSpec.prebuiltVoice,
          stylePrompt: voiceSpec.stylePrompt,
          includeSpeechMetadata: true
        });
        res = await callGeminiRaw(ttsModel, key, bodyWithMeta, 60000, { signal });
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) throw err;
        lastErr = err;
        // Preview/2.5 TTS models reject speechMetadata on parts -> retry same model without metadata
        if (err?.status === 400 || /speechmetadata|unknown name|invalid/i.test(String(err?.message || ''))) {
          try {
            const plainBody = buildTtsRequestBody(ttsModel, cleanText, {
              voiceName: voiceSpec.prebuiltVoice,
              stylePrompt: voiceSpec.stylePrompt,
              includeSpeechMetadata: false
            });
            res = await callGeminiRaw(ttsModel, key, plainBody, 60000, { signal });
          } catch (retryErr) {
            if (signal?.aborted || isAbortError(retryErr)) throw retryErr;
            lastErr = retryErr;
          }
        }
      }

      if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
      if (res) {
        const extracted = extractAudioPartFromGeminiResponse(res);
        const audioB64 = extracted?.data || extracted?.base64 || '';
        if (audioB64) {
          return ensurePlayableWavBase64(audioB64, extracted.mimeType || 'audio/wav');
        }
        lastErr = new Error(`Model ${ttsModel} returned no audio part`);
      }
    }

    throw lastErr || new Error('All AI Studio TTS models failed');
  }

  async function translateTextWithGemini(
    rawText,
    targetLang,
    { keyObj = null, isTranscript = false, explicitModel = '', signal = null } = {}
  ) {
    if (signal?.aborted) throw createAbortError('Translation cancelled');
    const cleanSource = String(rawText || '').trim();
    if (!cleanSource) throw new Error('Nothing to translate');
    const resolvedLang = String(targetLang || getTranslateTargetLang() || 'Spanish').trim() || 'Spanish';
    const keyItem = keyObj || getStoredKeys()[0];
    if (!keyItem?.key) throw new Error('No API key configured for translation');

    const preferredTranslate = explicitModel || getTranslateModel() || CONFIG.translateModel;
    const basePool = [
      preferredTranslate,
      ...(CONFIG.translateModels || FREE_TRANSLATE_MODELS),
      ...(CONFIG.textModels || FREE_TEXT_MODELS)
    ].filter((m, idx, arr) => m && !m.includes('Ask') && arr.indexOf(m) === idx);

    const coord = await coordinateWithDecisionModel(
      'translate',
      basePool,
      keyItem,
      {
        targetLang: resolvedLang,
        isTranscript: Boolean(isTranscript),
        sourceLength: cleanSource.length
      },
      { signal }
    );
    const orderedModels = coord.orderedCandidates?.length ? coord.orderedCandidates : basePool;

    const prompt = isTranscript
      ? buildTranslatedTranscriptPrompt(cleanSource, resolvedLang)
      : buildTranslatePrompt(cleanSource, resolvedLang);

    let lastErr = null;
    for (const model of orderedModels) {
      if (signal?.aborted) throw createAbortError('Translation cancelled');
      try {
        const res = await callGeminiRaw(
          model,
          keyItem.key,
          { contents: [{ role: 'user', parts: [{ text: prompt }] }] },
          90000,
          { signal }
        );
        const parts = res.candidates?.[0]?.content?.parts || [];
        const translatedOut = (extractGeminiNonThoughtText(parts) || parts.map((p) => p?.text || '').join('')).trim();
        if (translatedOut) {
          return { text: translatedOut, model, lang: resolvedLang };
        }
        lastErr = new Error(`Translation model ${model} returned empty text`);
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Translation cancelled');
        }
        lastErr = err;
        if (err?.shouldCooldownModel !== false && (err?.status === 404 || err?.status === 503 || err?.kind === 'QUOTA_EXHAUSTED')) {
          recordModelCooldown(model, err);
        }
      }
    }

    throw lastErr || new Error('Translation failed across free translate models');
  }

  async function generateAiSpeech(cleanText, voiceName, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const key = keyObj?.key;
    if (!key) throw new Error('No API key configured for AI Studio TTS');

    const voiceSpec = resolveAiVoiceSpec(voiceName, 'Natural, clear and engaging narrator');
    const selectedTts = getSelectedTtsModel();
    const cacheKey = `${selectedTts}:${voiceSpec.profileId || voiceSpec.prebuiltVoice}:${cleanText.slice(0, 300)}`;
    if (ttsAudioCache.has(cacheKey)) {
      return ttsAudioCache.get(cacheKey);
    }

    const clippedText = String(cleanText || '').slice(0, 6000);
    const playable = await requestTtsFromModelLadder(clippedText, voiceSpec, keyObj, { signal });
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const dataUrl = `data:${playable.mimeType || 'audio/wav'};base64,${playable.base64}`;
    ttsAudioCache.set(cacheKey, dataUrl);
    return dataUrl;
  }

  const podcastTurnAudioInFlight = new Map();

  async function generatePodcastTurnAudio(turn, hosts, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Podcast audio aborted');
    }
    const key = keyObj?.key;
    if (!key) throw new Error('No API key configured for Podcast Audio');
    const hostNames = Array.isArray(hosts) ? hosts.map((h) => h.name) : [];
    const noSelfNameText = sanitizeSpokenTurnText(turn?.text || '', hostNames);
    const cleanText = cleanTextForSpeech(noSelfNameText, { skipSilence: false });
    if (!cleanText) throw new Error('Empty podcast turn text');
    const hostMeta = Array.isArray(hosts) ? hosts.find((h) => h.name === turn?.speaker) : null;
    const rawVoice = turn?.voiceName || hostMeta?.voiceName || 'Kore';
    const voiceSpec = resolveAiVoiceSpec(rawVoice, hostMeta?.style || 'Engaging conversational podcast host');
    const cacheKey = `pod2:${getSelectedTtsModel()}:${voiceSpec.profileId || voiceSpec.prebuiltVoice}:${cleanText.slice(0, 260)}`;
    if (ttsAudioCache.has(cacheKey)) {
      return ttsAudioCache.get(cacheKey);
    }

    if (podcastTurnAudioInFlight.has(cacheKey)) {
      const existing = podcastTurnAudioInFlight.get(cacheKey);
      existing.waiters += 1;
      try {
        return await raceWithAbort(existing.promise, signal, 'Podcast audio aborted');
      } finally {
        existing.waiters = Math.max(0, existing.waiters - 1);
        if (signal?.aborted && existing.waiters === 0) {
          try { existing.controller?.abort?.(); } catch (_) {}
          if (podcastTurnAudioInFlight.get(cacheKey) === existing) {
            podcastTurnAudioInFlight.delete(cacheKey);
          }
        }
      }
    }

    const internalController = typeof AbortController === 'function' ? new AbortController() : null;
    const entry = {
      waiters: 1,
      controller: internalController,
      promise: null
    };

    // Single-speaker prebuiltVoiceConfig: pass ONLY the spoken line without any "Speaker: " prefix
    // so Gemini TTS never speaks the host's own name aloud at the start of the turn.
    const task = (async () => {
      try {
        if (internalController?.signal?.aborted) {
          throw createAbortError('Podcast audio aborted');
        }
        const playable = await requestTtsFromModelLadder(
          cleanText.slice(0, 4500),
          voiceSpec,
          keyObj,
          { signal: internalController?.signal || null }
        );
        if (internalController?.signal?.aborted) {
          throw createAbortError('Podcast audio aborted');
        }
        const dataUrl = `data:${playable.mimeType || 'audio/wav'};base64,${playable.base64}`;
        ttsAudioCache.set(cacheKey, dataUrl);
        return dataUrl;
      } finally {
        if (podcastTurnAudioInFlight.get(cacheKey) === entry) {
          podcastTurnAudioInFlight.delete(cacheKey);
        }
      }
    })();

    entry.promise = task;
    podcastTurnAudioInFlight.set(cacheKey, entry);
    task.catch(() => {});

    try {
      return await raceWithAbort(task, signal, 'Podcast audio aborted');
    } finally {
      entry.waiters = Math.max(0, entry.waiters - 1);
      if (signal?.aborted && entry.waiters === 0) {
        try { internalController?.abort?.(); } catch (_) {}
        if (podcastTurnAudioInFlight.get(cacheKey) === entry) {
          podcastTurnAudioInFlight.delete(cacheKey);
        }
      }
    }
  }

  // --- AI IMAGES GENERATION PIPELINE (§10) ---
  async function generateAiImages(win, summaryText, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) throw createAbortError('Image generation cancelled');
    const key = keyObj?.key;
    if (!key) return { summaryText, images: {} };

    // Extract [[GEN prompt | caption]]
    const genRegex = /\[\[GEN\s+([^|\]]+)(?:\s*\|\s*([^\]]*))?\]\]/gi;
    const prompts = [];
    let match;
    while ((match = genRegex.exec(summaryText)) !== null && prompts.length < CONFIG.maxGenImages) {
      prompts.push({
        full: match[0],
        prompt: match[1].trim(),
        caption: match[2] ? match[2].trim() : match[1].trim()
      });
    }

    if (!prompts.length) return { summaryText, images: {} };

    // Determine free image model (Nano Banana 2 Lite)
    let chosenModel = win.opts.imgModel;
    if (!chosenModel || !CONFIG.imageModels.includes(chosenModel)) {
      chosenModel = CONFIG.imageModels[0] || 'gemini-3.1-flash-lite-image';
    }

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (signal?.aborted) throw createAbortError('Image generation cancelled');
    const modelsToTry = [chosenModel];
    if (win.opts.fallback) {
      const idx = CONFIG.imageModels.indexOf(chosenModel);
      if (idx !== -1) {
        for (let i = idx + 1; i < CONFIG.imageModels.length; i++) {
          modelsToTry.push(CONFIG.imageModels[i]);
        }
      }
    }

    const validModels = modelsToTry.filter(
      (m) => available.length === 0 || available.includes(m) || available.includes(m + '-preview')
    );
    if (!validModels.length) validModels.push(chosenModel);

    const images = {};
    const placedImages = [];

    for (let i = 0; i < prompts.length; i++) {
      if (signal?.aborted) throw createAbortError('Image generation cancelled');
      const p = prompts[i];
      const imgKey = 'i' + (i + 1);
      const enhancedPrompt = `Create a clean, clear, accurate illustration. ${p.prompt}`;
      let imageData = null;
      let usedModel = '';

      for (const model of validModels) {
        if (signal?.aborted) throw createAbortError('Image generation cancelled');
        try {
          const body = {
            contents: [{ role: 'user', parts: [{ text: enhancedPrompt }] }],
            generationConfig: {
              responseModalities: win.opts.imgOut === 'image' ? ['IMAGE'] : ['TEXT', 'IMAGE']
            }
          };
          if (win.opts.imgAspect) {
            body.generationConfig.imageConfig = { aspectRatio: win.opts.imgAspect };
          }
          if (win.opts.imgSearch) {
            body.tools = [{ google_search: { searchTypes: { webSearch: {}, imageSearch: {} } } }];
          }

          const res = await callGeminiRaw(model, key, body, 60000, { signal });
          if (signal?.aborted) throw createAbortError('Image generation cancelled');
          const parts = res.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            if (part.inlineData || part.inline_data) {
              const inline = part.inlineData || part.inline_data;
              imageData = `data:${inline.mimeType || inline.mime_type || 'image/jpeg'};base64,${inline.data}`;
              usedModel = model;
              break;
            }
          }
          if (imageData) break;
        } catch (genErr) {
          if (signal?.aborted || isAbortError(genErr)) {
            throw isAbortError(genErr) ? genErr : createAbortError('Image generation cancelled');
          }
          // Fallback to Interactions API
          try {
            const intBody = {
              input: [{ type: 'text', text: enhancedPrompt }],
              response_format: { type: 'image', mime_type: 'image/jpeg' }
            };
            const intRes = await callInteractionsRaw(model, key, intBody, 60000, { signal });
            if (signal?.aborted) throw createAbortError('Image generation cancelled');
            if (intRes?.output) {
              for (const out of intRes.output) {
                if (out.type === 'image' && out.data) {
                  imageData = `data:${out.mime_type || 'image/jpeg'};base64,${out.data}`;
                  usedModel = model;
                  break;
                }
              }
            }
            if (imageData) break;
          } catch (intErr) {
            if (signal?.aborted || isAbortError(intErr)) {
              throw isAbortError(intErr) ? intErr : createAbortError('Image generation cancelled');
            }
          }
        }
      }

      if (imageData) {
        images[imgKey] = { url: imageData, model: usedModel, prompt: p.caption };
        placedImages.push({ index: i + 1, caption: p.caption, dataUrl: imageData });
      }
    }

    if (!placedImages.length) {
      // Strip [[GEN ...]] markers
      const cleaned = summaryText.replace(genRegex, '');
      return { summaryText: cleaned, images: {} };
    }

    if (signal?.aborted) throw createAbortError('Image generation cancelled');

    // Call Gemini to get placements
    let newSummary = summaryText;
    try {
      const placementPrompt = `You are placing AI-generated illustrations into a summary.
Summary:
"""
${summaryText.replace(genRegex, '')}
"""

Images created:
${placedImages.map((img) => `Image ${img.index}: ${img.caption}`).join('\n')}

Return JSON with exact placement instructions:
{"placements":[{"image":1,"after":"<25-80 verbatim characters from the summary where this image belongs>","caption":"..."}]}`;

      const placeRes = await callGeminiRaw(
        win.modelId || CONFIG.defaultModel,
        key,
        {
          contents: [{ role: 'user', parts: [{ text: placementPrompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        },
        30000,
        { signal }
      );
      if (signal?.aborted) throw createAbortError('Image generation cancelled');

      const placeJsonText = placeRes.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(placeJsonText);
      let workSummary = summaryText.replace(genRegex, '');

      if (parsed.placements && Array.isArray(parsed.placements)) {
        for (const pl of parsed.placements) {
          const afterSnippet = (pl.after || '').trim();
          const marker = `\n\n[[IMAGE ${pl.image} | ${pl.caption || ''}]]\n\n`;
          if (afterSnippet && workSummary.includes(afterSnippet)) {
            const idx = workSummary.indexOf(afterSnippet) + afterSnippet.length;
            workSummary = workSummary.slice(0, idx) + marker + workSummary.slice(idx);
          } else {
            workSummary += marker;
          }
        }
        newSummary = workSummary;
      }
    } catch (placeErr) {
      if (signal?.aborted || isAbortError(placeErr)) {
        throw isAbortError(placeErr) ? placeErr : createAbortError('Image generation cancelled');
      }
      // Fallback: append at end
      let cleaned = summaryText.replace(genRegex, '');
      for (const img of placedImages) {
        cleaned += `\n\n[[IMAGE ${img.index} | ${img.caption}]]\n\n`;
      }
      newSummary = cleaned;
    }

    return { summaryText: newSummary, images };
  }

  // --- RETRY & FALLBACK POLICY ENGINE (§9) ---
  function getNextModelDown(currentModel, availableKeysModels = []) {
    const ladder = CONFIG.fallbackLadder;
    const isAsk = String(currentModel || '').toLowerCase().includes('ask');
    let startIdx = 0;
    if (!isAsk) {
      let idx = ladder.indexOf(currentModel);
      if (idx === -1) {
        // Find first non-pro
        idx = ladder.findIndex((m) => !m.includes('pro'));
        if (idx === -1) idx = 0;
      }
      startIdx = idx + 1;
    }
    for (let i = startIdx; i < ladder.length; i++) {
      const candidate = ladder[i];
      if (
        availableKeysModels.length === 0 ||
        availableKeysModels.includes(candidate) ||
        availableKeysModels.includes(candidate + '-preview')
      ) {
        return candidate;
      }
    }
    return null;
  }

  async function runPolicy(win, job, makeSpec, { retries = 0, fallback = false, startModel = '' } = {}) {
    const signal = job?.abortController?.signal || null;
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Summary job cancelled');
    }

    const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
    if (!keyObj) {
      const err = new Error('No API key configured');
      err.code = 'NO_KEY';
      throw err;
    }

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Summary job cancelled');
    }
    let curModel = startModel || win.modelId || CONFIG.defaultModel;
    const triedModels = new Set();
    const notes = [];

    while (curModel && !job.cancelled && !signal?.aborted) {
      triedModels.add(curModel);
      let modelSucceeded = false;
      let lastErr = null;

      for (let attempt = 0; attempt <= retries && !job.cancelled && !signal?.aborted; attempt++) {
        if (attempt > 0) {
          win.phase = `Retrying (${attempt}/${retries})`;
          win.renderStatus();
          const delay = Math.min(60000, lastErr?.retryMs || 2500 * attempt);
          await delayWithAbort(delay, signal, 'Summary retry cancelled');
          if (job?.cancelled || signal?.aborted) {
            throw createAbortError('Summary job cancelled');
          }
        }

        try {
          win.phase = `Trying ${curModel}`;
          win.renderStatus();
          const spec = makeSpec(curModel, keyObj.key);
          const result = await callGeminiWithDrops(curModel, keyObj.key, spec.makeBody, {
            requireTools: spec.requireTools,
            requireFileData: spec.requireFileData,
            signal,
            onDrop: (item, reason) => {
              notes.push(`ℹ ${curModel} skipped: ${item}${reason ? ` (${reason})` : ''}`);
            }
          });
          modelSucceeded = true;
          return { res: result.res, model: curModel, notes };
        } catch (err) {
          if (job?.cancelled || signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Summary job cancelled');
          }
          lastErr = err;
          if (err.code === 'NO_KEY' || (err.message && err.message.toLowerCase().includes('api key'))) {
            throw err;
          }
          if (err.kind === 'VIDEO_LIMIT' && win.source === 'video' && win.opts?.txFallback) {
            err.notes = notes;
            throw err;
          }
          if (err.status === 404 || err.status === 403 || (err.retryMs && err.retryMs > 60000)) {
            break; // not retryable on this model
          }
        }
      }

      if (job?.cancelled || signal?.aborted) {
        throw createAbortError('Summary job cancelled');
      }

      if (lastErr) {
        const firstLine = (lastErr.message || 'unknown error').split('\n')[0];
        notes.push(`⚠ ${curModel} failed: ${firstLine}`);
      }

      if (fallback) {
        const next = getNextModelDown(curModel, available);
        if (next && !triedModels.has(next)) {
          curModel = next;
          continue;
        }
      }

      if (lastErr) {
        lastErr.notes = notes;
        throw lastErr;
      }
      break;
    }

    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Summary job cancelled');
    }

    throw new Error('All models exhausted');
  }

  // --- CORE PRODUCER FUNCTION (§7) ---
  async function produce(win, job) {
    const signal = job?.abortController?.signal || null;
    const isJobStale = () => Boolean(job?.cancelled || signal?.aborted || win.closed || win.currentJob !== job);
    if (isJobStale()) return;

    win.status = 'loading';
    win.busy = true;
    win.errMsg = '';
    win.errCode = '';
    win.notes = Array.isArray(win.notes) ? win.notes.slice() : [];
    win.owner = TAB_ID;
    win.jobId = job.id;
    win.hb = Date.now();
    win.commit(false);

    try {
      let askFallbackUsed = false;

      // Ask provider
      if (win.modelId.includes('Ask')) {
        win.source = 'video';
        win.phase = 'Running YouTube Ask…';
        win.renderStatus();
        try {
          const res = await runYouTubeAsk(win.videoId, win.buildSummaryPrompt(), {
            isSummary: true,
            signal,
            onPhase: (p) => {
              if (isJobStale()) return;
              win.phase = p;
              win.renderStatus();
            }
          });
          if (isJobStale()) return;

          win.text = res.text;
          if (res.note) win.notes.push(res.note);

          // Independent Visual Coordinator Pass:
          // Coordinate video frames/screenshots, search diagrams, and AI illustrations
          const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
          if ((win.opts.img || win.opts.gen) && keyObj?.key) {
            try {
              win.phase = 'Coordinating video frames & diagrams…';
              win.renderStatus();
              const coordRes = await coordinateVisualsForSummary(win, win.text, keyObj, job);
              if (isJobStale()) return;
              if (coordRes?.text) {
                win.text = coordRes.text;
                if (coordRes.note) win.notes.push(coordRes.note);
              }
            } catch (coordErr) {
              if (isJobStale() || isAbortError(coordErr)) return;
              debugWarn('[YTAIS] Visual coordination failed:', coordErr);
              win.notes.push(`ℹ Visual coordination skipped: ${coordErr.message || 'model unavailable'}`);
            }

            // If AI images are enabled and GEN markers were placed, generate illustrations
            if (win.opts.gen && /\[\[GEN\s+/i.test(win.text)) {
              try {
                if (isJobStale()) return;
                win.phase = 'Generating illustrations (Nano Banana)…';
                win.renderStatus();
                const aiRes = await generateAiImages(win, win.text, keyObj, { signal });
                if (isJobStale()) return;
                win.text = aiRes.summaryText;
                win.images = aiRes.images;
              } catch (imgErr) {
                if (isJobStale() || isAbortError(imgErr)) return;
                debugWarn('[YTAIS] Image generation failed:', imgErr);
                win.notes.push(`ℹ AI image generation skipped: ${imgErr?.message || 'image pipeline unavailable'}`);
              }
            }
          } else if ((win.opts.img || win.opts.gen) && !keyObj?.key) {
            win.notes.push('ℹ Visuals & diagrams for YouTube Ask are coordinated by an independent Gemini model. Add an API key (⚙ in toolbar) to enable video frames and illustrations.');
          }

          if (isJobStale()) return;
          if (win.opts.img && win.mode === 'summary') {
            win.text = ensureFallbackVisualMarkers(win.text, 3);
          }

          if (isJobStale()) return;
          win.onDone(job);
          return;
        } catch (askErr) {
          if (isJobStale() || isAbortError(askErr)) return;

          const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
          if (!keyObj || !keyObj.key) {
            throw askErr;
          }

          const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
          if (isJobStale()) return;
          const nextModel = getNextModelDown(win.modelId, available);
          if (!nextModel) {
            throw askErr;
          }

          const firstLine = (askErr.message || 'YouTube Ask failed').split('\n')[0];
          win.notes.push(`⚠ YouTube Ask failed (${firstLine}). Automatically proceeding with ${nextModel}.`);
          win.modelId = nextModel;
          askFallbackUsed = true;
          win.phase = `YouTube Ask failed — falling back to ${nextModel}…`;
          announceLive(`YouTube Ask failed, switched to ${nextModel}`);
          win.commit(false);
          win.renderAll();
          win.renderStatus();
        }
      }

      if (isJobStale()) return;

      // Transcript source & FEAT-04 Chapter-Aware Long-Video Chunking (>45 min)
      let transcriptText = '';
      let chunkPlan = null;
      const shouldTranslateTranscript =
        win.mode === 'transcript' &&
        (Boolean(win.translatedTranscript) ||
          getTranslatedTranscriptEnabled() ||
          win.modelId === 'gemini-3.5-live-translate-preview');

      if (win.source === 'text' || String(win.modelId || '').toLowerCase().startsWith('gemma-')) {
        try {
          win.phase = 'Fetching YouTube transcript…';
          win.renderStatus();
          transcriptText = await getTranscriptText(win.videoId, win.opts.retries, signal);
          if (isJobStale()) return;

          const descChapters = extractChaptersForVideo(win.videoId);
          chunkPlan = buildLongVideoTranscriptChunks(transcriptText, { chapters: descChapters });
          if (chunkPlan.chapters.length > 0) {
            win.chapters = chunkPlan.chapters;
          }

          if (win.mode === 'transcript' && win.source === 'text') {
            if (shouldTranslateTranscript) {
              const targetLang = win.translateTargetLang || getTranslateTargetLang() || 'Spanish';
              win.phase = `Translating transcript into ${targetLang}…`;
              win.renderStatus();
              const translatedOut = await translateTextWithGemini(transcriptText, targetLang, {
                keyObj: getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0],
                isTranscript: true,
                signal
              });
              if (isJobStale()) return;
              win.text = `## Translated Transcript (${targetLang})\n\n` + translatedOut.text;
              win.translatedLang = targetLang;
              win.notes.push(`Translated transcript into ${targetLang} (${translatedOut.model}).`);
            } else {
              // Transcribe + Transcript mode: Return straight from captions, NO AI CALL!
              win.text = `## Transcript (YouTube captions)\n\n` + transcriptText;
              win.notes.push("Taken straight from YouTube's captions… No AI was involved.");
            }
            if (isJobStale()) return;
            win.onDone(job);
            return;
          }
        } catch (txPreErr) {
          if (isJobStale() || isAbortError(txPreErr)) return;
          if (win.source === 'text') throw txPreErr;
        }
      }

      if (isJobStale()) return;

      // Coordinator negotiation (gemini-decision-1 -> automatic revert to ladder if unavailable)
      const primaryKeyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
      if (primaryKeyObj?.key && win.opts.fallback && isDecisionCoordinatorAvailable()) {
        const taskType = win.mode === 'transcript' ? 'transcribe' : 'summary';
        const coordPool =
          win.mode === 'transcript'
            ? [win.modelId, ...CONFIG.transcribeModels, ...CONFIG.fallbackLadder]
            : [win.modelId, ...CONFIG.fallbackLadder];
        const dedupedPool = coordPool.filter((m, idx, arr) => m && !m.includes('Ask') && arr.indexOf(m) === idx);
        const coordRes = await coordinateWithDecisionModel(
          taskType,
          dedupedPool,
          primaryKeyObj,
          {
            mode: win.mode,
            source: win.source,
            transcriptMode: win.getTranscriptMode()
          },
          { signal }
        );
        if (isJobStale()) return;
        if (coordRes.revertedToLadder) {
          const revertMsg = 'ℹ gemini-decision-1 unavailable for this session — using deterministic model ladder.';
          if (!win.notes.includes(revertMsg)) win.notes.push(revertMsg);
        }
      }

      // Gemini Pipeline (with Map-Reduce chapter chunking when >45 min transcript)
      let answerText = '';
      let usedModel = win.modelId;
      let combinedNotes = [];
      let groundingCandidate = null;

      if (win.source === 'text' && win.mode === 'summary' && chunkPlan?.isLongVideoChunked && chunkPlan.chunks.length > 1) {
        const persona = win.getSummaryPersona();
        const txMode = win.getTranscriptMode();
        const chunkSummaries = [];
        win.notes.push(`Long video detected (>45 min): chapter-aware synthesis across ${chunkPlan.chunks.length} segments.`);

        for (let ci = 0; ci < chunkPlan.chunks.length && !isJobStale(); ci++) {
          const ch = chunkPlan.chunks[ci];
          win.phase = `Summarizing chapter ${ci + 1}/${chunkPlan.chunks.length}: ${ch.title}…`;
          win.renderStatus();
          const mapRes = await runPolicy(
            win,
            job,
            (activeModel) => ({
              requireTools: false,
              makeBody: ({ dropThink }) => {
                const isGemma = String(activeModel || '').toLowerCase().startsWith('gemma-');
                const sysInstr = win.getSystemInstruction();
                const mapPrompt = buildChunkMapPrompt(win.title, ch, chunkPlan.chunks.length, persona);
                const body = {
                  contents: [{ role: 'user', parts: [{ text: isGemma && sysInstr ? `${sysInstr}\n\n${mapPrompt}` : mapPrompt }] }]
                };
                if (!isGemma && sysInstr) {
                  body.systemInstruction = { parts: [{ text: sysInstr }] };
                }
                if (!isGemma && !dropThink && win.opts.think) {
                  body.generationConfig = { thinkingConfig: { thinkingLevel: win.opts.think } };
                }
                return body;
              }
            }),
            {
              retries: 0,
              fallback: win.opts.fallback || askFallbackUsed,
              startModel: usedModel
            }
          );
          if (isJobStale()) return;
          if (mapRes.notes) combinedNotes.push(...mapRes.notes);
          usedModel = mapRes.model;
          const mapText = mapRes.res.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
          chunkSummaries.push({ title: ch.title, tsStr: ch.tsStr, summary: mapText.trim() });
        }

        if (isJobStale()) return;
        win.phase = 'Synthesizing final chapter-aware summary…';
        win.renderStatus();
        const reducePrompt = buildChunkReducePrompt(win.title, chunkSummaries, persona, txMode, win.opts.img);
        const reduceRes = await runPolicy(
          win,
          job,
          (activeModel) => ({
            requireTools: false,
            makeBody: ({ dropThink, dropTools }) => {
              const isGemma = String(activeModel || '').toLowerCase().startsWith('gemma-');
              const sysInstr = win.getSystemInstruction();
              const body = {
                contents: [{ role: 'user', parts: [{ text: isGemma && sysInstr ? `${sysInstr}\n\n${reducePrompt}` : reducePrompt }] }]
              };
              if (!isGemma && sysInstr) {
                body.systemInstruction = { parts: [{ text: sysInstr }] };
              }
              if (!isGemma && !dropThink && win.opts.think) {
                body.generationConfig = { thinkingConfig: { thinkingLevel: win.opts.think } };
              }
              if (!isGemma && !dropTools && win.opts.gsearch) {
                body.tools = [{ google_search: {} }];
              }
              return body;
            }
          }),
          {
            retries: 0,
            fallback: win.opts.fallback || askFallbackUsed,
            startModel: usedModel
          }
        );
        if (isJobStale()) return;
        groundingCandidate = reduceRes.res.candidates?.[0];
        answerText = groundingCandidate?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (reduceRes.notes) combinedNotes.push(...reduceRes.notes);
        usedModel = reduceRes.model;
      } else {
        const makeSpec = (model, key) => {
          return {
            requireTools: false,
            requireFileData: win.source === 'video' && !transcriptText && Boolean(win.opts?.txFallback),
            makeBody: ({ dropMediaRes, dropThink, dropTools, dropFileData }) => {
              const isGemma = String(model || '').toLowerCase().startsWith('gemma-');
              const basePrompt =
                win.mode === 'transcript'
                  ? (shouldTranslateTranscript
                      ? buildTranslatedTranscriptPrompt(transcriptText || win.title, win.translateTargetLang || getTranslateTargetLang())
                      : win.buildTranscriptPrompt())
                  : win.buildSummaryPrompt();
              const sysInstr = win.mode !== 'transcript' ? win.getSystemInstruction() : '';
              const prompt = isGemma && sysInstr ? `${sysInstr}\n\n${basePrompt}` : basePrompt;
              const parts = [];

              if (win.source === 'video' && !dropFileData && !isGemma) {
                parts.push({ file_data: { file_uri: `https://www.youtube.com/watch?v=${win.videoId}` } });
                parts.push({ text: prompt });
              } else if (transcriptText) {
                parts.push({ text: prompt + '\n\nTRANSCRIPT:\n' + transcriptText });
              } else {
                parts.push({ text: prompt });
              }

              const body = { contents: [{ role: 'user', parts }] };
              if (win.mode !== 'transcript' && !isGemma && sysInstr) {
                body.systemInstruction = { parts: [{ text: sysInstr }] };
              }
              const genConfig = {};

              if (win.source === 'video' && !dropMediaRes && !dropFileData && !isGemma) {
                const res = win.opts.mres || (CONFIG.lowMediaResolution ? 'MEDIA_RESOLUTION_LOW' : '');
                if (res) genConfig.mediaResolution = res;
              }

              if (!dropThink && win.opts.think && !isGemma) {
                genConfig.thinkingConfig = { thinkingLevel: win.opts.think };
              }

              if (Object.keys(genConfig).length > 0) {
                body.generationConfig = genConfig;
              }

              if (!dropTools && win.mode !== 'transcript' && !isGemma) {
                const tools = [];
                if (win.opts.gsearch) tools.push({ google_search: {} });
                if (win.opts.gmaps) tools.push({ google_maps: {} });
                if (win.opts.code) tools.push({ code_execution: {} });
                if (tools.length > 0) body.tools = tools;
              }

              return body;
            }
          };
        };

        const effectiveStartModel =
          win.mode === 'transcript' && win.source === 'video'
            ? (CONFIG.transcribeModels.includes(win.modelId) ? win.modelId : getTranscribeModel())
            : win.modelId;

        let policyRes;
        try {
          policyRes = await runPolicy(win, job, makeSpec, {
            retries: win.mode === 'transcript' ? win.opts.retries : 0,
            fallback: win.opts.fallback || askFallbackUsed,
            startModel: effectiveStartModel
          });
        } catch (err) {
          if (isJobStale() || isAbortError(err)) return;
          // Video limit quota fallback
          if (
            win.source === 'video' &&
            win.opts.txFallback &&
            (err.code === 'QUOTA' || err.kind === 'VIDEO_LIMIT') &&
            /video|hour|youtube/i.test(err.message + ' ' + (err.violations || []).join(' '))
          ) {
            win.source = 'text';
            win.notes.push('The video-input limit was reached, so the transcript was used instead.');
            if (isJobStale()) return;
            return produce(win, job);
          }
          throw err;
        }

        if (isJobStale()) return;

        groundingCandidate = policyRes.res.candidates?.[0];
        answerText = groundingCandidate?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (policyRes.notes) combinedNotes.push(...policyRes.notes);
        usedModel = policyRes.model;
      }

      if (isJobStale()) return;

      if (!answerText.trim()) {
        throw new Error('Returned no answer — video may be private, age-restricted, live, or too long');
      }

      win.text = answerText;
      if (combinedNotes.length > 0) win.notes.push(...combinedNotes);
      if (win.mode === 'transcript' && shouldTranslateTranscript && !win.text.startsWith('## Translated Transcript')) {
        const targetLang = win.translateTargetLang || getTranslateTargetLang() || 'Spanish';
        win.phase = `Translating transcript into ${targetLang}…`;
        win.renderStatus();
        try {
          const translatedTx = await translateTextWithGemini(win.text, targetLang, {
            keyObj: primaryKeyObj,
            isTranscript: true,
            signal
          });
          if (isJobStale()) return;
          win.text = translatedTx.text;
          win.translatedLang = targetLang;
          win.notes.push(`Translated transcript into ${targetLang} (${translatedTx.model}).`);
        } catch (txErr) {
          if (isJobStale() || isAbortError(txErr)) return;
          debugWarn('[YTAIS] Transcript translation skipped:', txErr);
          win.notes.push(`ℹ Transcript translation skipped: ${txErr?.message || 'translation failed'}`);
        }
      }
      win.modelId = usedModel;
      const candidate = groundingCandidate;

      // Dedupe web sources
      win.sources = [];
      if (candidate?.groundingMetadata?.groundingChunks) {
        for (const c of candidate.groundingMetadata.groundingChunks) {
          if (c.web?.uri) {
            win.sources.push({ uri: c.web.uri, title: c.web.title || c.web.uri });
          }
        }
      }

      // Handle Visual Coordinator & Fallback Markers when Images & Diagrams is enabled
      if (win.opts.img && win.mode === 'summary' && !/\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/i.test(win.text)) {
        const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
        if (keyObj?.key) {
          try {
            win.phase = 'Adding video frames & diagrams…';
            win.renderStatus();
            const coordRes = await coordinateVisualsForSummary(win, win.text, keyObj, job);
            if (isJobStale()) return;
            if (coordRes?.text) {
              win.text = coordRes.text;
            }
          } catch (coordErr) {
            if (isJobStale() || isAbortError(coordErr)) return;
            debugWarn('[YTAIS] Visual coordinator skipped:', coordErr);
            win.notes.push(`ℹ Visual coordination skipped: ${coordErr?.message || 'model unavailable'}`);
          }
        }
        win.text = ensureFallbackVisualMarkers(win.text, 3);
      }

      // Handle AI Images (optional enhancement — must NEVER discard an already-generated summary)
      if (win.opts.gen && win.mode === 'summary') {
        if (isJobStale()) return;
        win.phase = 'Generating illustrations (Nano Banana)…';
        win.renderStatus();
        const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
        try {
          const aiRes = await generateAiImages(win, win.text, keyObj, { signal });
          if (isJobStale()) return;
          win.text = aiRes.summaryText;
          win.images = aiRes.images;
        } catch (imgErr) {
          if (isJobStale() || isAbortError(imgErr)) return;
          debugWarn('[YTAIS] Optional AI image generation failed:', imgErr);
          win.notes.push(`ℹ AI image generation skipped: ${imgErr?.message || 'image pipeline unavailable'}`);
        }
      }

      if (isJobStale()) return;
      win.onDone(job);
    } catch (err) {
      if (isJobStale() || isAbortError(err)) return;
      win.status = 'error';
      win.busy = false;
      win.errMsg = err.message || 'Unknown error occurred';
      win.errCode = err.code || 'UNKNOWN';
      if (err.notes) win.notes.push(...err.notes);
      win.commit(false);
      win.renderAll();
    }
  }
