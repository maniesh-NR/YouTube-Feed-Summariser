  function revertWatchPageToNonAiTitle(titleScope) {
    if (!titleScope) return;
    titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1;
    titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1;
    const switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    const regenBtn = titleScope.querySelector('.yt-regen-title-btn');
    if (switchBtn) switchBtn.classList.remove('loading');
    if (regenBtn) regenBtn.classList.remove('loading');

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);
    const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || classification.hasDeArrowTitle);

    if (isDeArrow) {
      titleScope.dataset.ytaisDearrow = 'true';
      const restoreDeArrowText = dedupeAdjacentTitleDuplicate(
        classification.detectedDeArrowTitle || titleScope._dearrowTitle || titleScope._originalTitle || ''
      );
      if (domInfo.cbCustomTitleEl) {
        titleScope._ytaisMutatingTitle = true;
        titleScope._ytaisSelfMutatedTs = Date.now();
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
          titleScope._ytaisMutatingTitle = false;
          titleScope._ytaisSelfMutatedTs = Date.now();
        }
        if (restoreDeArrowText) {
          setWatchPageTitleText(titleScope, domInfo.cbCustomTitleEl, restoreDeArrowText);
        }
      } else {
        const target = getWatchPageWritableTitleEl(titleScope);
        if (target && restoreDeArrowText) {
          setWatchPageTitleText(titleScope, target, restoreDeArrowText);
        }
      }
      titleScope._userChoseAi = false;
      titleScope._currentTitleMode = 'dearrow';
      restoreOriginalThumbnailOnWatchPage(titleScope);
      if (switchBtn) updateSwitchButtonUI(switchBtn, 'dearrow', true);
      return;
    }

    const restoreOrig = dedupeAdjacentTitleDuplicate(titleScope._originalTitle || '');
    const target = domInfo.originalTitleEl || getWatchPageWritableTitleEl(titleScope);
    if (target && restoreOrig) {
      setWatchPageTitleText(titleScope, target, restoreOrig);
    }
    titleScope._userChoseAi = false;
    titleScope._currentTitleMode = 'original';
    restoreOriginalThumbnailOnWatchPage(titleScope);
    if (switchBtn) updateSwitchButtonUI(switchBtn, 'original', false);
  }

  function applyAiThumbnailToWatchPage(titleScope, frameResult) {
    if (!titleScope || !frameResult || typeof document === 'undefined') return null;
    titleScope._aiFrameSelection = frameResult;
    titleScope.dataset.ytaisThumbMode = 'video_frame';
    titleScope.dataset.ytaisThumbSource = frameResult.source || 'decision_model';
    titleScope.dataset.ytaisThumbTs = frameResult.tsStr || '';

    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    const cuedOverlay = document.querySelector('#movie_player .ytp-cued-thumbnail-overlay');
    if (cuedOverlay) {
      renderFrameOverlayInContainer(cuedOverlay, videoId, frameResult);
    }
    return frameResult;
  }

  function restoreOriginalThumbnailOnWatchPage(titleScope) {
    if (titleScope && titleScope.dataset) {
      delete titleScope.dataset.ytaisThumbMode;
      delete titleScope.dataset.ytaisThumbSource;
      delete titleScope.dataset.ytaisThumbTs;
    }
    if (typeof document !== 'undefined') {
      const cuedOverlay = document.querySelector('#movie_player .ytp-cued-thumbnail-overlay');
      if (cuedOverlay) {
        cuedOverlay
          .querySelectorAll('.yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')
          .forEach((n) => n.remove());
        delete cuedOverlay.dataset.ytaisThumbMode;
        delete cuedOverlay.dataset.ytaisThumbSource;
        delete cuedOverlay.dataset.ytaisThumbTs;
      }
    }
  }

  async function applyPairedAiThumbnailForWatchPage(titleScope, videoId, origTitle, aiTitle, regenOptions = null) {
    if (!titleScope || !videoId) return null;
    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    const thumbSeq = (titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1);
    if (!bypassCache && titleScope._aiFrameSelection && titleScope.dataset?.ytaisWatchVideoId === videoId) {
      if (titleScope._currentTitleMode === 'ai' && titleScope.isConnected) {
        applyAiThumbnailToWatchPage(titleScope, titleScope._aiFrameSelection);
      }
      return titleScope._aiFrameSelection;
    }
    const frameResult = await selectBestThumbnailFrame(videoId, origTitle, aiTitle, {
      bypassCache,
      variantIndex,
      signal: regenOptions?.signal || null
    });
    if (
      !titleScope.isConnected ||
      titleScope.dataset?.ytaisWatchVideoId !== videoId ||
      titleScope._currentTitleMode !== 'ai' ||
      titleScope._ytaisThumbOpSeq !== thumbSeq
    ) {
      return frameResult;
    }
    if (frameResult) {
      applyAiThumbnailToWatchPage(titleScope, frameResult);
    }
    return frameResult;
  }

  async function applyAiTitleToWatchPage(titleScope, forceManual = false, regenOptions = null) {
    if (!titleScope) return null;
    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    if (!videoId) return null;
    const targetVideoId = videoId;
    const opSeq = (titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1);
    const isWatchOpCurrent = () =>
      Boolean(
        titleScope &&
          titleScope.isConnected &&
          titleScope.dataset?.ytaisWatchVideoId === targetVideoId &&
          titleScope._ytaisTitleOpSeq === opSeq
      );

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);
    const isDeArrowCheck = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || classification.hasDeArrowTitle);
    const watchRawAttr = domInfo.originalTitleEl?.getAttribute?.('title') || '';
    const canCompareWatch = hasComparableDeArrowOriginal(titleScope, classification, watchRawAttr);
    const watchSameAsOrig = Boolean(
      isDeArrowCheck &&
        canCompareWatch &&
        (typeof titleScope._dearrowSameAsOriginal === 'boolean'
          ? titleScope._dearrowSameAsOriginal
          : isDeArrowTitleSameAsOriginal(
              titleScope._originalTitle || classification.detectedOriginalTitle || '',
              titleScope._dearrowTitle || classification.detectedDeArrowTitle || ''
            ))
    );

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: getAltTitlesEnabled(),
      altTitleMode: getAltTitleMode(),
      isMusic: false,
      hasDeArrowTitle: isDeArrowCheck,
      dearrowSameAsOriginal: watchSameAsOrig,
      channelName: '',
      channelRules: getChannelTitleRules(),
      manualOverride: forceManual ? 'ai' : null
    });

    if (!forceManual) {
      if (!decision.shouldAutoFetchAi || titleScope._userManualOriginal) return null;
    }

    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    let aiTitle = bypassCache ? null : (titleScope._aiTitle || getCachedAltTitle(videoId));
    const isAiTagged = isVideoTaggedAiGenerated(videoId);
    if (aiTitle && isAiTagged) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }

    const switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    const regenBtn = titleScope.querySelector('.yt-regen-title-btn');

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
      if (switchBtn) switchBtn.classList.add('loading');
      if (regenBtn) regenBtn.classList.add('loading');
      try {
        aiTitle = await generateAlternativeTitle(videoId, titleScope._originalTitle || '', {
          isAiGenerated: isAiTagged,
          bypassCache,
          variantIndex,
          signal: regenOptions?.signal || null
        });
      } finally {
        if (titleScope._ytaisTitleOpSeq === opSeq) {
          if (switchBtn) switchBtn.classList.remove('loading');
          if (regenBtn) regenBtn.classList.remove('loading');
        }
      }
    }

    if (!isWatchOpCurrent()) return null;

    if (!forceManual) {
      const postDom = getDeArrowDomElements(titleScope, true);
      const postClass = inspectScopeDeArrowDom(titleScope, postDom.originalTitleEl || titleScope, true);
      const postDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || postClass.hasDeArrowTitle);
      const postWatchRawAttr = postDom.originalTitleEl?.getAttribute?.('title') || '';
      const canComparePostWatch = hasComparableDeArrowOriginal(titleScope, postClass, postWatchRawAttr);
      const postWatchSame = Boolean(
        postDeArrow &&
          canComparePostWatch &&
          (typeof titleScope._dearrowSameAsOriginal === 'boolean'
            ? titleScope._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(
                titleScope._originalTitle || postClass.detectedOriginalTitle || '',
                titleScope._dearrowTitle || postClass.detectedDeArrowTitle || ''
              ))
      );
      const postDecision = resolveAutoTitleDecision({
        altTitlesEnabled: getAltTitlesEnabled(),
        altTitleMode: getAltTitleMode(),
        isMusic: false,
        hasDeArrowTitle: postDeArrow,
        dearrowSameAsOriginal: postWatchSame,
        channelName: '',
        channelRules: getChannelTitleRules(),
        manualOverride: null
      });
      if (!postDecision.shouldAutoFetchAi || titleScope._userManualOriginal) {
        return null;
      }
    }

    if (!isWatchOpCurrent()) return null;

    if (!aiTitle) {
      const curDom = getDeArrowDomElements(titleScope, true);
      const curClass = inspectScopeDeArrowDom(titleScope, curDom.originalTitleEl || titleScope, true);
      const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || curClass.hasDeArrowTitle);
      const fallbackMode = isDeArrow ? 'dearrow' : 'original';
      titleScope._currentTitleMode = fallbackMode;
      restoreOriginalThumbnailOnWatchPage(titleScope);
      if (switchBtn) updateSwitchButtonUI(switchBtn, fallbackMode, isDeArrow);
      return null;
    }

    if (isVideoTaggedAiGenerated(videoId)) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }

    const liveDom = getDeArrowDomElements(titleScope, true);
    const liveClass = inspectScopeDeArrowDom(titleScope, liveDom.originalTitleEl || titleScope, true);
    const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || liveClass.hasDeArrowTitle);

    titleScope._aiTitle = aiTitle;
    titleScope._currentTitleMode = 'ai';
    if (forceManual) titleScope._userChoseAi = true;

    let writeTarget = getWatchPageWritableTitleEl(titleScope);
    if (isDeArrow && liveDom.cbCustomTitleEl) {
      titleScope._ytaisMutatingTitle = true;
      titleScope._ytaisSelfMutatedTs = Date.now();
      try {
        if (liveDom.cbCustomTitleEl.style?.display === 'none') {
          liveDom.cbCustomTitleEl.style.display = '';
        }
        if (liveDom.originalTitleEl && liveDom.originalTitleEl !== liveDom.cbCustomTitleEl) {
          liveDom.originalTitleEl.style.display = 'none';
        }
      } finally {
        titleScope._ytaisMutatingTitle = false;
        titleScope._ytaisSelfMutatedTs = Date.now();
      }
      writeTarget = liveDom.cbCustomTitleEl;
    }

    if (writeTarget) {
      setWatchPageTitleText(titleScope, writeTarget, aiTitle);
    }
    if (switchBtn) updateSwitchButtonUI(switchBtn, 'ai', isDeArrow);
    Promise.resolve(
      applyPairedAiThumbnailForWatchPage(
        titleScope,
        videoId,
        titleScope._originalTitle || '',
        aiTitle,
        regenOptions
      )
    ).catch((err) => logAsyncUiError('applyPairedAiThumbnailForWatchPage', err));
    return aiTitle;
  }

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
