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

  function inspectScopeDeArrowDom(scopeEl, titleEl, isWatchScope = false) {
    const domInfo = getDeArrowDomElements(scopeEl, isWatchScope);
    const parentInfo =
      !domInfo.showOriginalBtn && titleEl?.parentElement && titleEl.parentElement !== scopeEl
        ? getDeArrowDomElements(titleEl.parentElement, isWatchScope)
        : null;
    const showBtn = domInfo.showOriginalBtn || parentInfo?.showOriginalBtn || null;
    const showImg = domInfo.showOriginalImg || parentInfo?.showOriginalImg || null;
    const container = domInfo.titleButtonContainer || parentInfo?.titleButtonContainer || null;

    const fallbackTitleTxt = titleEl ? getElementRawCleanText(titleEl) : '';
    const rawAttrTitle =
      titleEl?.getAttribute?.('title') ||
      titleEl?.closest?.('h3[title]')?.getAttribute?.('title') ||
      '';

    const snapshot = {
      hasCbCustomTitle: domInfo.hasCbCustomTitle,
      cbCustomTitleText: domInfo.cbCustomTitleText,
      cbCustomTitleHidden: domInfo.cbCustomTitleHidden,
      originalTitleText:
        domInfo.originalTitleText ||
        (domInfo.hasCbCustomTitle ? dedupeAdjacentTitleDuplicate(rawAttrTitle) : fallbackTitleTxt),
      originalTitleHidden: domInfo.originalTitleHidden,
      hasTitleButtonContainer: Boolean(container),
      hasShowOriginalButton: Boolean(showBtn),
      hasOriginalShownClass: Boolean(
        showImg?.classList?.contains('cbOriginalShown') ||
          showBtn?.classList?.contains('cbOriginalShown')
      ),
      hasAutoFormatClass: Boolean(showImg?.classList?.contains('cbAutoFormat')),
      hasCasualClass: Boolean(showImg?.classList?.contains('cbCasual')),
      showOriginalTitleAttr: showBtn?.getAttribute?.('title') || '',
      explicitDeArrowTitleAttr:
        domInfo.explicitDeArrowTitleAttr || titleEl?.getAttribute?.('data-dearrow-title') || '',
      hasExplicitDeArrowAttr: Boolean(
        domInfo.hasExplicitDeArrowAttr ||
          titleEl?.hasAttribute?.('data-dearrow') ||
          titleEl?.hasAttribute?.('data-dearrow-title') ||
          titleEl?.classList?.contains('dearrow-title')
      ),
      ytaisDearrowDataset: scopeEl?.dataset?.ytaisDearrow === 'true'
    };

    const classification = classifyDeArrowDomState(snapshot);
    return Object.assign({}, classification, { domInfo });
  }

  function inspectCardDeArrowDom(card, titleEl) {
    return inspectScopeDeArrowDom(card, titleEl, false);
  }

  function isDeArrowPresent(card, titleEl) {
    if (!card) return false;
    return inspectCardDeArrowDom(card, titleEl || getCardTitleElement(card)).hasDeArrowTitle;
  }

  function syncDeArrowState(card) {
    if (!card || card._ytaisMutatingTitle || card.dataset.ytaisMusicExempt === 'true') return;
    const titleEl = getCardTitleElement(card);
    if (!titleEl) return;
    const mountAnchor = getCardButtonMountAnchor(titleEl, card) || titleEl;
    const btnParent = mountAnchor.parentElement;
    if (!btnParent) return;

    if (!card.dataset.ytaisChannelName) {
      const lateChannel = getCardChannelName(card);
      if (lateChannel) {
        card.dataset.ytaisChannelName = lateChannel;
        const switchBtn = card.querySelector('.yt-alt-title-btn');
        const regenBtn = card.querySelector('.yt-regen-title-btn');
        const insertAnchor = regenBtn || switchBtn;
        if (insertAnchor && !card.querySelector('.yt-channel-rule-btn')) {
          const decision = resolveAutoTitleDecision({
            altTitlesEnabled: getAltTitlesEnabled(),
            altTitleMode: getAltTitleMode(),
            isMusic: false,
            hasDeArrowTitle: card.dataset.ytaisDearrow === 'true',
            channelName: lateChannel,
            channelRules: getChannelTitleRules(),
            manualOverride: null
          });
          card.dataset.ytaisChannelRule = decision.rule;
          const ruleBtn = h('button', {
            type: 'button',
            className: 'yt-channel-rule-btn default',
            'data-video-id': card.dataset.ytaisVideoId || '',
            'data-channel': lateChannel,
            onmousedown: (e) => e.stopPropagation(),
            onpointerdown: (e) => e.stopPropagation(),
            onclick: (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
              openChannelRuleMenu(card, ruleBtn, lateChannel);
            }
          });
          updateChannelRuleButtonUI(ruleBtn, decision.rule, lateChannel);
          insertAnchor.insertAdjacentElement('afterend', ruleBtn);
        }
      }
    }

    const dearrowContainer = getDeArrowTitleContainer(card, titleEl);
    const classification = inspectCardDeArrowDom(card, titleEl);
    const dearrowNowPresent = classification.hasDeArrowTitle;

    if (dearrowNowPresent) {
      const wasDeArrow = card.dataset.ytaisDearrow === 'true';
      card.dataset.ytaisDearrow = 'true';

      const domInfo = classification.domInfo;
      // Preserve true original title on hidden original element if late DeArrow cloned an AI-replaced title
      if (
        domInfo?.cbCustomTitleEl &&
        domInfo?.originalTitleEl &&
        domInfo.originalTitleEl !== domInfo.cbCustomTitleEl &&
        isElementHiddenForTitle(domInfo.originalTitleEl) &&
        card._originalTitle &&
        card._aiTitle &&
        getElementRawCleanText(domInfo.originalTitleEl) === card._aiTitle
      ) {
        card._ytaisMutatingTitle = true;
        card._ytaisSelfMutatedTs = Date.now();
        try {
          setCardTitleText(card, domInfo.originalTitleEl, card._originalTitle);
        } finally {
          card._ytaisMutatingTitle = false;
          card._ytaisSelfMutatedTs = Date.now();
        }
      }

      const detectedDa = classification.detectedDeArrowTitle;
      const currentTitleText = getTitleCleanText(titleEl);
      if (detectedDa && detectedDa !== 'true' && detectedDa !== card._aiTitle) {
        if (!card._dearrowTitle || detectedDa !== card._originalTitle) {
          card._dearrowTitle = detectedDa;
        }
      } else if (currentTitleText && currentTitleText !== card._aiTitle) {
        if (!card._dearrowTitle || currentTitleText !== card._originalTitle) {
          card._dearrowTitle = currentTitleText;
        }
      }

      if (
        dearrowContainer &&
        !dearrowContainer.classList?.contains('cbCustomTitle') &&
        dearrowContainer.style?.display === 'none'
      ) {
        dearrowContainer.style.display = '';
      }

      const syncRawAttr =
        titleEl?.getAttribute?.('title') || titleEl?.closest?.('h3[title]')?.getAttribute?.('title') || '';
      const canCompareSync = hasComparableDeArrowOriginal(card, classification, syncRawAttr);
      card._hasComparableDearrowPair = canCompareSync;
      const cachedComp = canCompareSync
        ? getCachedDeArrowComparison(card._originalTitle, card._dearrowTitle)
        : null;
      const syncSame = canCompareSync
        ? cachedComp
          ? cachedComp.sameAsOriginal
          : typeof card._dearrowSameAsOriginal === 'boolean'
            ? card._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(card._originalTitle, card._dearrowTitle)
        : false;
      card._dearrowSameAsOriginal = syncSame;
      card.dataset.ytaisDearrowSameAsOrig = syncSame ? 'true' : 'false';
      if (canCompareSync) {
        scheduleDeArrowDecisionCheckForCard(card);
      }

      const switchBtn = card.querySelector('.yt-alt-title-btn');
      const regenBtn = card.querySelector('.yt-regen-title-btn');
      if (switchBtn) {
        if (dearrowContainer && dearrowContainer.parentElement === btnParent) {
          if (switchBtn.nextSibling === dearrowContainer || switchBtn.parentElement === dearrowContainer) {
            if (dearrowContainer.nextSibling) {
              btnParent.insertBefore(switchBtn, dearrowContainer.nextSibling);
            } else {
              btnParent.appendChild(switchBtn);
            }
            if (regenBtn && regenBtn.parentElement === btnParent) {
              switchBtn.insertAdjacentElement('afterend', regenBtn);
            }
          }
        }

        if (classification.reason === 'custom_title_toggled_original' && classification.isShowingOriginalOverlay && card._currentTitleMode !== 'ai') {
          card._currentTitleMode = 'original';
          updateSwitchButtonUI(switchBtn, 'original', true);
        } else if (syncSame) {
          updateSwitchButtonUI(switchBtn, card._currentTitleMode || 'dearrow', true);
          if (
            !card._userManualOriginal &&
            card._currentTitleMode !== 'ai' &&
            !card._ytaisAutoFetchStarted &&
            getAltTitleMode() === 'on'
          ) {
            const lateDecision = resolveAutoTitleDecision({
              altTitlesEnabled: true,
              altTitleMode: 'on',
              isMusic: false,
              hasDeArrowTitle: true,
              dearrowSameAsOriginal: true,
              channelName: card.dataset.ytaisChannelName || getCardChannelName(card),
              channelRules: getChannelTitleRules(),
              manualOverride: null
            });
            if (lateDecision.shouldAutoFetchAi) {
              card._ytaisAutoFetchStarted = true;
              Promise.resolve(applyAiTitleToCard(card, false)).catch((err) =>
                logAsyncUiError('applyAiTitleToCard(syncDeArrow)', err)
              );
            }
          }
        } else if (
          (!wasDeArrow && card._currentTitleMode === 'original') ||
          (!card._userChoseAi && currentTitleText && currentTitleText !== card._aiTitle && card._currentTitleMode === 'ai')
        ) {
          card._currentTitleMode = 'dearrow';
          restoreOriginalThumbnailOnCard(card);
          updateSwitchButtonUI(switchBtn, 'dearrow', true);
        } else {
          updateSwitchButtonUI(switchBtn, card._currentTitleMode || 'dearrow', true);
        }
      }
    } else {
      const target = getTitleTextTarget(titleEl) || titleEl;
      const rawVisible = getVisibleElementText(target);
      const deduped = dedupeAdjacentTitleDuplicate(rawVisible);
      if (rawVisible && deduped && deduped !== rawVisible) {
        setCardTitleText(card, titleEl, deduped);
      }
    }

    const cardVideoId = card.dataset.ytaisVideoId || getCardVideoId(card);
    const hasCardAiBadge = hasAiMadeBadgeInRoot(card);
    if (cardVideoId && hasCardAiBadge) {
      setVideoAiMadeTag(cardVideoId, true);
    } else if (cardVideoId) {
      syncCardAiSyntheticThumbLabel(card, isVideoTaggedAiGenerated(cardVideoId, card));
    }
  }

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
