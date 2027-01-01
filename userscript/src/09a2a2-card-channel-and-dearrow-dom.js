  function getCardChannelName(card) {
    if (!card) return '';
    const chEl = card.querySelector(
      '#channel-name, .ytd-channel-name, [id="text"][title], .yt-lockup-metadata-view-model__sub-title, #metadata #text'
    );
    const direct = chEl ? (chEl.getAttribute('title') || chEl.textContent || '').trim() : '';
    if (direct) return direct;

    const modernLinks = card.querySelectorAll(
      'yt-content-metadata-view-model a, .yt-content-metadata-view-model__metadata-row a, .ytContentMetadataViewModelMetadataRow a'
    );
    for (const a of modernLinks) {
      const txt = (a.getAttribute('title') || a.textContent || '').trim();
      if (txt && !/^[\d.,]+\s*[KMB]?\s*(?:views?|watching)$/i.test(txt)) {
        return txt;
      }
    }
    const modernRows = card.querySelectorAll(
      'yt-content-metadata-view-model .yt-content-metadata-view-model__metadata-text, yt-content-metadata-view-model .yt-core-attributed-string, yt-content-metadata-view-model .ytAttributedStringHost'
    );
    for (const node of modernRows) {
      const txt = (node.textContent || '').trim();
      if (
        txt &&
        txt.length >= 2 &&
        txt.length <= 80 &&
        !/^\d[\d.,]*\s*[KMB]?\s*(?:views?|watching)/i.test(txt) &&
        !/^\d+\s+(?:second|minute|hour|day|week|month|year)s?\s+ago$/i.test(txt) &&
        !/^(?:Streamed|Premiered)\s+/i.test(txt) &&
        !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(txt)
      ) {
        return txt;
      }
    }
    return '';
  }

  function getCardButtonMountAnchor(titleEl, card) {
    if (!titleEl) return null;
    const wrappingAnchor = typeof titleEl.closest === 'function' ? titleEl.closest('a') : null;
    if (wrappingAnchor && wrappingAnchor !== card && wrappingAnchor.parentElement) {
      return wrappingAnchor;
    }
    return titleEl;
  }

  function findFirstNonThumbnailDeArrowEl(rootEl) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return null;
    const matches = rootEl.querySelectorAll(
      '.cbTitleButtonContainer, .dearrow-title-container, .cbShowOriginal, [class*="cbTitleButton"], [data-dearrow-title], .dearrow-title-button, .cbButton:not(.cbThumbnailButton)'
    );
    for (let i = 0; i < matches.length; i++) {
      const candidate = matches[i];
      if (!candidate || candidate.classList?.contains('cbThumbnailButton') || candidate.classList?.contains('cbThumbnailButtonContainer')) {
        continue;
      }
      if (typeof candidate.closest === 'function' && candidate.closest('.cbThumbnailButtonContainer')) {
        continue;
      }
      return candidate;
    }
    return null;
  }

  function getDeArrowTitleContainer(card, titleEl) {
    if (!card) return null;
    const mountAnchor = getCardButtonMountAnchor(titleEl, card) || titleEl;
    return (
      findFirstNonThumbnailDeArrowEl(card) ||
      (titleEl ? findFirstNonThumbnailDeArrowEl(titleEl) : null) ||
      (titleEl && titleEl.parentElement ? findFirstNonThumbnailDeArrowEl(titleEl.parentElement) : null) ||
      (mountAnchor && mountAnchor.parentElement ? findFirstNonThumbnailDeArrowEl(mountAnchor.parentElement) : null)
    );
  }

  function getDeArrowDomElements(scopeEl, isWatchScope = false) {
    const empty = {
      cbCustomTitleEl: null,
      cbCustomTitleText: '',
      cbCustomTitleHidden: false,
      originalTitleEl: null,
      originalTitleText: '',
      originalTitleHidden: false,
      titleButtonContainer: null,
      showOriginalBtn: null,
      showOriginalImg: null,
      explicitDeArrowTitleAttr: '',
      hasExplicitDeArrowAttr: false,
      hasCbCustomTitle: false
    };
    if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return empty;

    const nonThumb = (el) => Boolean(el && !el.closest?.('.cbThumbnailButtonContainer') && !el.classList?.contains('cbThumbnailButton') && !el.classList?.contains('cbThumbnailButtonContainer'));

    const customCandidates = Array.from(scopeEl.querySelectorAll('.cbCustomTitle')).filter(nonThumb);
    let cbCustomTitleEl = null;
    for (const c of customCandidates) {
      const hidden = isElementHiddenForTitle(c);
      const txt = getElementRawCleanText(c);
      if (!hidden && txt) {
        cbCustomTitleEl = c;
        break;
      }
    }
    if (!cbCustomTitleEl) {
      cbCustomTitleEl = customCandidates.find((c) => getElementRawCleanText(c).length > 0) || customCandidates[0] || null;
    }

    const cbCustomTitleHidden = cbCustomTitleEl ? isElementHiddenForTitle(cbCustomTitleEl) : false;
    const cbCustomTitleText = cbCustomTitleEl ? getElementRawCleanText(cbCustomTitleEl) : '';

    // Find original title sibling or primary title node (never selecting .cbCustomTitle)
    let originalTitleEl = null;
    const searchParent = cbCustomTitleEl?.parentElement || scopeEl;
    const origSelectors = isWatchScope
      ? ['yt-formatted-string', '.yt-core-attributed-string', '.ytAttributedStringHost', 'h1', '#title']
      : [
          '.yt-dearrow-original-sibling',
          '#video-title',
          '#movie-title',
          'yt-formatted-string',
          '.ytAttributedStringHost',
          '.yt-core-attributed-string',
          '.ytLockupMetadataViewModelTitle',
          '.yt-lockup-metadata-view-model__title',
          '.yt-lockup-metadata-view-model-wiz__title',
          'a#video-title-link',
          '.cbTitle24',
          'h3 a',
          'h3'
        ];
    for (const sel of origSelectors) {
      const found = Array.from(searchParent.querySelectorAll(sel));
      for (const el of found) {
        if (!el || el === cbCustomTitleEl || el.closest?.('.cbCustomTitle') || !nonThumb(el) || isTitleControlElement(el) && !el.classList?.contains('yt-dearrow-original-sibling')) {
          continue;
        }
        if (cbCustomTitleEl && isElementHiddenForTitle(el)) {
          originalTitleEl = el;
          break;
        }
        if (!originalTitleEl) originalTitleEl = el;
      }
      if (originalTitleEl && (!cbCustomTitleEl || isElementHiddenForTitle(originalTitleEl))) break;
    }
    if (!originalTitleEl && searchParent !== scopeEl) {
      for (const sel of origSelectors) {
        const found = Array.from(scopeEl.querySelectorAll(sel));
        for (const el of found) {
          if (!el || el === cbCustomTitleEl || el.closest?.('.cbCustomTitle') || !nonThumb(el)) continue;
          if (isTitleControlElement(el) && !el.classList?.contains('yt-dearrow-original-sibling')) continue;
          originalTitleEl = el;
          break;
        }
        if (originalTitleEl) break;
      }
    }

    const originalTitleHidden = originalTitleEl ? isElementHiddenForTitle(originalTitleEl) : false;
    const originalTitleText = originalTitleEl ? getElementRawCleanText(originalTitleEl) : '';

    const titleButtonContainer =
      Array.from(scopeEl.querySelectorAll('.cbTitleButtonContainer, .dearrow-title-container')).find(nonThumb) || null;
    const showOriginalBtn =
      Array.from(
        scopeEl.querySelectorAll('.cbShowOriginal, .dearrow-title-button, .cbButton:not(.cbThumbnailButton):not(.yt-alt-title-btn):not(.yt-regen-title-btn)')
      ).find(nonThumb) || null;
    const showOriginalImg =
      (showOriginalBtn && showOriginalBtn.querySelector('.cbShowOriginalImage')) ||
      Array.from(scopeEl.querySelectorAll('.cbShowOriginalImage')).find(nonThumb) ||
      null;

    const attrNode = Array.from(scopeEl.querySelectorAll('[data-dearrow-title], [data-dearrow], .dearrow-title')).find(nonThumb) || null;
    const explicitDeArrowTitleAttr = String(
      scopeEl.getAttribute?.('data-dearrow-title') ||
        attrNode?.getAttribute?.('data-dearrow-title') ||
        ''
    ).trim();
    const hasExplicitDeArrowAttr = Boolean(
      scopeEl.hasAttribute?.('data-dearrow') ||
        scopeEl.hasAttribute?.('data-dearrow-title') ||
        attrNode
    );

    return {
      cbCustomTitleEl,
      cbCustomTitleText,
      cbCustomTitleHidden,
      originalTitleEl,
      originalTitleText,
      originalTitleHidden,
      titleButtonContainer,
      showOriginalBtn,
      showOriginalImg,
      explicitDeArrowTitleAttr,
      hasExplicitDeArrowAttr,
      hasCbCustomTitle: Boolean(cbCustomTitleEl)
    };
  }
