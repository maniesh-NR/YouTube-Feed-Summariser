import {
  buildDefaultPodcastHosts,
  buildPodcastScriptPrompt,
  extractSummaryKeyInsights,
  matchPodcastHost,
  sanitizeSpokenTurnText,
  type PodcastEpisode,
  type PodcastHost,
  type PodcastTurn
} from './script-and-hosts';
export function splitSummaryIntoPodcastSections(
  summaryText: string,
  maxBatchChars = 1400
): string[] {
  const clean = String(summaryText || '')
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .trim();
  if (!clean) return [''];
  const cap = Math.max(500, Math.floor(maxBatchChars || 1400));
  if (clean.length <= cap) return [clean];

  const blocks = clean
    .split(/(?=\n#{1,4}\s+)/)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buf = '';

  const pushOversizedBlock = (block: string) => {
    const lines = block.split('\n');
    for (const line of lines) {
      const addition = buf ? `${buf}\n${line}` : line;
      if (addition.length > cap && buf) {
        chunks.push(buf.trim());
        buf = line;
      } else {
        buf = addition;
      }
    }
  };

  for (const block of blocks) {
    if (block.length > cap) {
      if (buf) {
        chunks.push(buf.trim());
        buf = '';
      }
      pushOversizedBlock(block);
    } else if (!buf) {
      buf = block;
    } else if (buf.length + 2 + block.length <= cap) {
      buf = `${buf}\n\n${block}`;
    } else {
      chunks.push(buf.trim());
      buf = block;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());

  if (chunks.length > 1 && chunks[chunks.length - 1].length < Math.floor(cap * 0.28)) {
    const last = chunks.pop()!;
    chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}\n\n${last}`.trim();
  }
  return chunks.length > 0 ? chunks : [clean];
}

export function buildPodcastScriptPartPrompt(options: {
  videoTitle: string;
  sectionText: string;
  partIndex: number;
  totalParts: number;
  hosts: PodcastHost[];
  previousTurns?: PodcastTurn[];
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const partIdx = Math.max(0, Math.floor(options.partIndex || 0));
  const totalParts = Math.max(1, Math.floor(options.totalParts || 1));
  if (totalParts === 1) {
    return buildPodcastScriptPrompt({
      videoTitle: options.videoTitle,
      summaryText: options.sectionText,
      hosts
    });
  }
  if (partIdx === 0) {
    const rosterDesc = hosts
      .map((h, idx) => `${idx + 1}. ${h.name} (${h.role}) — ${h.style}`)
      .join('\n');
    const turnTarget = Math.max(6, Math.min(12, hosts.length * 3));
    return [
      `Create PART 1 of ${totalParts} of an engaging NotebookLM-style podcast episode discussing "${options.videoTitle || 'Untitled Video'}".`,
      `This Part 1 must thoroughly cover EVERY detail in SECTION 1 below (later parts will cover later sections seamlessly, so do NOT wrap up the episode yet).`,
      `Host Panel:`,
      rosterDesc,
      '',
      `Guidelines:`,
      `- Write ${turnTarget} natural spoken dialogue turns covering every fact, caveat, example, and [MM:SS] timestamp in Section 1.`,
      `- End naturally transitioning toward the next part of the video rather than signing off.`,
      `- CRITICAL VOICE RULE: Hosts must NEVER say or announce their own names at the start of a turn (NO "Alex:", "Alex here,", "This is Maya,", etc.). Only follow the spoken script (brief natural improvised reactions tied directly to the content are great).`,
      `- Put exact host first names ONLY in JSON "speaker": ${hosts.map((h) => h.name).join(', ')}.`,
      `- Return valid JSON only:`,
      `{"title":"Episode title","turns":[{"speaker":"${hosts[0].name}","text":"Spoken dialogue...","timestampSec":0}]}`,
      '',
      `SECTION 1 OF ${totalParts}:`,
      `"""`,
      String(options.sectionText || ''),
      `"""`
    ].join('\n');
  }
  return buildPodcastContinuationPrompt(options);
}

export function buildPodcastContinuationPrompt(options: {
  videoTitle: string;
  sectionText: string;
  partIndex: number;
  totalParts: number;
  hosts: PodcastHost[];
  previousTurns?: PodcastTurn[];
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const partIdx = Math.max(1, Math.floor(options.partIndex || 1));
  const totalParts = Math.max(partIdx + 1, Math.floor(options.totalParts || 2));
  const isFinal = partIdx >= totalParts - 1;
  const recentCtx = (options.previousTurns || [])
    .slice(-4)
    .map((t) => `${t.speaker}: ${t.text}`)
    .join('\n');
  const turnTarget = Math.max(6, Math.min(12, hosts.length * 3));

  return [
    `Continue the live NotebookLM-style podcast about "${options.videoTitle || 'Untitled Video'}" with PART ${partIdx + 1} of ${totalParts}.`,
    `Pick up seamlessly after the preceding conversation without re-introducing the show or hosts.`,
    `Host Panel: ${hosts.map((h) => `${h.name} (${h.role})`).join(', ')}`,
    '',
    `RECENT TURNS JUST SPOKEN:`,
    recentCtx || '(Continuing live discussion)',
    '',
    `Guidelines:`,
    `- Write ${turnTarget} natural spoken dialogue turns covering EVERY insight, datum, nuance, and [MM:SS] timestamp in SECTION ${partIdx + 1} below.`,
    isFinal
      ? `- Because this is the final section, conclude cleanly in the last turn inviting listener questions.`
      : `- Keep momentum flowing smoothly toward the next section without closing the episode.`,
    `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own names when starting a turn (NO "Alex:", "This is Sam,", or "Maya here,"). Stick to natural spoken dialogue strictly related to the script.`,
    `- Return valid JSON only matching:`,
    `{"turns":[{"speaker":"${hosts[partIdx % hosts.length].name}","text":"Spoken continuation...","timestampSec":0}]}`,
    '',
    `SECTION ${partIdx + 1} OF ${totalParts}:`,
    `"""`,
    String(options.sectionText || ''),
    `"""`
  ].join('\n');
}

export function buildDeterministicPodcastEpisodePart(options: {
  videoTitle: string;
  sectionText: string;
  partIndex: number;
  totalParts: number;
  hosts: PodcastHost[];
  startTurnNumber?: number;
}): { title: string; turns: PodcastTurn[] } {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const partIdx = Math.max(0, Math.floor(options.partIndex || 0));
  const totalParts = Math.max(1, Math.floor(options.totalParts || 1));
  const isFirst = partIdx === 0;
  const isFinal = partIdx >= totalParts - 1;
  const title = (options.videoTitle || 'Video Deep Dive').trim();
  const insights = extractSummaryKeyInsights(options.sectionText);
  const turns: PodcastTurn[] = [];
  const baseSeq = Math.max(1, Math.floor(options.startTurnNumber || 1));

  if (isFirst) {
    const introHost = hosts[0];
    turns.push({
      id: `pod_turn_${baseSeq}`,
      speaker: introHost.name,
      role: introHost.role,
      voiceName: introHost.voiceName,
      pitch: introHost.pitch,
      text: `Welcome back! Today we are breaking down "${title}". ${insights[0] ? insights[0].text : 'Let us unpack the core thesis right away.'}`,
      timestampSec: insights[0]?.timestampSec ?? 0
    });
  }

  const startOffset = isFirst ? 1 : 0;
  for (let i = startOffset; i < insights.length; i++) {
    const ins = insights[i];
    const host = hosts[(partIdx + i) % hosts.length];
    const mod = (partIdx + i) % 4;
    let spoken = '';
    if (mod === 1) {
      spoken = `Digging deeper into that section: ${ins.text}`;
    } else if (mod === 2) {
      spoken = `Worth stress-testing that claim carefully — specifically, the video details that ${ins.text}`;
    } else if (mod === 3) {
      spoken = `In practical terms, notice what happens next: ${ins.text}`;
    } else {
      spoken = `Another key detail from this part of the video: ${ins.text}`;
    }
    turns.push({
      id: `pod_turn_${baseSeq + turns.length}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: spoken,
      timestampSec: ins.timestampSec ?? null
    });
  }

  if (turns.length === 0) {
    const host = hosts[partIdx % hosts.length];
    turns.push({
      id: `pod_turn_${baseSeq}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: `Continuing through "${title}", this section adds important supporting context to the overall breakdown.`,
      timestampSec: null
    });
  }

  if (isFinal) {
    const wrapHost = hosts[hosts.length - 1];
    turns.push({
      id: `pod_turn_${baseSeq + turns.length}`,
      speaker: wrapHost.name,
      role: wrapHost.role,
      voiceName: wrapHost.voiceName,
      pitch: wrapHost.pitch,
      text: `That brings together every part of our breakdown — jump in anytime with a text or voice question if you want to explore any detail further!`,
      timestampSec: null
    });
  }

  return {
    title: `Podcast: ${title}`,
    turns
  };
}

export function appendPodcastEpisodeTurns(
  episode: PodcastEpisode,
  newTurns: PodcastTurn[],
  meta: { generatedParts?: number; totalParts?: number; isComplete?: boolean } = {}
): PodcastEpisode {
  const existing = Array.isArray(episode?.turns) ? episode.turns : [];
  const hostNames = (episode?.hosts || []).map((h) => h.name);
  const startLen = existing.length;
  const sanitizedAdditions = (Array.isArray(newTurns) ? newTurns : [])
    .map((t, idx) => ({
      ...t,
      id: t?.id && !existing.some((e) => e.id === t.id)
        ? t.id
        : `pod_turn_${startLen + idx + 1}_${Date.now().toString(36)}`,
      text: sanitizeSpokenTurnText(t?.text || '', hostNames)
    }))
    .filter((t) => Boolean(t.text));

  const generatedParts =
    typeof meta.generatedParts === 'number'
      ? meta.generatedParts
      : (episode.generatedParts ?? 1);
  const totalParts =
    typeof meta.totalParts === 'number'
      ? meta.totalParts
      : (episode.totalParts ?? generatedParts);
  const isComplete =
    typeof meta.isComplete === 'boolean'
      ? meta.isComplete
      : generatedParts >= totalParts;

  return {
    ...episode,
    turns: [...existing, ...sanitizedAdditions],
    generatedParts,
    totalParts,
    isComplete
  };
}

export function buildDeterministicPodcastInteractionResponse(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
  listenerQuery: string;
  isVoice?: boolean;
}): { userTurn: PodcastTurn; responseTurns: PodcastTurn[] } {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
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
  const userTurn: PodcastTurn = {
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

  const responseTurns: PodcastTurn[] = [
    {
      id: `pod_resp_1_${uid}`,
      speaker: lead.name,
      role: lead.role,
      voiceName: lead.voiceName,
      pitch: lead.pitch,
      text: `Great question! Pausing right here to address what you asked about "${query.slice(0, 80)}${query.length > 80 ? '…' : ''}". Based on the video summary: ${bestInsight.text}`,
      isResponse: true,
      timestampSec: bestInsight.timestampSec
    },
    {
      id: `pod_resp_2_${uid}`,
      speaker: partner.name,
      role: partner.role,
      voiceName: partner.voiceName,
      pitch: partner.pitch,
      text: `To add to ${lead.name}'s point on that: it connects directly back to the video's main argument around ${insights[Math.min(1, insights.length - 1)]?.text || 'practical real-world trade-offs'}.`,
      isResponse: true,
      timestampSec: insights[Math.min(1, insights.length - 1)]?.timestampSec ?? null
    }
  ];

  if (third) {
    responseTurns.push({
      id: `pod_resp_3_${uid}`,
      speaker: third.name,
      role: third.role,
      voiceName: third.voiceName,
      pitch: third.pitch,
      text: `And one caveat to watch for: keep testing those assumptions against your own workload before jumping back into the rest of the episode!`,
      isResponse: true,
      timestampSec: null
    });
  }

  return { userTurn, responseTurns };
}

export function splicePodcastInteractionTurns(
  turns: PodcastTurn[],
  insertAfterIndex: number,
  userTurn: PodcastTurn,
  responseTurns: PodcastTurn[]
): { nextTurns: PodcastTurn[]; firstResponseIndex: number } {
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
    firstResponseIndex: responseTurns.length > 0 ? insertAt + 1 : insertAt
  };
}

export function buildGeminiMultiSpeakerTtsBody(
  turns: Array<{ speaker: string; text: string }>,
  hosts: PodcastHost[]
): Record<string, unknown> {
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
