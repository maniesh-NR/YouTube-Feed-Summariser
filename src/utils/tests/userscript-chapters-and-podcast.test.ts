import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  execFileSync
} from 'node:child_process';
import {
  getAdaptiveWindowFlags,
  parseVideoChaptersFromDescription,
  extractSummaryChapters,
  buildLongVideoTranscriptChunks,
  formatSummaryExportMarkdown,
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
import {
  wrapAuthorizedUserscriptSource
} from './vm-harness';

test('35. FEAT-04 parseVideoChaptersFromDescription & extractSummaryChapters extract sorted timestamps cleanly', () => {
  const desc = [
    'Lecture Notes:',
    '14:20 - Leader Election & Split Votes',
    '00:00 Course Intro',
    '31:10: Safety Proofs & Invariants',
    '1:02:15 Production Chaos'
  ].join('\n');
  const chaps = parseVideoChaptersFromDescription(desc, 4000);
  assert.equal(chaps.length, 4);
  assert.equal(chaps[0].tsStr, '[00:00]');
  assert.equal(chaps[0].endSec, 860);
  assert.equal(chaps[1].title, 'Leader Election & Split Votes');
  assert.equal(chaps[3].startSec, 3735);
  assert.equal(chaps[3].endSec, 4000);

  const fromSummary = extractSummaryChapters(
    '## TL;DR\nSummary.\n### [00:00] Intro\nA\n### [14:20] Raft\nB\n### [31:10] Proofs\nC',
    [],
    3500
  );
  assert.equal(fromSummary.length, 3);
  assert.equal(fromSummary[1].tsStr, '[14:20]');
});

test('36. FEAT-04 buildLongVideoTranscriptChunks skips chunking <=45m and partitions >45m by chapter or 20m fallback', () => {
  const shortTx = '[00:00] Start\n[15:00] Middle\n[30:00] End';
  const shortPlan = buildLongVideoTranscriptChunks(shortTx, { totalDurationSec: 1850 });
  assert.equal(shortPlan.isLongVideoChunked, false);
  assert.equal(shortPlan.chunks.length, 1);

  const longTx = '[00:00] Intro\n[14:20] Election\n[31:10] Safety\n[48:05] ReadIndex\n[56:00] Wrap up';
  const chapters = parseVideoChaptersFromDescription('00:00 Intro\n14:20 Election\n31:10 Safety\n48:05 ReadIndex', 3500);
  const chapterPlan = buildLongVideoTranscriptChunks(longTx, { chapters, totalDurationSec: 3500 });
  assert.equal(chapterPlan.isLongVideoChunked, true);
  assert.equal(chapterPlan.chunks.length, 4);
  assert.ok(chapterPlan.chunks[2].text.includes('[31:10] Safety'));

  const windowFallbackPlan = buildLongVideoTranscriptChunks(longTx, { totalDurationSec: 3500 });
  assert.equal(windowFallbackPlan.isLongVideoChunked, true);
  assert.ok(windowFallbackPlan.chunks.length >= 2);
});

test('37. FEAT-06 formatSummaryExportMarkdown creates self-contained Obsidian bundle with frontmatter, math, deep links, Q&A and ratings', () => {
  const md = formatSummaryExportMarkdown({
    videoId: 'OBS_TEST_01',
    videoTitle: 'Raft Consensus Proof',
    channel: 'Systems Engineering Lab',
    duration: '58:30',
    mode: 'summary',
    processingMode: 'deep',
    persona: 'technical',
    model: 'gemini-3.8-flash',
    text: '## TL;DR\nRack burns at $100^\\circ\\text{C}$ [14:20]. Node cost $0.30/kg.',
    chapters: [
      { index: 0, title: 'Intro', startSec: 0, endSec: 860, tsStr: '[00:00]' },
      { index: 1, title: 'Leader Election', startSec: 860, endSec: 3510, tsStr: '[14:20]' }
    ],
    factCheck: 'Verified against Ongaro thesis [14:20].',
    citations: [{ uri: 'https://raft.github.io', title: 'Raft Paper' }],
    followUpQuestions: [
      {
        question: 'Draw state diagram?',
        answer: 'See state flow [48:05].',
        model: 'gemma-4-31b-it',
        imageUri: 'data:image/svg+xml;charset=utf-8,mock',
        sources: [{ uri: 'https://example.org/raft', title: 'Raft Ref' }]
      }
    ],
    ratings: {
      main: { videoId: 'OBS_TEST_01', targetType: 'summary', targetId: 'main', rating: 'up', updatedAt: 1700000000000, note: 'Strong invariant walkthrough' },
      followUps: {
        turn_0: { videoId: 'OBS_TEST_01', targetType: 'followup', targetId: 'turn_0', rating: 'down', updatedAt: 1700000001000, note: 'Add split-vote timeout bound' }
      }
    },
    exportedAt: '2026-11-17T12:00:00.000Z'
  });

  assert.ok(md.startsWith('---\n'), 'Starts with YAML frontmatter');
  assert.ok(md.includes('persona: "technical"'), 'Frontmatter records persona');
  assert.ok(md.includes('  - youtube-summary'), 'Frontmatter records Obsidian tags');
  assert.ok(md.includes('## Chapters'), 'Includes ## Chapters index');
  assert.ok(md.includes('[14:20](https://www.youtube.com/watch?v=OBS_TEST_01&t=860s)'), 'Links timestamps deeply to YouTube seconds');
  assert.ok(md.includes('100°C') && md.includes('$0.30/kg'), 'Formats LaTeX math to Unicode while preserving currency');
  assert.ok(md.includes('## Fact-Check & Verification'), 'Includes fact-check section');
  assert.ok(md.includes('## Follow-Up Q&A') && md.includes('![Generated Diagram]'), 'Includes follow-up Q&A and diagrams');
  assert.ok(md.includes('## Quality Ratings & Notes') && md.includes('Strong invariant walkthrough') && md.includes('Add split-vote timeout bound'), 'Preserves ratings & notes');
});

test('38. Backup CLI --diff and --restore --file verify snapshots and block path traversal', () => {
  const scriptPath = path.resolve(process.cwd(), 'scripts/sandbox-backup.mjs');
  const tmpBackupRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-backup-cli-ci-'));

  try {
    fs.copyFileSync(path.resolve(process.cwd(), 'package.json'), path.join(tmpBackupRepo, 'package.json'));
    fs.writeFileSync(path.join(tmpBackupRepo, 'README.md'), '# Isolated Backup Fixture\nversion=2.12.0\n', 'utf8');
    fs.mkdirSync(path.join(tmpBackupRepo, 'sandbox-storage', 'memory'), { recursive: true });
    fs.copyFileSync(
      path.resolve(process.cwd(), 'sandbox-storage', 'memory', 'workflow-policy.json'),
      path.join(tmpBackupRepo, 'sandbox-storage', 'memory', 'workflow-policy.json')
    );

    // 1. Backup creation inside isolated fixture (independent of workspace latest.json)
    const createRaw = execFileSync(
      'node',
      [scriptPath, '--stage=stage-5-offline-export-bundle', '--label=ci-fixture'],
      { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' }
    );
    const created = JSON.parse(createRaw);
    assert.ok(created.id.startsWith('snap-'), 'Backup creation produces snapshot ID');
    assert.equal(created.verified, true, 'Created backup archive verifies entry count');
    assert.ok(/^[0-9a-f]{64}$/.test(created.archiveSha256), 'Backup produces SHA-256 digest');

    // 2. SHA-256 verification
    const verifyRaw = execFileSync('node', [scriptPath, '--verify', 'latest'], {
      cwd: tmpBackupRepo,
      encoding: 'utf8',
      stdio: 'pipe'
    });
    const verifyJson = JSON.parse(verifyRaw);
    assert.equal(verifyJson.verified, true);
    assert.equal(verifyJson.archiveSha256, created.archiveSha256);

    // 3. Snapshot-to-workspace diff (clean, then modified)
    const diffCleanRaw = execFileSync('node', [scriptPath, '--diff', 'latest'], {
      cwd: tmpBackupRepo,
      encoding: 'utf8',
      stdio: 'pipe'
    });
    const diffCleanJson = JSON.parse(diffCleanRaw);
    assert.equal(diffCleanJson.mode, 'snapshot-to-workspace');
    assert.equal(diffCleanJson.baseSnapshot, created.id);
    assert.ok(typeof diffCleanJson.summary?.unchanged === 'number' && diffCleanJson.totalCompared > 0);
    assert.equal(diffCleanJson.summary.modified, 0);

    fs.writeFileSync(path.join(tmpBackupRepo, 'README.md'), '# Modified Fixture\nchanged=true\n', 'utf8');
    const diffDirtyJson = JSON.parse(
      execFileSync('node', [scriptPath, '--diff', 'latest'], { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' })
    );
    assert.equal(diffDirtyJson.summary.modified, 1);

    // 4. Selective dry-run restoration
    const dryRestoreRaw = execFileSync(
      'node',
      [scriptPath, '--restore', 'latest', '--file=package.json', '--dry-run'],
      { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' }
    );
    const dryRestoreJson = JSON.parse(dryRestoreRaw);
    assert.equal(dryRestoreJson.dryRun, true);
    assert.equal(dryRestoreJson.selectiveRestore, true);
    assert.equal(dryRestoreJson.file, 'package.json');

    // 5. Path traversal rejection
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--restore', 'latest', '--file=../../etc/passwd', '--dry-run'], {
          cwd: tmpBackupRepo,
          stdio: 'pipe'
        }),
      /Path traversal segment rejected|Command failed/,
      'Rejects parent directory traversal in --file'
    );

    // 6. Missing archive handling (metadata present, .tar.gz absent — CI checkout layout)
    const absArchive = path.join(tmpBackupRepo, created.archivePath);
    fs.unlinkSync(absArchive);
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--diff', 'latest'], {
          cwd: tmpBackupRepo,
          encoding: 'utf8',
          stdio: 'pipe'
        }),
      /Archive missing/,
      'Missing referenced archive fails cleanly with explicit error'
    );

    // 7. Corrupted archive rejection
    fs.writeFileSync(absArchive, 'corrupted-not-a-valid-gzip-tar-archive', 'utf8');
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--verify', 'latest'], {
          cwd: tmpBackupRepo,
          encoding: 'utf8',
          stdio: 'pipe'
        }),
      /Checksum mismatch/,
      'Corrupted archive fails SHA-256 verification'
    );
  } finally {
    fs.rmSync(tmpBackupRepo, { recursive: true, force: true });
  }
});

test('39. Media silencer blocks background watch autoplay & viewport resize/adaptive TTS parity holds', async () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');

  assert.ok(source.includes('allowIframeFallback: false'), 'Feed card alt-title generation disables hidden /watch iframe fallback');
  assert.ok(source.includes('if (!this.windowBox || !this.isOpen) return;'), 'Viewport resize handler guards on active this.windowBox and this.isOpen');
  assert.ok(source.includes('if (stopSilencer)'), 'runYouTubeAsk & Route B clean up media silencer intervals');

  const compactFlags = getAdaptiveWindowFlags(420, 620);
  const mediumFlags = getAdaptiveWindowFlags(640, 620);
  const wideFlags = getAdaptiveWindowFlags(900, 620);
  assert.equal(compactFlags.compactTtsBar, true);
  assert.equal(mediumFlags.compactTtsBar, true);
  assert.equal(wideFlags.compactTtsBar, false);

  // Exercise silenceWatchDocumentMedia in isolated VM against mock <video autoplay> and #movie_player
  let playProtoCalled = false;
  let pausedCalled = false;
  let playerMuted = false;
  let playerPaused = false;
  const attachedEvents: string[] = [];

  const mockVideo: any = {
    tagName: 'VIDEO',
    autoplay: true,
    defaultMuted: false,
    muted: false,
    volume: 0.9,
    paused: false,
    removeAttributeCalled: false,
    removeAttribute(name: string) {
      if (name === 'autoplay') this.removeAttributeCalled = true;
    },
    pause() {
      this.paused = true;
      pausedCalled = true;
    }
  };
  const mockPlayer = {
    mute() { playerMuted = true; },
    pauseVideo() { playerPaused = true; }
  };

  function FakeMediaElement() {}
  FakeMediaElement.prototype.play = function () {
    playProtoCalled = true;
    return Promise.resolve();
  };

  const listeners = new Map<string, Array<(ev: any) => void>>();
  const mockIframeWin: any = {
    HTMLMediaElement: FakeMediaElement
  };
  const mockIframeDoc: any = {
    addEventListener(evt: string, fn: (ev: any) => void) {
      attachedEvents.push(evt);
      const arr = listeners.get(evt) || [];
      arr.push(fn);
      listeners.set(evt, arr);
    },
    querySelectorAll: (sel: string) => (sel === 'video, audio' ? [mockVideo] : []),
    getElementById: (id: string) => (id === 'movie_player' ? mockPlayer : null),
    querySelector: () => null
  };

  const makeMockEl = (tag: string): any => {
    const attrs: Record<string, string> = {};
    const children: any[] = [];
    const el: any = {
      tagName: String(tag || 'div').toUpperCase(),
      style: {},
      dataset: {},
      className: '',
      textContent: '',
      children,
      childNodes: children,
      isConnected: true,
      classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); },
      getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
      hasAttribute: (k: string) => k in attrs,
      removeAttribute: (k: string) => { delete attrs[k]; },
      appendChild: (c: any) => { children.push(c); return c; },
      insertBefore: (c: any) => { children.unshift(c); return c; },
      remove: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      attachShadow: () => {
        const sr = makeMockEl('shadow-root');
        el.shadowRoot = sr;
        return sr;
      }
    };
    return el;
  };
  const mockDocument: any = {
    readyState: 'complete',
    documentElement: makeMockEl('html'),
    head: makeMockEl('head'),
    body: makeMockEl('body'),
    createElement: (tag: string) => makeMockEl(tag),
    createElementNS: (_ns: string, tag: string) => makeMockEl(tag),
    createTextNode: (txt: string) => ({ nodeType: 3, textContent: String(txt || '') }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const mockWindow: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm', clipboard: { writeText: async () => {} } },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: mockDocument
  };
  mockWindow.window = mockWindow;
  const ctx: Record<string, any> = {
    window: mockWindow,
    self: mockWindow,
    globalThis: mockWindow,
    document: mockDocument,
    navigator: mockWindow.navigator,
    location: mockWindow.location,
    localStorage: mockWindow.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setTimeout(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setInterval(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => String(s) },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = mockWindow.__yt_summariser_test;

  u.silenceWatchDocumentMedia(mockIframeWin, mockIframeDoc);

  assert.equal(mockVideo.autoplay, false);
  assert.equal(mockVideo.defaultMuted, true);
  assert.equal(mockVideo.muted, true);
  assert.equal(mockVideo.volume, 0);
  assert.equal(mockVideo.removeAttributeCalled, true);
  assert.equal(pausedCalled, true);
  assert.equal(playerMuted, true);
  assert.equal(playerPaused, true);
  assert.ok(attachedEvents.includes('play') && attachedEvents.includes('volumechange'));

  // Subsequent play() attempt on overridden prototype must not run original play and must re-mute/pause
  mockVideo.paused = false;
  mockVideo.muted = false;
  mockVideo.volume = 0.8;
  await FakeMediaElement.prototype.play.call(mockVideo);
  assert.equal(playProtoCalled, false, 'Original HTMLMediaElement.prototype.play is blocked inside hidden watch frame');
  assert.equal(mockVideo.muted, true);
  assert.equal(mockVideo.volume, 0);
  assert.equal(mockVideo.paused, true);
});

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

  // Script parser handles both fenced JSON and markdown Speaker: dialogue fallback
  const colonScript = '**Alex**: Welcome listeners [00:05]!\nMaya: Notice the FP8 vector speedup [08:45].';
  const parsedColon = parsePodcastScriptResponse(colonScript, hosts5, { episodeTitle: 'Custom Pod' });
  assert.equal(parsedColon.title, 'Custom Pod');
  assert.equal(parsedColon.turns.length, 2);
  assert.equal(parsedColon.turns[0].speaker, 'Alex');
  assert.equal(parsedColon.turns[1].speaker, 'Maya');
  assert.equal(parsedColon.turns[1].timestampSec, 525);

  // Interactive voice/text listener interruption splices after paused turn index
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

  // Multi-speaker TTS body builds valid 2-speaker speechConfig for Gemini Audio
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
  assert.equal(sanitizeSpokenTurnText("This is Alex, jumping straight into the architecture.", hostNames), 'jumping straight into the architecture.');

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

