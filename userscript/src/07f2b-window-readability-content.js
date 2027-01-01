    renderReadabilityContent(content) {
      const sourceForReader = this.mode === 'summary' && this.opts.img
        ? ensureFallbackVisualMarkers(this.text || '', 3)
        : (this.text || '');
      const readerSegments = this.mode === 'summary' && this.opts.img
        ? tokenizeSummaryTextWithVisuals(sourceForReader)
        : [{ kind: 'markdown', text: sourceForReader }];

      const editorialBlocks = [];
      for (const seg of readerSegments) {
        if (seg.kind === 'markdown') {
          editorialBlocks.push(...parseCleanEditorialBlocks(seg.text));
        } else if (seg.kind === 'frame') {
          editorialBlocks.push({ type: 'frame', text: seg.caption || '', ts: seg.tsStr || '', seconds: seg.seconds });
        } else if (seg.kind === 'img') {
          editorialBlocks.push({ type: 'img', text: seg.caption || '', terms: seg.terms || '' });
        } else if (seg.kind === 'image' && this.images && this.images['i' + seg.index]) {
          editorialBlocks.push({ type: 'image', text: seg.caption || '', index: seg.index });
        }
      }

      const sections = typeof extractReadabilitySections === 'function' ? extractReadabilitySections(editorialBlocks) : [];
      if (sections.length > 0) {
        const tocBar = h('nav', {
          className: 'yt-readability-toc-bar',
          'data-testid': 'readability-toc-bar',
          'aria-label': 'Jump to summary section'
        });
        tocBar.appendChild(h('span', { className: 'yt-readability-toc-label' }, 'Sections'));
        const tocBtns = [];
        sections.forEach((sec) => {
          const tocBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-readability-toc-item',
              'data-testid': 'readability-toc-item',
              'data-sec-idx': String(sec.index),
              onclick: () => {
                tocBtns.forEach((b) => {
                  const active = b === tocBtn;
                  b.classList?.toggle?.('active', active);
                  if (active) b.setAttribute('aria-current', 'true');
                  else b.removeAttribute?.('aria-current');
                });
                const target = content.querySelector(`[data-readability-sec="${sec.index}"]`);
                if (target && typeof target.scrollIntoView === 'function') {
                  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
                  try {
                    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
                  } catch (_) {}
                }
              }
            },
            sec.text
          );
          tocBtns.push(tocBtn);
          tocBar.appendChild(tocBtn);
        });
        content.appendChild(tocBar);
      }

      let curList = null;
      const flushList = () => {
        if (curList) {
          content.appendChild(curList);
          curList = null;
        }
      };

      for (let bIdx = 0; bIdx < editorialBlocks.length; bIdx++) {
        const b = editorialBlocks[bIdx];
        if (b.type === 'heading') {
          flushList();
          const h2Row = h('div', { className: 'yt-readability-h2-row', 'data-readability-sec': String(bIdx) });
          const h2 = h('h2', { className: 'yt-readability-h2' }, b.text);
          const copyPayload = buildReadabilitySectionCopyText(editorialBlocks, bIdx);
          const copyBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-readability-copy-section-btn',
              'data-testid': 'readability-copy-section-btn',
              title: `Copy section "${b.text}"`,
              'aria-label': `Copy ${b.text} section`,
              onclick: (e) => {
                e.stopPropagation();
                if (!copyPayload) return;
                copyTextSafely(copyPayload);
                clearEl(copyBtn);
                copyBtn.appendChild(iconCheck(12));
                copyBtn.appendChild(h('span', {}, 'Copied'));
                copyBtn.classList.add('copied');
                setTimeout(() => {
                  if (!copyBtn.isConnected) return;
                  clearEl(copyBtn);
                  copyBtn.appendChild(iconCopy(12));
                  copyBtn.appendChild(h('span', {}, 'Copy'));
                  copyBtn.classList.remove('copied');
                }, 1600);
              }
            },
            iconCopy(12),
            h('span', {}, 'Copy')
          );
          h2Row.appendChild(h2);
          h2Row.appendChild(copyBtn);
          content.appendChild(h2Row);
        } else if (b.type === 'subheading') {
          flushList();
          const h3 = h('h3', { className: 'yt-readability-h3' });
          const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(b.text);
          if (tsMatch) {
            const tsStr = b.text.slice(0, b.text.indexOf(']') + 1);
            const rest = b.text.slice(tsStr.length).trim();
            const parts = tsStr.slice(1, -1).split(':').map(Number);
            const sec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
            const link = h(
              'a',
              {
                className: 'yt-readability-ts',
                title: `Play video at ${tsStr}`,
                onclick: (e) => {
                  e.preventDefault();
                  this.seekPlayer(sec);
                }
              },
              tsStr
            );
            h3.appendChild(link);
            h3.appendChild(document.createTextNode(' ' + rest));
          } else {
            h3.textContent = b.text;
          }
          content.appendChild(h3);
        } else if (b.type === 'bullet') {
          if (!curList || curList.tagName !== 'UL') {
            flushList();
            curList = h('ul', { className: 'yt-readability-ul' });
          }
          curList.appendChild(h('li', { className: 'yt-readability-li' }, b.text));
        } else if (b.type === 'numbered') {
          if (!curList || curList.tagName !== 'OL') {
            flushList();
            curList = h('ol', { className: 'yt-readability-ol' });
          }
          curList.appendChild(h('li', { className: 'yt-readability-li' }, b.text));
        } else if (b.type === 'transcript_line') {
          flushList();
          const lineEl = h('div', { className: 'yt-readability-tx-line' });
          const parts = b.ts.slice(1, -1).split(':').map(Number);
          const sec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
          lineEl.appendChild(
            h(
              'a',
              {
                className: 'yt-readability-ts',
                title: `Play at ${b.ts}`,
                onclick: (e) => {
                  e.preventDefault();
                  this.seekPlayer(sec);
                }
              },
              b.ts
            )
          );
          lineEl.appendChild(document.createTextNode(' ' + b.text));
          content.appendChild(lineEl);
        } else if (b.type === 'frame') {
          flushList();
          const card = h('div', { className: 'yt-visual-card yt-frame-card yt-readability-visual-card' });
          const previewBox = h('div', {
            className: 'yt-frame-preview',
            title: `Play at ${b.ts}`,
            onclick: () => this.seekPlayer(b.seconds)
          });
          const fallbackUrl = getVideoThumbnailFallbackUrl(this.videoId, b.seconds);
          if (fallbackUrl) {
            const img = h('img', {
              src: fallbackUrl,
              alt: b.text,
              className: 'yt-frame-fallback-img',
              loading: 'lazy'
            });
            previewBox.appendChild(img);
            fetchStoryboardSpec(this.videoId).then((cfg) => {
              if (!cfg) return;
              const info = getFrameUrlAndOffset(cfg, b.seconds);
              const safeStoryboardUrl = safeExternalUrl(info?.url);
              if (!safeStoryboardUrl) return;
              const probe = new Image();
              probe.onload = () => {
                previewBox.style.backgroundImage = `url("${safeStoryboardUrl}")`;
                previewBox.style.backgroundSize = info.bgSize;
                previewBox.style.backgroundPosition = `${info.bgPosX} ${info.bgPosY}`;
                previewBox.style.backgroundRepeat = 'no-repeat';
                img.style.opacity = '0';
              };
              probe.src = safeStoryboardUrl;
            });
          }
          previewBox.appendChild(h('div', { className: 'yt-frame-badge' }, `▶ ${b.ts}`));
          card.appendChild(previewBox);
          card.appendChild(h('div', { className: 'yt-visual-caption' }, b.text));
          content.appendChild(card);
        } else if (b.type === 'img') {
          flushList();
          const card = h('div', { className: 'yt-visual-card yt-commons-card yt-readability-visual-card' });
          const wrapEl = h('div', { className: 'yt-commons-fallback' });
          wrapEl.appendChild(buildCommonsSchematicSvg(b.text));
          card.appendChild(wrapEl);
          card.appendChild(h('div', { className: 'yt-visual-caption' }, b.text));
          content.appendChild(card);
          searchCommons(b.terms).then((res) => {
            const asset = resolveCommonsVisualAsset(res, b.terms);
            if (!asset.ok || !asset.thumbUrl) return;
            clearEl(wrapEl);
            wrapEl.className = 'yt-commons-img-wrap';
            wrapEl.appendChild(
              h('img', {
                src: asset.thumbUrl,
                alt: b.text,
                className: 'yt-commons-img',
                loading: 'lazy',
                referrerPolicy: 'no-referrer',
                onerror: () => {
                  clearEl(wrapEl);
                  wrapEl.className = 'yt-commons-fallback';
                  wrapEl.appendChild(buildCommonsSchematicSvg(b.text));
                }
              })
            );
          });
        } else if (b.type === 'image' && this.images && this.images['i' + b.index]) {
          flushList();
          const imgData = this.images['i' + b.index];
          const preview = resolveImagePreviewState(imgData.url, { caption: b.text });
          const card = h('div', { className: 'yt-visual-card yt-ai-image-card yt-readability-visual-card' });
          if (preview.valid && preview.src) {
            const img = h('img', {
              src: preview.src,
              alt: b.text,
              className: 'yt-ai-img',
              referrerPolicy: 'no-referrer',
              onerror: () => {
                clearEl(card);
                card.appendChild(h('div', { className: 'yt-ai-image-fallback' }, 'Generated image preview could not be loaded.'));
                card.appendChild(h('div', { className: 'yt-visual-caption' }, b.text));
              },
              onclick: () => openImageLightbox({ src: preview.src, caption: b.text, triggerEl: img })
            });
            card.appendChild(img);
          } else {
            card.appendChild(
              h(
                'div',
                { className: 'yt-ai-image-fallback', 'data-ytais-image-fallback': preview.reason || 'unsafe-url' },
                'Generated image preview unavailable (invalid or blocked image source).'
              )
            );
          }
          card.appendChild(h('div', { className: 'yt-visual-caption' }, b.text));
          content.appendChild(card);
        } else {
          flushList();
          content.appendChild(h('p', { className: 'yt-readability-p' }, b.text));
        }
      }
      flushList();

      if (this.fact && this.fact.text) {
        const factSec = h('div', { className: 'yt-readability-fact-box' });
        factSec.appendChild(h('h2', { className: 'yt-readability-h2' }, 'Fact-Check & Verification'));
        factSec.appendChild(renderMarkdownToDom(this.fact.text, this, (sec) => this.seekPlayer(sec)));
        if (this.fact.sources && this.fact.sources.length > 0) {
          const srcList = h('div', { className: 'yt-sources-consulted' });
          srcList.appendChild(h('div', { className: 'yt-sources-title' }, 'Sources consulted:'));
          for (const s of this.fact.sources) {
            const safeSourceUri = safeExternalUrl(s?.uri);
            srcList.appendChild(
              h(
                'div',
                { className: 'yt-source-item' },
                safeSourceUri
                  ? h('a', { href: safeSourceUri, target: '_blank', rel: 'noopener noreferrer', className: 'yt-ext-link' }, s.title || safeSourceUri)
                  : h('span', { className: 'yt-ext-link yt-ext-link-disabled' }, s?.title || 'External source unavailable')
              )
            );
          }
          factSec.appendChild(srcList);
        }
        content.appendChild(factSec);
      }

      if (this.turns && this.turns.length) {
        const qaSec = h('div', { className: 'yt-readability-qa-section' });
        qaSec.appendChild(h('h2', { className: 'yt-readability-h2' }, 'Follow-Up Questions'));
        for (const t of this.turns) {
          const item = h('div', { className: 'yt-readability-qa-item' });
          item.appendChild(h('p', { className: 'yt-readability-q' }, `Q: ${stripInlineMarkdown(t.q)}`));
          item.appendChild(h('p', { className: 'yt-readability-a' }, `A: ${stripInlineMarkdown(t.a)}`));
          qaSec.appendChild(item);
        }
        content.appendChild(qaSec);
      }
    }
