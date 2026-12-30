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
