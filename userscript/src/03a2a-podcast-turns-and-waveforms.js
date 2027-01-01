  function resolveSummaryWindowDisplayTitle(options = {}) {
    const aiTitle = String(options?.aiTitle || '').trim();
    const originalTitle = String(options?.originalTitle || '').trim();
    const fallbackTitle = String(options?.fallbackTitle || '').trim() || 'Video summary';
    const requested = options?.mode === 'original' ? 'original' : 'ai';
    if (requested === 'original') {
      return {
        mode: 'original',
        displayTitle: originalTitle || aiTitle || fallbackTitle,
        hasAiTitle: Boolean(aiTitle),
        hasOriginalTitle: Boolean(originalTitle)
      };
    }
    const resolvedMode = aiTitle ? 'ai' : 'original';
    return {
      mode: resolvedMode,
      displayTitle: aiTitle || originalTitle || fallbackTitle,
      hasAiTitle: Boolean(aiTitle),
      hasOriginalTitle: Boolean(originalTitle)
    };
  }

  function normalizeAutoFactCheckSetting(val) {
    return val !== false;
  }

  function normalizeFollowUpTurn(raw) {
    const rawVersions = Array.isArray(raw?.versions) ? raw.versions : [];
    const baseQuestion = String(raw?.q ?? raw?.question ?? '').trim();
    const baseAnswer = String(raw?.a ?? raw?.answer ?? '');
    const baseModel = String(raw?.model || '').trim() || 'Gemini';

    const versions =
      rawVersions.length > 0
        ? rawVersions.map((v) => ({
            question: String(v?.question ?? v?.q ?? baseQuestion).trim() || baseQuestion,
            answer: String(v?.answer ?? v?.a ?? ''),
            model: String(v?.model || baseModel).trim() || baseModel,
            ...(v?.fallbackFrom ? { fallbackFrom: String(v.fallbackFrom) } : {}),
            ...(typeof v?.createdAt === 'number' ? { createdAt: v.createdAt } : {})
          }))
        : [
            {
              question: baseQuestion,
              answer: baseAnswer,
              model: baseModel,
              ...(raw?.fallbackFrom ? { fallbackFrom: String(raw.fallbackFrom) } : {})
            }
          ];

    const rawIdx = typeof raw?.activeVersionIndex === 'number' ? Math.floor(raw.activeVersionIndex) : versions.length - 1;
    const activeVersionIndex = Math.max(0, Math.min(versions.length - 1, rawIdx));
    const active = versions[activeVersionIndex];

    return {
      q: active.question,
      a: active.answer,
      model: active.model,
      versions,
      activeVersionIndex,
      ...(raw?.starred === true ? { starred: true } : {})
    };
  }

  function normalizeFollowUpTurnsList(turns) {
    return (Array.isArray(turns) ? turns : []).map((t) => normalizeFollowUpTurn(t));
  }

  function getActiveFollowUpVersion(turn) {
    const norm = normalizeFollowUpTurn(turn);
    return norm.versions[norm.activeVersionIndex];
  }

  function appendFollowUpTurnVersion(turn, version) {
    const norm = normalizeFollowUpTurn(turn);
    const cleanVer = {
      question: String(version?.question ?? norm.q).trim() || norm.q,
      answer: String(version?.answer ?? ''),
      model: String(version?.model || norm.model).trim() || norm.model,
      ...(version?.fallbackFrom ? { fallbackFrom: String(version.fallbackFrom) } : {}),
      createdAt: typeof version?.createdAt === 'number' ? version.createdAt : Date.now()
    };
    const nextVersions = [...norm.versions, cleanVer];
    const nextIdx = nextVersions.length - 1;
    return {
      q: cleanVer.question,
      a: cleanVer.answer,
      model: cleanVer.model,
      versions: nextVersions,
      activeVersionIndex: nextIdx,
      ...(norm.starred ? { starred: true } : {})
    };
  }

  function stepFollowUpTurnVersion(turn, delta) {
    const norm = normalizeFollowUpTurn(turn);
    const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
    const nextIdx = Math.max(0, Math.min(norm.versions.length - 1, norm.activeVersionIndex + step));
    const active = norm.versions[nextIdx];
    return {
      q: active.question,
      a: active.answer,
      model: active.model,
      versions: norm.versions,
      activeVersionIndex: nextIdx,
      ...(norm.starred ? { starred: true } : {})
    };
  }

  function buildDeterministicPodcastInteractionResponse(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const query = String(options.listenerQuery || '').trim();
    const insights = extractSummaryKeyInsights(options.summaryText);
    const queryWords = query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);

    let bestInsight = insights[0] || { text: `the core takeaways from "${options.videoTitle || 'this video'}"`, timestampSec: 0 };
    let bestScore = -1;
    for (const ins of insights) {
      const low = ins.text.toLowerCase();
      let score = 0;
      for (const w of queryWords) {
        if (low.includes(w)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestInsight = ins;
      }
    }

    const uid = Date.now().toString(36);
    const userTurn = {
      id: `pod_user_${uid}`,
      speaker: 'You (Listener)',
      role: options.isVoice ? 'Voice Question' : 'Text Question',
      voiceName: 'Kore',
      pitch: 1.0,
      text: query,
      isUser: true,
      isVoiceInput: Boolean(options.isVoice),
      timestampSec: null
    };

    const lead = hosts[0];
    const partner = hosts[1] || hosts[0];
    const third = hosts.length >= 3 ? hosts[2] : null;

    const responseTurns = [
      {
        id: `pod_resp_1_${uid}`,
        speaker: lead.name,
        role: lead.role,
        voiceName: lead.voiceName,
        pitch: lead.pitch,
        text: `Great question! Pausing right here to address what you asked about "${query.slice(0, 80)}${query.length > 80 ? '…' : ''}". Based on the video summary: ${bestInsight.text}`,
        timestampSec: bestInsight.timestampSec ?? null
      },
      {
        id: `pod_resp_2_${uid}`,
        speaker: partner.name,
        role: partner.role,
        voiceName: partner.voiceName,
        pitch: partner.pitch,
        text: `Adding to that from the analytical side — this connects directly back to why this benchmark matters for the bigger picture.`,
        timestampSec: null
      }
    ];

    if (third) {
      responseTurns.push({
        id: `pod_resp_3_${uid}`,
        speaker: third.name,
        role: third.role,
        voiceName: third.voiceName,
        pitch: third.pitch,
        text: `And keep in mind the practical tradeoff here: always measure these claims against your specific workflow constraints.`,
        timestampSec: null
      });
    }

    return [userTurn, ...responseTurns];
  }

  function computeMultiSpeakerWaveformAmplitudes(options = {}) {
    const speakers = Array.isArray(options.speakers) ? options.speakers : [];
    const activeSpeakerId = String(options.activeSpeakerId || '');
    const isPlaying = Boolean(options.isPlaying);
    const barCount = Math.max(6, Math.min(32, Math.floor(options.barCount || 16)));
    const timestampMs = typeof options.timestampMs === 'number' ? options.timestampMs : Date.now();
    const t = timestampMs / 1000;

    return speakers.map((spk, spkIdx) => {
      const isSpeaking = isPlaying && spk.speakerId === activeSpeakerId;
      const amplitudes = [];

      if (!isPlaying) {
        return {
          speakerId: spk.speakerId,
          name: spk.name,
          voiceName: spk.voiceName,
          color: spk.color,
          isSpeaking: false,
          activeRatio: 0,
          amplitudes: new Array(barCount).fill(0.08)
        };
      }

      const seedPhase = (spkIdx * 1.37) % (Math.PI * 2);
      const speakerPitch = typeof spk.pitch === 'number' ? Math.max(0.6, Math.min(1.8, spk.pitch)) : 1.0;

      if (isSpeaking) {
        const primaryFreq = 3.6 * speakerPitch;
        const shimmerFreq = 7.4 * speakerPitch;
        for (let i = 0; i < barCount; i++) {
          const barRatio = i / Math.max(1, barCount - 1);
          const centerDist = Math.abs(barRatio - 0.5) * 2;
          const envelope = Math.max(0.2, 1 - centerDist * 0.45);
          const wave1 = Math.sin(t * primaryFreq + i * 0.42 + seedPhase);
          const wave2 = Math.cos(t * shimmerFreq - i * 0.28);
          const raw = 0.5 + 0.32 * wave1 + 0.18 * wave2;
          const amp = Math.max(0.12, Math.min(1.0, Math.round(raw * envelope * 100) / 100));
          amplitudes.push(amp);
        }
        return {
          speakerId: spk.speakerId,
          name: spk.name,
          voiceName: spk.voiceName,
          color: spk.color,
          isSpeaking: true,
          activeRatio: 1.0,
          amplitudes
        };
      }

      const ambientFreq = 1.2;
      for (let i = 0; i < barCount; i++) {
        const ripple = 0.08 + 0.06 * Math.sin(t * ambientFreq + i * 0.25 + seedPhase);
        const amp = Math.max(0.08, Math.min(0.24, Math.round(ripple * 100) / 100));
        amplitudes.push(amp);
      }

      return {
        speakerId: spk.speakerId,
        name: spk.name,
        voiceName: spk.voiceName,
        color: spk.color,
        isSpeaking: false,
        activeRatio: 0.18,
        amplitudes
      };
    });
  }

  const PODCAST_WAVEFORM_PRESETS = {
    bars: { id: 'bars', label: 'Studio Bars', description: 'Classic vertical frequency spectrum', barCount: 16 },
    symmetric: { id: 'symmetric', label: 'Mirrored Pulse', description: 'Dual-sided soundwave expanding from center', barCount: 18 },
    smooth: { id: 'smooth', label: 'Continuous Curve', description: 'Smoothed audio waveform curve with gradient fill', barCount: 22 },
    minimal: { id: 'minimal', label: 'Clean Dots', description: 'Low-profile circular energy nodes', barCount: 12 }
  };
  const PODCAST_WAVEFORM_PRESET_LIST = Object.values(PODCAST_WAVEFORM_PRESETS);

  const PODCAST_HOST_ROLE_PRESETS = [
    'Lead Moderator',
    'Deep-Dive Analyst',
    'Critical Skeptic',
    'Applied Strategist',
    'Systems Synthesizer',
    'Counterpoint Producer',
    'Investigative Host',
    'Technical Specialist'
  ];

  const PODCAST_VOICE_PITCH_PRESETS = [
    { label: 'Deep (0.88x)', pitch: 0.88 },
    { label: 'Balanced (1.00x)', pitch: 1.00 },
    { label: 'Crisp (1.08x)', pitch: 1.08 },
    { label: 'High (1.18x)', pitch: 1.18 }
  ];

  function normalizePodcastWaveformPreset(preset) {
    const norm = String(preset || '').trim().toLowerCase();
    if (norm === 'symmetric' || norm === 'mirrored') return 'symmetric';
    if (norm === 'smooth' || norm === 'curve') return 'smooth';
    if (norm === 'minimal' || norm === 'dots') return 'minimal';
    return 'bars';
  }

  function splicePodcastInteractionTurns(turns, insertAfterIndex, userTurn, responseTurns) {
    const safeTurns = Array.isArray(turns) ? turns.slice() : [];
    const validIdx =
      Number.isFinite(insertAfterIndex) && insertAfterIndex >= 0 && insertAfterIndex < safeTurns.length
        ? Math.floor(insertAfterIndex)
        : safeTurns.length - 1;
    const insertAt = validIdx + 1;
    const inserted = [userTurn, ...(Array.isArray(responseTurns) ? responseTurns : [])];
    safeTurns.splice(insertAt, 0, ...inserted);
    return {
      nextTurns: safeTurns,
      firstResponseIndex: Array.isArray(responseTurns) && responseTurns.length > 0 ? insertAt + 1 : insertAt
    };
  }

  function buildGeminiMultiSpeakerTtsBody(turns, hosts) {
    const safeHosts = Array.isArray(hosts) && hosts.length >= 2 ? hosts : buildDefaultPodcastHosts(2);
    const primaryTwo = safeHosts.slice(0, 2);
    const parts = (turns || []).slice(0, 6).map((t, i) => {
      const matched = matchPodcastHost(t.speaker, safeHosts, i);
      const assigned = primaryTwo.find((h) => h.name === matched.name) || primaryTwo[i % 2];
      return {
        text: `${assigned.name}: ${String(t.text || '').trim()}`,
        speechMetadata: {
          speaker: assigned.name,
          style: matched.style || assigned.style
        }
      };
    });

    return {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: primaryTwo.map((h) => ({
              speaker: h.name,
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: h.voiceName }
              }
            }))
          }
        }
      }
    };
  }
