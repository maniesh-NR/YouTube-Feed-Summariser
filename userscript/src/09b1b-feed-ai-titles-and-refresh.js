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
