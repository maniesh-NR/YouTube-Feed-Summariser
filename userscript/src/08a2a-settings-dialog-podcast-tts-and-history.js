    // --- SECTION 4: PODCAST GENERATION ---
    const podSec = makeSection('podcast', 'Podcast Generation');

    const podCountRow = h('div', { className: 'yt-key-row' });
    podCountRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Podcast Host Count'));
    const podCountSel = h(
      'select',
      {
        className: 'yt-select yt-podcast-host-count-select',
        'aria-label': 'Default Podcast Host Count',
        onchange: (e) => {
          const nextCnt = setDefaultPodcastHostCount(Number(e.target.value));
          const updatedRoster = buildDefaultPodcastHosts(nextCnt, getDefaultPodcastHostsConfig());
          setDefaultPodcastHostsConfig(updatedRoster);
          renderHostRoster();
        }
      },
      ...[2, 3, 4, 5, 6].map((n) => h('option', { value: String(n) }, `${n} Hosts`))
    );
    podCountSel.value = String(getDefaultPodcastHostCount());
    podCountRow.appendChild(podCountSel);
    podSec.appendChild(podCountRow);

    const podSynthRow = h('div', { className: 'yt-key-row' });
    podSynthRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Podcast Audio Synthesis Engine'));
    const podSynthSel = h(
      'select',
      {
        className: 'yt-select yt-podcast-synth-select',
        'aria-label': 'Podcast Audio Synthesis Engine',
        onchange: (e) => setPodcastSynthesisMode(e.target.value)
      },
      h('option', { value: 'gemini_tts' }, 'Gemini Multi-Speaker TTS Audio (with Web Speech fallback)'),
      h('option', { value: 'webspeech' }, 'Browser Web Speech API (Instant Offline)')
    );
    podSynthSel.value = getPodcastSynthesisMode();
    podSynthRow.appendChild(podSynthSel);
    podSec.appendChild(podSynthRow);

    const podRateRow = h('div', { className: 'yt-key-row' });
    const podRateVal = h('span', { className: 'yt-setting-val' }, `${getPodcastDefaultRate().toFixed(2)}x`);
    podRateRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Podcast Playback Speed'));
    const podRateRange = h('input', {
      type: 'range',
      min: '0.75',
      max: '2.0',
      step: '0.05',
      value: String(getPodcastDefaultRate()),
      className: 'yt-setting-range yt-podcast-rate-range',
      'aria-label': 'Default Podcast Playback Speed',
      oninput: (e) => {
        const saved = setPodcastDefaultRate(Number(e.target.value));
        podRateVal.textContent = `${saved.toFixed(2)}x`;
      }
    });
    podRateRow.appendChild(podRateRange);
    podRateRow.appendChild(podRateVal);
    podSec.appendChild(podRateRow);

    const hostRosterWrap = h('div', { className: 'yt-settings-host-grid' });
    function renderHostRoster() {
      clearEl(hostRosterWrap);
      const roster = getDefaultPodcastHostsConfig();
      roster.forEach((hostItem, idx) => {
        const hRow = h('div', { className: 'yt-key-row' });
        hRow.appendChild(h('span', { className: 'yt-setting-val', style: 'text-align:left;min-width:52px;' }, `Host ${idx + 1}`));
        const nameIn = h('input', {
          type: 'text',
          className: 'yt-input',
          style: 'flex:1;',
          value: hostItem.name,
          'aria-label': `Podcast Host ${idx + 1} Name`,
          onchange: (e) => {
            const cur = getDefaultPodcastHostsConfig();
            cur[idx] = Object.assign({}, cur[idx], { name: e.target.value.trim() || hostItem.name });
            setDefaultPodcastHostsConfig(cur);
          }
        });
        const vSel = h(
          'select',
          {
            className: 'yt-select',
            'aria-label': `Podcast Host ${idx + 1} Voice`,
            onchange: (e) => {
              const cur = getDefaultPodcastHostsConfig();
              cur[idx] = Object.assign({}, cur[idx], { voiceName: e.target.value });
              setDefaultPodcastHostsConfig(cur);
            }
          },
          ...['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].map((v) => h('option', { value: v }, v))
        );
        vSel.value = hostItem.voiceName;
        hRow.appendChild(nameIn);
        hRow.appendChild(vSel);
        hostRosterWrap.appendChild(hRow);
      });
    }
    renderHostRoster();
    podSec.appendChild(hostRosterWrap);
    podSec.appendChild(
      makeToggleRow(
        'Continue Podcast & TTS audio when summary window is minimized',
        getContinueAudioOnMinimize(),
        'yt-continue-audio-minimize-checkbox yt-podcast-continue-minimize-checkbox',
        'Continue audio when window is minimized (Podcast)',
        (checked) => setContinueAudioOnMinimize(checked)
      ).row
    );

    // --- SECTION 5: TRANSCRIPTION & TTS ---
    const ttsSec = makeSection('transcript_tts', 'Transcription, Voice Input & TTS');

    ttsSec.appendChild(
      makeToggleRow(
        'Continue TTS & Podcast audio when summary window is minimized',
        getContinueAudioOnMinimize(),
        'yt-continue-audio-minimize-checkbox yt-tts-continue-minimize-checkbox',
        'Continue audio when window is minimized (TTS)',
        (checked) => setContinueAudioOnMinimize(checked)
      ).row
    );
    ttsSec.appendChild(
      makeToggleRow(
        'Follow-Along Lock (auto-scroll active transcript line during playback)',
        getFollowAlongLock(),
        'yt-follow-along-setting-checkbox',
        'Follow-Along Lock',
        (checked) => setFollowAlongLock(checked)
      ).row
    );
    ttsSec.appendChild(
      makeToggleRow(
        'Skip Silence & Non-Speech Cue Brackets ([Music], [Applause])',
        globalOpts.skipSilence !== false,
        'yt-skip-silence-setting-checkbox',
        'Skip Silence',
        (checked) => updateGlobalOpt({ skipSilence: checked })
      ).row
    );

    const transcribeModelRow = h('div', { className: 'yt-key-row' });
    transcribeModelRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Transcribe & Audio Model'));
    const transcribeModelSel = h(
      'select',
      {
        className: 'yt-select yt-transcribe-model-select',
        'aria-label': 'Default Transcribe Model',
        onchange: (e) => setTranscribeModel(e.target.value)
      },
      ...CONFIG.transcribeModels.map((m) => h('option', { value: m }, m))
    );
    transcribeModelSel.value = getTranscribeModel();
    transcribeModelRow.appendChild(transcribeModelSel);
    ttsSec.appendChild(transcribeModelRow);

    ttsSec.appendChild(
      makeToggleRow(
        'Generate Translated Transcript by default (uses gemini-3.5-live-translate-preview / free translate)',
        getTranslatedTranscriptEnabled(),
        'yt-translated-transcript-setting-checkbox',
        'Default Translated Transcript',
        (checked) => setTranslatedTranscriptEnabled(checked)
      ).row
    );

    const voiceEngRow = h('div', { className: 'yt-key-row' });
    voiceEngRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Voice Question Input Engine'));
    const voiceCapNote = h('div', { className: 'yt-dialog-info yt-voice-engine-note', style: 'margin:0;' });
    const updateVoiceCapNote = (eng) => {
      const cap = resolveVoiceInputCapability({
        engine: eng,
        hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
      });
      voiceCapNote.textContent = cap.available
        ? 'Browser Web Speech Recognition is available in this browser.'
        : cap.message;
    };
    const voiceEngSel = h(
      'select',
      {
        className: 'yt-select yt-voice-engine-select',
        'aria-label': 'Voice Question Input Engine',
        onchange: (e) => {
          const nextEng = setVoiceInputEngine(e.target.value);
          updateVoiceCapNote(nextEng);
        }
      },
      h('option', { value: 'browser' }, 'Browser Web Speech Recognition'),
      h('option', { value: 'gemini' }, 'Gemini Audio Transcribe (Not yet implemented)')
    );
    voiceEngSel.value = getVoiceInputEngine();
    updateVoiceCapNote(voiceEngSel.value);
    voiceEngRow.appendChild(voiceEngSel);
    ttsSec.appendChild(voiceEngRow);
    ttsSec.appendChild(voiceCapNote);

    const ttsModelRow = h('div', { className: 'yt-key-row' });
    ttsModelRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default Natural AI TTS Model'));
    const ttsModelSel = h(
      'select',
      {
        className: 'yt-select yt-tts-model-select',
        'aria-label': 'Default Natural AI TTS Model',
        onchange: (e) => setSelectedTtsModel(e.target.value)
      },
      ...CONFIG.ttsModels.map((m) => h('option', { value: m }, m))
    );
    ttsModelSel.value = getSelectedTtsModel();
    ttsModelRow.appendChild(ttsModelSel);
    ttsSec.appendChild(ttsModelRow);

    const ttsVoiceRow = h('div', { className: 'yt-key-row' });
    ttsVoiceRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Voice'));
    const ttsVoiceSel = h('select', {
      className: 'yt-select yt-default-tts-voice-select',
      'aria-label': 'Default TTS Voice',
      onchange: (e) => setLastTtsVoice(e.target.value)
    });
    function populateSettingsTtsVoiceSel() {
      const prev = ttsVoiceSel.value || getLastTtsVoice();
      clearEl(ttsVoiceSel);
      const aiGroup = h('optgroup', { label: 'Gemini Neural Voices' });
      for (const v of CONFIG.aiVoices) {
        aiGroup.appendChild(h('option', { value: v.id }, v.name));
      }
      ttsVoiceSel.appendChild(aiGroup);
      const customProfiles = getCustomVoiceProfiles();
      if (customProfiles.length > 0) {
        const designGroup = h('optgroup', { label: 'Voice Design Studio Profiles' });
        for (const prof of customProfiles) {
          designGroup.appendChild(h('option', { value: prof.id }, `${prof.name} (${prof.baseVoiceName})`));
        }
        ttsVoiceSel.appendChild(designGroup);
      }
      try {
        const rawVoices = typeof window !== 'undefined' && window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
        const ranked = rankBrowserSpeechVoices(rawVoices, getTranslateTargetLang());
        if (ranked.length > 0) {
          const bGroup = h('optgroup', { label: 'Browser Voices (Ranked)' });
          for (const bv of ranked.slice(0, 12)) {
            bGroup.appendChild(h('option', { value: bv.name }, `${bv.name} (${bv.lang})`));
          }
          ttsVoiceSel.appendChild(bGroup);
        }
      } catch (_) {}
      ttsVoiceSel.value = prev || getLastTtsVoice();
      if (!ttsVoiceSel.value) ttsVoiceSel.value = CONFIG.defaultTtsVoice;
    }
    populateSettingsTtsVoiceSel();
    ttsVoiceRow.appendChild(ttsVoiceSel);
    ttsSec.appendChild(ttsVoiceRow);

    // Voice Design Studio (AI Studio Voice Design custom style prompts)
    const vdCard = h('div', { className: 'yt-voice-design-card' });
    vdCard.appendChild(
      h('div', { className: 'yt-settings-group-title' }, 'Voice Design Studio (Natural Style Profiles)')
    );
    const vdListEl = h('div', { className: 'yt-voice-design-list' });
    function renderVoiceDesignList() {
      clearEl(vdListEl);
      const profiles = getCustomVoiceProfiles();
      if (profiles.length === 0) {
        vdListEl.appendChild(
          h('div', { className: 'yt-no-keys' }, 'No custom voice design profiles yet. Create one below:')
        );
        return;
      }
      for (const prof of profiles) {
        const row = h('div', { className: 'yt-key-row yt-voice-design-item' });
        const info = h(
          'div',
          { style: 'flex:1;min-width:0;' },
          h('div', { className: 'yt-setting-label' }, `${prof.name} (${prof.baseVoiceName})`),
          h('div', { className: 'yt-dialog-info', style: 'margin:0;' }, prof.stylePrompt)
        );
        const useBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-vd-use-btn',
            onclick: () => {
              setLastTtsVoice(prof.id);
              populateSettingsTtsVoiceSel();
              ttsVoiceSel.value = prof.id;
              showGlobalToast(`Selected Voice Design "${prof.name}"`);
            }
          },
          'Use'
        );
        const delBtn = h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-del-btn yt-vd-del-btn',
            onclick: () => {
              const remaining = getCustomVoiceProfiles().filter((p) => p.id !== prof.id);
              setCustomVoiceProfiles(remaining);
              if (getLastTtsVoice() === prof.id) setLastTtsVoice(CONFIG.defaultTtsVoice);
              populateSettingsTtsVoiceSel();
              renderVoiceDesignList();
            }
          },
          'Delete'
        );
        row.appendChild(info);
        row.appendChild(useBtn);
        row.appendChild(delBtn);
        vdListEl.appendChild(row);
      }
    }
    renderVoiceDesignList();
    vdCard.appendChild(vdListEl);

    const vdForm = h('div', { className: 'yt-voice-design-form yt-key-row', style: 'flex-wrap:wrap;gap:6px;' });
    const vdNameInput = h('input', {
      type: 'text',
      className: 'yt-input yt-vd-name-input',
      style: 'flex:1;min-width:130px;',
      placeholder: 'Profile name (e.g. Documentary)',
      'aria-label': 'Voice Design Profile Name'
    });
    const vdBaseSel = h(
      'select',
      { className: 'yt-select yt-vd-base-select', 'aria-label': 'Voice Design Base Voice' },
      ...['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].map((v) => h('option', { value: v }, v))
    );
    const vdStyleInput = h('input', {
      type: 'text',
      className: 'yt-input yt-vd-style-input',
      style: 'flex:2;min-width:190px;',
      placeholder: 'Voice direction (e.g. Warm calm narrator with clear articulation)',
      'aria-label': 'Voice Design Style Prompt'
    });
    const vdAddBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-primary-btn yt-vd-add-btn',
        onclick: () => {
          const name = vdNameInput.value.trim();
          const stylePrompt = vdStyleInput.value.trim();
          if (!name || !stylePrompt) {
            showGlobalToast('Enter a voice profile name and style direction');
            return;
          }
          const nextList = [
            ...getCustomVoiceProfiles(),
            {
              id: '',
              name,
              baseVoiceName: vdBaseSel.value || 'Kore',
              stylePrompt
            }
          ];
          const saved = setCustomVoiceProfiles(nextList);
          vdNameInput.value = '';
          vdStyleInput.value = '';
          populateSettingsTtsVoiceSel();
          renderVoiceDesignList();
          const created = saved[saved.length - 1];
          if (created) {
            setLastTtsVoice(created.id);
            ttsVoiceSel.value = created.id;
          }
          showGlobalToast(`Saved Voice Design profile "${name}"`);
        }
      },
      'Save Profile'
    );
    vdForm.appendChild(vdNameInput);
    vdForm.appendChild(vdBaseSel);
    vdForm.appendChild(vdStyleInput);
    vdForm.appendChild(vdAddBtn);
    vdCard.appendChild(vdForm);
    ttsSec.appendChild(vdCard);

    const ttsRateRow = h('div', { className: 'yt-key-row' });
    const ttsRateVal = h('span', { className: 'yt-setting-val' }, `${getLastTtsRate().toFixed(2)}x`);
    ttsRateRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Speed'));
    ttsRateRow.appendChild(
      h('input', {
        type: 'range',
        min: '0.5',
        max: '2.0',
        step: '0.1',
        value: String(getLastTtsRate()),
        className: 'yt-setting-range yt-default-tts-rate-range',
        'aria-label': 'Default TTS Speed',
        oninput: (e) => {
          const val = Number(e.target.value);
          setLastTtsRate(val);
          ttsRateVal.textContent = `${val.toFixed(2)}x`;
        }
      })
    );
    ttsRateRow.appendChild(ttsRateVal);
    ttsSec.appendChild(ttsRateRow);

    const ttsPitchRow = h('div', { className: 'yt-key-row' });
    const ttsPitchVal = h('span', { className: 'yt-setting-val' }, `${getLastTtsPitch().toFixed(2)}x`);
    ttsPitchRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Pitch'));
    ttsPitchRow.appendChild(
      h('input', {
        type: 'range',
        min: '0.5',
        max: '2.0',
        step: '0.05',
        value: String(getLastTtsPitch()),
        className: 'yt-setting-range yt-default-tts-pitch-range',
        'aria-label': 'Default TTS Pitch',
        oninput: (e) => {
          const val = clampPitch(Number(e.target.value));
          setLastTtsPitch(val);
          ttsPitchVal.textContent = `${val.toFixed(2)}x`;
        }
      })
    );
    ttsPitchRow.appendChild(ttsPitchVal);
    ttsSec.appendChild(ttsPitchRow);

    const ttsVolRow = h('div', { className: 'yt-key-row' });
    const ttsVolVal = h('span', { className: 'yt-setting-val' }, `${Math.round(getLastTtsVolume() * 100)}%`);
    ttsVolRow.appendChild(h('span', { className: 'yt-setting-label' }, 'Default TTS Volume'));
    ttsVolRow.appendChild(
      h('input', {
        type: 'range',
        min: '0',
        max: '1',
        step: '0.05',
        value: String(getLastTtsVolume()),
        className: 'yt-setting-range yt-default-tts-volume-range',
        'aria-label': 'Default TTS Volume',
        oninput: (e) => {
          const val = Number(e.target.value);
          setLastTtsVolume(val);
          ttsVolVal.textContent = `${Math.round(val * 100)}%`;
        }
      })
    );
    ttsVolRow.appendChild(ttsVolVal);
    ttsSec.appendChild(ttsVolRow);

    // --- SECTION 6: HISTORY & DOCK ---
    const histSec = makeSection('history', 'History & Lower-Right Dock');

    histSec.appendChild(
      makeToggleRow(
        'Show History tab in the lower-right of the page',
        getShowHistoryBottomTab(),
        'yt-show-history-tab-checkbox',
        'Show History tab in lower-right dock',
        (checked) => setShowHistoryBottomTab(checked)
      ).row
    );

    const scopeRow = h('div', { className: 'yt-key-row' });
    scopeRow.appendChild(h('span', { className: 'yt-setting-label' }, 'History Dock Page Scope'));
    const curScope = getHistoryPageScope();
    const scopeGroup = h('div', {
      className: 'yt-app-theme-group yt-history-scope-group',
      role: 'group',
      'aria-label': 'History Dock Page Visibility Scope'
    });
    for (const opt of [
      { id: 'all_pages', label: 'Every Page' },
      { id: 'home_only', label: 'Home Feed Only' }
    ]) {
      const isAct = curScope === opt.id;
      scopeGroup.appendChild(
        h(
          'button',
          {
            type: 'button',
            className: `yt-m3-seg-btn yt-history-scope-btn ${isAct ? 'active' : ''}`,
            'data-history-scope': opt.id,
            'aria-pressed': isAct ? 'true' : 'false',
            onclick: () => setHistoryPageScope(opt.id)
          },
          opt.label
        )
      );
    }
    scopeRow.appendChild(scopeGroup);
    histSec.appendChild(scopeRow);

    const settingsRow = h('div', { className: 'yt-key-row' });
    settingsRow.appendChild(h('span', { className: 'yt-setting-label' }, 'History dock display condition'));
    const histVisSel = h(
      'select',
      {
        className: 'yt-select yt-history-visibility-select',
        'aria-label': 'History tab visibility',
        onchange: (e) => setHistoryTabVisibility(e.target.value)
      },
      h('option', { value: 'always' }, 'Always shown'),
      h('option', { value: 'with_tabs' }, 'Only with open/minimized tabs'),
      h('option', { value: 'never' }, 'Never shown')
    );
    histVisSel.value = getHistoryTabVisibility();
    settingsRow.appendChild(histVisSel);
    histSec.appendChild(settingsRow);

    const clearHistRow = h('div', { style: 'display:flex;justify-content:flex-end;' });
    const clearHistBtn = h(
      'button',
      {
        type: 'button',
        className: 'yt-sec-btn yt-del-btn yt-settings-clear-history-btn',
        onclick: async () => {
          const confirmed = await showShadowConfirmDialog({
            title: 'Clear All Saved History?',
            message: 'Clear all cached summaries? Open windows will remain.',
            confirmLabel: 'Clear All History',
            cancelLabel: 'Cancel',
            danger: true,
            triggerEl: clearHistBtn
          });
          if (!confirmed) return;
          const clearRes = clearAllCache();
          updateDockHistoryTab();
          const preservedNotes = [];
          if (clearRes.preservedOpenCount > 0) preservedNotes.push(`${clearRes.preservedOpenCount} open window(s)`);
          if (clearRes.preservedProtectedPodCount > 0) preservedNotes.push(`${clearRes.preservedProtectedPodCount} Q&A podcast(s)`);
          showGlobalToast(
            preservedNotes.length > 0
              ? `Saved summary history cleared (kept ${preservedNotes.join(' and ')}).`
              : 'Saved summary history cleared'
          );
        }
      },
      'Clear All Saved History'
    );
    clearHistRow.appendChild(clearHistBtn);
    histSec.appendChild(clearHistRow);
