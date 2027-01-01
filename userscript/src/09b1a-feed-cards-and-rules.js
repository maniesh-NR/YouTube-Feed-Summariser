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
