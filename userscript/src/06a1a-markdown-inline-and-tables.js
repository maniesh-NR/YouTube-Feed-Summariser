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
