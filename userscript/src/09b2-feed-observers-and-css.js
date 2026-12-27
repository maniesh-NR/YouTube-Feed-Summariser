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

    let watchMetaDirty = false;
    function collectFromMutation(m) {
      if (m.type === 'attributes') {
        const t = m.target;
        if (t?.closest?.('ytd-watch-metadata')) watchMetaDirty = true;
        const card = getCanonicalFeedCard(t);
        if (card) pendingSyncCards.add(card);
        return;
      }
      const rawTarget = m.target;
      const targetEl = rawTarget?.nodeType === 3 ? rawTarget.parentElement : rawTarget;
      if (targetEl?.closest?.('ytd-watch-metadata')) {
        watchMetaDirty = true;
      }
      const ownerCard = getCanonicalFeedCard(targetEl);
      if (ownerCard) {
        if (!processedFeedCards.has(ownerCard)) pendingCards.add(ownerCard);
        else pendingSyncCards.add(ownerCard);
      }
      if (m.type === 'childList' && m.addedNodes && m.addedNodes.length > 0) {
        for (let i = 0; i < m.addedNodes.length; i++) {
          const n = m.addedNodes[i];
          if (n?.nodeType !== 1) continue;
          if (
            n.matches?.('ytd-watch-metadata') ||
            n.querySelector?.('ytd-watch-metadata') ||
            hasAiMadeBadgeInRoot(n)
          ) {
            watchMetaDirty = true;
          }
          if (n.matches?.(FEED_CARD_SELECTOR)) {
            const canonical = getCanonicalFeedCard(n) || n;
            if (!isNestedFeedCard(canonical)) pendingCards.add(canonical);
          } else {
            const nestedCards = n.querySelectorAll?.(FEED_CARD_SELECTOR);
            if (nestedCards && nestedCards.length > 0) {
              for (let j = 0; j < nestedCards.length; j++) {
                const canonical = getCanonicalFeedCard(nestedCards[j]) || nestedCards[j];
                if (!isNestedFeedCard(canonical)) pendingCards.add(canonical);
              }
            }
          }
        }
      }
    }

    enqueueAllVisibleAndExistingCards();

    let debounceTimer = null;
    const observer = new MutationObserver((mutations) => {
      if (!Array.isArray(mutations)) return;
      let anyRelevant = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (isFeedMutationRelevant(m)) {
          anyRelevant = true;
          collectFromMutation(m);
        }
      }
      if (!anyRelevant) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (watchMetaDirty) {
          watchMetaDirty = false;
          if (typeof syncWatchPageAiMadeBadge === 'function') syncWatchPageAiMadeBadge();
          if (typeof syncWatchPageTitle === 'function') syncWatchPageTitle();
        }
        feedScanCount++;
        if (pendingCards.size === 0 && pendingSyncCards.size === 0) {
          const cards = document.querySelectorAll(FEED_CARD_SELECTOR);
          for (let i = 0; i < cards.length; i++) {
            const c = cards[i];
            if (!processedFeedCards.has(c)) pendingCards.add(c);
          }
        }
        processBatchChunk();
      }, 180);
    });

    const rootTarget = document.body || document.documentElement;
    if (rootTarget) {
      observer.observe(rootTarget, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-dearrow', 'data-dearrow-title', 'style', 'class']
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onSpaNavigate = () => {
        if (typeof attachFullscreenDomObservers === 'function') attachFullscreenDomObservers();
        if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
        if (typeof updateDockHistoryTab === 'function') updateDockHistoryTab();
        if (typeof syncWatchPageAiMadeBadge === 'function') syncWatchPageAiMadeBadge();
        if (typeof syncWatchPageTitle === 'function') syncWatchPageTitle();
        setTimeout(() => {
          if (typeof attachFullscreenDomObservers === 'function') attachFullscreenDomObservers();
          if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
          if (typeof updateDockHistoryTab === 'function') updateDockHistoryTab();
          if (typeof syncWatchPageAiMadeBadge === 'function') syncWatchPageAiMadeBadge();
          if (typeof syncWatchPageTitle === 'function') syncWatchPageTitle();
          enqueueAllVisibleAndExistingCards();
          runVisibleUnfetchedCardSweep();
        }, 180);
      };
      let scrollSweepTimer = null;
      const onScrollSweep = () => {
        if (scrollSweepTimer) return;
        scrollSweepTimer = setTimeout(() => {
          scrollSweepTimer = null;
          runVisibleUnfetchedCardSweep();
        }, 220);
      };
      window.addEventListener('yt-navigate-finish', onSpaNavigate);
      window.addEventListener('yt-page-data-updated', onSpaNavigate);
      window.addEventListener('popstate', onSpaNavigate);
      window.addEventListener('scroll', onScrollSweep, { passive: true });
    }
    syncWatchPageAiMadeBadge();
    syncWatchPageTitle();
  }

  const FEED_CSS = `
    .yt-alt-title-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      padding: 0;
      margin-left: 5px;
      margin-right: 2px;
      vertical-align: middle;
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      pointer-events: auto;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 4px;
      color: #aaa;
      cursor: pointer;
      transition: all 0.15s ease;
      user-select: none;
      text-decoration: none;
      box-sizing: border-box;
      line-height: normal;
    }
    .yt-alt-title-btn:hover {
      background: rgba(255, 255, 255, 0.2);
      border-color: rgba(255, 255, 255, 0.35);
      color: #fff;
      transform: translateY(-1px);
    }
    .yt-alt-title-btn.active {
      background: linear-gradient(135deg, var(--yt-accent-tint, rgba(62, 166, 255, 0.25)), rgba(168, 85, 247, 0.25));
      border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.6));
      color: var(--md-sys-color-primary, #3ea6ff);
    }
    .yt-alt-title-btn.dearrow {
      background: rgba(99, 102, 241, 0.2);
      border-color: rgba(99, 102, 241, 0.5);
      color: #818cf8;
    }
    .yt-alt-title-btn.original {
      background: rgba(255, 255, 255, 0.06);
      border-color: rgba(255, 255, 255, 0.16);
      color: #888;
    }
    @keyframes yt-alt-pulse {
      0%, 100% { opacity: 0.45; transform: scale(0.95); }
      50% { opacity: 1; transform: scale(1.05); }
    }
    .yt-regen-title-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      padding: 0;
      margin-left: 3px;
      margin-right: 2px;
      vertical-align: middle;
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      pointer-events: auto;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 4px;
      color: #aaa;
      cursor: pointer;
      transition: all 0.15s ease;
      user-select: none;
      text-decoration: none;
      box-sizing: border-box;
      line-height: normal;
    }
    .yt-regen-title-btn:hover {
      background: rgba(255, 255, 255, 0.2);
      border-color: rgba(255, 255, 255, 0.35);
      color: #fff;
      transform: translateY(-1px);
    }
    .yt-regen-title-btn.loading {
      opacity: 0.8;
      pointer-events: none;
      animation: yt-alt-pulse 1s ease-in-out infinite;
    }
    .yt-regen-title-btn.loading svg {
      animation: ytSpin 0.8s linear infinite;
    }
    .yt-alt-title-btn.loading {
      opacity: 0.8;
      pointer-events: none;
      animation: yt-alt-pulse 1s ease-in-out infinite;
    }
    h3:has(> .yt-alt-title-btn),
    h3:has(> .yt-regen-title-btn),
    .yt-lockup-metadata-view-model__heading-reset:has(> .yt-alt-title-btn),
    .yt-lockup-metadata-view-model__heading-reset:has(> .yt-regen-title-btn) {
      overflow: visible !important;
      max-height: none !important;
      -webkit-line-clamp: unset !important;
    }
    .yt-music-exempt-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      padding: 0;
      margin-left: 5px;
      vertical-align: middle;
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      color: #f472b6;
      background: rgba(244, 114, 182, 0.12);
      border: 1px solid rgba(244, 114, 182, 0.35);
      border-radius: 4px;
      cursor: pointer;
      opacity: 0.9;
      transition: all 0.15s ease;
    }
    .yt-music-exempt-icon:hover {
      opacity: 1;
      background: rgba(244, 114, 182, 0.24);
      transform: translateY(-1px);
    }
    .yt-music-exempt-icon.active {
      background: linear-gradient(135deg, var(--yt-accent-tint, rgba(62, 166, 255, 0.25)), rgba(244, 114, 182, 0.3));
      border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.7));
      color: var(--md-sys-color-primary, #3ea6ff);
    }
    .yt-music-exempt-icon.loading {
      opacity: 0.75;
      pointer-events: none;
      animation: yt-alt-pulse 1s ease-in-out infinite;
    }
    .yt-topbar-launcher-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      margin-left: 8px;
      border-radius: 999px;
      border: 1px solid var(--yt-accent-border, rgba(163, 201, 255, 0.35));
      background: #1d2026;
      color: var(--md-sys-color-primary, #a3c9ff);
      cursor: pointer;
      vertical-align: middle;
      transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
      box-shadow: 0 2px 8px rgba(0,0,0,0.25);
    }
    .yt-topbar-launcher-btn.yt-ui-light {
      background: #f3f3fa;
      color: var(--md-sys-color-primary, #2d628c);
      border-color: var(--yt-accent-border, #c3c6cf);
      box-shadow: 0 2px 8px rgba(25,28,32,0.12);
    }
    .yt-topbar-launcher-btn:hover {
      transform: scale(1.06);
      background: var(--yt-accent-tint-strong, #282a31);
    }
    .yt-topbar-launcher-btn.yt-ui-light:hover {
      background: var(--yt-accent-tint-strong, #d5e4f7);
    }
    .yt-topbar-launcher-fixed {
      position: fixed;
      top: 10px;
      left: 12px;
      z-index: 2147481999;
      margin-left: 0;
    }

    /* DeArrow Interoperability & Zero Clash Rules */
    .cbTitleButtonContainer,
    .dearrow-title-container,
    button.cbShowOriginal.cbButton,
    .cbShowOriginal {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      vertical-align: middle !important;
      flex-shrink: 0 !important;
      position: relative !important;
      z-index: 2 !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    .cbCustomTitle {
      visibility: visible !important;
      opacity: 1 !important;
    }
    .cbTitleButtonContainer + .yt-alt-title-btn,
    .dearrow-title-container + .yt-alt-title-btn,
    .cbShowOriginal + .yt-alt-title-btn,
    [data-dearrow] + .yt-alt-title-btn {
      margin-left: 4px !important;
    }
    .yt-alt-title-btn + .cbTitleButtonContainer,
    .yt-alt-title-btn + .dearrow-title-container,
    .yt-regen-title-btn + .cbTitleButtonContainer,
    .yt-regen-title-btn + .dearrow-title-container {
      margin-left: 4px !important;
    }
    ytd-watch-metadata #title h1 {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
    }
    .cbThumbnailButtonContainer {
      pointer-events: auto !important;
      z-index: 3 !important;
    }
    .yt-ai-frame-thumb-overlay {
      position: absolute;
      inset: 0;
      z-index: 1;
      border-radius: inherit;
      overflow: hidden;
      background-color: #0b0f17;
      pointer-events: none;
    }
    .yt-ai-frame-thumb-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .yt-ai-frame-thumb-badge {
      position: absolute;
      top: 8px;
      left: 8px;
      z-index: 4;
      max-width: calc(100% - 156px);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 2px 6px;
      border-radius: 4px;
      background: rgba(15, 23, 42, 0.84);
      border: 1px solid rgba(56, 189, 248, 0.42);
      color: #e0f2fe;
      font-family: "Roboto", "Arial", sans-serif;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      pointer-events: auto;
      user-select: none;
      box-sizing: border-box;
    }
    .yt-ai-frame-thumb-badge.is-most-replayed {
      background: rgba(24, 18, 8, 0.86);
      border-color: rgba(251, 191, 36, 0.55);
      color: #fef3c7;
    }
    .yt-ai-synthetic-thumb-label {
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 25;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border-radius: 4px;
      background-color: rgba(0, 0, 0, 0.8);
      color: #ffffff;
      font-family: "Roboto", "Arial", sans-serif;
      font-size: 12px;
      font-weight: 500;
      line-height: 1.2;
      letter-spacing: 0.3px;
      pointer-events: auto;
      cursor: help;
      user-select: none;
      white-space: nowrap;
      box-sizing: border-box;
    }
    .yt-ai-synthetic-thumb-label:hover::after,
    .yt-ai-synthetic-thumb-label:focus-visible::after {
      content: attr(data-tooltip);
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 40;
      padding: 5px 8px;
      border-radius: 6px;
      background: rgba(15, 15, 15, 0.94);
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
      font-family: "Roboto", "Arial", sans-serif;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
      pointer-events: none;
    }
    .yt-channel-rule-btn {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      padding: 0 5px;
      margin-left: 3px;
      vertical-align: middle;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 4px;
      color: #aaa;
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
      position: relative;
      z-index: 2;
      flex-shrink: 0;
    }
    .yt-channel-rule-btn:hover {
      background: rgba(255, 255, 255, 0.16);
      color: #fff;
    }
    .yt-channel-rule-btn.exempt {
      background: rgba(245, 158, 11, 0.16);
      border-color: rgba(245, 158, 11, 0.45);
      color: #fbbf24;
    }
    .yt-channel-rule-btn.force-ai {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.45);
      color: #34d399;
    }
    .yt-channel-rule-menu {
      position: absolute;
      z-index: 9999;
      margin-top: 4px;
      min-width: 210px;
      background: #1f1f1f;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 8px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
      padding: 4px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .yt-channel-rule-option {
      text-align: left;
      background: transparent;
      border: none;
      border-radius: 6px;
      padding: 6px 8px;
      font-size: 11px;
      color: #e5e5e5;
      cursor: pointer;
    }
    .yt-channel-rule-option:hover {
      background: rgba(255, 255, 255, 0.1);
    }
    .yt-channel-rule-option.active {
      background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2));
      color: var(--md-sys-color-primary, #3ea6ff);
      font-weight: 600;
    }
  `;
  let feedStylesInjected = false;
  function ensureFeedStylesInjected() {
    if (feedStylesInjected) return;
    if (typeof GM_addStyle === 'function') {
      try {
        GM_addStyle(FEED_CSS);
        feedStylesInjected = true;
      } catch (_) {}
    }
  }
