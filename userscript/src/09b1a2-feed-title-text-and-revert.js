  function updateSwitchButtonUI(switchBtn, mode, isDeArrow) {
    if (!switchBtn) return;
    const nextTitle =
      mode === 'ai'
        ? (isDeArrow
            ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
            : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)')
        : mode === 'dearrow'
          ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
          : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)';
    if (switchBtn.dataset?.ytaisBtnMode === mode && switchBtn.title === nextTitle && switchBtn.firstChild) {
      return;
    }
    if (switchBtn.dataset) switchBtn.dataset.ytaisBtnMode = mode;
    clearEl(switchBtn);
    if (mode === 'ai') {
      switchBtn.appendChild(iconSparkle(13));
      switchBtn.className = 'yt-alt-title-btn active';
    } else if (mode === 'dearrow') {
      switchBtn.appendChild(iconBolt(13));
      switchBtn.className = 'yt-alt-title-btn dearrow';
    } else {
      switchBtn.appendChild(iconDocument(13));
      switchBtn.className = 'yt-alt-title-btn original';
    }
    switchBtn.title = nextTitle;
  }

  function setCardTitleText(card, titleEl, newText) {
    if (!titleEl) return;
    const cleanText = dedupeAdjacentTitleDuplicate(newText);
    if (card) {
      card._ytaisMutatingTitle = true;
      card._ytaisSelfMutatedTs = Date.now();
    }
    try {
      const target = getTitleTextTarget(titleEl) || titleEl;
      if (target) {
        const nodeHasControl = (node) =>
          Boolean(
            node &&
              node.nodeType === 1 &&
              (isTitleControlElement(node) ||
                node.querySelector?.(
                  '.cbShowOriginal, .cbTitleButtonContainer, .cbTitleButton, .dearrow-title-container, .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-music-exempt-icon, .yt-dearrow-original-sibling'
                ))
          );

        const fmtParent = target.parentElement;
        if (fmtParent && fmtParent.tagName?.toLowerCase() === 'yt-formatted-string') {
          for (const child of Array.from(fmtParent.childNodes || [])) {
            if (child === target) continue;
            if (child.nodeType === 3) {
              child.textContent = '';
            } else if (child.nodeType === 1 && !nodeHasControl(child)) {
              child.textContent = '';
            }
          }
        }

        const preservedControls = Array.from(target.childNodes || []).filter(nodeHasControl);
        if (target.childNodes?.length === 1 && target.firstChild?.nodeType === 3) {
          target.firstChild.nodeValue = cleanText;
        } else if (preservedControls.length > 0) {
          let updatedPrimaryText = false;
          for (const child of Array.from(target.childNodes || [])) {
            if (nodeHasControl(child)) continue;
            if (child.nodeType === 3) {
              if (!updatedPrimaryText) {
                child.nodeValue = cleanText;
                updatedPrimaryText = true;
              } else {
                child.nodeValue = '';
              }
            } else if (child.nodeType === 1) {
              child.textContent = '';
            }
          }
          if (!updatedPrimaryText) {
            const textNode = document.createTextNode(cleanText);
            target.insertBefore(textNode, preservedControls[0] || target.firstChild || null);
          }
        } else {
          target.textContent = cleanText;
        }
      }
    } finally {
      if (card) {
        card._ytaisMutatingTitle = false;
        card._ytaisSelfMutatedTs = Date.now();
      }
    }
  }

  function revertCardToNonAiTitle(card, allowMusicManual = false) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return;
    card._ytaisTitleOpSeq = (card._ytaisTitleOpSeq || 0) + 1;
    card._ytaisThumbOpSeq = (card._ytaisThumbOpSeq || 0) + 1;
    const titleEl = getCardTitleElement(card);
    const switchBtn = card.querySelector('.yt-alt-title-btn');
    const regenBtn = card.querySelector('.yt-regen-title-btn');
    const musicIcon = card.querySelector('.yt-music-exempt-icon');
    if (switchBtn) switchBtn.classList.remove('loading');
    if (regenBtn) regenBtn.classList.remove('loading');
    if (musicIcon) musicIcon.classList.remove('loading');
    if (!titleEl) {
      restoreOriginalThumbnailOnCard(card);
      return;
    }
    const domInfo = getDeArrowDomElements(card, false);
    const classification = inspectCardDeArrowDom(card, titleEl);
    const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || classification.hasDeArrowTitle);
    if (isDeArrow) {
      card.dataset.ytaisDearrow = 'true';
      const dearrowEl = getDeArrowTitleContainer(card, titleEl);
      if (dearrowEl && !dearrowEl.classList?.contains('cbCustomTitle') && dearrowEl.style?.display === 'none') {
        dearrowEl.style.display = '';
      }
      if (classification.detectedDeArrowTitle && classification.detectedDeArrowTitle !== card._aiTitle) {
        card._dearrowTitle = classification.detectedDeArrowTitle;
      }
    }
    const revertTitle = dedupeAdjacentTitleDuplicate(
      isDeArrow ? (card._dearrowTitle || card._originalTitle) : card._originalTitle
    );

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
        if (domInfo.showOriginalImg) {
          domInfo.showOriginalImg.classList.remove('cbOriginalShown');
        }
        if (domInfo.showOriginalBtn && domInfo.showOriginalBtn.title?.includes('Show Formatted')) {
          domInfo.showOriginalBtn.title = 'Show Original Details';
        }
      } finally {
        card._ytaisMutatingTitle = false;
        card._ytaisSelfMutatedTs = Date.now();
      }
      writeEl = domInfo.cbCustomTitleEl;
    }

    const currentDisplayed = getTitleCleanText(writeEl);
    if (revertTitle && currentDisplayed !== revertTitle) {
      setCardTitleText(card, writeEl, revertTitle);
    }
    if (revertTitle && (!writeEl.title || writeEl.title.startsWith('[AI Summary Title]'))) {
      writeEl.title = revertTitle;
    }
    card._userChoseAi = false;
    card._currentTitleMode = isDeArrow ? 'dearrow' : 'original';
    restoreOriginalThumbnailOnCard(card);
    if (switchBtn) {
      updateSwitchButtonUI(switchBtn, card._currentTitleMode, isDeArrow);
    }
    if (musicIcon) {
      musicIcon.classList.remove('active');
      musicIcon.title = 'Music video (exempt from title replacement) — Click to manually generate AI summary title';
    }
  }
