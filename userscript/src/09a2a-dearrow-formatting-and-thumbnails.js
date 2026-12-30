  function getCardVideoId(card) {
    if (!card) return null;
    const links = card.querySelectorAll(
      'a#video-title-link, a#video-title, a[href*="/watch?v="], a[href*="/shorts/"], a[href*="/live/"], a#thumbnail, a.yt-lockup-metadata-view-model__title, a.ytLockupMetadataViewModelTitle, a.yt-lockup-metadata-view-model-wiz__title, a.ytLockupViewModelContentImage'
    );
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      const watchMatch = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
      if (watchMatch) return watchMatch[1];
      const shortsMatch = /\/shorts\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
      if (shortsMatch) return shortsMatch[1];
      const liveMatch = /\/live\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
      if (liveMatch) return liveMatch[1];
    }
    const directAttrId =
      card.getAttribute?.('video-id') ||
      card.getAttribute?.('data-video-id') ||
      card.getAttribute?.('videoid') ||
      card.querySelector?.('[videoid]')?.getAttribute?.('videoid') ||
      '';
    if (/^[a-zA-Z0-9_-]{8,32}$/.test(directAttrId)) {
      return directAttrId;
    }
    return null;
  }

  function isNestedFeedCard(card) {
    if (!card || !card.tagName || !card.parentElement) return false;
    const tag = card.tagName.toLowerCase();
    if (tag !== 'yt-lockup-view-model') return false;
    const parentCard = card.parentElement.closest(
      'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer'
    );
    if (!parentCard) return false;
    const myId = getCardVideoId(card);
    const parentId = getCardVideoId(parentCard);
    return !myId || !parentId || myId === parentId;
  }

  function getCanonicalFeedCard(el) {
    if (!el || typeof el.closest !== 'function') return null;
    const matched = el.closest(FEED_CARD_SELECTOR);
    if (!matched) return null;
    if (matched.tagName?.toLowerCase() === 'yt-lockup-view-model' && matched.parentElement) {
      const parentCard = matched.parentElement.closest(
        'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer'
      );
      if (parentCard) {
        const innerId = getCardVideoId(matched);
        const outerId = getCardVideoId(parentCard);
        if (!innerId || !outerId || innerId === outerId) {
          return parentCard;
        }
      }
    }
    return matched;
  }

  function isElementHiddenForTitle(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hasAttribute?.('hidden') || el.getAttribute?.('aria-hidden') === 'true') return true;
    const inlineDisp = String(el.style?.display || '').trim().toLowerCase();
    if (inlineDisp === 'none') return true;
    const inlineVis = String(el.style?.visibility || '').trim().toLowerCase();
    if (inlineVis === 'hidden') return true;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && el.isConnected) {
      try {
        const cs = window.getComputedStyle(el);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true;
      } catch (_) {}
    }
    return false;
  }

  function getCardTitleElement(card) {
    if (!card) return null;
    const customNodes = card.querySelectorAll('.cbCustomTitle');
    for (let i = 0; i < customNodes.length; i++) {
      const c = customNodes[i];
      if (!c || c.closest?.('.cbThumbnailButtonContainer')) continue;
      if (!isElementHiddenForTitle(c)) {
        const txt = getVisibleElementText(c);
        if (txt) return c;
      }
    }

    const selectorOrder = [
      '#video-title',
      '#movie-title',
      '.ytLockupMetadataViewModelTitle .ytAttributedStringHost',
      '.ytLockupMetadataViewModelTitle .yt-core-attributed-string',
      '.ytLockupMetadataViewModelTitle',
      '.yt-lockup-metadata-view-model-wiz__title .yt-core-attributed-string',
      '.yt-lockup-metadata-view-model__title a',
      '.yt-lockup-metadata-view-model__title .yt-core-attributed-string',
      '.yt-lockup-metadata-view-model__title',
      'a#video-title-link',
      '.cbTitle24',
      'h3 a',
      'h3'
    ];
    let firstMatch = null;
    for (let s = 0; s < selectorOrder.length; s++) {
      const nodes = card.querySelectorAll(selectorOrder[s]);
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (!node || node.classList?.contains('cbCustomTitle')) continue;
        if (!firstMatch) firstMatch = node;
        if (!isElementHiddenForTitle(node)) {
          return node;
        }
      }
    }
    return firstMatch;
  }

  function isDeArrowControlElement(node) {
    if (!node || node.nodeType !== 1) return false;
    if (typeof node.closest === 'function' && node.closest('.cbThumbnailButtonContainer')) return false;
    const cl = node.classList;
    if (!cl) return false;
    if (cl.contains('cbCustomTitle')) return false;
    if (cl.contains('cbThumbnailButtonContainer') || cl.contains('cbThumbnailButton')) return false;
    return (
      cl.contains('cbShowOriginal') ||
      cl.contains('cbShowOriginalImage') ||
      cl.contains('cbTitleButtonContainer') ||
      cl.contains('cbTitleButton') ||
      cl.contains('dearrow-title-container') ||
      cl.contains('dearrow-title-button') ||
      cl.contains('cbButton') ||
      String(node.className || '').includes('cbTitleButton')
    );
  }

  function isTitleControlElement(node) {
    if (!node || node.nodeType !== 1) return false;
    const cl = node.classList;
    if (
      cl &&
      (cl.contains('yt-alt-title-btn') ||
        cl.contains('yt-regen-title-btn') ||
        cl.contains('yt-channel-rule-btn') ||
        cl.contains('yt-channel-rule-menu') ||
        cl.contains('yt-music-exempt-icon') ||
        cl.contains('yt-dearrow-original-sibling'))
    ) {
      return true;
    }
    return isDeArrowControlElement(node);
  }

  function getTitleTextTarget(titleEl) {
    if (!titleEl) return null;
    const ctrlClosest =
      '.yt-alt-title-btn, .yt-regen-title-btn, .yt-dearrow-original-sibling, .cbShowOriginal, .cbTitleButtonContainer, .cbTitleButton, .dearrow-title-container';
    if (titleEl.classList?.contains('cbCustomTitle')) {
      const innerCustom = titleEl.querySelector('yt-formatted-string, yt-attributed-string, .yt-core-attributed-string, .ytAttributedStringHost');
      if (innerCustom && !innerCustom.closest(ctrlClosest)) {
        return innerCustom;
      }
      return titleEl;
    }
    const nested = titleEl.querySelector(
      'yt-formatted-string:not(.cbCustomTitle), yt-attributed-string:not(.cbCustomTitle), .ytAttributedStringHost:not(.cbCustomTitle), .yt-core-attributed-string:not(.cbCustomTitle), span#video-title:not(.cbCustomTitle)'
    );
    if (nested && !nested.closest(ctrlClosest) && !isElementHiddenForTitle(nested)) {
      const deeper = nested.querySelector('yt-attributed-string, .yt-core-attributed-string, .ytAttributedStringHost');
      if (deeper && !deeper.closest(ctrlClosest) && !isElementHiddenForTitle(deeper)) {
        return deeper;
      }
      if (
        nested.tagName?.toLowerCase() === 'yt-formatted-string' &&
        nested.children?.length === 1 &&
        nested.children[0].tagName?.toLowerCase() === 'span'
      ) {
        const hasLooseNonEmptyText = Array.from(nested.childNodes || []).some(
          (n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0
        );
        if (!hasLooseNonEmptyText) {
          return nested.children[0];
        }
      }
      return nested;
    }
    if (
      titleEl.tagName?.toLowerCase() === 'yt-formatted-string' &&
      titleEl.children?.length === 1 &&
      titleEl.children[0].tagName?.toLowerCase() === 'span'
    ) {
      const hasLooseNonEmptyText = Array.from(titleEl.childNodes || []).some(
        (n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0
      );
      if (!hasLooseNonEmptyText) {
        return titleEl.children[0];
      }
    }
    if (titleEl.tagName?.toLowerCase() === 'a') return titleEl;
    const a = titleEl.querySelector('a');
    if (a && !isElementHiddenForTitle(a)) {
      const innerInA = a.querySelector('yt-formatted-string, yt-attributed-string, .yt-core-attributed-string, .ytAttributedStringHost');
      if (innerInA && !innerInA.closest(ctrlClosest) && !isElementHiddenForTitle(innerInA)) return innerInA;
      return a;
    }
    return titleEl;
  }

  function getVisibleElementText(el) {
    if (!el) return '';
    let out = '';
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        out += node.textContent || '';
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName?.toLowerCase() || '';
      const inlineDisp = String(node.style?.display || '').trim().toLowerCase();
      const inlineVis = String(node.style?.visibility || '').trim().toLowerCase();
      if (
        tag === 'template' ||
        tag === 'style' ||
        tag === 'script' ||
        tag === 'tp-yt-paper-tooltip' ||
        node.hasAttribute?.('hidden') ||
        node.getAttribute?.('aria-hidden') === 'true' ||
        inlineDisp === 'none' ||
        inlineVis === 'hidden'
      ) {
        return;
      }
      if (isTitleControlElement(node)) {
        return;
      }
      const children = node.childNodes;
      if (children && children.length > 0) {
        for (let i = 0; i < children.length; i++) walk(children[i]);
      }
    };
    walk(el);
    return out.replace(/\s+/g, ' ').trim();
  }

  function getElementRawCleanText(el) {
    if (!el) return '';
    let out = '';
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        out += node.textContent || '';
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName?.toLowerCase() || '';
      if (tag === 'template' || tag === 'style' || tag === 'script' || tag === 'tp-yt-paper-tooltip') return;
      if (isTitleControlElement(node)) return;
      const children = node.childNodes;
      if (children && children.length > 0) {
        for (let i = 0; i < children.length; i++) walk(children[i]);
      }
    };
    walk(el);
    return dedupeAdjacentTitleDuplicate(out.replace(/\s+/g, ' ').trim());
  }

  function getTitleCleanText(titleEl) {
    const target = getTitleTextTarget(titleEl);
    const raw = getVisibleElementText(target) || getVisibleElementText(titleEl) || (target?.textContent || titleEl?.textContent || '').trim();
    return dedupeAdjacentTitleDuplicate(raw);
  }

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
