  async function toggleWatchPageTitle(titleScope) {
    if (!titleScope) return;
    if (titleScope._currentTitleMode === 'ai') {
      titleScope._userManualOriginal = true;
      revertWatchPageToNonAiTitle(titleScope);
    } else {
      titleScope._userManualOriginal = false;
      await applyAiTitleToWatchPage(titleScope, true);
    }
  }

  async function regenerateWatchPageTitle(titleScope) {
    if (!titleScope) return null;
    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    if (!videoId) return null;
    deleteCachedAltTitle(videoId);
    delete titleScope._aiTitle;
    delete titleScope._aiFrameSelection;
    invalidateFrameSelectionCacheForVideo(videoId);
    titleScope._regenTitleSeq = (titleScope._regenTitleSeq || 0) + 1;
    titleScope._userManualOriginal = false;
    const res = await applyAiTitleToWatchPage(titleScope, true, {
      bypassCache: true,
      variantIndex: titleScope._regenTitleSeq
    });
    if (res && titleScope.isConnected && titleScope.dataset?.ytaisWatchVideoId === videoId && titleScope._aiTitle === res) {
      const openWin = activeWindows.get(videoId);
      if (openWin && !openWin.closed && openWin.videoId === videoId) {
        openWin.aiTitle = res;
        openWin.titleDisplayMode = 'ai';
        openWin.syncHeaderTitleDom();
        openWin.commit(true);
      }
      announceLive('Regenerated AI video title');
    }
    return res;
  }

  function syncWatchPageTitle() {
    if (typeof document === 'undefined') return false;
    const watchId = getCurrentWatchVideoId();
    if (!watchId) return false;
    const titleScope = getWatchPageTitleScope();
    if (!titleScope || titleScope._ytaisMutatingTitle) return false;

    ensureFeedStylesInjected();
    if (titleScope.dataset.ytaisWatchVideoId && titleScope.dataset.ytaisWatchVideoId !== watchId) {
      titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1;
      titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1;
      delete titleScope._originalTitle;
      delete titleScope._aiTitle;
      delete titleScope._aiFrameSelection;
      delete titleScope._dearrowTitle;
      delete titleScope._dearrowSameAsOriginal;
      delete titleScope._hasComparableDearrowPair;
      delete titleScope._ytaisDearrowCheckKey;
      delete titleScope._currentTitleMode;
      delete titleScope._userManualOriginal;
      delete titleScope._userChoseAi;
      delete titleScope._regenTitleSeq;
      delete titleScope._ytaisWatchAutoFetchStarted;
      delete titleScope.dataset.ytaisDearrow;
      delete titleScope.dataset.ytaisDearrowSameAsOrig;
      titleScope.querySelectorAll('.yt-alt-title-btn, .yt-regen-title-btn').forEach((n) => n.remove());
    }
    titleScope.dataset.ytaisWatchVideoId = watchId;

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);

    if (!titleScope._originalTitle) {
      const candidateOrig = dedupeAdjacentTitleDuplicate(
        classification.detectedOriginalTitle ||
          getVisibleElementText(domInfo.originalTitleEl) ||
          getVisibleElementText(titleScope)
      );
      if (!candidateOrig) return false;
      titleScope._originalTitle = candidateOrig;
    }

    const hasDeArrow = classification.hasDeArrowTitle;
    let watchSameAsOrig = false;
    let canCompareWatch = false;
    if (hasDeArrow) {
      titleScope.dataset.ytaisDearrow = 'true';
      if (classification.detectedDeArrowTitle) {
        titleScope._dearrowTitle = formatDeArrowTitle(classification.detectedDeArrowTitle, { formatMode: 'original' }) || classification.detectedDeArrowTitle;
      }
      if (classification.detectedOriginalTitle && classification.detectedOriginalTitle !== titleScope._aiTitle) {
        titleScope._originalTitle = classification.detectedOriginalTitle;
      }
      if (
        domInfo.cbCustomTitleEl &&
        domInfo.originalTitleEl &&
        domInfo.originalTitleEl !== domInfo.cbCustomTitleEl &&
        isElementHiddenForTitle(domInfo.originalTitleEl) &&
        titleScope._originalTitle &&
        titleScope._aiTitle &&
        getElementRawCleanText(domInfo.originalTitleEl) === titleScope._aiTitle
      ) {
        setWatchPageTitleText(titleScope, domInfo.originalTitleEl, titleScope._originalTitle);
      }
      const watchRawAttr = domInfo.originalTitleEl?.getAttribute?.('title') || '';
      canCompareWatch = hasComparableDeArrowOriginal(titleScope, classification, watchRawAttr);
      titleScope._hasComparableDearrowPair = canCompareWatch;
      if (canCompareWatch) {
        const cachedWatchComp = getCachedDeArrowComparison(titleScope._originalTitle, titleScope._dearrowTitle);
        watchSameAsOrig = cachedWatchComp
          ? cachedWatchComp.sameAsOriginal
          : typeof titleScope._dearrowSameAsOriginal === 'boolean'
            ? titleScope._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(titleScope._originalTitle, titleScope._dearrowTitle);
      } else {
        watchSameAsOrig = false;
      }
      titleScope._dearrowSameAsOriginal = watchSameAsOrig;
      titleScope.dataset.ytaisDearrowSameAsOrig = watchSameAsOrig ? 'true' : 'false';
      if (!titleScope._userChoseAi && !(titleScope._currentTitleMode === 'ai' && watchSameAsOrig && !titleScope._userManualOriginal)) {
        titleScope._currentTitleMode = classification.isShowingOriginalOverlay ? 'original' : 'dearrow';
      }
    } else if (!titleScope._currentTitleMode) {
      titleScope._currentTitleMode = 'original';
    }

    let switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    if (!switchBtn) {
      switchBtn = h('button', {
        type: 'button',
        className: 'yt-alt-title-btn yt-watch-alt-title-btn',
        'data-video-id': watchId,
        'aria-label': 'Toggle alternative title',
        onmousedown: (e) => e.stopPropagation(),
        onpointerdown: (e) => e.stopPropagation(),
        onclick: async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          try {
            await toggleWatchPageTitle(titleScope);
          } catch (err) {
            logAsyncUiError('toggleWatchPageTitle', err);
          }
        }
      });
      const mountTarget =
        domInfo.titleButtonContainer ||
        titleScope.querySelector('h1') ||
        domInfo.originalTitleEl;
      if (mountTarget && mountTarget.parentElement === titleScope) {
        mountTarget.insertAdjacentElement('afterend', switchBtn);
      } else if (domInfo.titleButtonContainer && domInfo.titleButtonContainer.parentElement) {
        domInfo.titleButtonContainer.insertAdjacentElement('afterend', switchBtn);
      } else {
        titleScope.appendChild(switchBtn);
      }
    }
    updateSwitchButtonUI(switchBtn, titleScope._currentTitleMode || (hasDeArrow ? 'dearrow' : 'original'), hasDeArrow);

    let regenBtn = titleScope.querySelector('.yt-regen-title-btn');
    if (!regenBtn) {
      regenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-regen-title-btn yt-watch-regen-title-btn',
          'data-video-id': watchId,
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onmousedown: (e) => e.stopPropagation(),
          onpointerdown: (e) => e.stopPropagation(),
          onclick: async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            try {
              await regenerateWatchPageTitle(titleScope);
            } catch (err) {
              logAsyncUiError('regenerateWatchPageTitle', err);
            }
          }
        },
        iconRefresh(12)
      );
      switchBtn.insertAdjacentElement('afterend', regenBtn);
    }

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: getAltTitlesEnabled(),
      altTitleMode: getAltTitleMode(),
      isMusic: false,
      hasDeArrowTitle: hasDeArrow,
      dearrowSameAsOriginal: watchSameAsOrig,
      channelName: '',
      channelRules: getChannelTitleRules(),
      manualOverride: null
    });

    if (hasDeArrow && canCompareWatch && titleScope._dearrowTitle && titleScope._originalTitle) {
      scheduleDeArrowDecisionCheckForWatch(titleScope);
    }

    if (decision.shouldAutoFetchAi && !titleScope._ytaisWatchAutoFetchStarted && !titleScope._userManualOriginal && titleScope._currentTitleMode !== 'ai') {
      titleScope._ytaisWatchAutoFetchStarted = true;
      Promise.resolve(applyAiTitleToWatchPage(titleScope, false)).catch((err) =>
        logAsyncUiError('applyAiTitleToWatchPage(syncWatch)', err)
      );
    }
    return true;
  }
