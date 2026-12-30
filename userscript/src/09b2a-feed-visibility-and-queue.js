  const FEED_CARD_SELECTOR =
    'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-reel-item-renderer';
  const FEED_RELEVANT_NODE_SELECTOR =
    'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-reel-item-renderer, ytd-watch-metadata, .cbCustomTitle, .cbTitleButtonContainer, .cbShowOriginal, .dearrow-title-container, [data-dearrow-title]';
  const FEED_NOISE_CLOSEST_SELECTOR =
    '#movie_player, ytd-player, .ytp-chrome-bottom, .ytp-time-display, yt-live-chat-app, #chat-container, .ytp-tooltip, .ytp-caption-window-container';
  const FEED_TITLE_DEARROW_CLOSEST_SELECTOR =
    '#video-title, #video-title-link, .yt-lockup-metadata-view-model__title, .ytLockupMetadataViewModelTitle, .yt-lockup-metadata-view-model-wiz__title, ytd-watch-metadata #title, #movie-title, .cbCustomTitle, .cbTitleButtonContainer, .cbShowOriginal, .cbShowOriginalImage, .dearrow-title-container, [data-dearrow-title]';

  let feedScanCount = 0;
  let pageLoadSettled = false;
  let pageLoadSettleScheduled = false;
  const deferredLoadCards = new Set();
  const observedVisibilityCards = new WeakSet();
  const observedTargetToCard = new WeakMap();
  let cardVisibilityObserver = null;

  function isCardNearViewport(card, marginPx = 250) {
    if (!card || !card.isConnected || typeof card.getBoundingClientRect !== 'function') return false;
    let rect = card.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      const inner =
        getCardTitleElement(card) ||
        card.querySelector('a#thumbnail, yt-thumbnail-view-model, #content, .yt-lockup-view-model, #video-title, h3');
      if (inner && typeof inner.getBoundingClientRect === 'function') {
        rect = inner.getBoundingClientRect();
      }
    }
    if (rect.width === 0 && rect.height === 0) return false;
    const vh = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 800;
    return rect.bottom >= -marginPx && rect.top <= vh + marginPx;
  }

  function scheduleIdleWork(fn, timeoutMs = 250) {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(fn, { timeout: timeoutMs });
    } else {
      setTimeout(fn, 0);
    }
  }

  function pickVisibleObserveTarget(card) {
    if (!card || typeof card.getBoundingClientRect !== 'function') return card;
    const candidates = [
      card,
      card.querySelector('a#thumbnail'),
      card.querySelector('yt-thumbnail-view-model'),
      card.querySelector('.yt-lockup-view-model'),
      card.querySelector('#content'),
      getCardTitleElement(card)
    ];
    for (const el of candidates) {
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) return el;
    }
    return getCardTitleElement(card) || card;
  }

  function flushDeferredLoadCards() {
    if (deferredLoadCards.size === 0) return;
    const altTitleMode = getAltTitleMode();
    const altEnabled = altTitleMode === 'on';
    const channelRules = getChannelTitleRules();
    const batch = Array.from(deferredLoadCards);
    deferredLoadCards.clear();
    for (const card of batch) {
      if (!card || !card.isConnected) continue;
      if (!altEnabled) continue;
      const inView = isCardNearViewport(card, 250);
      const scanCtx = {
        altTitlesEnabled: altEnabled,
        altTitleMode,
        channelRules,
        fromBackgroundScan: true,
        isIntersectingViewport: inView
      };
      if (inView) {
        card._ytaisAutoFetchStarted = true;
        Promise.resolve(applyAiTitleToCard(card, false, scanCtx)).catch((err) =>
          logAsyncUiError('applyAiTitleToCard(flushDeferred)', err)
        );
      } else {
        observeCardVisibility(card, scanCtx);
      }
    }
  }

  function runVisibleUnfetchedCardSweep() {
    if (!pageLoadSettled) return;
    const altTitleMode = getAltTitleMode();
    const altEnabled = altTitleMode === 'on';
    if (!altEnabled) return;
    const channelRules = getChannelTitleRules();
    const cards = document.querySelectorAll(FEED_CARD_SELECTOR);
    for (let i = 0; i < cards.length; i++) {
      const c = getCanonicalFeedCard(cards[i]) || cards[i];
      if (!c || !c.isConnected || isNestedFeedCard(c)) continue;
      if (!processedFeedCards.has(c)) {
        if (isCardNearViewport(c, 250)) {
          processFeedCard(c, {
            altTitlesEnabled: altEnabled,
            altTitleMode,
            channelRules,
            fromBackgroundScan: true,
            isIntersectingViewport: true
          });
        }
        continue;
      }
      if (c.dataset.ytaisMusicExempt === 'true' || c._ytaisAutoFetchStarted || c._userManualOriginal) continue;
      if (c._currentTitleMode === 'ai' || c._aiTitle) continue;
      if (!isCardNearViewport(c, 250)) continue;
      c._ytaisAutoFetchStarted = true;
      Promise.resolve(
        applyAiTitleToCard(c, false, {
          altTitlesEnabled: altEnabled,
          altTitleMode,
          channelRules,
          fromBackgroundScan: true,
          isIntersectingViewport: true
        })
      ).catch((err) => logAsyncUiError('applyAiTitleToCard(visibleSweep)', err));
    }
  }

  function markPageLoadSettled() {
    if (pageLoadSettled) return;
    pageLoadSettled = true;
    flushDeferredLoadCards();
    setTimeout(() => runVisibleUnfetchedCardSweep(), 450);
  }

  function schedulePageLoadSettle() {
    if (pageLoadSettled || pageLoadSettleScheduled) return;
    pageLoadSettleScheduled = true;
    const triggerSettle = () => {
      scheduleIdleWork(() => markPageLoadSettled(), 300);
    };
    if (typeof document === 'undefined' || document.readyState === 'complete') {
      triggerSettle();
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('load', triggerSettle, { once: true });
      setTimeout(() => markPageLoadSettled(), 1200);
    } else {
      markPageLoadSettled();
    }
  }

  function ensureCardVisibilityObserver() {
    if (cardVisibilityObserver || typeof IntersectionObserver === 'undefined') return cardVisibilityObserver;
    cardVisibilityObserver = new IntersectionObserver(
      (entries) => {
        let scanCtx = null;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const observedEl = entry.target;
          const card = observedTargetToCard.get(observedEl) || observedEl;
          cardVisibilityObserver.unobserve(observedEl);
          if (!card || !card.isConnected || card.dataset.ytaisMusicExempt === 'true') continue;
          if (!scanCtx) {
            const altMode = getAltTitleMode();
            scanCtx = {
              altTitlesEnabled: altMode === 'on',
              altTitleMode: altMode,
              channelRules: getChannelTitleRules(),
              fromBackgroundScan: true,
              isIntersectingViewport: true
            };
          }
          if (scanCtx.altTitlesEnabled) {
            card._ytaisAutoFetchStarted = true;
            Promise.resolve(applyAiTitleToCard(card, false, scanCtx)).catch((err) =>
              logAsyncUiError('applyAiTitleToCard(intersectionObserver)', err)
            );
          }
        }
      },
      { root: null, rootMargin: '250px 0px', threshold: 0 }
    );
    return cardVisibilityObserver;
  }

  function observeCardVisibility(card, scanCtx = null) {
    if (!card || !card.isConnected) return;
    if (!pageLoadSettled) {
      deferredLoadCards.add(card);
      schedulePageLoadSettle();
      return;
    }
    const obs = ensureCardVisibilityObserver();
    if (!obs) {
      const altMode = getAltTitleMode();
      const ctx = scanCtx || {
        altTitlesEnabled: altMode === 'on',
        altTitleMode: altMode,
        channelRules: getChannelTitleRules(),
        fromBackgroundScan: true,
        isIntersectingViewport: true
      };
      if (ctx.altTitlesEnabled) {
        card._ytaisAutoFetchStarted = true;
        Promise.resolve(applyAiTitleToCard(card, false, ctx)).catch((err) =>
          logAsyncUiError('applyAiTitleToCard(noIntersectionObserver)', err)
        );
      }
      return;
    }
    if (!observedVisibilityCards.has(card)) {
      observedVisibilityCards.add(card);
      const observeTarget = pickVisibleObserveTarget(card);
      observedTargetToCard.set(observeTarget, card);
      obs.observe(observeTarget);
    }
  }

  function isFeedMutationRelevant(mutation) {
    if (!mutation) return false;
    const rawTarget = mutation.target;
    const targetEl = rawTarget?.nodeType === 3 ? rawTarget.parentElement : rawTarget;

    if (targetEl && typeof targetEl.closest === 'function') {
      if (targetEl.id === 'yt-ai-summary-host' || targetEl.closest('#yt-ai-summary-host, .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-channel-rule-menu, .yt-music-exempt-icon, .yt-topbar-launcher-btn, .yt-ai-synthetic-thumb-label, .yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')) {
        return false;
      }
      const ownerCard = targetEl.closest(FEED_CARD_SELECTOR);
      if (ownerCard && ownerCard._ytaisSelfMutatedTs && Date.now() - ownerCard._ytaisSelfMutatedTs < 80) {
        return false;
      }
      const watchScope = targetEl.closest?.('ytd-watch-metadata #title');
      if (watchScope && watchScope._ytaisSelfMutatedTs && Date.now() - watchScope._ytaisSelfMutatedTs < 80) {
        return false;
      }
    }

    const inNoise = Boolean(targetEl?.closest?.(FEED_NOISE_CLOSEST_SELECTOR));
    const inTitleOrDeArrow = Boolean(targetEl?.closest?.(FEED_TITLE_DEARROW_CLOSEST_SELECTOR));

    if (mutation.type === 'attributes') {
      return isRelevantMutationSignal({
        type: 'attributes',
        attributeName: mutation.attributeName,
        inNoiseSubtree: inNoise,
        inTitleOrDeArrowSubtree: inTitleOrDeArrow
      });
    }

    if (!targetEl || typeof targetEl.closest !== 'function') return true;
    const ownerCard = targetEl.closest(FEED_CARD_SELECTOR);

    if (mutation.type === 'characterData') {
      return isRelevantMutationSignal({
        type: 'characterData',
        inNoiseSubtree: inNoise,
        inTitleOrDeArrowSubtree: inTitleOrDeArrow
      });
    }

    if (mutation.type === 'childList') {
      const addedNodes = mutation.addedNodes;
      const removedNodes = mutation.removedNodes;
      let hasTouched = false;
      let allOurs = true;

      if (addedNodes && addedNodes.length > 0) {
        hasTouched = true;
        for (let i = 0; i < addedNodes.length; i++) {
          const n = addedNodes[i];
          const cl = n?.nodeType === 1 ? n.classList : null;
          if (!cl || !(cl.contains('yt-alt-title-btn') || cl.contains('yt-regen-title-btn') || cl.contains('yt-channel-rule-btn') || cl.contains('yt-channel-rule-menu') || cl.contains('yt-music-exempt-icon') || cl.contains('yt-topbar-launcher-btn') || cl.contains('yt-ai-synthetic-thumb-label') || cl.contains('yt-ai-frame-thumb-overlay') || cl.contains('yt-ai-frame-thumb-badge'))) {
            allOurs = false;
            break;
          }
        }
      }
      if (allOurs && removedNodes && removedNodes.length > 0) {
        hasTouched = true;
        for (let i = 0; i < removedNodes.length; i++) {
          const n = removedNodes[i];
          const cl = n?.nodeType === 1 ? n.classList : null;
          if (!cl || !(cl.contains('yt-alt-title-btn') || cl.contains('yt-regen-title-btn') || cl.contains('yt-channel-rule-btn') || cl.contains('yt-channel-rule-menu') || cl.contains('yt-music-exempt-icon') || cl.contains('yt-topbar-launcher-btn') || cl.contains('yt-ai-synthetic-thumb-label') || cl.contains('yt-ai-frame-thumb-overlay') || cl.contains('yt-ai-frame-thumb-badge'))) {
            allOurs = false;
            break;
          }
        }
      }
      if (hasTouched && allOurs) {
        return false;
      }

      const inWatchMeta = Boolean(targetEl.closest('ytd-watch-metadata'));
      if (inWatchMeta && targetEl.closest('ytd-badge-supported-renderer, yt-badge-supported-renderer, yt-metadata-badge-renderer, badge-shape')) {
        return true;
      }

      if (addedNodes && addedNodes.length > 0) {
        for (let i = 0; i < addedNodes.length; i++) {
          const n = addedNodes[i];
          if (n?.nodeType === 1) {
            if (
              n.matches?.('ytd-watch-metadata') ||
              n.querySelector?.('ytd-watch-metadata') ||
              (inWatchMeta && (n.matches?.('ytd-badge-supported-renderer, yt-badge-supported-renderer, yt-metadata-badge-renderer, badge-shape') || hasAiMadeBadgeInRoot(n))) ||
              hasAiMadeBadgeInRoot(n)
            ) {
              return true;
            }
            if (n.matches?.(FEED_RELEVANT_NODE_SELECTOR) || n.querySelector?.(FEED_RELEVANT_NODE_SELECTOR)) {
              return true;
            }
          }
        }
      }
      if (inNoise && !inTitleOrDeArrow) return false;
      return Boolean(ownerCard || inTitleOrDeArrow || (inWatchMeta && Boolean(targetEl.closest('#title'))));
    }

    return false;
  }

  function observeFeedCards() {
    ensureFeedStylesInjected();
    schedulePageLoadSettle();

    if (typeof document !== 'undefined' && typeof window !== 'undefined' && !window.__ytaisDeArrowClickHooked) {
      window.__ytaisDeArrowClickHooked = true;
      document.addEventListener(
        'click',
        (ev) => {
          const cbBtn = ev.target?.closest?.('.cbShowOriginal, .cbTitleButton, .cbButton:not(.cbThumbnailButton)');
          if (!cbBtn || cbBtn.closest?.('.cbThumbnailButtonContainer')) return;
          const card = getCanonicalFeedCard(cbBtn);
          if (card) {
            if (card._currentTitleMode === 'ai') {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
              card.dataset.ytaisDearrow = 'true';
              card._userManualOriginal = true;
              card._userChoseAi = false;
              revertCardToNonAiTitle(card);
              announceLive('Switched to DeArrow title');
            }
            return;
          }
          const watchMetaEl = cbBtn.closest?.('ytd-watch-metadata');
          const watchTitleScope = watchMetaEl ? (watchMetaEl.querySelector('#title') || getWatchPageTitleScope()) : null;
          if (watchTitleScope && watchTitleScope._currentTitleMode === 'ai') {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
            watchTitleScope.dataset.ytaisDearrow = 'true';
            watchTitleScope._userManualOriginal = true;
            watchTitleScope._userChoseAi = false;
            revertWatchPageToNonAiTitle(watchTitleScope);
            announceLive('Switched to DeArrow title');
          }
        },
        true
      );
    }

    const pendingCards = new Set();
    const pendingSyncCards = new Set();
    let chunkScheduled = false;

    function processBatchChunk() {
      chunkScheduled = false;
      if (pendingCards.size === 0 && pendingSyncCards.size === 0) return;

      const curAltMode = getAltTitleMode();
      const scanContext = {
        altTitlesEnabled: curAltMode === 'on',
        altTitleMode: curAltMode,
        channelRules: getChannelTitleRules(),
        fromBackgroundScan: true,
        isIntersectingViewport: false
      };

      const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      let processedInSlice = 0;

      if (pendingCards.size > 0) {
        const iterator = pendingCards.values();
        let next = iterator.next();
        while (!next.done) {
          const c = next.value;
          pendingCards.delete(c);
          if (c && c.isConnected && !isNestedFeedCard(c)) {
            const liveVideoId = getCardVideoId(c);
            const cardScanCtx = {
              altTitlesEnabled: scanContext.altTitlesEnabled,
              altTitleMode: scanContext.altTitleMode,
              channelRules: scanContext.channelRules,
              fromBackgroundScan: true,
              isIntersectingViewport: pageLoadSettled ? isCardNearViewport(c, 250) : false
            };
            if (!processedFeedCards.has(c) || (liveVideoId && c.dataset.ytaisVideoId !== liveVideoId)) {
              processFeedCard(c, cardScanCtx);
            } else {
              syncDeArrowState(c);
            }
          }
          processedInSlice++;
          const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTs;
          if (processedInSlice >= 12 && elapsed > 10 && pendingCards.size > 0) {
            chunkScheduled = true;
            scheduleIdleWork(processBatchChunk, 120);
            return;
          }
          next = iterator.next();
        }
      }

      if (pendingSyncCards.size > 0) {
        for (const sc of Array.from(pendingSyncCards)) {
          pendingSyncCards.delete(sc);
          if (sc && sc.isConnected && !isNestedFeedCard(sc)) {
            syncDeArrowState(sc);
          }
        }
      }
    }

    function enqueueAllVisibleAndExistingCards() {
      feedScanCount++;
      const cards = document.querySelectorAll(FEED_CARD_SELECTOR);
      for (let i = 0; i < cards.length; i++) {
        const canonical = getCanonicalFeedCard(cards[i]) || cards[i];
        if (!isNestedFeedCard(canonical)) pendingCards.add(canonical);
      }
      if (pendingCards.size <= 12) {
        processBatchChunk();
      } else if (!chunkScheduled) {
        chunkScheduled = true;
        scheduleIdleWork(processBatchChunk, 120);
      }
    }
