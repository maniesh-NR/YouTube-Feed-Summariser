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

