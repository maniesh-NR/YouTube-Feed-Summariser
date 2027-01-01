import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePodcastHostCount,
  buildDefaultPodcastHosts,
  buildPodcastScriptPrompt,
  buildPodcastInteractionPrompt,
  parsePodcastScriptResponse,
  buildDeterministicPodcastEpisode,
  buildDeterministicPodcastInteractionResponse,
  splicePodcastInteractionTurns,
  buildGeminiMultiSpeakerTtsBody,
  sanitizeSpokenTurnText,
  splitSummaryIntoPodcastSections,
  buildPodcastScriptPartPrompt,
  buildPodcastContinuationPrompt,
  buildDeterministicPodcastEpisodePart,
  appendPodcastEpisodeTurns
} from '../userscript-helpers';

test('40. FEAT-07 Podcast host configuration clamps 2..6 hosts and builds distinct multi-host rosters', () => {
  assert.equal(normalizePodcastHostCount(0), 2);
  assert.equal(normalizePodcastHostCount(1), 2);
  assert.equal(normalizePodcastHostCount(2), 2);
  assert.equal(normalizePodcastHostCount(4), 4);
  assert.equal(normalizePodcastHostCount(9), 6);
  assert.equal(normalizePodcastHostCount('abc'), 2);

  const fourHosts = buildDefaultPodcastHosts(4, [
    { name: 'Elena', voiceName: 'Zephyr' },
    { name: 'Marcus', voiceName: 'Fenrir' }
  ]);
  assert.equal(fourHosts.length, 4);
  assert.equal(fourHosts[0].name, 'Elena');
  assert.equal(fourHosts[0].voiceName, 'Zephyr');
  assert.equal(fourHosts[1].name, 'Marcus');
  assert.equal(fourHosts[1].voiceName, 'Fenrir');
  assert.equal(fourHosts[2].name, 'Maya');
  assert.equal(fourHosts[3].name, 'Jordan');
});

test('41. FEAT-07 Podcast episode generation, script parsing & mid-episode Q&A splicing work across 2-5 hosts', () => {
  const hosts5 = buildDefaultPodcastHosts(5);
  const summaryText = [
    '## TL;DR',
    'Custom 128-core RISC-V server silicon doubles performance per watt [02:15].',
    '## Key takeaways',
    '- Out-of-order vector pipelines execute native FP8 matrix ops [08:45].',
    '- Open ISA avoids proprietary licensing fees and deployment lock-in.'
  ].join('\n');

  const ep = buildDeterministicPodcastEpisode({
    videoTitle: '128-Core RISC-V Deep Dive',
    summaryText,
    hosts: hosts5
  });
  assert.equal(ep.hostCount, 5);
  assert.equal(ep.hosts.length, 5);
  assert.ok(ep.turns.length >= 6);
  const participatingSpeakers = new Set(ep.turns.map((t) => t.speaker));
  for (const h of hosts5) {
    assert.ok(participatingSpeakers.has(h.name), `Expected all 5 hosts including ${h.name} to speak`);
  }

  const prompt = buildPodcastScriptPrompt({ videoTitle: 'RISC-V', summaryText, hosts: hosts5 });
  assert.ok(prompt.includes('ALL 5 hosts'));
  assert.ok(prompt.includes(hosts5[4].name));

  const colonScript = '**Alex**: Welcome listeners [00:05]!\nMaya: Notice the FP8 vector speedup [08:45].';
  const parsedColon = parsePodcastScriptResponse(colonScript, hosts5, { episodeTitle: 'Custom Pod' });
  assert.equal(parsedColon.title, 'Custom Pod');
  assert.equal(parsedColon.turns.length, 2);
  assert.equal(parsedColon.turns[0].speaker, 'Alex');
  assert.equal(parsedColon.turns[1].speaker, 'Maya');
  assert.equal(parsedColon.turns[1].timestampSec, 525);

  const qaPrompt = buildPodcastInteractionPrompt({
    videoTitle: 'RISC-V',
    summaryText,
    hosts: hosts5,
    recentTurns: ep.turns.slice(0, 2),
    listenerQuery: 'Does FP8 vector support work well?',
    isVoice: true
  });
  assert.ok(qaPrompt.includes('VOICE'));

  const qa = buildDeterministicPodcastInteractionResponse({
    videoTitle: '128-Core RISC-V Deep Dive',
    summaryText,
    hosts: hosts5,
    listenerQuery: 'How do the vector pipelines help FP8?',
    isVoice: true
  });
  assert.equal(qa.userTurn.isUser, true);
  assert.equal(qa.userTurn.isVoiceInput, true);
  assert.ok(qa.responseTurns.length >= 2);
  assert.ok(qa.responseTurns[0].text.toLowerCase().includes('fp8') || qa.responseTurns[0].text.toLowerCase().includes('vector'));

  const spliced = splicePodcastInteractionTurns(ep.turns, 1, qa.userTurn, qa.responseTurns);
  assert.equal(spliced.firstResponseIndex, 3);
  assert.equal(spliced.nextTurns[2].isUser, true);
  assert.equal(spliced.nextTurns[3].isResponse, true);
  assert.equal(spliced.nextTurns.length, ep.turns.length + 1 + qa.responseTurns.length);

  const ttsBody: any = buildGeminiMultiSpeakerTtsBody(ep.turns.slice(0, 3), hosts5);
  assert.deepEqual(ttsBody.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(ttsBody.generationConfig.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs.length, 2);
});

test('53. Podcast strips spoken speaker self-names and splits & appends long multi-part episodes across whole summary', () => {
  const hosts = buildDefaultPodcastHosts(3);
  const hostNames = hosts.map((h) => h.name);

  assert.equal(sanitizeSpokenTurnText('Alex: Welcome to the episode.', hostNames), 'Welcome to the episode.');
  assert.equal(sanitizeSpokenTurnText("Hey, I'm Maya — let us look closely at the latency graph.", hostNames), 'let us look closely at the latency graph.');
  assert.equal(sanitizeSpokenTurnText('Sam here: the benchmark excludes warmup runs.', hostNames), 'the benchmark excludes warmup runs.');
  assert.equal(sanitizeSpokenTurnText('This is Alex, jumping straight into the architecture.', hostNames), 'jumping straight into the architecture.');

  const parsedNoNames = parsePodcastScriptResponse(
    JSON.stringify({
      title: 'Deep Dive',
      turns: [
        { speaker: 'Alex', text: 'Alex: Alex here, first takeaway at [01:00].' },
        { speaker: 'Maya', text: "Hi, I'm Maya: testing the edge case at [05:30]." }
      ]
    }),
    hosts
  );
  assert.ok(!/^alex\b/i.test(parsedNoNames.turns[0].text));
  assert.ok(!/\bi['’]?m maya\b/i.test(parsedNoNames.turns[1].text));

  const multiSectionSummary = Array.from({ length: 12 }, (_, idx) =>
    `## Part ${idx + 1}: Architecture Milestone ${idx + 1}\n- Detailed finding ${idx + 1} covering memory bandwidth, cache line utilization, and thermal throttling thresholds [${String(idx * 2).padStart(2, '0')}:10].\n- Second concrete measurement for section ${idx + 1} proving linear scaling up to 64 cores.`
  ).join('\n\n');

  const sections = splitSummaryIntoPodcastSections(multiSectionSummary, 600);
  assert.ok(sections.length >= 3, `Expected multi-part split into >=3 sections, got ${sections.length}`);

  const promptP1 = buildPodcastScriptPartPrompt({
    videoTitle: 'Scale Test',
    sectionText: sections[0],
    partIndex: 0,
    totalParts: sections.length,
    hosts
  });
  assert.match(promptP1, /PART 1 of/i);
  assert.match(promptP1, /NEVER say or announce their own names/i);

  const part1 = buildDeterministicPodcastEpisodePart({
    videoTitle: 'Scale Test',
    sectionText: sections[0],
    partIndex: 0,
    totalParts: sections.length,
    hosts
  });
  let episode: ReturnType<typeof appendPodcastEpisodeTurns> = {
    title: part1.title,
    hostCount: hosts.length,
    hosts,
    turns: part1.turns,
    createdAt: Date.now(),
    isComplete: false,
    generatedParts: 1,
    totalParts: sections.length
  };
  for (let p = 1; p < sections.length; p++) {
    const contPrompt = buildPodcastContinuationPrompt({
      videoTitle: 'Scale Test',
      sectionText: sections[p],
      partIndex: p,
      totalParts: sections.length,
      hosts,
      previousTurns: episode.turns
    });
    assert.match(contPrompt, /NEVER announce or say their own names/i);
    const nextPart = buildDeterministicPodcastEpisodePart({
      videoTitle: 'Scale Test',
      sectionText: sections[p],
      partIndex: p,
      totalParts: sections.length,
      hosts,
      startTurnNumber: episode.turns.length + 1
    });
    episode = appendPodcastEpisodeTurns(episode, nextPart.turns, {
      generatedParts: p + 1,
      totalParts: sections.length
    });
  }
  assert.equal(episode.isComplete, true);
  assert.equal(episode.generatedParts, sections.length);
  assert.ok(episode.turns.length >= 20, `Expected full multi-part episode to cover all sections (>=20 turns), got ${episode.turns.length}`);
  assert.ok(episode.turns.some((t) => t.text.includes('finding 12')));
});
