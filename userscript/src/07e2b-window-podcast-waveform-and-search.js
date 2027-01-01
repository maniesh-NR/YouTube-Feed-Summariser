      // Multi-speaker Waveform Visualizer Studio with Presets
      const waveformPreset = typeof getPodcastWaveformPreset === 'function'
        ? getPodcastWaveformPreset()
        : 'bars';

      const waveformWrap = h('div', { className: 'yt-podcast-waveform-studio', 'data-testid': 'podcast-waveform-studio' });
      const waveformHeader = h('div', { className: 'yt-podcast-waveform-header' });
      const waveformTitle = h('span', { className: 'yt-podcast-waveform-title' }, 'Multi-Speaker Audio Visualizer');
      const presetButtonsWrap = h('div', { className: 'yt-podcast-waveform-presets', 'data-testid': 'podcast-waveform-presets' });

      (Array.isArray(PODCAST_WAVEFORM_PRESET_LIST)
        ? PODCAST_WAVEFORM_PRESET_LIST
        : Object.values(PODCAST_WAVEFORM_PRESETS || {})
      ).forEach((preset) => {
        const isPresetActive = preset.id === waveformPreset;
        const btn = h(
          'button',
          {
            type: 'button',
            className: `yt-podcast-preset-btn ${isPresetActive ? 'active' : ''}`,
            'data-preset': preset.id,
            'aria-pressed': isPresetActive ? 'true' : 'false',
            title: `${preset.label}: ${preset.description}`,
            onclick: () => {
              if (typeof setPodcastWaveformPreset === 'function') {
                setPodcastWaveformPreset(preset.id);
              }
              this.renderBody();
            }
          },
          preset.label
        );
        presetButtonsWrap.appendChild(btn);
      });
      waveformHeader.appendChild(waveformTitle);
      waveformHeader.appendChild(presetButtonsWrap);
      waveformWrap.appendChild(waveformHeader);

      const canvasGrid = h('div', { className: 'yt-podcast-waveform-channels' });
      const hostsToRender = Array.isArray(this.podcastHosts) && this.podcastHosts.length > 0
        ? this.podcastHosts
        : buildDefaultPodcastHosts(this.podcastHostCount);

      const canvasList = [];
      hostsToRender.forEach((host, hostIdx) => {
        const isSpeaking = this.podcastStatus === 'playing' && curTurn && curTurn.speaker === host.name;
        const channelRow = h(
          'div',
          {
            className: `yt-podcast-speaker-channel ${isSpeaking ? 'yt-channel-speaking' : ''}`,
            style: `border-left: 3px solid ${host.color};`
          },
          h('span', { className: 'yt-podcast-channel-name', style: `color:${host.color};` }, host.name),
          h('span', { className: 'yt-podcast-channel-role' }, host.role)
        );
        const cv = h('canvas', {
          className: 'yt-speaker-waveform-canvas',
          width: '260',
          height: '24',
          'data-speaker': host.name
        });
        channelRow.appendChild(cv);
        canvasGrid.appendChild(channelRow);
        canvasList.push({ canvas: cv, host, isSpeaking, hostIdx });
      });
      waveformWrap.appendChild(canvasGrid);
      playerCard.appendChild(waveformWrap);

      // Render initial canvas frames
      requestAnimationFrame(() => {
        const isPlaying = this.podcastStatus === 'playing';
        const presetMeta = (typeof PODCAST_WAVEFORM_PRESETS === 'object' && PODCAST_WAVEFORM_PRESETS?.[waveformPreset]) || { barCount: 16 };
        const speakerTracks = canvasList.map(({ host, isSpeaking, hostIdx }) => ({
          speakerId: host.id || `host_${hostIdx}`,
          name: host.name,
          voiceName: host.voiceName,
          color: host.color || '#38bdf8',
          pitch: host.pitch || 1.0,
          isSpeaking
        }));
        const waveResults = typeof computeMultiSpeakerWaveformAmplitudes === 'function'
          ? computeMultiSpeakerWaveformAmplitudes({
              speakers: speakerTracks,
              isPlaying,
              playbackRate: this.podcastRate || 1.0,
              timestamp: Date.now(),
              barCount: presetMeta.barCount || 16
            })
          : [];
        canvasList.forEach(({ canvas, host, isSpeaking, hostIdx }) => {
          const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
          if (ctx && typeof renderMultiSpeakerWaveformPresetCanvas === 'function') {
            const res = waveResults[hostIdx] || { amplitudes: new Array(presetMeta.barCount || 16).fill(0.08) };
            renderMultiSpeakerWaveformPresetCanvas({
              ctx,
              width: canvas.width || 260,
              height: canvas.height || 24,
              preset: waveformPreset,
              amplitudes: res.amplitudes,
              isSpeaking,
              isPlaying,
              baseColor: host.color || '#38bdf8',
              idleColor: 'rgba(148, 163, 184, 0.22)'
            });
          }
        });
      });

      wrap.appendChild(playerCard);

      // 3. NotebookLM-Style "Join / Ask Hosts" Interactive Bar (Text + Voice)
      const qaBar = h('div', { className: 'yt-podcast-qa-bar' });
      const qaInput = h('input', {
        type: 'text',
        className: 'yt-podcast-qa-input',
        value: this.podcastQaDraft || '',
        placeholder: 'Ask or interrupt the hosts (type or use mic)…',
        'aria-label': 'Ask or interrupt the podcast hosts',
        disabled: this.podcastInteracting,
        oninput: (e) => {
          this.podcastQaDraft = e.target.value;
        },
        onkeydown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this.submitPodcastInteraction(qaInput.value, { isVoice: false });
          }
        }
      });
      const podVoiceCap = resolveVoiceInputCapability({
        engine: getVoiceInputEngine(),
        hasSpeechRecognition: Boolean(getSpeechRecognitionConstructor())
      });
      const micBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-composer-mic-btn yt-podcast-mic-btn ${this._podcastListening ? 'yt-mic-recording' : ''} ${!podVoiceCap.available ? 'yt-mic-unavailable' : ''}`,
          title: this._podcastListening ? 'Listening to your question… Click to stop' : podVoiceCap.buttonTitle,
          'aria-label': 'Voice question to podcast hosts',
          'aria-disabled': !podVoiceCap.available ? 'true' : 'false',
          'data-voice-available': podVoiceCap.available ? 'true' : 'false',
          'data-voice-reason': podVoiceCap.reason,
          disabled: this.podcastInteracting,
          onclick: () => this.togglePodcastVoiceInput(micBtn, qaInput)
        },
        iconMic(14)
      );
      const askBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-primary-btn yt-podcast-ask-btn',
          disabled: this.podcastInteracting,
          onclick: () => this.submitPodcastInteraction(qaInput.value, { isVoice: false })
        },
        this.podcastInteracting ? 'Hosts replying…' : 'Ask Hosts'
      );
      qaBar.appendChild(qaInput);
      qaBar.appendChild(micBtn);
      qaBar.appendChild(askBtn);
      wrap.appendChild(qaBar);

      return this.buildPodcastSearchAndDialogueSection(wrap, ep, curIdx);
    }

