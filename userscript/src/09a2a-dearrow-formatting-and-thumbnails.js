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
