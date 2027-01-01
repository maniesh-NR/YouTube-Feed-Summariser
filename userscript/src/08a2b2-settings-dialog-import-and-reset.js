    const applyImportText = (rawText) => {
      const res = importUserscriptSettings(rawText);
      if (res.ok) {
        const parts = [];
        if (res.importedCount) parts.push(`${res.importedCount} setting(s)`);
        if (res.importedKeysCount) parts.push(`${res.importedKeysCount} API key(s)`);
        const msg = `Imported ${parts.join(' and ') || 'settings'} successfully.`;
        showGlobalToast(msg);
        announceLive(msg);
        const savedCat = activeCat;
        closeDialog({ skipRestoreFocus: true });
        openSettingsDialog(onClose, { openerEl: prevOpenerEl });
        const reopened = modalsContainer?.querySelector('.yt-settings-dialog-box');
        const tabBtn = reopened?.querySelector(`.yt-settings-tab[data-settings-tab="${savedCat}"]`);
        if (tabBtn) tabBtn.click();
        const stEl = reopened?.querySelector('.yt-settings-transfer-status');
        if (stEl) {
          stEl.textContent = msg;
          stEl.classList.remove('is-error');
          stEl.style.display = 'block';
        }
      } else {
        setTransferStatus('error', res.error || 'Could not import settings JSON.');
      }
    };

    const importFileInput = h('input', {
      type: 'file',
      accept: 'application/json,.json',
      className: 'yt-import-settings-file',
      'data-setting': 'import-settings-file',
      style: 'display:none;',
      onchange: async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          const txt = await f.text();
          applyImportText(txt);
        } catch (_) {
          setTransferStatus('error', 'Could not read selected file.');
        }
      }
    });

    const importFileBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-import-settings-btn',
        'data-setting': 'import-settings-btn',
        onclick: () => importFileInput.click()
      },
      'Import Settings (.json)'
    );

    const pasteWrap = h('div', { style: 'display:none;flex-direction:column;gap:8px;' });
    const pasteToggleBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-import-paste-toggle-btn',
        'data-setting': 'import-settings-paste-toggle',
        onclick: () => {
          const showing = pasteWrap.style.display !== 'none';
          pasteWrap.style.display = showing ? 'none' : 'flex';
          pasteToggleBtn.textContent = showing ? 'Paste JSON' : 'Hide JSON Box';
        }
      },
      'Paste JSON'
    );

    const pasteTextarea = h('textarea', {
      className: 'yt-input yt-import-settings-json-input',
      'data-setting': 'import-settings-json-input',
      rows: '4',
      style: 'width:100%;font-family:monospace;font-size:11px;min-height:76px;resize:vertical;',
      placeholder: 'Paste exported settings JSON here...'
    });
    const applyPasteBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn yt-apply-import-json-btn',
        'data-setting': 'apply-import-json-btn',
        style: 'align-self:flex-end;',
        onclick: () => applyImportText(pasteTextarea.value)
      },
      'Apply Imported JSON'
    );
    pasteWrap.appendChild(pasteTextarea);
    pasteWrap.appendChild(applyPasteBtn);

    transferBtnsRow.appendChild(exportJsonBtn);
    transferBtnsRow.appendChild(copyJsonBtn);
    transferBtnsRow.appendChild(importFileInput);
    transferBtnsRow.appendChild(importFileBtn);
    transferBtnsRow.appendChild(pasteToggleBtn);

    const chatBackupRow = h('div', {
      style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding-top:6px;border-top:1px solid rgba(128,128,128,0.22);margin-top:4px;'
    });
    const exportChatsBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-export-chats-btn',
        'data-setting': 'export-chats-btn',
        onclick: () => {
          const payload = exportAllFollowUpChatHistoryBackup();
          const jsonText = JSON.stringify(payload, null, 2);
          const dateStamp = new Date().toISOString().slice(0, 10);
          const filename = `youtube-feed-summariser-chats-${dateStamp}.json`;
          try {
            const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const dl = h('a', { href: url, download: filename, style: 'display:none;' });
            document.body.appendChild(dl);
            dl.click();
            dl.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setTransferStatus(
              'success',
              `Exported ${payload.threadCount} follow-up chat(s) (${payload.turnCount} turn(s)) to ${filename}.`
            );
          } catch (_) {
            setTransferStatus('error', 'Failed to export follow-up chats.');
          }
        }
      },
      'Export Chats (.json)'
    );
    const importChatsInput = h('input', {
      type: 'file',
      accept: '.json,application/json',
      className: 'yt-import-chats-file',
      'data-setting': 'import-chats-file',
      style: 'display:none;',
      onchange: async (e) => {
        const file = e.target && e.target.files ? e.target.files[0] : null;
        e.target.value = '';
        if (!file) return;
        try {
          const txt = await file.text();
          const res = importFollowUpChatHistoryBackup(txt, 'merge');
          if (res.ok) {
            setTransferStatus(
              'success',
              `Merged ${res.importedVideos} follow-up chat(s) (${res.totalTurns} turn(s)).`
            );
          } else {
            setTransferStatus('error', res.error || 'Could not import chat backup JSON.');
          }
        } catch (_) {
          setTransferStatus('error', 'Could not read selected chat backup file.');
        }
      }
    });
    const importChatsBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-import-chats-btn',
        'data-setting': 'import-chats-btn',
        onclick: () => importChatsInput.click()
      },
      'Import Chats (.json)'
    );
    chatBackupRow.appendChild(exportChatsBtn);
    chatBackupRow.appendChild(importChatsInput);
    chatBackupRow.appendChild(importChatsBtn);

    transferCard.appendChild(transferBtnsRow);
    transferCard.appendChild(chatBackupRow);
    transferCard.appendChild(pasteWrap);
    transferCard.appendChild(transferStatusEl);
    keysSec.appendChild(transferCard);

    scrollBody.appendChild(appSec);
    scrollBody.appendChild(sumSec);
    scrollBody.appendChild(titleSec);
    scrollBody.appendChild(podSec);
    scrollBody.appendChild(ttsSec);
    scrollBody.appendChild(histSec);
    scrollBody.appendChild(keysSec);
    scrollBody.appendChild(searchEmptyEl);
    box.appendChild(scrollBody);

    cleanupInteractions = attachFloatingWindowInteractions({
      box,
      headerEl: header,
      initialBounds: initBounds,
      minWidth: 360,
      minHeight: 340,
      onSaveBounds: (b) => setLastSettingsBounds(b),
      onFocus: () => {
        if (overlayReg) overlayReg.raise();
      }
    });
    scrim._ytaisCleanup = cleanupInteractions;

    overlayReg = registerOverlayDialog({
      id: 'settings',
      tier: 'settings_modal',
      kind: 'settings',
      scrimEl: scrim,
      boxEl: box,
      closeFn: closeDialog,
      openerEl: prevOpenerEl,
      trapFocus: false
    });

    scrim.appendChild(box);
    modalsContainer.appendChild(scrim);
    applyCategoryFilter(activeCat);
    const initialSettingsFocus = tabsBar.querySelector('.yt-settings-tab.active') || closeBtn;
    if (initialSettingsFocus && typeof initialSettingsFocus.focus === 'function') {
      try { initialSettingsFocus.focus(); } catch (_) {}
    }
  }
  const openKeyManagerDialog = openSettingsDialog;
