    // --- SECTION 7: API KEYS & CUSTOM MODELS ---
    const keysSec = makeSection('keys', 'Google AI Studio API Keys & Custom Models');
    keysSec.appendChild(
      h(
        'div',
        { className: 'yt-dialog-info' },
        'Keys are stored locally in your userscript manager storage and sent only to generativelanguage.googleapis.com.'
      )
    );

    const keysList = h('div', { className: 'yt-keys-list' });
    function renderKeys() {
      clearEl(keysList);
      const keys = getStoredKeys();
      if (keys.length === 0) {
        keysList.appendChild(h('div', { className: 'yt-no-keys' }, 'No API keys stored yet. Add one below:'));
        return;
      }
      for (const k of keys) {
        const row = h('div', { className: 'yt-key-row' });
        const nameInput = h('input', {
          className: 'yt-input yt-key-name-input',
          value: k.name,
          onchange: (e) => {
            k.name = e.target.value.trim() || 'Key';
            saveStoredKeys(keys);
          }
        });
        const last4 = k.key.length >= 4 ? k.key.slice(-4) : k.key;
        const keyMask = h('span', { className: 'yt-key-mask' }, `••••${last4}`);
        const delBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-del-btn',
            onclick: () => {
              const idx = keys.indexOf(k);
              if (idx !== -1) {
                keys.splice(idx, 1);
                saveStoredKeys(keys);
                renderKeys();
              }
            }
          },
          'Delete'
        );
        row.appendChild(nameInput);
        row.appendChild(keyMask);
        row.appendChild(delBtn);
        keysList.appendChild(row);
      }
    }
    renderKeys();
    keysSec.appendChild(keysList);

    const form = h('div', { className: 'yt-add-key-form', style: 'border-top:none;padding-top:4px;' });
    const nicknameInput = h('input', {
      className: 'yt-input',
      placeholder: 'Key Nickname (e.g. Work or Free Tier)',
      value: ''
    });
    const keyInput = h('input', {
      className: 'yt-input',
      type: 'password',
      placeholder: 'AIzaSy...'
    });
    const addBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn',
        onclick: () => {
          const rawKey = keyInput.value.trim();
          if (!rawKey) return;
          const name = nicknameInput.value.trim() || `Key ${getStoredKeys().length + 1}`;
          const keys = getStoredKeys();
          keys.push({
            id: 'k_' + Math.random().toString(36).slice(2, 8),
            name: name,
            key: rawKey
          });
          saveStoredKeys(keys);
          nicknameInput.value = '';
          keyInput.value = '';
          renderKeys();
        }
      },
      'Add Key'
    );
    form.appendChild(nicknameInput);
    form.appendChild(keyInput);
    form.appendChild(addBtn);
    keysSec.appendChild(form);

    // Custom Models Manager
    keysSec.appendChild(h('div', { className: 'yt-settings-group-title', style: 'margin-top:6px;' }, 'Custom Gemini Models'));
    const customList = h('div', { className: 'yt-keys-list' });
    function renderCustomModels() {
      clearEl(customList);
      const list = getCustomModels();
      if (list.length === 0) {
        customList.appendChild(h('div', { className: 'yt-no-keys' }, 'No custom model IDs added.'));
        return;
      }
      for (const mid of list) {
        const cRow = h('div', { className: 'yt-key-row' });
        cRow.appendChild(h('span', { className: 'yt-setting-label' }, mid));
        cRow.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: 'yt-sec-btn yt-del-btn',
              onclick: () => {
                removeCustomModel(mid);
                renderCustomModels();
                populateSummaryModelSel();
              }
            },
            'Remove'
          )
        );
        customList.appendChild(cRow);
      }
    }
    renderCustomModels();
    keysSec.appendChild(customList);

    const addCustomRow = h('div', { className: 'yt-key-row' });
    const customModelInput = h('input', {
      type: 'text',
      className: 'yt-input yt-custom-model-input',
      style: 'flex:1;',
      placeholder: 'Custom free model ID (e.g. gemini-3.8-flash)'
    });
    const addCustomBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-add-custom-model-btn',
        onclick: () => {
          const val = customModelInput.value.trim();
          if (!val) return;
          addCustomModel(val);
          customModelInput.value = '';
          renderCustomModels();
          populateSummaryModelSel();
        }
      },
      'Add Model'
    );
    addCustomRow.appendChild(customModelInput);
    addCustomRow.appendChild(addCustomBtn);
    keysSec.appendChild(addCustomRow);

    const maintRow = h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px;' });
    maintRow.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-refresh-models-btn',
          onclick: async () => {
            const keys = getStoredKeys();
            if (!keys.length) {
              showGlobalToast('Add an API key first to check models');
              return;
            }
            showGlobalToast('Refreshing Gemini model availability...');
            for (const k of keys) {
              await checkModelsForKey(k, true);
            }
            if (maximizedWindow) maximizedWindow.renderAll();
            showGlobalToast('Gemini model availability updated.');
          }
        },
        'Refresh Model Availability'
      )
    );
    keysSec.appendChild(maintRow);

    // Export & Import Settings
    const transferCard = h('div', {
      className: 'yt-settings-transfer-card',
      'data-setting': 'settings-transfer-card'
    });
    transferCardEl = transferCard;
    transferCard.appendChild(
      h('div', { className: 'yt-settings-group-title', style: 'margin-top:4px;' }, 'Export & Import Settings')
    );
    transferCard.appendChild(
      h(
        'div',
        { className: 'yt-dialog-info', style: 'margin:0;' },
        'Export appearance, summary, title, podcast, and TTS preferences to JSON or import them from a backup.'
      )
    );

    const includeKeysStateRow = makeToggleRow(
      'Include API keys in export (off by default)',
      false,
      'yt-export-include-keys-checkbox',
      'Include API keys in export',
      (checked) => {
        includeKeysWarning.style.display = checked ? 'block' : 'none';
      }
    );
    const includeKeysCb = includeKeysStateRow.cb;
    includeKeysCb.setAttribute('data-setting', 'export-include-keys');
    transferCard.appendChild(includeKeysStateRow.row);

    const includeKeysWarning = h(
      'div',
      {
        className: 'yt-export-keys-warning',
        style: 'display:none;'
      },
      'Warning: Exported JSON will include your Gemini API keys in plaintext. Store it safely.'
    );
    transferCard.appendChild(includeKeysWarning);

    const transferBtnsRow = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' });
    const transferStatusEl = h('div', {
      className: 'yt-settings-transfer-status',
      'data-testid': 'settings-transfer-status',
      role: 'status',
      style: 'display:none;'
    });
    function setTransferStatus(kind, msg) {
      transferStatusEl.textContent = msg;
      transferStatusEl.classList.toggle('is-error', kind === 'error');
      transferStatusEl.style.display = msg ? 'block' : 'none';
    }

    const exportJsonBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn yt-export-settings-btn',
        'data-setting': 'export-settings-btn',
        onclick: () => {
          const includeKeys = Boolean(includeKeysCb.checked);
          const payload = exportUserscriptSettings({ includeApiKeys: includeKeys });
          const jsonText = JSON.stringify(payload, null, 2);
          const dateStamp = new Date().toISOString().slice(0, 10);
          const filename = `youtube-feed-summariser-settings-${dateStamp}.json`;
          try {
            const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const dl = h('a', { href: url, download: filename, style: 'display:none;' });
            document.body.appendChild(dl);
            dl.click();
            dl.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            const keyNote = payload.includesApiKeys
              ? `${payload.apiKeys?.length || 0} API key(s) included`
              : 'API keys excluded';
            setTransferStatus('success', `Exported ${filename} (${keyNote}).`);
            showGlobalToast(`Settings exported (${keyNote})`);
          } catch (_) {
            setTransferStatus('error', 'Failed to export settings file.');
          }
        }
      },
      'Export Settings (.json)'
    );

    const copyJsonBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-copy-settings-btn',
        'data-setting': 'copy-settings-btn',
        onclick: async () => {
          const includeKeys = Boolean(includeKeysCb.checked);
          const payload = exportUserscriptSettings({ includeApiKeys: includeKeys });
          const jsonText = JSON.stringify(payload, null, 2);
          const copied = await copyTextSafely(jsonText);
          if (copied) {
            const keyNote = payload.includesApiKeys
              ? `${payload.apiKeys?.length || 0} API key(s) included`
              : 'API keys excluded';
            setTransferStatus('success', `Copied settings JSON to clipboard (${keyNote}).`);
            showGlobalToast('Settings JSON copied');
          } else {
            setTransferStatus('error', 'Clipboard blocked; use Export Settings (.json) instead.');
          }
        }
      },
      'Copy JSON'
    );

