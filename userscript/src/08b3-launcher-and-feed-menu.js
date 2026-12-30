  // --- TOPBAR LAUNCHER, OPEN FOR VIDEO & 3-DOT MENU INTEGRATION ---
  function ensureTopbarLauncher() {
    if (typeof document === 'undefined' || !document.body) return null;
    ensureFeedStylesInjected();
    let btn = document.querySelector('.yt-topbar-launcher-btn');
    const mastheadStart = document.querySelector('ytd-masthead #start');
    const logoAnchor = mastheadStart?.querySelector('ytd-topbar-logo-renderer, #logo');

    if (!btn) {
      btn = h(
        'button',
        {
          type: 'button',
          className: 'yt-topbar-launcher-btn',
          'data-ytais-launcher': 'true',
          title: 'Open Summariser Quick Menu (Previous Summaries & Settings)',
          'aria-label': 'Open Summariser Quick Menu',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            openQuickMenuWindow(btn.getBoundingClientRect());
          }
        },
        iconSparkle(16)
      );
    }

    if (mastheadStart && logoAnchor && logoAnchor.parentElement === mastheadStart) {
      btn.classList.remove('yt-topbar-launcher-fixed');
      if (btn.parentElement !== mastheadStart || btn.previousElementSibling !== logoAnchor) {
        logoAnchor.insertAdjacentElement('afterend', btn);
      }
    } else if (mastheadStart) {
      btn.classList.remove('yt-topbar-launcher-fixed');
      if (btn.parentElement !== mastheadStart) {
        mastheadStart.appendChild(btn);
      }
    } else {
      btn.classList.add('yt-topbar-launcher-fixed');
      if (btn.parentElement !== document.body) {
        document.body.appendChild(btn);
      }
    }

    const eff = getEffectiveAppTheme();
    btn.classList.remove('yt-ui-light', 'yt-ui-dark');
    btn.classList.add(eff === 'light' ? 'yt-ui-light' : 'yt-ui-dark');
    return btn;
  }

  // --- OPEN FOR VIDEO HELPER (§4) ---
  function openForVideo({ videoId, title, mode }) {
    if (!videoId) return;
    const requestedMode =
      mode === 'summary' || mode === 'transcript' || mode === 'podcast' ? mode : '';

    // 1. Existing local window
    if (activeWindows.has(videoId)) {
      const existing = activeWindows.get(videoId);
      if (requestedMode && existing.mode !== requestedMode) {
        if (requestedMode === 'podcast') {
          existing.switchToPodcastMode();
        } else {
          existing.mode = requestedMode;
          existing.onModeOrSourceChanged();
        }
      }
      existing.maximize();
      return existing;
    }

    // 2. Existing remote registry entry
    const meta = GM_getValue('win:' + videoId, null);
    const mergedMeta = requestedMode ? Object.assign({}, meta || {}, { mode: requestedMode }) : (meta || {});
    const win = new SummaryWindow(videoId, title, mergedMeta);

    if (win.mode === 'podcast') {
      win.onModeOrSourceChanged();
      win.commit(true);
      win.maximize();
      return win;
    }

    // Check cache
    const cached = readCache(videoId, win.mode, win.source, false, win.getSummaryPersona());
    if (cached) {
      win.loadFromCache(cached);
      win.commit(true);
      win.maximize();
      if (
        normalizeAutoFactCheckSetting(win.opts?.autoFactCheck) &&
        (win.opts.fc || win.opts.src) &&
        win.mode === 'summary' &&
        !win.fact
      ) {
        Promise.resolve(win.runFactCheck()).catch((err) => logAsyncUiError('win.runFactCheck(openForVideo)', err));
      }
      return win;
    }

    // Check auto-start
    const keys = getStoredKeys();
    const isAsk = win.modelId.includes('Ask');
    if (getAutoStart() && (keys.length > 0 || isAsk)) {
      win.commit(true);
      win.startJob();
      return win;
    }

    // Otherwise maximize idle
    win.commit(true);
    win.maximize();

    if (keys.length === 0 && !isAsk) {
      openKeyManagerDialog(() => win.renderAll());
    }
    return win;
  }

  // --- 3-DOT MENU INTEGRATION (§5) ---
  let menuPollTimer = null;

  const GUIDE_SIDEBAR_SELECTOR =
    'ytd-guide-renderer, ytd-mini-guide-renderer, ytd-guide-entry-renderer, ytd-guide-section-renderer, tp-yt-app-drawer, #guide, #guide-inner-content, ytd-masthead';
  const POPUP_MENU_CONTAINER_SELECTOR =
    'tp-yt-iron-dropdown, ytd-popup-container, yt-sheet-view-model, ytd-menu-popup-renderer, tp-yt-paper-listbox, [role="menu"]';

  function initMenuIntegration() {
    document.addEventListener(
      'click',
      (e) => {
        const path = e.composedPath();
        const hitOwnControl = path.some((el) => {
          if (!el) return false;
          if (el.id === 'yt-ai-summary-host' || el?.dataset?.ytaisItem) return true;
          const cl = el.classList;
          return Boolean(
            cl &&
              (cl.contains('yt-alt-title-btn') ||
                cl.contains('yt-regen-title-btn') ||
                cl.contains('yt-channel-rule-btn') ||
                cl.contains('yt-channel-rule-menu') ||
                cl.contains('yt-channel-rule-option') ||
                cl.contains('yt-music-exempt-icon') ||
                cl.contains('yt-topbar-launcher-btn') ||
                cl.contains('cbShowOriginal') ||
                cl.contains('cbShowOriginalImage') ||
                cl.contains('cbButton') ||
                cl.contains('cbTitleButton'))
          );
        });
        if (hitOwnControl) return;

        const targetNode = e.target?.nodeType === 3 ? e.target.parentElement : e.target;
        const inGuideSidebar = Boolean(
          targetNode?.closest?.(GUIDE_SIDEBAR_SELECTOR) ||
            path.some((el) => el?.matches?.(GUIDE_SIDEBAR_SELECTOR))
        );
        if (inGuideSidebar) return;

        const card = path.find((el) => {
          if (!el || !el.tagName) return false;
          const tag = el.tagName.toLowerCase();
          return (
            tag.startsWith('yt-lockup-view-model') ||
            tag.startsWith('ytm-shorts-lockup-view-model') ||
            tag === 'ytd-rich-item-renderer' ||
            tag === 'ytd-video-renderer' ||
            tag === 'ytd-compact-video-renderer' ||
            tag === 'ytd-grid-video-renderer' ||
            tag === 'ytd-playlist-video-renderer' ||
            tag === 'ytd-reel-item-renderer'
          );
        });

        if (!card) return;

        // Check if an authentic 3-dot / action menu button was clicked (never title/rule buttons)
        const isMenuClick = path.some((el) => {
          if (!el || !el.getAttribute) return false;
          const tag = el.tagName?.toLowerCase() || '';
          const cl = el.classList;
          if (
            cl &&
            (cl.contains('yt-alt-title-btn') ||
              cl.contains('yt-regen-title-btn') ||
              cl.contains('yt-channel-rule-btn') ||
              cl.contains('yt-channel-rule-option') ||
              cl.contains('cbShowOriginal') ||
              cl.contains('cbShowOriginalImage'))
          ) {
            return false;
          }
          if (
            tag === 'ytd-menu-renderer' ||
            cl?.contains('yt-lockup-metadata-view-model__menu-button') ||
            cl?.contains('yt-lockup-metadata-view-model-menu-button')
          ) {
            return true;
          }
          const aria = el.getAttribute('aria-label') || '';
          if (/more actions|action menu/i.test(aria)) return true;
          if (
            (tag === 'button' || tag === 'yt-icon-button' || tag === 'button-view-model') &&
            !el.closest('a[href], ytd-thumbnail, yt-thumbnail-view-model, #hover-overlays, #overlays') &&
            Boolean(el.closest('ytd-menu-renderer, .yt-lockup-metadata-view-model__menu-button, #menu, [class*="menu-button"]'))
          ) {
            return true;
          }
          return false;
        });

        // Extract video ID and Title (prefer live href to survive SPA card recycling)
        let videoId = getCardVideoId(card) || card.dataset.ytaisVideoId || '';
        if (!videoId) {
          const link = card.querySelector('a[href*="/watch?v="], a[href*="/shorts/"], a[href*="/live/"]');
          if (link) {
            const href = link.getAttribute('href') || '';
            const matchV = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
            if (matchV) videoId = matchV[1];
            else {
              const matchS = /\/(?:shorts|live)\/([a-zA-Z0-9_-]{8,32})/.exec(href);
              if (matchS) videoId = matchS[1];
            }
          }
        }

        if (
          !shouldTriggerFeedCardMenuPoll({
            hitOwnControl,
            inGuideSidebar,
            isMenuButton: isMenuClick,
            hasVideoId: Boolean(videoId)
          })
        ) {
          return;
        }

        let title = '';
        const titleEl = getCardTitleElement(card) || card.querySelector('#video-title, .yt-lockup-metadata-view-model__title, h3');
        if (titleEl) {
          title = (card._originalTitle || titleEl.getAttribute('title') || getTitleCleanText(titleEl) || '').trim();
        }

        // Poll for popup menu flyout (strictly excluding left sidebar Watch later / guide links)
        if (menuPollTimer) clearInterval(menuPollTimer);
        let ticks = 0;
        menuPollTimer = setInterval(() => {
          ticks++;
          if (ticks > 45) {
            clearInterval(menuPollTimer);
            return;
          }

          const items = Array.from(
            document.querySelectorAll(
              'ytd-menu-service-item-renderer, ytd-menu-navigation-item-renderer, yt-list-item-view-model, tp-yt-paper-item, [role="menuitem"]'
            )
          ).filter((el) => {
            if (!(el.offsetWidth > 0 && el.offsetHeight > 0 && !el.dataset.ytaisItem)) return false;
            if (el.closest(GUIDE_SIDEBAR_SELECTOR)) return false;
            if (el.closest('a[href]') || el.querySelector?.('a[href*="/playlist?list=WL"]')) return false;
            return Boolean(el.closest(POPUP_MENU_CONTAINER_SELECTOR));
          });

          if (!items.length) return;

          let targetItem = null;
          let insertMode = 'after'; // 'after' or 'before'

          for (const it of items) {
            const label = (it.getAttribute('aria-label') || it.textContent || '').slice(0, 60).trim();
            if (CONFIG.savePattern.test(label)) {
              targetItem = it;
              insertMode = 'after';
              break;
            }
          }
          if (!targetItem) {
            for (const it of items) {
              const label = (it.getAttribute('aria-label') || it.textContent || '').slice(0, 60).trim();
              if (CONFIG.downloadPattern.test(label)) {
                targetItem = it;
                insertMode = 'before';
                break;
              }
            }
          }
          if (!targetItem) {
            for (const it of items) {
              const label = (it.getAttribute('aria-label') || it.textContent || '').slice(0, 60).trim();
              if (CONFIG.watchLaterPattern.test(label)) {
                targetItem = it;
                insertMode = 'after';
                break;
              }
            }
          }

          if (targetItem) {
            clearInterval(menuPollTimer);
            injectMenuItem(targetItem, insertMode, { videoId, title });
          }
        }, 60);
      },
      true
    );
  }

  function injectMenuItem(targetSibling, mode, ctx) {
    if (!targetSibling) return;
    if (
      targetSibling.closest?.(GUIDE_SIDEBAR_SELECTOR) ||
      targetSibling.closest?.('a[href]') ||
      !targetSibling.closest?.(POPUP_MENU_CONTAINER_SELECTOR)
    ) {
      return;
    }
    const parent = targetSibling.parentNode;
    if (!parent) return;

    // Remove existing injected items in this menu
    const existing = parent.querySelectorAll('[data-ytais-item]');
    for (const ex of existing) ex.remove();

    const item = h(
      'div',
      {
        role: 'menuitem',
        className: 'ytd-menu-service-item-renderer yt-ai-menu-item',
        'data-ytais-item': 'true',
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          fontSize: CONFIG.menuFontSize,
          fontWeight: '500',
          minHeight: `${CONFIG.menuMinHeight}px`,
          padding: '0 16px',
          cursor: 'pointer',
          color: 'var(--yt-spec-text-primary, #f1f1f1)',
          userSelect: 'none'
        },
        onmouseenter: () => {
          item.style.backgroundColor = 'var(--yt-spec-10-percent-layer, rgba(255,255,255,0.1))';
        },
        onmouseleave: () => {
          item.style.backgroundColor = 'transparent';
        },
        onclick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          // Close flyout
          const active = document.activeElement;
          if (active) {
            active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
          }
          document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true }));
          setTimeout(() => {
            document.body.click();
            openForVideo(ctx);
          }, 150);
        }
      },
      iconSparkle(26),
      h('span', {}, CONFIG.menuLabel)
    );

    if (mode === 'before') {
      parent.insertBefore(item, targetSibling);
    } else {
      parent.insertBefore(item, targetSibling.nextSibling);
    }
  }
