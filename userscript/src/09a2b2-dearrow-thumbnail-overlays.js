  function getCardThumbnailContainer(card) {
    if (!card || typeof card.querySelector !== 'function') return null;
    return (
      card.querySelector('ytd-thumbnail #thumbnail') ||
      card.querySelector('ytd-thumbnail') ||
      card.querySelector('yt-thumbnail-view-model a') ||
      card.querySelector('yt-thumbnail-view-model') ||
      card.querySelector('a.ytLockupViewModelContentImage') ||
      card.querySelector('.yt-lockup-view-model__content-image') ||
      card.querySelector('a#thumbnail') ||
      card.querySelector('#thumbnail') ||
      card.querySelector('.thumb') ||
      null
    );
  }

  function renderFrameOverlayInContainer(mountTarget, videoId, frameResult) {
    if (!mountTarget || !frameResult || typeof document === 'undefined') return null;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && mountTarget.isConnected) {
      try {
        const pos = window.getComputedStyle(mountTarget).position;
        if (!pos || pos === 'static') {
          mountTarget.style.position = 'relative';
        }
      } catch (_) {}
    }

    let overlayEl = mountTarget.querySelector(':scope > .yt-ai-frame-thumb-overlay');
    if (!overlayEl) {
      overlayEl = h('div', { className: 'yt-ai-frame-thumb-overlay' });
      mountTarget.appendChild(overlayEl);
    } else {
      clearEl(overlayEl);
    }

    overlayEl.setAttribute('data-video-id', videoId || '');
    overlayEl.setAttribute('data-frame-seconds', String(frameResult.seconds));
    overlayEl.setAttribute('data-frame-ts', frameResult.tsStr || '');
    overlayEl.setAttribute('data-frame-source', frameResult.source || '');
    overlayEl.setAttribute('title', frameResult.reason || '');

    if (frameResult.storyboardFrame && frameResult.storyboardFrame.url) {
      const sb = frameResult.storyboardFrame;
      overlayEl.setAttribute('data-frame-type', 'storyboard');
      overlayEl.style.backgroundImage = `url("${sb.url}")`;
      overlayEl.style.backgroundRepeat = 'no-repeat';
      overlayEl.style.backgroundSize = `${sb.cols * 100}% ${sb.rows * 100}%`;
      const posX = sb.cols > 1 ? (sb.col / (sb.cols - 1)) * 100 : 0;
      const posY = sb.rows > 1 ? (sb.row / (sb.rows - 1)) * 100 : 0;
      overlayEl.style.backgroundPosition = `${posX}% ${posY}%`;
    } else if (frameResult.fallbackUrl) {
      overlayEl.setAttribute('data-frame-type', 'fallback_img');
      overlayEl.style.backgroundImage = '';
      const img = h('img', {
        className: 'yt-ai-frame-thumb-img',
        src: frameResult.fallbackUrl,
        alt: frameResult.label || `Video frame at ${frameResult.tsStr || ''}`,
        loading: 'lazy'
      });
      overlayEl.appendChild(img);
    }

    let badgeEl = mountTarget.querySelector(':scope > .yt-ai-frame-thumb-badge');
    if (!badgeEl) {
      badgeEl = h('div', { className: 'yt-ai-frame-thumb-badge' });
      mountTarget.appendChild(badgeEl);
    }
    const isMostReplayed = frameResult.source === 'most_replayed';
    badgeEl.classList.toggle('is-most-replayed', isMostReplayed);
    badgeEl.setAttribute('data-frame-source', frameResult.source || '');
    badgeEl.setAttribute('data-frame-ts', frameResult.tsStr || '');
    badgeEl.setAttribute('title', frameResult.reason || '');
    badgeEl.textContent = isMostReplayed
      ? `Most replayed · ${frameResult.tsStr}`
      : `Frame · ${frameResult.tsStr}`;

    return overlayEl;
  }

  function applyAiThumbnailToCard(card, frameResult) {
    if (!card || !frameResult) return null;
    const videoId = card.dataset.ytaisVideoId || getCardVideoId(card) || '';
    const thumbContainer = getCardThumbnailContainer(card);
    card._aiFrameSelection = frameResult;
    card.dataset.ytaisThumbMode = 'video_frame';
    card.dataset.ytaisThumbSource = frameResult.source || 'decision_model';
    card.dataset.ytaisThumbTs = frameResult.tsStr || '';
    if (!thumbContainer) return null;
    card._ytaisSelfMutatedTs = Date.now();
    return renderFrameOverlayInContainer(thumbContainer, videoId, frameResult);
  }

  function restoreOriginalThumbnailOnCard(card) {
    if (!card) return;
    card._ytaisSelfMutatedTs = Date.now();
    card
      .querySelectorAll('.yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')
      .forEach((n) => n.remove());
    delete card.dataset.ytaisThumbMode;
    delete card.dataset.ytaisThumbSource;
    delete card.dataset.ytaisThumbTs;
  }

  async function applyPairedAiThumbnailForCard(card, videoId, origTitle, aiTitle, regenOptions = null) {
    if (!card || !videoId) return null;
    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    const thumbSeq = (card._ytaisThumbOpSeq = (card._ytaisThumbOpSeq || 0) + 1);
    if (!bypassCache && card._aiFrameSelection && card.dataset.ytaisVideoId === videoId) {
      if (card._currentTitleMode === 'ai' && card.isConnected) {
        applyAiThumbnailToCard(card, card._aiFrameSelection);
      }
      return card._aiFrameSelection;
    }
    const frameResult = await selectBestThumbnailFrame(videoId, origTitle, aiTitle, {
      cardEl: card,
      bypassCache,
      variantIndex,
      signal: regenOptions?.signal || null
    });
    if (
      !card.isConnected ||
      card.dataset.ytaisVideoId !== videoId ||
      card._currentTitleMode !== 'ai' ||
      card._ytaisThumbOpSeq !== thumbSeq
    ) {
      return frameResult;
    }
    if (frameResult) {
      applyAiThumbnailToCard(card, frameResult);
    }
    return frameResult;
  }

  function getCardDurationBadgeElement(thumbContainer, card) {
    const roots = [thumbContainer, card].filter(Boolean);
    const selectors = [
      'ytd-thumbnail-overlay-time-status-renderer #text',
      'ytd-thumbnail-overlay-time-status-renderer',
      'badge-shape.yt-badge-shape--thumbnail-default',
      '.yt-badge-shape--thumbnail-default',
      '.ytThumbnailOverlayTimeStatusRendererHost',
      '[class*="TimeStatus"]',
      '.yt-card-duration-label'
    ];
    for (const root of roots) {
      for (const sel of selectors) {
        const match = root.querySelector(sel);
        if (match && !match.classList?.contains('yt-ai-synthetic-thumb-label')) {
          return match;
        }
      }
    }
    return null;
  }

  function syncCardAiSyntheticThumbLabel(card, isAiTagged) {
    if (!card || typeof document === 'undefined') return null;
    if (!isAiTagged) {
      card.querySelectorAll('.yt-ai-synthetic-thumb-label').forEach((n) => n.remove());
      delete card.dataset.ytaisAiMade;
      return null;
    }

    card.dataset.ytaisAiMade = 'true';
    const thumbContainer = getCardThumbnailContainer(card);
    const mountTarget = thumbContainer || card;
    if (!mountTarget) return null;

    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && mountTarget.isConnected) {
      try {
        const pos = window.getComputedStyle(mountTarget).position;
        if (!pos || pos === 'static') {
          mountTarget.style.position = 'relative';
        }
      } catch (_) {}
    }

    let labelEl = card.querySelector('.yt-ai-synthetic-thumb-label');
    if (labelEl && labelEl.parentElement !== mountTarget) {
      labelEl.remove();
      labelEl = null;
    }
    if (!labelEl) {
      labelEl = h(
        'div',
        {
          className: 'yt-ai-synthetic-thumb-label',
          title: 'Ai: content was made with Ai',
          'data-tooltip': 'Ai: content was made with Ai',
          'aria-label': 'Ai: content was made with Ai',
          tabIndex: 0
        },
        'ⓘ AI: synthetic media'
      );
      card._ytaisSelfMutatedTs = Date.now();
      mountTarget.appendChild(labelEl);
    } else {
      if (labelEl.textContent !== 'ⓘ AI: synthetic media') labelEl.textContent = 'ⓘ AI: synthetic media';
      if (labelEl.getAttribute('title') !== 'Ai: content was made with Ai') {
        labelEl.setAttribute('title', 'Ai: content was made with Ai');
      }
      if (labelEl.getAttribute('data-tooltip') !== 'Ai: content was made with Ai') {
        labelEl.setAttribute('data-tooltip', 'Ai: content was made with Ai');
      }
      if (labelEl.getAttribute('aria-label') !== 'Ai: content was made with Ai') {
        labelEl.setAttribute('aria-label', 'Ai: content was made with Ai');
      }
    }

    const durEl = getCardDurationBadgeElement(thumbContainer, card);
    if (durEl && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && durEl.isConnected) {
      try {
        const durCs = window.getComputedStyle(durEl);
        if (durCs.fontFamily) labelEl.style.fontFamily = durCs.fontFamily;
        if (durCs.fontSize && parseFloat(durCs.fontSize) > 0) labelEl.style.fontSize = durCs.fontSize;
        if (durCs.fontWeight) labelEl.style.fontWeight = durCs.fontWeight;
        let bg = durCs.backgroundColor;
        let bgProbe = durEl.parentElement;
        while ((!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') && bgProbe && bgProbe !== mountTarget) {
          const candidateBg = window.getComputedStyle(bgProbe).backgroundColor;
          if (candidateBg && candidateBg !== 'rgba(0, 0, 0, 0)' && candidateBg !== 'transparent') {
            bg = candidateBg;
            break;
          }
          bgProbe = bgProbe.parentElement;
        }
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          labelEl.style.backgroundColor = bg;
        }
      } catch (_) {}
    }

    const hasDeArrowThumb = Boolean(
      thumbContainer && thumbContainer.querySelector?.('.cbThumbnailButtonContainer')
    );
    labelEl.style.top = hasDeArrowThumb ? '34px' : '8px';
    labelEl.style.right = '8px';
    return labelEl;
  }

  function resetRecycledFeedCardState(card) {
    if (!card) return;
    card._ytaisTitleOpSeq = (card._ytaisTitleOpSeq || 0) + 1;
    card._ytaisThumbOpSeq = (card._ytaisThumbOpSeq || 0) + 1;
    const oldTitleEl = getCardTitleElement(card);
    if (oldTitleEl?.title && oldTitleEl.title.startsWith('[AI Summary Title]')) {
      oldTitleEl.removeAttribute('title');
    }
    delete card._originalTitle;
    delete card._aiTitle;
    delete card._aiFrameSelection;
    delete card._dearrowTitle;
    delete card._dearrowSameAsOriginal;
    delete card._hasComparableDearrowPair;
    delete card._ytaisDearrowCheckKey;
    delete card._currentTitleMode;
    delete card._userManualOriginal;
    delete card._userChoseAi;
    delete card._regenTitleSeq;
    delete card._ytaisAutoFetchStarted;
    delete card.dataset.ytaisDearrow;
    delete card.dataset.ytaisDearrowSameAsOrig;
    delete card.dataset.ytaisAiMade;
    delete card.dataset.ytaisMusicExempt;
    delete card.dataset.ytaisChannelRule;
    delete card.dataset.ytaisChannelName;
    delete card.dataset.ytaisProcessed;
    delete card.dataset.ytaisVideoId;
    delete card.dataset.ytaisThumbMode;
    delete card.dataset.ytaisThumbSource;
    delete card.dataset.ytaisThumbTs;
    card
      .querySelectorAll('.yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-channel-rule-menu, .yt-music-exempt-icon, .yt-ai-synthetic-thumb-label, .yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')
      .forEach((n) => n.remove());
  }
