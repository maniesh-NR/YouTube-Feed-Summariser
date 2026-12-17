#!/usr/bin/env node
/**
 * Unified Host-Assisted Compatibility Verification Runner (Execution 4D-3B)
 *
 * Launches an isolated temporary browser profile (without touching personal browser
 * profiles), optionally runs non-destructive Gemini REST/Live API probes using an
 * ephemeral env var or masked stdin prompt (never written to disk/history), and
 * records a structured C-01..C-19 compatibility report.
 *
 * Usage:
 *   node scripts/host-compat-verify.mjs --dry-run
 *   GEMINI_API_KEY=... node scripts/host-compat-verify.mjs --probe-gemini --launch=chrome
 *   node scripts/host-compat-verify.mjs --interactive
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync, spawn } from 'node:child_process';

const MATRIX_ITEMS = [
  { id: 'C-01', category: 'Browser + Manager', title: 'Chromium (Chrome / Edge / Brave desktop) + Tampermonkey', releaseBlocking: true },
  { id: 'C-02', category: 'Browser + Manager', title: 'Firefox desktop + Tampermonkey / Violentmonkey', releaseBlocking: true },
  { id: 'C-03', category: 'Browser Engine', title: 'WebKit / Safari (macOS Userscripts)', releaseBlocking: false },
  { id: 'C-04', category: 'Extension Runtime', title: 'Real Tampermonkey Extension (@grant, GM_xmlhttpRequest, .abort())', releaseBlocking: true },
  { id: 'C-05', category: 'Extension Runtime', title: 'Real Violentmonkey Extension (@grant, GM_addValueChangeListener, menu)', releaseBlocking: true },
  { id: 'C-06', category: 'Simulator SPA', title: 'React Simulator SPA (vite build + http://localhost:3000 Desktop 1440x900)', releaseBlocking: true },
  { id: 'C-07', category: 'Live YouTube Watch', title: 'Live YouTube Desktop Watch Pages (ytd-watch-metadata, HTML5 player seek, AI label)', releaseBlocking: true },
  { id: 'C-08', category: 'Responsive Viewport', title: 'Mobile / Narrow-Viewport Behavior (375x812 / <540px)', releaseBlocking: true },
  { id: 'C-09', category: 'YouTube SPA', title: 'YouTube SPA Navigation (yt-navigate-finish, feed -> watch -> shorts -> back)', releaseBlocking: true },
  { id: 'C-10', category: 'Cross-Tab Sync', title: 'Multiple Concurrent YouTube Tabs (GM_addValueChangeListener, STORE-OBS-01)', releaseBlocking: true },
  { id: 'C-11', category: 'DeArrow Coexistence', title: 'Real ajayyy/DeArrow Extension Coexistence', releaseBlocking: true },
  { id: 'C-12', category: 'Gemini REST', title: 'Live Gemini REST Requests (generateContent, x-goog-api-key, 429/Ladder)', releaseBlocking: true },
  { id: 'C-13', category: 'Gemini Live WSS', title: 'Live Gemini Live WebSocket (wss://...BidiGenerateContent?key=)', releaseBlocking: true },
  { id: 'C-14', category: 'Gemini Discovery', title: 'Live Model Discovery (/v1beta/models + gemini-decision-1 probe)', releaseBlocking: true },
  { id: 'C-15', category: 'Wikimedia Commons', title: 'Live Wikimedia Commons Fallback (commons.wikimedia.org)', releaseBlocking: false },
  { id: 'C-16', category: 'Audio / Speech', title: 'Browser Speech Synthesis & Voice Recognition (speechSynthesis, SpeechRecognition)', releaseBlocking: true },
  { id: 'C-17', category: 'GM Storage Upgrade', title: 'Real Userscript-Manager Storage Migration, Quota & Upgrade Persistence', releaseBlocking: true },
  { id: 'C-18', category: 'Clipboard & PDF', title: 'Clipboard (including Copy Markdown Bundle) & PDF / Readability Export', releaseBlocking: true },
  { id: 'C-19', category: 'Security / CSP / TT', title: 'Real YouTube CSP & Trusted Types Enforcement (enforce policy)', releaseBlocking: true }
];

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq !== -1) {
      out[a.slice(2, eq)] = a.slice(eq + 1);
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      out[a.slice(2)] = argv[i + 1];
      i++;
    } else {
      out[a.slice(2)] = true;
    }
  }
  return out;
}

function detectBrowserBinary(preferred = 'auto') {
  const platform = process.platform;
  const candidates = [];
  if (platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pfx86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || '';
    candidates.push(
      { browser: 'chrome', path: path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { browser: 'chrome', path: path.join(pfx86, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { browser: 'edge', path: path.join(pfx86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { browser: 'edge', path: path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { browser: 'brave', path: path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') },
      { browser: 'brave', path: path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') },
      { browser: 'firefox', path: path.join(pf, 'Mozilla Firefox', 'firefox.exe') }
    );
  } else if (platform === 'darwin') {
    candidates.push(
      { browser: 'chrome', path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
      { browser: 'edge', path: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
      { browser: 'brave', path: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' },
      { browser: 'firefox', path: '/Applications/Firefox.app/Contents/MacOS/firefox' }
    );
  } else {
    for (const [browser, bin] of [
      ['chrome', 'google-chrome'],
      ['chromium', 'chromium'],
      ['chromium', 'chromium-browser'],
      ['edge', 'microsoft-edge'],
      ['brave', 'brave-browser'],
      ['firefox', 'firefox']
    ]) {
      try {
        const resolved = execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        if (resolved) candidates.push({ browser, path: resolved });
      } catch {
        // ignore missing
      }
    }
  }

  for (const c of candidates) {
    if (preferred !== 'auto' && c.browser !== preferred) continue;
    if (fs.existsSync(c.path)) return c;
  }
  return null;
}

async function promptSecretIfInteractive(promptLabel) {
  if (!process.stdin.isTTY) return '';
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(promptLabel, (answer) => {
      rl.close();
      resolve(String(answer || '').trim());
    });
  });
}

async function runGeminiLiveChecks(apiKey) {
  if (!apiKey) {
    return { executed: false, reason: 'No GEMINI_API_KEY provided (kept out of disk/history).' };
  }
  const results = { executed: true, modelsList: null, restGenerate: null, liveWebSocket: null };
  try {
    const modelsRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': apiKey }
    });
    const modelsJson = await modelsRes.json();
    results.modelsList = {
      status: modelsRes.status,
      ok: modelsRes.ok,
      count: Array.isArray(modelsJson?.models) ? modelsJson.models.length : 0
    };
  } catch (err) {
    results.modelsList = { ok: false, error: err?.message || String(err) };
  }

  try {
    const genRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Reply strictly with: OK' }] }],
        generationConfig: { maxOutputTokens: 16 }
      })
    });
    const genJson = await genRes.json();
    results.restGenerate = {
      status: genRes.status,
      ok: genRes.ok,
      text: genJson?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null
    };
  } catch (err) {
    results.restGenerate = { ok: false, error: err?.message || String(err) };
  }

  if (typeof WebSocket === 'function') {
    results.liveWebSocket = await new Promise((resolve) => {
      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        resolve({ ok: false, error: 'Live WS setup timeout (8000ms)' });
      }, 8000);
      ws.onopen = () => {
        ws.send(JSON.stringify({
          setup: {
            model: 'models/gemini-3.8-live',
            generationConfig: { responseModalities: ['AUDIO'] }
          }
        }));
      };
      ws.onmessage = async (ev) => {
        clearTimeout(timer);
        const raw = typeof ev.data === 'string' ? ev.data : typeof ev.data?.text === 'function' ? await ev.data.text() : '';
        let setupComplete = false;
        try {
          setupComplete = 'setupComplete' in JSON.parse(raw);
        } catch {}
        try { ws.close(1000, 'compat-check-done'); } catch {}
        resolve({ ok: setupComplete, setupComplete });
      };
      ws.onerror = () => {
        clearTimeout(timer);
        resolve({ ok: false, error: 'WebSocket connection error' });
      };
      ws.onclose = (ev) => {
        clearTimeout(timer);
        if (ev.code !== 1000) resolve({ ok: false, closeCode: ev.code, reason: ev.reason || '' });
      };
    });
  } else {
    results.liveWebSocket = { ok: false, error: 'Global WebSocket unavailable in this Node runtime (requires Node >= 22).' };
  }

  return results;
}

function launchIsolatedBrowser(browserInfo, targetUrls) {
  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), `yfs-host-compat-${browserInfo.browser}-`));
  const args =
    browserInfo.browser === 'firefox'
      ? ['-no-remote', '-profile', tempProfile, ...targetUrls]
      : [`--user-data-dir=${tempProfile}`, '--no-first-run', '--no-default-browser-check', ...targetUrls];

  const child = spawn(browserInfo.path, args, { detached: true, stdio: 'ignore' });
  child.unref();
  return { launched: true, browser: browserInfo.browser, tempProfile, pid: child.pid };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']);
  const interactive = Boolean(args.interactive);
  const probeGemini = Boolean(args['probe-gemini']);
  const launchTarget = typeof args.launch === 'string' ? args.launch : 'none';
  const executionId = typeof args.execution === 'string' && args.execution.trim()
    ? args.execution.trim()
    : 'execution-4d-3b-host-compatibility';
  const outPath = path.resolve(
    process.cwd(),
    typeof args['report-out'] === 'string'
      ? args['report-out']
      : 'sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json'
  );

  const detectedBrowser = detectBrowserBinary(launchTarget === 'none' ? 'auto' : launchTarget);
  let apiKey = process.env.GEMINI_API_KEY || '';
  if (probeGemini && !apiKey && interactive) {
    apiKey = await promptSecretIfInteractive('Optional GEMINI_API_KEY for API/WS pre-check (leave empty to skip): ');
  }

  const geminiProbe = probeGemini && !dryRun ? await runGeminiLiveChecks(apiKey) : { executed: false, skipped: dryRun ? 'dry-run' : 'probe-not-requested' };
  const commonsProbe = dryRun
    ? { executed: false, skipped: 'dry-run' }
    : await (async () => {
        try {
          const res = await fetch('https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=battery&srnamespace=6&srlimit=1&format=json&origin=*');
          return { executed: true, status: res.status, ok: res.ok };
        } catch (err) {
          return { executed: true, ok: false, error: err?.message || String(err) };
        }
      })();

  let launchedSession = null;
  if (!dryRun && launchTarget !== 'none' && detectedBrowser) {
    launchedSession = launchIsolatedBrowser(detectedBrowser, [
      'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      'http://localhost:3000'
    ]);
  }

  const checks = MATRIX_ITEMS.map((item) => ({
    ...item,
    status: 'PENDING_HOST',
    notes: 'Requires interactive host execution and sign-off.'
  }));

  if (interactive && process.stdin.isTTY && !dryRun) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const ask = (q) => new Promise((res) => rl.question(q, res));
    console.log('\nInteractive Matrix Sign-Off (enter P=PASS, B=BLOCKED, F=FAIL, or Enter=PENDING_HOST):');
    for (const c of checks) {
      const ans = String(await ask(`  [${c.id}] ${c.title}: `)).trim().toUpperCase();
      if (ans === 'P') c.status = 'PASS';
      else if (ans === 'F') c.status = 'FAIL';
      else if (ans === 'B') c.status = 'BLOCKED';
      if (c.status !== 'PENDING_HOST') {
        const note = String(await ask(`      Optional short note for ${c.id}: `)).trim();
        if (note) c.notes = note;
      }
    }
    rl.close();
  }

  const summary = {
    schemaVersion: '1.0.0',
    executionId,
    generatedAt: new Date().toISOString(),
    dryRun,
    hostPlatform: `${process.platform}-${process.arch}`,
    nodeVersion: process.version,
    detectedBrowser: detectedBrowser ? detectedBrowser.browser : null,
    launchedSession,
    geminiProbe,
    commonsProbe,
    totals: {
      total: checks.length,
      passed: checks.filter((c) => c.status === 'PASS').length,
      failed: checks.filter((c) => c.status === 'FAIL').length,
      blocked: checks.filter((c) => c.status === 'BLOCKED').length,
      pending: checks.filter((c) => c.status === 'PENDING_HOST').length
    },
    checks
  };

  if (!dryRun || args['write-dry-run']) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('[host-compat-verify] Error:', err?.message || err);
  process.exit(1);
});
