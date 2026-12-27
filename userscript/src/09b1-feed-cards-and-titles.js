  function updateChannelRuleButtonUI(ruleBtn, rule, channelName) {
    if (!ruleBtn) return;
    const safeChannel = channelName || 'this channel';
    const nextTitle =
      rule === 'exempt'
        ? `Channel rule: Exempt "${safeChannel}" (keeps original / DeArrow titles)`
        : rule === 'force_ai'
          ? `Channel rule: Always AI titles for "${safeChannel}"`
          : `Channel auto-title rule for "${safeChannel}" (Default)`;
    if (ruleBtn.dataset?.ytaisRule === rule && ruleBtn.title === nextTitle && ruleBtn.firstChild) {
      return;
    }
    if (ruleBtn.dataset) ruleBtn.dataset.ytaisRule = rule;
    ruleBtn.className = `yt-channel-rule-btn ${rule === 'exempt' ? 'exempt' : rule === 'force_ai' ? 'force-ai' : 'default'}`;
    ruleBtn.title = nextTitle;
    ruleBtn.setAttribute('aria-label', nextTitle);
    clearEl(ruleBtn);
    ruleBtn.appendChild(iconShield(12));
    if (rule === 'exempt') {
      ruleBtn.appendChild(h('span', { className: 'yt-channel-rule-badge' }, 'Exempt'));
    } else if (rule === 'force_ai') {
      ruleBtn.appendChild(h('span', { className: 'yt-channel-rule-badge' }, 'Always AI'));
    }
  }

  function openChannelRuleMenu(card, anchorBtn, channelName) {
    document.querySelectorAll('.yt-channel-rule-menu').forEach((m) => m.remove());
    if (!card || !anchorBtn || !channelName) return;

    const rules = getChannelTitleRules();
    const key = normalizeChannelRuleKey(channelName);
    const currentRule = (key && rules[key]) || 'default';

    const menu = h('div', {
      className: 'yt-channel-rule-menu',
      'data-channel': channelName,
      onmousedown: (e) => e.stopPropagation(),
      onclick: (e) => e.stopPropagation()
    });

    const items = [
      { id: 'default', label: 'Default (Auto AI / Yield DeArrow)' },
      { id: 'exempt', label: `Exempt "${channelName.slice(0, 22)}"` },
      { id: 'force_ai', label: `Always AI for "${channelName.slice(0, 22)}"` }
    ];

    for (const item of items) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `yt-channel-rule-option ${currentRule === item.id ? 'active' : ''}`,
          'data-rule': item.id,
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            setChannelTitleRule(channelName, item.id);
            menu.remove();
            announceLive(`Channel rule for ${channelName} set to ${item.id}`);
          }
        },
        item.label
      );
      menu.appendChild(btn);
    }

    anchorBtn.insertAdjacentElement('afterend', menu);
    const closeMenu = (ev) => {
      if (!menu.contains(ev.target) && ev.target !== anchorBtn && !anchorBtn.contains(ev.target)) {
        menu.remove();
        document.removeEventListener('click', closeMenu, true);
      }
    };
    setTimeout(() => document.addEventListener('click', closeMenu, true), 20);
  }

  function processFeedCard(card, scanContext = null) {
    if (!card || isNestedFeedCard(card)) return;
    ensureFeedStylesInjected();
    const videoId = getCardVideoId(card);
    if (!videoId) return;
    if (processedFeedCards.has(card) && card.dataset.ytaisVideoId === videoId) return;
    if (processedFeedCards.has(card) && card.dataset.ytaisVideoId !== videoId) {
      resetRecycledFeedCardState(card);
    }

    const titleEl = getCardTitleElement(card);
    if (!titleEl) return;

    const classification = inspectCardDeArrowDom(card, titleEl);
    const rawAttrTitle = titleEl.getAttribute('title') || titleEl.closest?.('h3[title]')?.getAttribute?.('title') || '';
    const cleanVisible = getTitleCleanText(titleEl);
    const originalTitle = dedupeAdjacentTitleDuplicate(
      classification.detectedOriginalTitle || rawAttrTitle || cleanVisible
    );
    if (!originalTitle) return;

    const mountAnchor = getCardButtonMountAnchor(titleEl, card) || titleEl;
    const btnParent = mountAnchor.parentElement;
    if (!btnParent) return;

    processedFeedCards.add(card);
    card.dataset.ytaisProcessed = 'true';
    card.dataset.ytaisVideoId = videoId;

    const channelName = getCardChannelName(card);
    if (channelName) card.dataset.ytaisChannelName = channelName;
    const cardIsAiTagged = isVideoTaggedAiGenerated(videoId, card);
    syncCardAiSyntheticThumbLabel(card, cardIsAiTagged);
    card._originalTitle = originalTitle;

    const isMusic = isMusicVideo(card, originalTitle, channelName);
    if (isMusic) {
      card.dataset.ytaisMusicExempt = 'true';
      card._currentTitleMode = 'original';
      if (!card.querySelector('.yt-music-exempt-icon')) {
        const musicBadge = h(
          'button',
          {
            type: 'button',
            className: 'yt-music-exempt-icon',
            'data-video-id': videoId,
            'aria-label': 'Music video — click to generate AI summary title',
            title: 'Music video (exempt from title replacement) — Click to manually generate AI summary title',
            onmousedown: (e) => e.stopPropagation(),
            onpointerdown: (e) => e.stopPropagation(),
            onclick: async (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
              try {
                await toggleCardTitle(card, true);
              } catch (err) {
                logAsyncUiError('toggleCardTitle(music)', err);
              }
            }
          },
          iconMusic(14)
        );
        if (mountAnchor.nextSibling) {
          btnParent.insertBefore(musicBadge, mountAnchor.nextSibling);
        } else {
          btnParent.appendChild(musicBadge);
        }
      }
      return;
    }

    const dearrowContainer = getDeArrowTitleContainer(card, titleEl);
    const deArrowActive = classification.hasDeArrowTitle;
    let dearrowSameAsOriginal = false;
    let canCompareCard = false;
    if (deArrowActive) {
      card._dearrowTitle = classification.detectedDeArrowTitle || cleanVisible || originalTitle;
      if (classification.detectedOriginalTitle) {
        card._originalTitle = classification.detectedOriginalTitle;
      } else if (rawAttrTitle && cleanVisible && rawAttrTitle !== cleanVisible) {
        card._originalTitle = dedupeAdjacentTitleDuplicate(rawAttrTitle);
      }
      card.dataset.ytaisDearrow = 'true';
      canCompareCard = hasComparableDeArrowOriginal(card, classification, rawAttrTitle);
      card._hasComparableDearrowPair = canCompareCard;
      if (canCompareCard) {
        const cachedComp = getCachedDeArrowComparison(card._originalTitle, card._dearrowTitle);
        dearrowSameAsOriginal = cachedComp
          ? cachedComp.sameAsOriginal
          : isDeArrowTitleSameAsOriginal(card._originalTitle, card._dearrowTitle);
      } else {
        dearrowSameAsOriginal = false;
      }
      card._dearrowSameAsOriginal = dearrowSameAsOriginal;
      card.dataset.ytaisDearrowSameAsOrig = dearrowSameAsOriginal ? 'true' : 'false';
    }

    const altTitleMode =
      scanContext && scanContext.altTitleMode
        ? scanContext.altTitleMode
        : getAltTitleMode();
    const altEnabled =
      scanContext && typeof scanContext.altTitlesEnabled === 'boolean'
        ? scanContext.altTitlesEnabled
        : altTitleMode === 'on';
    const channelRules =
      scanContext && scanContext.channelRules ? scanContext.channelRules : getChannelTitleRules();

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: altEnabled,
      altTitleMode,
      isMusic,
      hasDeArrowTitle: deArrowActive,
      dearrowSameAsOriginal,
      channelName,
      channelRules,
      manualOverride: null
    });
    const initialDisplayMode = deArrowActive && !classification.isShowingOriginalOverlay ? 'dearrow' : 'original';
    card._currentTitleMode = initialDisplayMode;
    card.dataset.ytaisChannelRule = decision.rule;
    if (deArrowActive && canCompareCard && card._dearrowTitle && card._originalTitle) {
      scheduleDeArrowDecisionCheckForCard(card, scanContext);
    }

    let switchBtn = card.querySelector('.yt-alt-title-btn');
    if (!switchBtn) {
      switchBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-alt-title-btn',
          'data-video-id': videoId,
          'aria-label': 'Toggle alternative title',
          onmousedown: (e) => e.stopPropagation(),
          onpointerdown: (e) => e.stopPropagation(),
          onclick: async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            try {
              await toggleCardTitle(card);
            } catch (err) {
              logAsyncUiError('toggleCardTitle', err);
            }
          }
        }
      );
      updateSwitchButtonUI(switchBtn, initialDisplayMode, deArrowActive);

      if (dearrowContainer && dearrowContainer.parentElement === btnParent) {
        if (dearrowContainer.nextSibling) {
          btnParent.insertBefore(switchBtn, dearrowContainer.nextSibling);
        } else {
          btnParent.appendChild(switchBtn);
        }
      } else if (mountAnchor.nextSibling) {
        if (mountAnchor.nextSibling === dearrowContainer && dearrowContainer?.nextSibling) {
          btnParent.insertBefore(switchBtn, dearrowContainer.nextSibling);
        } else if (mountAnchor.nextSibling === dearrowContainer) {
          btnParent.appendChild(switchBtn);
        } else {
          btnParent.insertBefore(switchBtn, mountAnchor.nextSibling);
        }
      } else {
        btnParent.appendChild(switchBtn);
      }
    }

    let regenBtn = card.querySelector('.yt-regen-title-btn');
    if (!regenBtn) {
      regenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-regen-title-btn',
          'data-video-id': videoId,
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onmousedown: (e) => e.stopPropagation(),
          onpointerdown: (e) => e.stopPropagation(),
          onclick: async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            try {
              await regenerateCardTitle(card);
            } catch (err) {
              logAsyncUiError('regenerateCardTitle', err);
            }
          }
        },
        iconRefresh(12)
      );
      switchBtn.insertAdjacentElement('afterend', regenBtn);
    }

    if (channelName && !card.querySelector('.yt-channel-rule-btn')) {
      const ruleBtn = h('button', {
        type: 'button',
        className: 'yt-channel-rule-btn default',
        'data-video-id': videoId,
        'data-channel': channelName,
        onmousedown: (e) => e.stopPropagation(),
        onpointerdown: (e) => e.stopPropagation(),
        onclick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          openChannelRuleMenu(card, ruleBtn, channelName);
        }
      });
      updateChannelRuleButtonUI(ruleBtn, decision.rule, channelName);
      (regenBtn || switchBtn).insertAdjacentElement('afterend', ruleBtn);
    }

    if (decision.shouldAutoFetchAi) {
      const hasCached = Boolean(card._aiTitle || getCachedAltTitle(videoId));
      const hasTxOrMock = Boolean(
        transcriptCache.has(videoId) || (typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId])
      );
      const isExplicit = !scanContext || !scanContext.fromBackgroundScan;
      const fetchGate = shouldDeferBackgroundAltTitleFetch({
        isExplicitCall: isExplicit,
        hasCachedAltTitle: hasCached,
        hasTranscriptInMemoryOrMock: hasTxOrMock,
        pageLoadSettled,
        isIntersectingViewport: scanContext?.isIntersectingViewport
      });

      if (fetchGate.action === 'fetch_now') {
        card._ytaisAutoFetchStarted = true;
        Promise.resolve(applyAiTitleToCard(card, false, scanContext)).catch((err) =>
          logAsyncUiError('applyAiTitleToCard(processFeedCard)', err)
        );
      } else if (fetchGate.action === 'defer_until_load') {
        deferredLoadCards.add(card);
        schedulePageLoadSettle();
      } else if (fetchGate.action === 'observe_visibility') {
        observeCardVisibility(card);
      }
    }
  }

  function updateSwitchButtonUI(switchBtn, mode, isDeArrow) {
    if (!switchBtn) return;
    const nextTitle =
      mode === 'ai'
        ? (isDeArrow
            ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
            : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)')
        : mode === 'dearrow'
          ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
          : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)';
    if (switchBtn.dataset?.ytaisBtnMode === mode && switchBtn.title === nextTitle && switchBtn.firstChild) {
      return;
    }
    if (switchBtn.dataset) switchBtn.dataset.ytaisBtnMode = mode;
    clearEl(switchBtn);
    if (mode === 'ai') {
      switchBtn.appendChild(iconSparkle(13));
      switchBtn.className = 'yt-alt-title-btn active';
    } else if (mode === 'dearrow') {
      switchBtn.appendChild(iconBolt(13));
      switchBtn.className = 'yt-alt-title-btn dearrow';
    } else {
      switchBtn.appendChild(iconDocument(13));
      switchBtn.className = 'yt-alt-title-btn original';
    }
    switchBtn.title = nextTitle;
  }

  function setCardTitleText(card, titleEl, newText) {
    if (!titleEl) return;
    const cleanText = dedupeAdjacentTitleDuplicate(newText);
    if (card) {
      card._ytaisMutatingTitle = true;
      card._ytaisSelfMutatedTs = Date.now();
    }
    try {
      const target = getTitleTextTarget(titleEl) || titleEl;
      if (target) {
        const nodeHasControl = (node) =>
          Boolean(
            node &&
              node.nodeType === 1 &&
              (isTitleControlElement(node) ||
                node.querySelector?.(
                  '.cbShowOriginal, .cbTitleButtonContainer, .cbTitleButton, .dearrow-title-container, .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-music-exempt-icon, .yt-dearrow-original-sibling'
                ))
          );

        const fmtParent = target.parentElement;
        if (fmtParent && fmtParent.tagName?.toLowerCase() === 'yt-formatted-string') {
          for (const child of Array.from(fmtParent.childNodes || [])) {
            if (child === target) continue;
            if (child.nodeType === 3) {
              child.textContent = '';
            } else if (child.nodeType === 1 && !nodeHasControl(child)) {
              child.textContent = '';
            }
          }
        }

        const preservedControls = Array.from(target.childNodes || []).filter(nodeHasControl);
        if (target.childNodes?.length === 1 && target.firstChild?.nodeType === 3) {
          target.firstChild.nodeValue = cleanText;
        } else if (preservedControls.length > 0) {
          let updatedPrimaryText = false;
          for (const child of Array.from(target.childNodes || [])) {
            if (nodeHasControl(child)) continue;
            if (child.nodeType === 3) {
              if (!updatedPrimaryText) {
                child.nodeValue = cleanText;
                updatedPrimaryText = true;
              } else {
                child.nodeValue = '';
              }
            } else if (child.nodeType === 1) {
              child.textContent = '';
            }
          }
          if (!updatedPrimaryText) {
            const textNode = document.createTextNode(cleanText);
            target.insertBefore(textNode, preservedControls[0] || target.firstChild || null);
          }
        } else {
          target.textContent = cleanText;
        }
      }
    } finally {
      if (card) {
        card._ytaisMutatingTitle = false;
        card._ytaisSelfMutatedTs = Date.now();
      }
    }
  }

  function revertCardToNonAiTitle(card, allowMusicManual = false) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return;
    card._ytaisTitleOpSeq = (card._ytaisTitleOpSeq || 0) + 1;
    card._ytaisThumbOpSeq = (card._ytaisThumbOpSeq || 0) + 1;
    const titleEl = getCardTitleElement(card);
    const switchBtn = card.querySelector('.yt-alt-title-btn');
    const regenBtn = card.querySelector('.yt-regen-title-btn');
    const musicIcon = card.querySelector('.yt-music-exempt-icon');
    if (switchBtn) switchBtn.classList.remove('loading');
    if (regenBtn) regenBtn.classList.remove('loading');
    if (musicIcon) musicIcon.classList.remove('loading');
    if (!titleEl) {
      restoreOriginalThumbnailOnCard(card);
      return;
    }
    const domInfo = getDeArrowDomElements(card, false);
    const classification = inspectCardDeArrowDom(card, titleEl);
    const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || classification.hasDeArrowTitle);
    if (isDeArrow) {
      card.dataset.ytaisDearrow = 'true';
      const dearrowEl = getDeArrowTitleContainer(card, titleEl);
      if (dearrowEl && !dearrowEl.classList?.contains('cbCustomTitle') && dearrowEl.style?.display === 'none') {
        dearrowEl.style.display = '';
      }
      if (classification.detectedDeArrowTitle && classification.detectedDeArrowTitle !== card._aiTitle) {
        card._dearrowTitle = classification.detectedDeArrowTitle;
      }
    }
    const revertTitle = dedupeAdjacentTitleDuplicate(
      isDeArrow ? (card._dearrowTitle || card._originalTitle) : card._originalTitle
    );

    let writeEl = titleEl;
    if (isDeArrow && domInfo.cbCustomTitleEl) {
      card._ytaisMutatingTitle = true;
      card._ytaisSelfMutatedTs = Date.now();
      try {
        if (domInfo.cbCustomTitleEl.style?.display === 'none') {
          domInfo.cbCustomTitleEl.style.display = '';
        }
        if (domInfo.originalTitleEl && domInfo.originalTitleEl !== domInfo.cbCustomTitleEl) {
          domInfo.originalTitleEl.style.display = 'none';
        }
        if (domInfo.showOriginalImg) {
          domInfo.showOriginalImg.classList.remove('cbOriginalShown');
        }
        if (domInfo.showOriginalBtn && domInfo.showOriginalBtn.title?.includes('Show Formatted')) {
          domInfo.showOriginalBtn.title = 'Show Original Details';
        }
      } finally {
        card._ytaisMutatingTitle = false;
        card._ytaisSelfMutatedTs = Date.now();
      }
      writeEl = domInfo.cbCustomTitleEl;
    }

    const currentDisplayed = getTitleCleanText(writeEl);
    if (revertTitle && currentDisplayed !== revertTitle) {
      setCardTitleText(card, writeEl, revertTitle);
    }
    if (revertTitle && (!writeEl.title || writeEl.title.startsWith('[AI Summary Title]'))) {
      writeEl.title = revertTitle;
    }
    card._userChoseAi = false;
    card._currentTitleMode = isDeArrow ? 'dearrow' : 'original';
    restoreOriginalThumbnailOnCard(card);
    if (switchBtn) {
      updateSwitchButtonUI(switchBtn, card._currentTitleMode, isDeArrow);
    }
    if (musicIcon) {
      musicIcon.classList.remove('active');
      musicIcon.title = 'Music video (exempt from title replacement) — Click to manually generate AI summary title';
    }
  }

  async function applyAiTitleToCard(
    card,
    forceManual = false,
    scanContext = null,
    allowMusicManual = false,
    regenOptions = null
  ) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return null;
    const videoId = card.dataset.ytaisVideoId;
    if (!videoId) return null;

    const targetVideoId = videoId;
    const opSeq = (card._ytaisTitleOpSeq = (card._ytaisTitleOpSeq || 0) + 1);
    const isCardOpCurrent = () =>
      Boolean(
        card &&
          card.isConnected &&
          card.dataset?.ytaisVideoId === targetVideoId &&
          card._ytaisTitleOpSeq === opSeq
      );

    const titleEl = getCardTitleElement(card);
    if (!titleEl) return null;

    const channelName = card.dataset.ytaisChannelName || getCardChannelName(card);
    const cardClassification = inspectCardDeArrowDom(card, titleEl);
    const isDeArrowCheck = Boolean(card.dataset.ytaisDearrow === 'true' || cardClassification.hasDeArrowTitle);
    const rawCardAttr =
      titleEl?.getAttribute?.('title') || titleEl?.closest?.('h3[title]')?.getAttribute?.('title') || '';
    const canCompareCard = isDeArrowCheck && hasComparableDeArrowOriginal(card, cardClassification, rawCardAttr);
    const cardSameAsOrig = Boolean(
      canCompareCard &&
        (typeof card._dearrowSameAsOriginal === 'boolean'
          ? card._dearrowSameAsOriginal
          : isDeArrowTitleSameAsOriginal(card._originalTitle || '', card._dearrowTitle || ''))
    );
    const initAltMode =
      scanContext && scanContext.altTitleMode
        ? scanContext.altTitleMode
        : getAltTitleMode();
    const initAltEnabled =
      scanContext && typeof scanContext.altTitlesEnabled === 'boolean'
        ? scanContext.altTitlesEnabled
        : initAltMode === 'on';
    const initRules =
      scanContext && scanContext.channelRules ? scanContext.channelRules : getChannelTitleRules();

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: initAltEnabled,
      altTitleMode: initAltMode,
      isMusic: false,
      hasDeArrowTitle: isDeArrowCheck,
      dearrowSameAsOriginal: cardSameAsOrig,
      channelName,
      channelRules: initRules,
      manualOverride: forceManual ? 'ai' : null
    });

    if (!forceManual) {
      if (!decision.shouldAutoFetchAi) {
        if (isDeArrowCheck) syncDeArrowState(card);
        return null;
      }
      if (card._userManualOriginal) return null;
    }

    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    let aiTitle = bypassCache ? null : (card._aiTitle || getCachedAltTitle(videoId));
    const isAiTagged = isVideoTaggedAiGenerated(videoId, card);
    if (aiTitle && isAiTagged) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }
    if (!aiTitle) {
      if (
        !forceManual &&
        altTitleFailureReasons.get(videoId) === 'no_key' &&
        getStoredKeys().filter((k) => k && k.key).length === 0 &&
        !transcriptCache.has(videoId) &&
        !(typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) &&
        !getCachedSummaryTextForAltTitle(videoId)
      ) {
        return null;
      }
      const switchBtn = card.querySelector('.yt-alt-title-btn');
      const regenBtn = card.querySelector('.yt-regen-title-btn');
      const musicIcon = card.querySelector('.yt-music-exempt-icon');
      if (switchBtn) switchBtn.classList.add('loading');
      if (regenBtn) regenBtn.classList.add('loading');
      if (musicIcon) musicIcon.classList.add('loading');
      try {
        aiTitle = await generateAlternativeTitle(videoId, card._originalTitle || getTitleCleanText(titleEl), {
          cardEl: card,
          isAiGenerated: isAiTagged,
          bypassCache,
          variantIndex,
          signal: regenOptions?.signal || null
        });
      } finally {
        if (card._ytaisTitleOpSeq === opSeq) {
          if (switchBtn) switchBtn.classList.remove('loading');
          if (regenBtn) regenBtn.classList.remove('loading');
          if (musicIcon) musicIcon.classList.remove('loading');
        }
      }
    }

    if (!isCardOpCurrent()) return null;

    if (!forceManual) {
      const postClass = inspectCardDeArrowDom(card, titleEl);
      const postDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || postClass.hasDeArrowTitle);
      const canComparePostCard = postDeArrow && hasComparableDeArrowOriginal(card, postClass, rawCardAttr);
      const postSameAsOrig = Boolean(
        canComparePostCard &&
          (typeof card._dearrowSameAsOriginal === 'boolean'
            ? card._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(card._originalTitle || '', card._dearrowTitle || ''))
      );
      const postDecision = resolveAutoTitleDecision({
        altTitlesEnabled: getAltTitlesEnabled(),
        altTitleMode: getAltTitleMode(),
        isMusic: false,
        hasDeArrowTitle: postDeArrow,
        dearrowSameAsOriginal: postSameAsOrig,
        channelName,
        channelRules: getChannelTitleRules(),
        manualOverride: null
      });
      if (!postDecision.shouldAutoFetchAi) {
        if (postDeArrow && isCardOpCurrent()) syncDeArrowState(card);
        return null;
      }
      if (card._userManualOriginal) return null;
    }

    if (!isCardOpCurrent()) return null;

    if (aiTitle) {
      const finalIsAi = isVideoTaggedAiGenerated(videoId, card);
      if (finalIsAi) {
        aiTitle = applyAiMadePrefix(aiTitle, true);
      }
      const domInfo = getDeArrowDomElements(card, false);
      const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || isDeArrowPresent(card, titleEl));
      card._aiTitle = aiTitle;
      card._currentTitleMode = 'ai';
      if (forceManual) card._userChoseAi = true;

      let writeEl = titleEl;
      if (isDeArrow && domInfo.cbCustomTitleEl) {
        card._ytaisMutatingTitle = true;
        card._ytaisSelfMutatedTs = Date.now();
        try {
          if (domInfo.cbCustomTitleEl.style?.display === 'none') {
            domInfo.cbCustomTitleEl.style.display = '';
          }
          if (domInfo.originalTitleEl && domInfo.originalTitleEl !== domInfo.cbCustomTitleEl) {
            domInfo.originalTitleEl.style.display = 'none';
          }
        } finally {
          card._ytaisMutatingTitle = false;
          card._ytaisSelfMutatedTs = Date.now();
        }
        writeEl = domInfo.cbCustomTitleEl;
      }

      setCardTitleText(card, writeEl, aiTitle);
      const baseTitle = isDeArrow ? (card._dearrowTitle || card._originalTitle || '') : (card._originalTitle || '');
      writeEl.title = `[AI Summary Title] ${aiTitle} (${isDeArrow ? 'DeArrow' : 'Original'}: ${baseTitle})`;

      const switchBtn = card.querySelector('.yt-alt-title-btn');
      if (switchBtn) {
        updateSwitchButtonUI(switchBtn, 'ai', isDeArrow);
      }
      const musicIcon = card.querySelector('.yt-music-exempt-icon');
      if (musicIcon) {
        musicIcon.classList.add('active');
        musicIcon.title = 'Music video (exempt from title replacement) — Showing AI summary title (Click to revert)';
      }

      Promise.resolve(
        applyPairedAiThumbnailForCard(
          card,
          videoId,
          card._originalTitle || baseTitle,
          aiTitle,
          regenOptions
        )
      ).catch((err) => logAsyncUiError('applyPairedAiThumbnailForCard', err));
      return aiTitle;
    } else {
      const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || isDeArrowPresent(card, titleEl));
      const fallbackMode = isDeArrow ? 'dearrow' : 'original';
      card._currentTitleMode = fallbackMode;
      restoreOriginalThumbnailOnCard(card);
      const switchBtn = card.querySelector('.yt-alt-title-btn');
      if (switchBtn) {
        updateSwitchButtonUI(switchBtn, fallbackMode, isDeArrow);
      }
      if (forceManual) {
        const failReason = altTitleFailureReasons.get(videoId) || (getStoredKeys().length === 0 ? 'no_key' : 'no_captions');
        const msg =
          failReason === 'no_key'
            ? 'Cannot generate AI title: no Gemini API key configured and video has no accessible captions.'
            : failReason === 'api_error'
              ? 'Could not generate AI title: Gemini API request failed for this video.'
              : failReason === 'same_as_original'
                ? 'Original title already matches the factual summary title.'
                : 'Could not generate AI title: no captions or video metadata available.';
        showGlobalToast(msg, 3600);
        announceLive(msg);
      }
      return null;
    }
  }

  async function toggleCardTitle(card, allowMusicManual = false) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return;
    const titleEl = getCardTitleElement(card);
    if (!titleEl) return;

    const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || isDeArrowPresent(card, titleEl));
    const currentMode = card._currentTitleMode || (isDeArrow ? 'dearrow' : 'original');

    if (currentMode === 'ai') {
      card._userManualOriginal = true;
      revertCardToNonAiTitle(card, allowMusicManual);
    } else {
      card._userManualOriginal = false;
      await applyAiTitleToCard(card, true, null, allowMusicManual);
    }
  }

  async function regenerateCardTitle(card, allowMusicManual = false) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return null;
    const videoId = card.dataset.ytaisVideoId || getCardVideoId(card);
    if (!videoId) return null;
    deleteCachedAltTitle(videoId);
    delete card._aiTitle;
    delete card._aiFrameSelection;
    invalidateFrameSelectionCacheForVideo(videoId);
    card._regenTitleSeq = (card._regenTitleSeq || 0) + 1;
    card._userManualOriginal = false;
    const appliedTitle = await applyAiTitleToCard(card, true, null, allowMusicManual, {
      bypassCache: true,
      variantIndex: card._regenTitleSeq
    });
    if (
      appliedTitle &&
      card.isConnected &&
      card.dataset.ytaisVideoId === videoId &&
      card._aiTitle === appliedTitle
    ) {
      const openWin = activeWindows.get(videoId);
      if (openWin && !openWin.closed && openWin.videoId === videoId) {
        openWin.aiTitle = appliedTitle;
        openWin.titleDisplayMode = 'ai';
        openWin.syncHeaderTitleDom();
        openWin.commit(true);
      }
      announceLive('Regenerated AI video title');
    }
    return appliedTitle || null;
  }

  function refreshAllFeedCardTitles() {
    const mode = getAltTitleMode();
    const enabled = mode === 'on';
    const channelRules = getChannelTitleRules();
    const scanContext = { altTitlesEnabled: enabled, altTitleMode: mode, channelRules, fromBackgroundScan: false };
    const cards = document.querySelectorAll('[data-ytais-processed="true"]');
    for (const card of cards) {
      if (card.dataset.ytaisMusicExempt === 'true') continue;
      const titleEl = getCardTitleElement(card);
      const channelName = card.dataset.ytaisChannelName || getCardChannelName(card);
      const cardClass = inspectCardDeArrowDom(card, titleEl);
      const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || cardClass.hasDeArrowTitle);
      const cardRawAttr =
        titleEl?.getAttribute?.('title') || titleEl?.closest?.('h3[title]')?.getAttribute?.('title') || '';
      const canCompareRefresh = isDeArrow && hasComparableDeArrowOriginal(card, cardClass, cardRawAttr);
      const cardSameAsOrig = Boolean(
        canCompareRefresh &&
          (typeof card._dearrowSameAsOriginal === 'boolean'
            ? card._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(card._originalTitle || '', card._dearrowTitle || ''))
      );
      const decision = resolveAutoTitleDecision({
        altTitlesEnabled: enabled,
        altTitleMode: mode,
        isMusic: false,
        hasDeArrowTitle: isDeArrow,
        dearrowSameAsOriginal: cardSameAsOrig,
        channelName,
        channelRules,
        manualOverride: null
      });
      card.dataset.ytaisChannelRule = decision.rule;
      const ruleBtn = card.querySelector('.yt-channel-rule-btn');
      if (ruleBtn) updateChannelRuleButtonUI(ruleBtn, decision.rule, channelName);

      card._userManualOriginal = false;
      if (decision.shouldAutoFetchAi) {
        if (card._currentTitleMode !== 'ai') {
          Promise.resolve(applyAiTitleToCard(card, false, scanContext)).catch((err) =>
            logAsyncUiError('applyAiTitleToCard(refreshAll)', err)
          );
        }
      } else {
        if (card._currentTitleMode === 'ai') {
          revertCardToNonAiTitle(card);
        }
      }
    }
    if (typeof document !== 'undefined') {
      const watchTitleScope = getWatchPageTitleScope();
      if (watchTitleScope) {
        const watchClass = inspectScopeDeArrowDom(watchTitleScope, watchTitleScope, true);
        const hasDeArrowWatch = Boolean(watchTitleScope.dataset?.ytaisDearrow === 'true' || watchClass.hasDeArrowTitle);
        const canCompareRefreshWatch = hasDeArrowWatch && hasComparableDeArrowOriginal(watchTitleScope, watchClass, '');
        const watchSameAsOrig = Boolean(
          canCompareRefreshWatch &&
            (typeof watchTitleScope._dearrowSameAsOriginal === 'boolean'
              ? watchTitleScope._dearrowSameAsOriginal
              : isDeArrowTitleSameAsOriginal(watchTitleScope._originalTitle || '', watchTitleScope._dearrowTitle || ''))
        );
        const wDecision = resolveAutoTitleDecision({
          altTitlesEnabled: enabled,
          altTitleMode: mode,
          isMusic: false,
          hasDeArrowTitle: hasDeArrowWatch,
          dearrowSameAsOriginal: watchSameAsOrig,
          channelName: '',
          channelRules,
          manualOverride: null
        });
        watchTitleScope._userManualOriginal = false;
        if (wDecision.shouldAutoFetchAi) {
          if (watchTitleScope._currentTitleMode !== 'ai') {
            Promise.resolve(applyAiTitleToWatchPage(watchTitleScope, false)).catch((err) =>
              logAsyncUiError('applyAiTitleToWatchPage(refreshAll)', err)
            );
          }
        } else if (watchTitleScope._currentTitleMode === 'ai') {
          revertWatchPageToNonAiTitle(watchTitleScope);
        }
      }
    }
  }
