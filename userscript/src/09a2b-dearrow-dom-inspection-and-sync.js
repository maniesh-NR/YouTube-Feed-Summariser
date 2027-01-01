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

