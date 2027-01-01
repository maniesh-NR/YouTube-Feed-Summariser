    buildPodcastStudioView() {
      const wrap = h('div', { className: 'yt-podcast-studio' });
      const resolvedSummary = this.getResolvedSummaryForPodcast();

      // 1. Setup & Host Configuration Card
      const setupCard = h('div', { className: 'yt-podcast-setup-card' });
      const setupTop = h('div', { className: 'yt-podcast-setup-top' });
      const heading = h(
        'div',
        { className: 'yt-podcast-heading' },
        h('div', { className: 'yt-podcast-title' }, 'Audio Overview · Interactive Podcast'),
        h(
          'div',
          { className: 'yt-podcast-subtitle' },
          resolvedSummary
            ? `Grounded in summary (${this.podcastHostCount} AI hosts · Ask via text or voice)`
            : 'Generate a video summary first, or click below to summarize & create your podcast.'
        )
      );

      const hostControls = h('div', { className: 'yt-podcast-host-controls' });
      hostControls.appendChild(h('label', { className: 'yt-podcast-host-label', for: `yt-pod-hosts-${this.videoId}` }, 'Hosts:'));

      const minusBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-podcast-count-btn yt-podcast-count-minus',
          title: 'Decrease number of hosts',
          disabled: this.podcastHostCount <= 2 || this.podcastGenerating,
          onclick: () => this.setPodcastHostCount(this.podcastHostCount - 1)
        },
        '−'
      );

      const countSel = h(
        'select',
        {
          id: `yt-pod-hosts-${this.videoId}`,
          className: 'yt-select yt-podcast-host-count-select',
          'aria-label': 'Number of podcast hosts',
          disabled: this.podcastGenerating,
          onchange: (e) => this.setPodcastHostCount(e.target.value)
        },
        ...[2, 3, 4, 5, 6].map((n) =>
          h('option', { value: String(n), selected: this.podcastHostCount === n }, `${n} Hosts`)
        )
      );

      const plusBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-sec-btn yt-podcast-count-btn yt-podcast-count-plus',
          title: 'Increase number of hosts',
          disabled: this.podcastHostCount >= (CONFIG.podcastMaxHosts || 6) || this.podcastGenerating,
          onclick: () => this.setPodcastHostCount(this.podcastHostCount + 1)
        },
        '+'
      );

      const genBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-primary-btn yt-podcast-generate-btn',
          disabled: this.podcastGenerating,
          onclick: () => this.generatePodcastFromSummary()
        },
        this.podcastGenerating
          ? 'Generating Podcast…'
          : !resolvedSummary
          ? 'Summarize & Generate Podcast'
          : this.podcastEpisode
          ? 'Regenerate Podcast'
          : 'Generate Podcast'
      );

      hostControls.appendChild(minusBtn);
      hostControls.appendChild(countSel);
      hostControls.appendChild(plusBtn);
      hostControls.appendChild(genBtn);
      setupTop.appendChild(heading);
      setupTop.appendChild(hostControls);
      setupCard.appendChild(setupTop);

      // Host Roster Grid
      const rosterGrid = h('div', { className: 'yt-podcast-hosts-grid' });
      this.podcastHosts.forEach((host, idx) => {
        const chip = h(
          'div',
          {
            className: 'yt-podcast-host-card',
            'data-host-name': host.name
          },
          h(
            'span',
            {
              className: 'yt-podcast-host-avatar',
              style: `background:${host.color}22;color:${host.color};border-color:${host.color}55;`
            },
            host.name.slice(0, 1).toUpperCase()
          ),
          h(
            'div',
            { className: 'yt-podcast-host-meta' },
            h('input', {
              type: 'text',
              className: 'yt-podcast-host-name-input',
              value: host.name,
              'aria-label': `Host ${idx + 1} name`,
              onchange: (e) => this.updatePodcastHostField(idx, 'name', e.target.value)
            }),
            h(
              'select',
              {
                className: 'yt-select yt-podcast-host-role-select',
                'aria-label': `${host.name} role`,
                title: 'Host role persona',
                onchange: (e) => this.updatePodcastHostField(idx, 'role', e.target.value)
              },
              ...(Array.isArray(PODCAST_HOST_ROLE_PRESETS) ? PODCAST_HOST_ROLE_PRESETS : ['Host', 'Analyst', 'Guest']).map((r) =>
                h('option', { value: r, selected: host.role === r }, r)
              )
            )
          ),
          h(
            'div',
            { className: 'yt-podcast-host-voice-controls' },
            h(
              'select',
              {
                className: 'yt-select yt-podcast-host-voice-select',
                'aria-label': `${host.name} voice`,
                title: 'Voice persona',
                onchange: (e) => this.updatePodcastHostField(idx, 'voiceName', e.target.value)
              },
              ...CONFIG.aiVoices.map((v) =>
                h('option', { value: v.voiceName, selected: host.voiceName === v.voiceName }, v.voiceName)
              )
            ),
            h(
              'select',
              {
                className: 'yt-select yt-podcast-host-pitch-select',
                'aria-label': `${host.name} voice pitch`,
                title: 'Voice pitch',
                onchange: (e) => this.updatePodcastHostField(idx, 'pitch', parseFloat(e.target.value))
              },
              ...(() => {
                const pitchPresets = Array.isArray(PODCAST_VOICE_PITCH_PRESETS) ? PODCAST_VOICE_PITCH_PRESETS : [
                  { pitch: 0.88, label: 'Deep (0.88x)' },
                  { pitch: 1.0, label: 'Balanced (1.00x)' },
                  { pitch: 1.08, label: 'Crisp (1.08x)' },
                  { pitch: 1.18, label: 'High (1.18x)' }
                ];
                const nearest = typeof nearestPodcastVoicePitchPreset === 'function'
                  ? nearestPodcastVoicePitchPreset(host.pitch)
                  : pitchPresets.reduce((best, cur) =>
                      Math.abs(cur.pitch - (host.pitch || 1.0)) < Math.abs(best.pitch - (host.pitch || 1.0)) ? cur : best
                    );
                return pitchPresets.map((p) =>
                  h('option', { value: String(p.pitch), selected: p.pitch === nearest.pitch }, p.label)
                );
              })()
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'yt-sec-btn yt-podcast-host-preview-btn',
                title: `Preview ${host.name}'s voice`,
                'aria-label': `Preview ${host.name}'s voice`,
                onclick: () => {
                  if (typeof window !== 'undefined' && window.speechSynthesis) {
                    try {
                      window.speechSynthesis.cancel();
                      const utt = new SpeechSynthesisUtterance(`Hi, I'm ${host.name}. Let's discuss this video.`);
                      utt.pitch = host.pitch || 1.0;
                      utt.rate = 1.0;
                      const allVoices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
                      const voice = allVoices.find((v) => v.name.toLowerCase().includes(host.voiceName.toLowerCase()));
                      if (voice) utt.voice = voice;
                      window.speechSynthesis.speak(utt);
                    } catch (_) {}
                  }
                }
              },
              iconSpeaker(14)
            )
          )
        );
        rosterGrid.appendChild(chip);
      });
      setupCard.appendChild(rosterGrid);
      wrap.appendChild(setupCard);

      if (this.podcastGenerating) {
        const loadingCard = h(
          'div',
          { className: 'yt-loading-view' },
          h('div', { className: 'yt-big-spinner' }),
          h('div', { className: 'yt-loading-text' }, `Composing ${this.podcastHostCount}-host podcast script…`)
        );
        wrap.appendChild(loadingCard);
        return wrap;
      }

      if (!this.podcastEpisode || !Array.isArray(this.podcastEpisode.turns) || this.podcastEpisode.turns.length === 0) {
        const emptyCard = h(
          'div',
          { className: 'yt-podcast-empty' },
          resolvedSummary
            ? `Choose 2 to 6 hosts above and click "Generate Podcast" to turn this video's summary into an interactive roundtable.`
            : `No summary cached for this video yet. Click "Summarize & Generate Podcast" to summarize the video and start the show.`
        );
        wrap.appendChild(emptyCard);
        return wrap;
      }

      // 2. Player Controls Card
      const ep = this.podcastEpisode;
      const curIdx = Math.max(0, Math.min(ep.turns.length - 1, this.podcastActiveTurnIdx || 0));
      const curTurn = ep.turns[curIdx];
      const playerCard = h('div', { className: 'yt-podcast-player-card' });

      const partSuffix =
        ep.totalParts > 1 && !ep.isComplete
          ? ` · Part ${ep.generatedParts || 1}/${ep.totalParts} (generating next part…)`
          : ep.totalParts > 1
            ? ` · Full summary (${ep.totalParts} parts)`
            : '';

      const playerInfo = h(
        'div',
        { className: 'yt-podcast-player-info' },
        h('div', { className: 'yt-podcast-ep-title' }, ep.title || `Podcast: ${this.title}`),
        h(
          'div',
          { className: 'yt-podcast-now-playing', 'aria-live': 'polite' },
          `Turn ${curIdx + 1} of ${ep.turns.length} · ${curTurn.speaker} (${curTurn.role})${partSuffix}`
        ),
        h(
          'div',
          {
            className: 'yt-podcast-gen-badge',
            style: ep.totalParts > 1 && !ep.isComplete ? 'display:inline-flex;' : 'display:none;'
          },
          ep.totalParts > 1 && !ep.isComplete
            ? `Live: Part ${ep.generatedParts || 1} of ${ep.totalParts} ready`
            : ''
        )
      );

      const controlsRow = h('div', { className: 'yt-podcast-player-controls' });
      const prevBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-tts-btn yt-podcast-prev-btn',
          title: 'Previous speaker turn',
          onclick: () => this.stepPodcastTurn(-1)
        },
        iconRewind(14),
        h('span', {}, 'Prev')
      );
      const playBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-tts-btn yt-podcast-play-btn ${this.podcastStatus === 'playing' ? 'active' : ''}`,
          onclick: () => this.togglePodcastPlayback()
        },
        this.podcastStatus === 'playing' ? iconPause(14) : iconPlay(14),
        h('span', {}, this.podcastStatus === 'playing' ? 'Pause' : this.podcastStatus === 'paused' ? 'Resume' : 'Play Episode')
      );
      const nextBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-tts-btn yt-podcast-next-btn',
          title: 'Next speaker turn',
          onclick: () => this.stepPodcastTurn(1)
        },
        iconSkip(14),
        h('span', {}, 'Next')
      );
      const stopBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-tts-btn yt-podcast-stop-btn',
          title: 'Stop podcast playback',
          onclick: () => this.stopPodcastPlayback()
        },
        iconStop(14)
      );
      const speedSel = h(
        'select',
        {
          className: 'yt-select yt-podcast-speed-select',
          'aria-label': 'Podcast playback speed',
          onchange: (e) => {
            this.podcastRate = parseFloat(e.target.value) || 1.0;
            if (this.podcastAudioEl) this.podcastAudioEl.playbackRate = this.podcastRate;
          }
        },
        ...[0.75, 1.0, 1.25, 1.5, 2.0].map((r) =>
          h('option', { value: String(r), selected: Math.abs((this.podcastRate || 1) - r) < 0.05 }, `${r}x`)
        )
      );

      const exportBar = h(
        'div',
        { className: 'yt-podcast-export-bar', role: 'group', 'aria-label': 'Export podcast script' },
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-podcast-export-btn',
            title: 'Copy full podcast script as Markdown',
            'aria-label': 'Copy podcast script as Markdown',
            onclick: () => this.exportPodcastScript('copy')
          },
          'Copy'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-podcast-export-btn',
            title: 'Download podcast script as Markdown (.md)',
            'aria-label': 'Download podcast script as Markdown',
            onclick: () => this.exportPodcastScript('md')
          },
          '.md'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'yt-sec-btn yt-podcast-export-btn',
            title: 'Download podcast episode as JSON (.json)',
            'aria-label': 'Download podcast episode as JSON',
            onclick: () => this.exportPodcastScript('json')
          },
          '.json'
        )
      );

      controlsRow.appendChild(prevBtn);
      controlsRow.appendChild(playBtn);
      controlsRow.appendChild(nextBtn);
      controlsRow.appendChild(stopBtn);
      controlsRow.appendChild(speedSel);
      controlsRow.appendChild(exportBar);
      playerCard.appendChild(playerInfo);
      playerCard.appendChild(controlsRow);
