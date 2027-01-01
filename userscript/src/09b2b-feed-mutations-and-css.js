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

