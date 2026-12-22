import { clampPitch, parseTimestampToSeconds } from './primitives';
import { formatMathSymbolsInText } from './math-formatting';

// --- FEAT-07: Interactive Multi-Host Podcast Studio (NotebookLM-Style) ---
export type GeminiPrebuiltVoice = 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir' | 'Charon';

export interface PodcastHost {
  id: string;
  name: string;
  role: string;
  voiceName: GeminiPrebuiltVoice;
  pitch: number;
  style: string;
  color: string;
}

export interface PodcastTurn {
  id: string;
  speaker: string;
  role: string;
  voiceName: string;
  pitch: number;
  text: string;
  isUser?: boolean;
  isResponse?: boolean;
  isVoiceInput?: boolean;
  timestampSec?: number | null;
}

export interface PodcastEpisode {
  episodeId?: string;
  title: string;
  hostCount: number;
  hosts: PodcastHost[];
  turns: PodcastTurn[];
  createdAt: number;
  updatedAt?: number;
  isComplete?: boolean;
  generatedParts?: number;
  totalParts?: number;
}

const DEFAULT_PODCAST_HOST_POOL: Array<Omit<PodcastHost, 'id'>> = [
  {
    name: 'Alex',
    role: 'Lead Moderator',
    voiceName: 'Kore',
    pitch: 1.04,
    style: 'Warm, articulate, curious podcast host keeping pacing crisp',
    color: '#38bdf8'
  },
  {
    name: 'Sam',
    role: 'Deep-Dive Analyst',
    voiceName: 'Puck',
    pitch: 0.94,
    style: 'Analytical co-host translating complex mechanics into clear analogies',
    color: '#a855f7'
  },
  {
    name: 'Maya',
    role: 'Critical Skeptic',
    voiceName: 'Zephyr',
    pitch: 1.12,
    style: 'Sharp investigative voice probing assumptions, benchmarks, and edge cases',
    color: '#34d399'
  },
  {
    name: 'Jordan',
    role: 'Applied Strategist',
    voiceName: 'Fenrir',
    pitch: 0.86,
    style: 'Grounded practitioner connecting insights to real-world workflows',
    color: '#fbbf24'
  },
  {
    name: 'Priya',
    role: 'Systems Synthesizer',
    voiceName: 'Charon',
    pitch: 1.0,
    style: 'Calm synthesizer highlighting broader context and long-term implications',
    color: '#f472b6'
  },
  {
    name: 'Leo',
    role: 'Counterpoint Producer',
    voiceName: 'Puck',
    pitch: 0.9,
    style: 'Energetic producer surfacing listener questions and practical takeaways',
    color: '#fb7185'
  }
];

export function normalizePodcastHostCount(raw: unknown, min = 2, max = 6): number {
  const safeMin = Math.max(2, Math.floor(min));
  const safeMax = Math.max(safeMin, Math.floor(max));
  const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(n)) return safeMin;
  return Math.max(safeMin, Math.min(safeMax, Math.floor(n)));
}

export function buildDefaultPodcastHosts(
  hostCount: unknown,
  customHosts?: Array<Partial<PodcastHost>>
): PodcastHost[] {
  const count = normalizePodcastHostCount(hostCount);
  const hosts: PodcastHost[] = [];
  for (let i = 0; i < count; i++) {
    const preset = DEFAULT_PODCAST_HOST_POOL[i % DEFAULT_PODCAST_HOST_POOL.length];
    const suffix = i >= DEFAULT_PODCAST_HOST_POOL.length ? ` ${Math.floor(i / DEFAULT_PODCAST_HOST_POOL.length) + 1}` : '';
    const custom = Array.isArray(customHosts) ? customHosts[i] : undefined;
    const validVoice: GeminiPrebuiltVoice =
      custom?.voiceName && ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].includes(custom.voiceName)
        ? (custom.voiceName as GeminiPrebuiltVoice)
        : preset.voiceName;
    const cleanName = typeof custom?.name === 'string' && custom.name.trim()
      ? custom.name.trim().slice(0, 32)
      : `${preset.name}${suffix}`;
    const cleanRole = typeof custom?.role === 'string' && custom.role.trim()
      ? custom.role.trim().slice(0, 48)
      : preset.role;
    hosts.push({
      id: `host_${i + 1}`,
      name: cleanName,
      role: cleanRole,
      voiceName: validVoice,
      pitch: clampPitch(typeof custom?.pitch === 'number' ? custom.pitch : preset.pitch),
      style: preset.style,
      color: custom?.color || preset.color
    });
  }
  return hosts;
}

export function buildPodcastScriptPrompt(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const rosterDesc = hosts
    .map((h, idx) => `${idx + 1}. ${h.name} (${h.role}) — ${h.style}`)
    .join('\n');
  const turnTarget = Math.max(8, Math.min(20, hosts.length * 4));

  return [
    `Create an engaging, deeply informed NotebookLM-style podcast episode discussing the video "${options.videoTitle || 'Untitled Video'}".`,
    `Use ALL ${hosts.length} hosts below so every single host contributes distinct, balanced turns:`,
    rosterDesc,
    '',
    `Guidelines:`,
    `- Write ${turnTarget} natural spoken dialogue turns grounded strictly in the provided video summary.`,
    `- Keep each turn crisp (2–4 sentences), conversational, and reactive (hosts agree, build analogies, probe caveats, and reference timestamps like [MM:SS] naturally without reading brackets robotically).`,
    `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own name when starting a turn (NO "Alex:", "Alex here,", "This is Maya,", or "As Sam,"). Put speaker attribution ONLY in the JSON "speaker" field and write strictly the spoken script inside "text" (natural improvised reactions directly about the script content are encouraged).`,
    `- Include every host by exact first name in the "speaker" field: ${hosts.map((h) => h.name).join(', ')}.`,
    `- Return valid JSON only (no extra prose) matching this exact schema:`,
    `{"title":"Episode title","turns":[{"speaker":"${hosts[0].name}","text":"Spoken dialogue...","timestampSec":0}]}`,
    '',
    `VIDEO SUMMARY:`,
    `"""`,
    String(options.summaryText || '').slice(0, 12000),
    `"""`
  ].join('\n');
}

export function buildPodcastInteractionPrompt(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
  recentTurns: PodcastTurn[];
  listenerQuery: string;
  isVoice?: boolean;
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const recentCtx = (options.recentTurns || [])
    .slice(-5)
    .map((t) => `${t.speaker}: ${t.text}`)
    .join('\n');

  return [
    `You are hosting a live interactive NotebookLM-style podcast about "${options.videoTitle || 'Untitled Video'}".`,
    `Active Host Panel (${hosts.length} hosts):`,
    ...hosts.map((h) => `- ${h.name} (${h.role})`),
    '',
    `RECENT SHOW CONTEXT:`,
    recentCtx || '(Beginning of episode)',
    '',
    `LISTENER ${options.isVoice ? 'VOICE ' : ''}INTERRUPTION / QUESTION:`,
    `"${String(options.listenerQuery || '').trim()}"`,
    '',
    `Instructions:`,
    `- Respond immediately as 2 to ${Math.min(hosts.length, 3)} of the active hosts acknowledging the listener directly ("Great question from our listener…") and answering accurately using the video summary.`,
    `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own name when starting a turn (NO "Alex:", "This is Sam,", or "Maya here,"). Follow the script naturally with only brief improvised remarks directly related to the answer.`,
    `- Keep it natural, conversational, and concise (2–4 dialogue turns total).`,
    `- Return valid JSON only matching:`,
    `{"turns":[{"speaker":"${hosts[0].name}","text":"Spoken answer..."}]}`,
    '',
    `VIDEO SUMMARY:`,
    `"""`,
    String(options.summaryText || '').slice(0, 10000),
    `"""`
  ].join('\n');
}

function matchPodcastHost(speakerRaw: string, hosts: PodcastHost[], fallbackIdx: number): PodcastHost {
  const cleaned = String(speakerRaw || '').replace(/[\[\]:*]/g, '').trim().toLowerCase();
  if (cleaned) {
    const exact = hosts.find((h) => h.name.toLowerCase() === cleaned);
    if (exact) return exact;
    const partial = hosts.find(
      (h) => cleaned.includes(h.name.toLowerCase()) || h.name.toLowerCase().includes(cleaned)
    );
    if (partial) return partial;
    const hostNumMatch = /^host\s*#?\s*(\d+)$/i.exec(cleaned);
    if (hostNumMatch) {
      const idx = parseInt(hostNumMatch[1], 10) - 1;
      if (idx >= 0 && idx < hosts.length) return hosts[idx];
    }
  }
  return hosts[fallbackIdx % hosts.length];
}

function extractTimestampSecFromText(text: string): number | null {
  const m = /\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(String(text || ''));
  if (!m) return null;
  const sec = parseTimestampToSeconds(m[1]);
  return Number.isFinite(sec) ? sec : null;
}

function escapeRegexLiteral(str: string): string {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeSpokenTurnText(raw: string, hostNames?: string[]): string {
  let cleaned = formatMathSymbolsInText(String(raw || ''))
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .replace(/^\s*\[?\s*(?:\*{1,2})?[A-Za-z][A-Za-z0-9 _.-]{0,28}(?:\*{1,2})?\s*\]?\s*:\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

  const names = Array.isArray(hostNames)
    ? hostNames.map((n) => String(n || '').trim()).filter(Boolean)
    : [];
  const escapedNames = names.map(escapeRegexLiteral).filter(Boolean);
  if (escapedNames.length > 0) {
    const alt = escapedNames.join('|');
    const selfIntroRe = new RegExp(
      `^(?:(?:hey|hi|hello|okay|ok|well|so|yeah|yes|right),?\\s+)?(?:(?:this\\s+is|i['’]?m|it['’]?s|i\\s+am|speaking\\s+as)\\s+(?:${alt})|(?:${alt})\\s+(?:here|speaking))[,:;!—–\\-.\\s]+`,
      'i'
    );
    for (let pass = 0; pass < 2; pass++) {
      const next = cleaned.replace(selfIntroRe, '').trim();
      if (!next || next === cleaned) break;
      cleaned = next;
    }
    const repeatedLabelRe = new RegExp(`^\\s*\\[?(?:${alt})\\]?\\s*[:\\-—]+\\s*`, 'i');
    cleaned = cleaned.replace(repeatedLabelRe, '').trim();
  }

  return cleaned.replace(/\s+/g, ' ').trim();
}

export function parsePodcastScriptResponse(
  rawText: string,
  hosts: PodcastHost[],
  options: { episodeTitle?: string; markAsResponse?: boolean } = {}
): { title: string; turns: PodcastTurn[] } {
  const safeHosts = Array.isArray(hosts) && hosts.length >= 2 ? hosts : buildDefaultPodcastHosts(2);
  const hostNames = safeHosts.map((h) => h.name);
  const raw = String(rawText || '').trim();
  const defaultTitle = options.episodeTitle || 'Audio Deep Dive';

  if (!raw) {
    return { title: defaultTitle, turns: [] };
  }

  // 1. Try JSON parsing (raw or extracted fenced block / outermost object)
  let jsonCandidate = raw;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  if (fenced) {
    jsonCandidate = fenced[1].trim();
  } else {
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      jsonCandidate = raw.slice(firstBrace, lastBrace + 1);
    }
  }

  try {
    const parsed = JSON.parse(jsonCandidate);
    const rawTurns = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.turns) ? parsed.turns : null;
    if (rawTurns && rawTurns.length > 0) {
      const turns: PodcastTurn[] = [];
      rawTurns.forEach((item: any, idx: number) => {
        const text = sanitizeSpokenTurnText(item?.text || item?.line || item?.content || '', hostNames);
        if (!text) return;
        const host = matchPodcastHost(item?.speaker || item?.host || '', safeHosts, idx);
        const tsSec =
          typeof item?.timestampSec === 'number' && Number.isFinite(item.timestampSec)
            ? Math.max(0, Math.floor(item.timestampSec))
            : extractTimestampSecFromText(item?.text || '');
        turns.push({
          id: `pod_turn_${idx + 1}_${Date.now().toString(36)}`,
          speaker: host.name,
          role: host.role,
          voiceName: host.voiceName,
          pitch: host.pitch,
          text,
          isResponse: Boolean(options.markAsResponse),
          timestampSec: tsSec
        });
      });
      if (turns.length > 0) {
        return {
          title: typeof parsed?.title === 'string' && parsed.title.trim() ? parsed.title.trim() : defaultTitle,
          turns
        };
      }
    }
  } catch (_) {}

  // 2. Fallback: labeled lines ("Alex: ...", "**Sam:** ...", "[Maya]: ...")
  const turns: PodcastTurn[] = [];
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.startsWith('{') || line.startsWith('}') || line.startsWith('```')) continue;
    const m = /^\[?([A-Za-z][A-Za-z0-9 _.-]{0,28})\]?\s*:\s*(.+)$/.exec(line.replace(/\*\*/g, ''));
    const rawSpeaker = m ? m[1] : '';
    const rawSpeech = m ? m[2] : line;
    const cleanSpeech = sanitizeSpokenTurnText(rawSpeech, hostNames);
    if (!cleanSpeech || cleanSpeech.length < 4) continue;
    const host = matchPodcastHost(rawSpeaker, safeHosts, turns.length);
    turns.push({
      id: `pod_turn_${turns.length + 1}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: cleanSpeech,
      isResponse: Boolean(options.markAsResponse),
      timestampSec: extractTimestampSecFromText(cleanSpeech)
    });
  }

  return { title: defaultTitle, turns };
}

function stripInlineMarkdown(str: string): string {
  if (!str) return '';
  return formatMathSymbolsInText(str)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .trim();
}

function extractSummaryKeyInsights(summaryText: string): Array<{ text: string; timestampSec: number | null }> {
  const formatted = formatMathSymbolsInText(String(summaryText || ''))
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '');
  const lines = formatted
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const insights: Array<{ text: string; timestampSec: number | null }> = [];
  for (const line of lines) {
    if (/^#{1,6}\s*(?:TL;?DR|Key takeaways|Detailed summary|Concise summary|Notable details|Worth your time\??)$/i.test(line)) {
      continue;
    }
    const clean = stripInlineMarkdown(line.replace(/^[-*•]\s+/, '').replace(/^#{1,6}\s+/, '')).trim();
    if (clean.length < 18) continue;
    insights.push({
      text: clean,
      timestampSec: extractTimestampSecFromText(line)
    });
  }
  if (insights.length === 0 && formatted.trim()) {
    insights.push({ text: formatted.trim().slice(0, 260), timestampSec: 0 });
  }
  return insights;
}

export function buildDeterministicPodcastEpisode(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
}): PodcastEpisode {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const title = (options.videoTitle || 'Video Deep Dive').trim();
  const insights = extractSummaryKeyInsights(options.summaryText);
  const turns: PodcastTurn[] = [];

  const introHost = hosts[0];
  turns.push({
    id: 'pod_turn_1',
    speaker: introHost.name,
    role: introHost.role,
    voiceName: introHost.voiceName,
    pitch: introHost.pitch,
    text: `Welcome back to Deep Dive Studio! Today our panel is breaking down "${title}". ${insights[0] ? insights[0].text : 'Let us unpack the core thesis right away.'}`,
    timestampSec: insights[0]?.timestampSec ?? 0
  });

  const maxDiscussionTurns = Math.max(hosts.length + 1, insights.length);
  for (let i = 1; i < maxDiscussionTurns; i++) {
    const host = hosts[i % hosts.length];
    const insight = insights[i % Math.max(1, insights.length)];
    let spoken = '';
    if (i === 1) {
      spoken = `From the ${host.role.toLowerCase()} lens, the standout point here is: ${insight?.text || title}.`;
    } else if (i % hosts.length === 2) {
      spoken = `Hold on — let us stress-test that claim. Specifically, the video notes: ${insight?.text || 'every benchmark still depends on real-world constraints.'}`;
    } else if (i % hosts.length === 3) {
      spoken = `Practically speaking, look closely at how this lands in day-to-day workflows: ${insight?.text || 'execution efficiency is the real differentiator.'}`;
    } else {
      spoken = `Building on that point, another critical detail from the summary is: ${insight?.text || 'this shifts long-term expectations.'}`;
    }
    turns.push({
      id: `pod_turn_${turns.length + 1}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: spoken,
      timestampSec: insight?.timestampSec ?? null
    });
  }

  const wrapHost = hosts[hosts.length - 1];
  turns.push({
    id: `pod_turn_${turns.length + 1}`,
    speaker: wrapHost.name,
    role: wrapHost.role,
    voiceName: wrapHost.voiceName,
    pitch: wrapHost.pitch,
    text: `That wraps our full breakdown — jump in anytime with a text or voice question if you want us to zoom into any point!`,
    timestampSec: null
  });

  return {
    title: `Podcast: ${title}`,
    hostCount: hosts.length,
    hosts,
    turns,
    createdAt: Date.now(),
    isComplete: true,
    generatedParts: 1,
    totalParts: 1
  };
}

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

export interface SpeakerWaveformTrackInput {
  speakerId: string;
  name: string;
  voiceName?: GeminiPrebuiltVoice | string;
  color?: string;
  isSpeaking: boolean;
  pitch?: number;
}

export interface MultiSpeakerWaveformOptions {
  speakers: SpeakerWaveformTrackInput[];
  isPlaying: boolean;
  playbackRate?: number;
  timestamp?: number;
  barCount?: number;
  boundaryPulse?: number;
}

export interface MultiSpeakerWaveformResult {
  speakerId: string;
  name: string;
  voiceName?: string;
  color?: string;
  isSpeaking: boolean;
  activeRatio: number;
  amplitudes: number[];
}

export function computeMultiSpeakerWaveformAmplitudes(
  options: MultiSpeakerWaveformOptions
): MultiSpeakerWaveformResult[] {
  const speakers = Array.isArray(options.speakers) ? options.speakers : [];
  const isPlaying = Boolean(options.isPlaying);
  const rate = options.playbackRate !== undefined ? Math.max(0.5, Math.min(2.5, options.playbackRate)) : 1.0;
  const barCount = Math.max(4, Math.min(32, options.barCount || 14));
  const t = (options.timestamp !== undefined ? options.timestamp : Date.now()) / 1000;
  const pulse = Math.max(0, Math.min(1, options.boundaryPulse || 0));

  return speakers.map((spk, spkIdx) => {
    const isSpeaking = spk.isSpeaking && isPlaying;
    const pitch = spk.pitch !== undefined ? clampPitch(spk.pitch) : 1.0;
    const amplitudes: number[] = [];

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

    if (isSpeaking) {
      const baseFreq = 3.4 * rate * pitch;
      const formantCenter = 0.38 * Math.sqrt(pitch);
      const formantWidth = 0.26;

      for (let i = 0; i < barCount; i++) {
        const norm = i / (barCount - 1);
        const dist = Math.abs(norm - formantCenter);
        const formantWeight = Math.exp(-Math.pow(dist / formantWidth, 2));

        const h1 = Math.sin(t * baseFreq * 2.2 + i * 0.75 + spkIdx * 1.3) * 0.45 + 0.55;
        const h2 = Math.cos(t * baseFreq * 4.1 - i * 1.1) * 0.3 + 0.35;
        const h3 = Math.sin(t * baseFreq * 1.3 + i * 0.45) * 0.2 + 0.25;
        const attack = pulse * (0.25 + 0.75 * Math.sin(i * 0.6));

        let amp = (formantWeight * 0.55 + 0.25) * (h1 * 0.45 + h2 * 0.35 + h3 * 0.2) + attack;
        amp = Math.max(0.12, Math.min(1.0, Math.round(amp * 100) / 100));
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

    // Co-host listening track: attentive ambient listening response
    const ambientFreq = 1.4 * rate;
    for (let i = 0; i < barCount; i++) {
      const ripple = Math.sin(t * ambientFreq + i * 0.4 + spkIdx * 0.9) * 0.06 + 0.12;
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

