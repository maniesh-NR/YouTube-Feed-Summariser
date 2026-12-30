import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

export async function runSimulatorUiTests() {
  console.log('\n--- Running Test Suite 5: SolidJS Simulator Parity, Accessibility & Mobile Stress ---');
  const EXPECTED_TOTAL = 376;
  let passed = 0;
  let server;
  let browser;

  try {
    server = await createServer({
      server: {
        host: '127.0.0.1',
        port: 0,
        hmr: false,
        watch: null
      },
      logLevel: 'silent'
    });
    await server.listen();
    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 4173;
    const baseUrl = `http://127.0.0.1:${port}/`;

    let executablePath = undefined;
    const knownPaths = [
      '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
      '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell'
    ];
    for (const p of knownPaths) {
      if (fs.existsSync(p)) {
        executablePath = p;
        break;
      }
    }

    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 }
    });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    let dialogTriggered = false;
    page.on('dialog', async (d) => {
      dialogTriggered = true;
      await d.dismiss();
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');

    // 1. Open first two video summary windows via 3-dot card menus
    const menuButtons = page.locator('button[title="Action menu"]');
    await menuButtons.nth(0).click();
    await page.locator('span:text-is("Summarize")').first().click();
    await page.waitForSelector('.yt-window-box[data-video-id="D_clickbait_chip"]');

    // Minimize window 1 first so card 2 3-dot menu is unobscured
    await page.locator('.yt-window-box[data-video-id="D_clickbait_chip"] button[aria-label="Minimize window"]').click();
    await page.waitForTimeout(100);
    const liveAfterMin = await page.locator('[data-ytais-live-region="true"]').textContent();
    assert.ok((liveAfterMin || '').includes('Minimized'), 'Simulator ARIA live region announces window minimization');
    passed++;

    await menuButtons.nth(1).click();
    await page.locator('span:text-is("Summarize")').first().click();
    await page.waitForSelector('.yt-window-box[data-video-id="D_space_webb"]');

    // Restore window 1 via dock tab
    const restoreBtn = page.locator('button[title="Restore window"]').first();
    await restoreBtn.click();
    await page.waitForSelector('.yt-window-box[data-video-id="D_clickbait_chip"]');
    const liveAfterRestore = await page.locator('[data-ytais-live-region="true"]').textContent();
    assert.ok((liveAfterRestore || '').includes('Restored'), 'Simulator ARIA live region announces window restoration');
    passed++;

    // 2. Verify all 8 resize handles + keyboard move/resize + north drag in Simulator
    const win1 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    const handleDirs = await win1.locator('.yt-resize-handle').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-resize-dir')).sort()
    );
    assert.deepEqual(handleDirs, ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w'], 'Simulator renders all 8 resize handles');
    passed++;

    const boxBefore = await win1.boundingBox();
    const grip = win1.locator('.yt-win-drag-grip');
    await grip.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    const boxAfterGrip = await win1.boundingBox();
    assert.ok(boxAfterGrip && boxBefore && Math.round(boxAfterGrip.x - boxBefore.x) === 16, 'Simulator grip ArrowRight moves left +16px');
    assert.ok(boxAfterGrip && boxBefore && Math.round(boxAfterGrip.y - boxBefore.y) === 48, 'Simulator grip Shift+ArrowDown moves top +48px');
    passed += 2;

    const northHandle = win1.locator('[data-resize-dir="n"]');
    await northHandle.focus();
    await page.keyboard.press('ArrowUp');
    const boxAfterNorth = await win1.boundingBox();
    assert.ok(boxAfterNorth && boxAfterGrip && Math.round(boxAfterNorth.height - boxAfterGrip.height) === 16, 'Simulator N handle ArrowUp expands height +16px');
    passed++;

    // 3. Multi-window per-card toast isolation
    await win1.locator('.yt-tts-skip-silence-btn').click();
    const toastWin1Visible = await page.locator('[data-toast-video-id="D_clickbait_chip"]').isVisible();
    const toastWin2Count = await page.locator('[data-toast-video-id="D_space_webb"]').count();
    assert.ok(toastWin1Visible, 'Simulator renders scoped TTS toast inside triggered window');
    assert.equal(toastWin2Count, 0, 'Simulator TTS toast isolates strictly to target video window');
    passed++;

    // 4. Compact Options persistence across page reload
    const seHandle = win1.locator('[data-resize-dir="se"]');
    const seBox = await seHandle.boundingBox();
    if (seBox && boxAfterNorth) {
      await page.mouse.move(seBox.x + seBox.width / 2, seBox.y + seBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(boxAfterNorth.x + 420, boxAfterNorth.y + 420, { steps: 6 });
      await page.mouse.up();
    }
    const tierAfterResize = await win1.getAttribute('data-size-tier');
    assert.equal(tierAfterResize, 'compact', 'Resizing Simulator window below 540px enters compact tier');
    const compactOptsBtn = win1.locator('.yt-compact-options-btn');
    await compactOptsBtn.click();
    const storedCompactOpts = await page.evaluate(() => localStorage.getItem('yt_compact_options_expanded'));
    assert.ok(storedCompactOpts && storedCompactOpts.includes('"D_clickbait_chip":true'), 'Simulator persists compact Options disclosure to localStorage');
    passed += 2;

    // 5. ARIA rating announcement + YouTube Ask fallback transition announcement
    const ratingUpBtn = win1.locator('.yt-rating-up').first();
    await ratingUpBtn.click();
    const liveAfterRating = await page.locator('[data-ytais-live-region="true"]').textContent();
    assert.equal(liveAfterRating, 'Thumbs up rating saved', 'Simulator ARIA live region announces thumbs up rating persistence');
    passed++;

    // Select Ask + Simulate Ask failure -> click Regenerate
    const modelSelect = win1.locator('select[aria-label="Gemini Model Selector"]');
    const hasAskOption = await win1.locator('option[value="Ask"]').count();
    assert.ok(hasAskOption > 0, 'Simulator exposes YouTube Ask option in model selector');
    await modelSelect.selectOption('Ask');
    const failToggle = win1.locator('label:has-text("Simulate Ask failure") input[type="checkbox"]');
    await failToggle.check();
    await win1.locator('button:text-is("Regenerate")').first().click();
    const liveAfterAsk = await page.locator('[data-ytais-live-region="true"]').textContent();
    assert.ok((liveAfterAsk || '').includes('YouTube Ask failed, switched to'), 'Simulator ARIA live region announces Ask fallback model transition');
    passed++;

    // Reload persistence check for compact Options state
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('button[title="Action menu"]').nth(0).click();
    await page.locator('span:text-is("Summarize")').first().click();
    await page.waitForSelector('.yt-window-box[data-video-id="D_clickbait_chip"]');
    const storedAfterReload = await page.evaluate(() => localStorage.getItem('yt_compact_options_expanded'));
    assert.ok(storedAfterReload && storedAfterReload.includes('"D_clickbait_chip":true'), 'Compact Options preference survives page reload');
    passed++;

    // 5b. Stage 4 FEAT-01 (Interactive Timestamp Jump + Follow-Along Lock) & FEAT-03 (Summary Persona persistence)
    const winReloaded = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    const tsBtn = winReloaded.locator('.yt-ts-jump-btn[data-seek-ts="[02:15]"]').first();
    await tsBtn.click();
    const liveAfterSeek = await page.locator('[data-ytais-live-region="true"]').textContent();
    assert.equal(liveAfterSeek, 'Jumped to 02:15', 'Simulator ARIA live region announces timestamp seek');
    assert.ok(await winReloaded.locator('[data-seek-banner="[02:15]"]').isVisible(), 'Simulator shows active seek banner at [02:15]');
    passed += 2;

    // Switch to Transcribe tab and verify Follow-Along Lock toggle + highlighted cue
    await winReloaded.locator('button:has-text("Transcribe")').click();
    const followAlongBtn = winReloaded.locator('.yt-follow-along-btn');
    assert.equal(await followAlongBtn.getAttribute('aria-pressed'), 'true', 'Simulator Follow-Along Lock defaults to true');
    await followAlongBtn.click();
    assert.equal(await followAlongBtn.getAttribute('aria-pressed'), 'false', 'Simulator Follow-Along Lock toggles off');
    passed += 2;

    // Switch Summary Persona to Deep Technical / Code -> updates prompt inspector -> survives reload
    const personaSelect = winReloaded.locator('select.yt-persona-select');
    await personaSelect.selectOption('technical');
    const promptPreview = await winReloaded.locator('.yt-system-prompt-preview').textContent();
    assert.ok((promptPreview || '').includes('Principal Systems Engineer'), 'Simulator persona selector updates live Gemini systemInstruction');
    passed++;

    // 5c. Stage 4 FEAT-02 Per-channel auto-title Exempt rule updates card title & survives reload
    // Minimize window so card header is unobstructed
    await winReloaded.locator('button[aria-label="Minimize window"]').click();
    const firstCard = page.locator('[data-card-video-id="D_clickbait_chip"]');
    await firstCard.locator('.yt-channel-rule-btn').click();
    await firstCard.locator('.yt-channel-rule-menu [data-rule-option="exempt"]').click();
    const firstCardTitleAfterExempt = await firstCard.locator('.yt-card-display-title').textContent();
    assert.equal(firstCardTitleAfterExempt, 'New RISC-V 128-Core Server Processor Announced', 'FEAT-02: Setting Tech Frontier Exempt yields immediately to DeArrow');

    await page.reload({ waitUntil: 'networkidle' });
    const persistedPersona = await page.evaluate(() => localStorage.getItem('yt_summary_persona'));
    const persistedChannelRules = await page.evaluate(() => localStorage.getItem('yt_channel_title_rules'));
    assert.equal(persistedPersona, 'technical', 'FEAT-03: Persona preset survives page reload');
    assert.ok((persistedChannelRules || '').includes('"tech frontier":"exempt"'), 'FEAT-02: Channel rule survives page reload');
    // Re-open window before mobile layout stress test
    await page.locator('button[title="Action menu"]').nth(0).click();
    await page.locator('span:text-is("Summarize")').first().click();
    await page.waitForSelector('.yt-window-box[data-video-id="D_clickbait_chip"]');
    passed += 3;

    // 5d. Stage 5 FEAT-04 Long-video Chapter Bar + FEAT-06 Markdown (.md) Export triggers
    await winReloaded.locator('button[aria-label="Minimize window"]').click();
    const longCard = page.locator('[data-card-video-id="D_long_lecture"]');
    await longCard.locator('button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const winLong = page.locator('.yt-window-box[data-video-id="D_long_lecture"]');
    await winLong.waitFor();
    const chapterCount = await winLong.locator('.yt-chapter-btn').count();
    assert.equal(chapterCount, 4, 'FEAT-04: Simulator renders 4 chapter navigation buttons for D_long_lecture');
    const chunkMeta = await winLong.locator('.yt-chapter-meta').textContent();
    assert.ok((chunkMeta || '').includes('>45m'), 'FEAT-04: Simulator displays >45m chapter-aware chunked badge');
    const secChapBtn = winLong.locator('.yt-chapter-btn[data-chapter-ts="[14:20]"]');
    await secChapBtn.click();
    assert.ok((await winLong.locator('[data-seek-banner="[14:20]"]').isVisible()), 'FEAT-04: Clicking chapter button seeks to [14:20]');
    assert.equal(await page.locator('[data-ytais-live-region="true"]').textContent(), 'Jumped to 14:20', 'FEAT-04: Chapter jump updates ARIA live region');

    await winLong.locator('.yt-win-export-btn').click();
    assert.ok(await winLong.locator('.yt-export-md-btn').isVisible(), 'FEAT-06: Export menu exposes Markdown / Obsidian (.md) button');
    assert.ok(await winLong.locator('.yt-export-copy-md-btn').isVisible(), 'Quick Action: Export menu exposes Copy Markdown Bundle button');
    await winLong.evaluate(() => {
      window.__ytaisLastCopiedMd = '';
      try {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (txt) => {
              window.__ytaisLastCopiedMd = String(txt);
            }
          }
        });
      } catch {}
    });
    await winLong.locator('.yt-export-copy-md-btn').click();
    await page.waitForTimeout(40);
    const simCopiedMd = await page.evaluate(() => window.__ytaisLastCopiedMd || '');
    assert.ok(
      simCopiedMd.startsWith('---\n') && simCopiedMd.includes('D_long_lecture') && (await page.locator('[data-ytais-live-region="true"]').textContent()) === 'Copied Obsidian Markdown bundle to clipboard',
      'Quick Action: Clicking Copy Markdown Bundle copies full Obsidian Markdown to clipboard and updates live region'
    );

    await winLong.locator('.yt-win-export-btn').click();
    await winLong.locator('.yt-export-md-btn').click();
    assert.ok(await page.locator('[data-ytais-live-region="true"]').textContent() === 'Exported Obsidian Markdown bundle', 'FEAT-06: Clicking Export .md announces export completion');

    await winLong.locator('.yt-win-readability-btn').click();
    await winLong.locator('.yt-readability-export-md-btn').waitFor({ state: 'visible', timeout: 5000 });
    assert.ok(await winLong.locator('.yt-readability-export-md-btn').isVisible(), 'FEAT-06: Readability mode exposes Export .md button');
    assert.ok(await winLong.locator('.yt-readability-copy-md-btn').isVisible(), 'Quick Action: Readability mode exposes Copy .md button');
    await winLong.locator('.yt-readability-exit-btn').click();
    passed += 9;

    // 6. Mobile narrow viewport (<400px) & multi-width TTS control bar scaling zero-overflow stress test
    // First check wide/desktop TTS fit
    const desktopTtsMetrics = await page.evaluate(() => {
      const winBox = document.querySelector('.yt-window-box[data-video-id="D_long_lecture"]');
      const ttsBar = winBox?.querySelector('.yt-tts-control-bar');
      const speedBtns = winBox?.querySelector('.yt-tts-speed-btns');
      const winRect = winBox?.getBoundingClientRect();
      const ttsRect = ttsBar?.getBoundingClientRect();
      return {
        tier: winBox?.getAttribute('data-size-tier'),
        ttsFitsInsideWin: Boolean(winRect && ttsRect && ttsRect.right <= winRect.right + 1.5 && ttsRect.left >= winRect.left - 1.5),
        ttsNoScrollOverflow: Boolean(ttsBar && ttsBar.scrollWidth <= ttsBar.clientWidth + 2),
        speedBtnsDisplay: speedBtns ? getComputedStyle(speedBtns).display : 'none'
      };
    });
    assert.ok(desktopTtsMetrics.ttsFitsInsideWin, 'Desktop Simulator TTS bar fits within floating window bounds');
    assert.ok(desktopTtsMetrics.ttsNoScrollOverflow, 'Desktop Simulator TTS bar has no internal horizontal overflow');
    assert.notEqual(desktopTtsMetrics.speedBtnsDisplay, 'none', 'Desktop Simulator keeps granular speed buttons visible');

    // Resize floating window to compact (420px) and medium (620px) via SE handle or viewport
    await page.setViewportSize({ width: 620, height: 812 });
    await page.waitForTimeout(120);
    const mediumTtsMetrics = await page.evaluate(() => {
      const winBox = document.querySelector('.yt-window-box[data-video-id="D_long_lecture"]');
      const ttsBar = winBox?.querySelector('.yt-tts-control-bar');
      const speedBtns = winBox?.querySelector('.yt-tts-speed-btns');
      const winRect = winBox?.getBoundingClientRect();
      const ttsRect = ttsBar?.getBoundingClientRect();
      return {
        tier: winBox?.getAttribute('data-size-tier'),
        compactAttr: ttsBar?.getAttribute('data-compact-tts'),
        ttsFitsInsideWin: Boolean(winRect && ttsRect && ttsRect.right <= winRect.right + 1.5 && ttsRect.left >= winRect.left - 1.5),
        ttsNoScrollOverflow: Boolean(ttsBar && ttsBar.scrollWidth <= ttsBar.clientWidth + 2),
        speedBtnsDisplay: speedBtns ? getComputedStyle(speedBtns).display : 'none'
      };
    });
    assert.equal(mediumTtsMetrics.compactAttr, 'true', '620px viewport activates compact TTS bar attribute');
    assert.ok(mediumTtsMetrics.ttsFitsInsideWin && mediumTtsMetrics.ttsNoScrollOverflow, 'Medium Simulator TTS bar wraps cleanly without clipping');
    assert.notEqual(mediumTtsMetrics.speedBtnsDisplay, 'none', 'Medium Simulator keeps wrapping speed buttons visible');

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(150);
    const mobileMetrics = await page.evaluate(() => {
      const winBox = document.querySelector('.yt-window-box[data-video-id="D_long_lecture"]');
      const ttsBar = winBox?.querySelector('.yt-tts-control-bar');
      const speedBtns = winBox?.querySelector('.yt-tts-speed-btns');
      const rect = winBox?.getBoundingClientRect();
      const ttsRect = ttsBar?.getBoundingClientRect();
      return {
        innerWidth: window.innerWidth,
        docScrollWidth: document.documentElement.scrollWidth,
        winLeft: rect?.left || 0,
        winRight: rect?.right || 0,
        winWidth: rect?.width || 0,
        tier: winBox?.getAttribute('data-size-tier'),
        ttsFitsInsideWin: Boolean(rect && ttsRect && ttsRect.right <= rect.right + 1.5 && ttsRect.left >= rect.left - 1.5),
        ttsNoScrollOverflow: Boolean(ttsBar && ttsBar.scrollWidth <= ttsBar.clientWidth + 2),
        speedBtnsDisplay: speedBtns ? getComputedStyle(speedBtns).display : 'none'
      };
    });
    assert.ok(mobileMetrics.docScrollWidth <= mobileMetrics.innerWidth, `Mobile 375px Simulator has zero horizontal overflow (${mobileMetrics.docScrollWidth} <= ${mobileMetrics.innerWidth})`);
    assert.ok(mobileMetrics.winLeft >= 0 && mobileMetrics.winRight <= mobileMetrics.innerWidth, `Mobile 375px floating window fits inside viewport (${mobileMetrics.winLeft}..${mobileMetrics.winRight} <= ${mobileMetrics.innerWidth})`);
    assert.equal(mobileMetrics.tier, 'compact', 'Mobile 375px Simulator enters compact tier');
    assert.ok(mobileMetrics.ttsFitsInsideWin && mobileMetrics.ttsNoScrollOverflow, 'Mobile 375px Simulator TTS bar wraps cleanly inside compact window');
    assert.equal(mobileMetrics.speedBtnsDisplay, 'none', 'Mobile 375px compact Simulator collapses speed pills cleanly while keeping speed slider');
    assert.equal(dialogTriggered, false, 'Simulator emits zero blocking alert/confirm dialogs');
    assert.equal(pageErrors.length, 0, `Zero runtime page errors (${pageErrors.join('; ')})`);
    passed += 12;

    // 7. FEAT-07 Interactive Multi-Host Podcast Studio inside React Simulator (desktop & 375px mobile)
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.waitForTimeout(100);
    await winLong.locator('.yt-podcast-mode-btn').click();
    await winLong.locator('.yt-podcast-studio').waitFor({ state: 'visible' });

    // Configure 4 hosts & generate podcast
    await winLong.locator('.yt-podcast-host-count-select').selectOption('4');
    await page.waitForFunction(() => document.querySelectorAll('.yt-podcast-host-card').length === 4);
    await winLong.locator('.yt-podcast-generate-btn').click();
    await winLong.locator('.yt-podcast-player-card').waitFor({ state: 'visible' });

    const simPodcastInfo = await page.evaluate(() => {
      const box = document.querySelector('.yt-window-box[data-video-id="D_long_lecture"]');
      const turns = Array.from(box?.querySelectorAll('.yt-podcast-turn') || []);
      const speakers = new Set(turns.map((el) => el.querySelector('.yt-podcast-turn-speaker')?.textContent?.trim()));
      const hostNames = Array.from(box?.querySelectorAll('.yt-podcast-host-name-input') || []).map((i) => i.value);
      return {
        turnCount: turns.length,
        hostCount: hostNames.length,
        allHostsPresent: hostNames.every((n) => speakers.has(n))
      };
    });
    assert.equal(simPodcastInfo.hostCount, 4, 'Simulator configures 4 podcast hosts');
    assert.ok(simPodcastInfo.turnCount >= 5, 'Simulator generates multi-turn podcast script');
    assert.ok(simPodcastInfo.allHostsPresent, 'Simulator includes all 4 hosts in podcast dialogue');

    // Typed question & Voice interruption
    await winLong.locator('.yt-podcast-qa-input').fill('How do ReadIndex leases avoid disk fsync latency?');
    await winLong.locator('.yt-podcast-ask-btn').click();
    await winLong.locator('.yt-podcast-turn-user').waitFor({ state: 'visible' });
    await winLong.locator('.yt-podcast-turn-reply').first().waitFor({ state: 'visible' });

    // Wait for background multi-part podcast generation to finish so completion toast does not race voice toast
    await winLong.locator('.yt-podcast-gen-badge.complete').waitFor({ state: 'visible' });

    // 1) Test unavailable browser (no SpeechRecognition) does NOT fabricate or auto-submit voice questions
    await page.evaluate(() => {
      window.__simOrigSpeechRec = window.SpeechRecognition;
      window.__simOrigWebkitSpeechRec = window.webkitSpeechRecognition;
      delete window.SpeechRecognition;
      delete window.webkitSpeechRecognition;
    });
    await winLong.locator('.yt-podcast-mic-btn').evaluate((btn) => btn.click());
    await page.waitForTimeout(160);
    const podUnsupportedCount = await winLong.locator('.yt-podcast-turn-user').count();
    const podUnsupportedToast = (await winLong.locator('.yt-tts-toast').textContent()) || '';
    assert.equal(podUnsupportedCount, 1, 'Simulator Podcast mic does not auto-submit fabricated turns when Web Speech is unavailable');
    assert.ok(podUnsupportedToast.includes('not support Web Speech Recognition'), `Simulator Podcast mic shows truthful unavailable toast (got "${podUnsupportedToast}")`);

    // 2) Test real SpeechRecognition voice interruption captures transcript & submits turn
    await page.evaluate(() => {
      window.SpeechRecognition = class SimMockPodcastSpeechRec {
        start() {
          queueMicrotask(() => {
            this.onresult?.({
              results: [[{ transcript: 'Why do split votes resolve faster with randomized timeouts?' }]]
            });
            this.onend?.();
          });
        }
        abort() {}
      };
    });
    await winLong.locator('.yt-podcast-mic-btn').click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.yt-window-box[data-video-id="D_long_lecture"] .yt-podcast-turn-user')
          .length >= 2
    );

    // Also test composer mic permission-denied error + real SpeechRecognition capture without closing
    await page.evaluate(() => {
      window.SpeechRecognition = class SimMockDeniedSpeechRec {
        start() {
          queueMicrotask(() => {
            this.onerror?.({ error: 'not-allowed' });
            this.onend?.();
          });
        }
        abort() {}
      };
    });
    await winLong.locator('[data-mode="summary"]').click();
    await winLong.locator('.yt-composer-textarea').fill('');
    await winLong.locator('.yt-composer-mic-btn').click();
    await page.waitForTimeout(100);
    const simComposerAfterDenied = await winLong.locator('.yt-composer-textarea').inputValue();
    const simComposerDeniedToast = (await winLong.locator('.yt-tts-toast').textContent()) || '';
    assert.equal(simComposerAfterDenied, '', 'Simulator composer mic never inserts fabricated text on permission error');
    assert.ok(simComposerDeniedToast.includes('Microphone permission was denied'), `Simulator composer mic shows permission-denied toast (got "${simComposerDeniedToast}")`);
    await winLong.locator('[data-mode="podcast"]').click();

    // Verify 375px mobile fit on active Podcast tab
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(140);
    const simMobilePod = await page.evaluate(() => {
      const box = document.querySelector('.yt-window-box[data-video-id="D_long_lecture"]');
      const studio = box?.querySelector('.yt-podcast-studio');
      if (window.__simOrigSpeechRec !== undefined) window.SpeechRecognition = window.__simOrigSpeechRec;
      else delete window.SpeechRecognition;
      if (window.__simOrigWebkitSpeechRec !== undefined) window.webkitSpeechRecognition = window.__simOrigWebkitSpeechRec;
      else delete window.webkitSpeechRecognition;
      delete window.__simOrigSpeechRec;
      delete window.__simOrigWebkitSpeechRec;
      return {
        docOverflow: document.documentElement.scrollWidth > window.innerWidth,
        studioOverflow: Boolean(studio && studio.scrollWidth > studio.clientWidth + 2)
      };
    });
    assert.equal(simMobilePod.docOverflow, false, 'Simulator Podcast tab has zero page overflow at 375px');
    assert.equal(simMobilePod.studioOverflow, false, 'Simulator Podcast studio fits cleanly inside compact 375px window');
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Podcast tests (${pageErrors.join('; ')})`);
    passed += 11;

    // 8. Material You UI Theme Toggle (System / Light / Dark), reload persistence, & OS tracking
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(100);
    const themeToggle = page.locator('[data-testid="app-theme-toggle"]');
    await themeToggle.waitFor({ state: 'visible' });

    // Switch to Light mode
    await themeToggle.locator('button[data-app-theme-option="light"]').click();
    await page.waitForFunction(() => !document.documentElement.classList.contains('dark') && getComputedStyle(document.body).backgroundColor === 'rgb(249, 249, 255)');
    const lightState = await page.evaluate(() => ({
      hasDarkClass: document.documentElement.classList.contains('dark'),
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      stored: localStorage.getItem('yt_app_theme_mode'),
      pressed: document.querySelector('[data-app-theme-option="light"]')?.getAttribute('aria-pressed'),
      overflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    assert.equal(lightState.hasDarkClass, false, 'Light mode removes .dark class from html root');
    assert.equal(lightState.colorScheme, 'light', 'Light mode sets colorScheme to light');
    assert.equal(lightState.stored, 'light', 'Light mode persists in localStorage');
    assert.equal(lightState.pressed, 'true', 'Light toggle button exposes aria-pressed="true"');
    assert.equal(lightState.overflow, false, 'Desktop 1440px Light mode has zero overflow');

    // Switch to Dark mode
    await themeToggle.locator('button[data-app-theme-option="dark"]').click();
    await page.waitForFunction(() => document.documentElement.classList.contains('dark') && getComputedStyle(document.body).backgroundColor === 'rgb(17, 19, 24)');
    const darkState = await page.evaluate(() => ({
      hasDarkClass: document.documentElement.classList.contains('dark'),
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      stored: localStorage.getItem('yt_app_theme_mode'),
      pressed: document.querySelector('[data-app-theme-option="dark"]')?.getAttribute('aria-pressed')
    }));
    assert.equal(darkState.hasDarkClass, true, 'Dark mode adds .dark class to html root');
    assert.equal(darkState.colorScheme, 'dark', 'Dark mode sets colorScheme to dark');
    assert.notEqual(darkState.bodyBg, lightState.bodyBg, 'Dark mode changes Material You surface background color');
    assert.equal(darkState.stored, 'dark', 'Dark mode persists in localStorage');
    assert.equal(darkState.pressed, 'true', 'Dark toggle button exposes aria-pressed="true"');

    // Reload persistence check for Light mode
    await themeToggle.locator('button[data-app-theme-option="light"]').click();
    await page.reload({ waitUntil: 'networkidle' });
    const afterReloadLight = await page.evaluate(() => ({
      hasDarkClass: document.documentElement.classList.contains('dark'),
      stored: localStorage.getItem('yt_app_theme_mode'),
      pressed: document.querySelector('[data-app-theme-option="light"]')?.getAttribute('aria-pressed')
    }));
    assert.equal(afterReloadLight.hasDarkClass, false, 'Light mode survives page reload via anti-FOUC + React init');
    assert.equal(afterReloadLight.stored, 'light', 'localStorage preserves light mode after reload');
    assert.equal(afterReloadLight.pressed, 'true', 'Light toggle stays pressed after reload');

    // System mode follows prefers-color-scheme media query
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.locator('[data-testid="app-theme-toggle"] button[data-app-theme-option="system"]').click();
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));

    // Mobile 375px Light & Dark overflow check
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(120);
    const mobileLightOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(mobileLightOverflow, false, 'Mobile 375px Light mode has zero horizontal overflow');
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Material You theme tests (${pageErrors.join('; ')})`);
    passed += 14;

    // 9. Stage 6 Interactive Feature Parity: Manual music title, Top-left Quick Menu, Movable/Resizable History, Settings & Formatting persistence, & Follow-up Model Dropdown + Ladder Fallback
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(100);

    // Close open summary windows first so feed cards and modals are clean
    const closeBtns9 = page.locator('.yt-window-box .yt-win-close-btn');
    const closeCount9 = await closeBtns9.count();
    for (let i = 0; i < closeCount9; i++) {
      await page.locator('.yt-window-box .yt-win-close-btn').first().click();
    }

    // 9a. Manual music title generation & toggle
    const musicCardSim = page.locator('[data-card-video-id="D_music_exempt"]');
    const initialMusicSim = await musicCardSim.locator('.yt-card-display-title').textContent();
    assert.equal(initialMusicSim, 'Dua Lipa - Levitating (Official Music Video)', 'Sim Section 9: Music card preserves original title on load');
    const musicBtnText = await musicCardSim.locator('.yt-music-exempt-icon').textContent();
    assert.equal(musicBtnText?.trim(), '', 'Sim Section 9: Music exempt icon is strictly icon-only');
    await musicCardSim.locator('.yt-music-exempt-icon').click();
    const aiMusicSim = await musicCardSim.locator('.yt-card-display-title').textContent();
    assert.ok((aiMusicSim || '').includes('Levitating') && (aiMusicSim || '').includes('1980s'), 'Sim Section 9: Clicking music icon generates descriptive AI title');
    await musicCardSim.locator('.yt-music-exempt-icon').click();
    const revertedMusicSim = await musicCardSim.locator('.yt-card-display-title').textContent();
    assert.equal(revertedMusicSim, 'Dua Lipa - Levitating (Official Music Video)', 'Sim Section 9: Clicking music icon again reverts to original');
    passed += 4;

    // 9b. Top-left launcher opens movable & 8-dir resizable Quick Menu -> Previous Summaries
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    const quickMenu = page.locator('.yt-quick-menu-box');
    await quickMenu.waitFor({ state: 'visible' });
    const qHandleDirs = await quickMenu.locator('.yt-resize-handle').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-resize-dir')).sort()
    );
    assert.deepEqual(qHandleDirs, ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w'], 'Sim Section 9: Quick Menu exposes 8 resize handles');
    const qBoxBefore = await quickMenu.boundingBox();
    await quickMenu.locator('.yt-win-drag-grip').focus();
    await page.keyboard.press('ArrowRight');
    const qBoxMoved = await quickMenu.boundingBox();
    assert.ok(qBoxBefore && qBoxMoved && Math.round(qBoxMoved.x - qBoxBefore.x) === 16, 'Sim Section 9: Quick Menu grip ArrowRight moves +16px');
    await quickMenu.locator('[data-resize-dir="se"]').focus();
    await page.keyboard.press('ArrowDown');
    const qBoxResized = await quickMenu.boundingBox();
    assert.ok(qBoxMoved && qBoxResized && Math.round(qBoxResized.height - qBoxMoved.height) === 16, 'Sim Section 9: Quick Menu SE handle ArrowDown expands height +16px');
    await quickMenu.locator('.yt-quick-open-history-btn').click();
    passed += 3;

    // 9c. Previous Summaries window is movable, 8-dir resizable & has Settings button next to Close
    const histWin = page.locator('.yt-history-dialog-box');
    await histWin.waitFor({ state: 'visible' });
    const hHandleDirs = await histWin.locator('.yt-resize-handle').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-resize-dir')).sort()
    );
    assert.deepEqual(hHandleDirs, ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w'], 'Sim Section 9: Previous Summaries exposes 8 resize handles');
    const hBoxBefore = await histWin.boundingBox();
    await histWin.locator('.yt-win-drag-grip').focus();
    await page.keyboard.press('ArrowRight');
    const hBoxMoved = await histWin.boundingBox();
    assert.ok(hBoxBefore && hBoxMoved && Math.round(hBoxMoved.x - hBoxBefore.x) === 16, 'Sim Section 9: Previous Summaries grip ArrowRight moves +16px');
    await histWin.locator('[data-resize-dir="s"]').focus();
    await page.keyboard.press('ArrowDown');
    const hBoxResized = await histWin.boundingBox();
    assert.ok(hBoxMoved && hBoxResized && Math.round(hBoxResized.height - hBoxMoved.height) === 16, 'Sim Section 9: Previous Summaries S handle ArrowDown expands height +16px');

    const histSettingsNextToClose = await histWin.evaluate((el) => {
      const sBtn = el.querySelector('.yt-history-settings-btn');
      const cBtn = el.querySelector('.yt-win-close-btn');
      return Boolean(sBtn && cBtn && sBtn.nextElementSibling === cBtn);
    });
    assert.equal(histSettingsNextToClose, true, 'Sim Section 9: History window places Settings button right next to Close button');
    await histWin.locator('.yt-history-settings-btn').click();
    passed += 4;

    // 9d. Settings Modal UI & Generated formatting + Persistence + Summary Window Settings button
    const settingsDlg = page.locator('.yt-key-dialog-box');
    await settingsDlg.waitFor({ state: 'visible' });
    await settingsDlg.locator('[data-setting="ui-font-family"]').selectOption('serif');
    await settingsDlg.locator('[data-setting="gen-font-family"]').selectOption('mono');
    await settingsDlg.locator('[data-setting="gen-rich-formatting"]').uncheck();
    const cssVarsSet = await page.evaluate(() => ({
      uiFont: document.documentElement.style.getPropertyValue('--yt-ui-font'),
      genFont: document.documentElement.style.getPropertyValue('--yt-gen-font')
    }));
    assert.ok(cssVarsSet.uiFont.includes('Georgia'), 'Sim Section 9: UI serif updates --yt-ui-font CSS variable');
    assert.ok(cssVarsSet.genFont.includes('JetBrains Mono'), 'Sim Section 9: Generated mono updates --yt-gen-font CSS variable');
    await settingsDlg.locator('.yt-win-close-btn').click();
    await histWin.locator('.yt-win-close-btn').click();

    // Open Summary Window, check Settings button next to Readability + Follow-up Model Dropdown + Ladder Fallback
    await page.locator('button[title="Action menu"]').nth(0).click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin9 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await simWin9.waitFor({ state: 'visible' });

    const simHeaderAndComposerOrder = await simWin9.evaluate((el) => {
      const rBtn = el.querySelector('.yt-win-readability-btn');
      const sBtn = el.querySelector('.yt-win-settings-btn');
      const ta = el.querySelector('.yt-composer-textarea');
      const sel = el.querySelector('.yt-composer-model-select');
      return {
        settingsNextToReadability: Boolean(rBtn && sBtn && rBtn.nextElementSibling === sBtn),
        modelNextToTextbox: Boolean(ta && sel && ta.nextElementSibling === sel),
        plainClassActive: Boolean(el.querySelector('.yt-gen-plain-text'))
      };
    });
    assert.equal(simHeaderAndComposerOrder.settingsNextToReadability, true, 'Sim Section 9: Summary header places Settings button next to Readability button');
    assert.equal(simHeaderAndComposerOrder.modelNextToTextbox, true, 'Sim Section 9: Follow-up dropdown sits right next to composer textbox');
    assert.equal(simHeaderAndComposerOrder.plainClassActive, true, 'Sim Section 9: Plain-text mode applies yt-gen-plain-text to generated body');

    // Follow-up unavailable model simulation steps down ladder from gemma-4-26b-a4b-it -> gemini-3.8-flash
    await simWin9.locator('.yt-composer-model-select').selectOption('gemma-4-26b-a4b-it');
    await simWin9.locator('[data-testid="sim-followup-unavailable"]').check();
    await simWin9.locator('.yt-composer-textarea').fill('What is the sparse tensor throughput gain?');
    await simWin9.locator('.yt-composer-send-btn').click();
    await simWin9.locator('.yt-followup-fallback-note').waitFor({ state: 'visible' });
    const postFallbackSelect = await simWin9.locator('.yt-composer-model-select').inputValue();
    const fallbackBannerTxt = await simWin9.locator('.yt-followup-fallback-note').textContent();
    assert.equal(postFallbackSelect, 'gemini-3.8-flash', 'Sim Section 9: Unavailable follow-up model automatically steps down ladder to gemini-3.8-flash');
    assert.ok((fallbackBannerTxt || '').includes('gemini-3.8-flash'), 'Sim Section 9: Shows visible fallback notice banner');

    // Verify Summary window Settings button opens Settings modal & formatting persists across reload
    await simWin9.locator('.yt-win-settings-btn').click();
    await settingsDlg.waitFor({ state: 'visible' });
    await settingsDlg.locator('.yt-win-close-btn').click();
    await page.reload({ waitUntil: 'networkidle' });
    const persistedGenFmt = await page.evaluate(() => localStorage.getItem('yt_gen_formatting'));
    assert.ok((persistedGenFmt || '').includes('"fontFamily":"mono"'), 'Sim Section 9: Generated text formatting survives reload');
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 9 tests (${pageErrors.join('; ')})`);
    passed += 9;

    // 10. Movable & 8-Dir Resizable Settings Control Center, All Setting Categories, 3-Way AI Title Mode & History Bottom-Tab + Home-Only Scope
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(100);
    // Open Settings via top-left launcher -> Settings button
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    const sDlg10 = page.locator('.yt-settings-dialog-box');
    await sDlg10.waitFor({ state: 'visible' });

    const sHandleDirs10 = await sDlg10.locator('.yt-resize-handle').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-resize-dir')).sort()
    );
    assert.deepEqual(sHandleDirs10, ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w'], 'Sim Section 10: Settings window exposes 8 resize handles');

    const sBoxBefore10 = await sDlg10.boundingBox();
    await sDlg10.locator('.yt-win-drag-grip').focus();
    await page.keyboard.press('ArrowRight');
    const sBoxMoved10 = await sDlg10.boundingBox();
    assert.ok(sBoxBefore10 && sBoxMoved10 && Math.round(sBoxMoved10.x - sBoxBefore10.x) === 16, 'Sim Section 10: Settings grip ArrowRight moves +16px');

    await sDlg10.locator('[data-resize-dir="se"]').focus();
    await page.keyboard.press('ArrowDown');
    const sBoxResized10 = await sDlg10.boundingBox();
    assert.ok(sBoxMoved10 && sBoxResized10 && Math.round(sBoxResized10.height - sBoxMoved10.height) === 16, 'Sim Section 10: Settings SE handle ArrowDown expands height +16px');

    const persistedSettingsBounds = await page.evaluate(() => localStorage.getItem('yt_settings_bounds'));
    assert.ok(Boolean(persistedSettingsBounds && JSON.parse(persistedSettingsBounds).height > 0), 'Sim Section 10: Settings bounds persist in localStorage');

    // Category tabs
    assert.equal(await sDlg10.locator('[data-settings-tab="all"]').getAttribute('aria-selected'), 'true', 'Sim Section 10: Settings opens on All Settings tab');
    await sDlg10.locator('[data-settings-tab="podcast"]').click();
    assert.equal(await sDlg10.locator('[data-settings-cat="summaries"]').count(), 0, 'Sim Section 10: Podcast tab hides non-podcast sections');
    await sDlg10.locator('[data-settings-tab="all"]').click();
    assert.equal(await sDlg10.locator('[data-settings-cat="summaries"]').count(), 1, 'Sim Section 10: All Settings tab restores all sections');

    // Update Summary, Output Language, Podcast & Voice Engine settings
    await sDlg10.locator('[data-setting="default-summary-model"]').selectOption('gemini-3.5-flash-lite');
    await sDlg10.locator('[data-setting="output-language"]').fill('French');
    await sDlg10.locator('[data-setting="default-podcast-host-count"]').selectOption('4');
    await sDlg10.locator('[data-setting="podcast-synthesis-mode"]').selectOption('webspeech');
    await sDlg10.locator('[data-setting="voice-input-engine"]').selectOption('gemini');
    const geminiCapNote = (await sDlg10.locator('[data-testid="voice-input-capability-note"]').textContent()) || '';
    const geminiOptLabel = (await sDlg10.locator('[data-setting="voice-input-engine"] option[value="gemini"]').textContent()) || '';
    assert.ok(geminiOptLabel.includes('Not yet implemented'), `Sim Section 10: Gemini option label clearly states not yet implemented (got "${geminiOptLabel}")`);
    assert.ok(geminiCapNote.includes('not yet implemented'), `Sim Section 10: Settings capability note reports Gemini is not yet implemented (got "${geminiCapNote}")`);
    passed += 2;

    // 3-Way Video Title Mode: Manual disables auto replacement on load, clicking card toggle applies AI title
    await sDlg10.locator('.yt-alt-title-mode-btn[data-alt-title-mode="manual"]').click();
    await sDlg10.locator('.yt-win-close-btn').click();
    const quantumCardTitle = page.locator('[data-card-video-id="D_quantum_101"] .yt-card-display-title');
    const titleUnderManual = (await quantumCardTitle.textContent())?.trim() || '';
    assert.ok(titleUnderManual.includes('Advanced Quantum Computing & Topological Qubits'), 'Sim Section 10: Manual mode keeps original title until card button is clicked');
    await page.locator('[data-card-video-id="D_quantum_101"] .yt-alt-title-btn').click();
    const titleAfterManualClick = (await quantumCardTitle.textContent())?.trim() || '';
    assert.ok(titleAfterManualClick.includes('Topological quantum computing architecture'), 'Sim Section 10: Clicking toggle button in Manual mode switches to AI title');

    // History Dock Toggle & Page Scope (All Pages vs Home Feed Only)
    assert.equal(await page.locator('.yt-dock-history-tab').count(), 1, 'Sim Section 10: History dock tab is visible on Home Feed by default');
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    await sDlg10.waitFor({ state: 'visible' });

    await sDlg10.locator('[data-setting="show-history-bottom-tab"]').uncheck();
    assert.equal(await page.locator('.yt-dock-history-tab').count(), 0, 'Sim Section 10: Unchecking Show History tab hides lower-right dock pill');
    await sDlg10.locator('[data-setting="show-history-bottom-tab"]').check();
    assert.equal(await page.locator('.yt-dock-history-tab').count(), 1, 'Sim Section 10: Re-checking Show History tab restores lower-right dock pill');

    await sDlg10.locator('[data-history-scope="home_only"]').click();
    await sDlg10.locator('.yt-win-close-btn').click();
    assert.equal(await page.locator('.yt-dock-history-tab').count(), 1, 'Sim Section 10: History dock tab stays visible on Home Feed under home_only');

    await page.locator('[data-sim-page="video"]').click();
    assert.equal(await page.locator('.yt-dock-history-tab').count(), 0, 'Sim Section 10: History dock tab hides on Video Page when scoped to Home Feed Only');

    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.yt-dock-history-tab').count(), 0, 'Sim Section 10: Video Page + home_only History scope persists across reload');
    await page.locator('[data-sim-page="home"]').click();
    assert.equal(await page.locator('.yt-dock-history-tab').count(), 1, 'Sim Section 10: Returning to Home Feed restores History dock tab');

    // Verify Reset All restores defaults
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    await sDlg10.waitFor({ state: 'visible' });
    await sDlg10.locator('.yt-reset-all-settings-btn').click();
    const postResetStorage = await page.evaluate(() => ({
      mode: localStorage.getItem('yt_alt_title_mode'),
      scope: localStorage.getItem('yt_history_page_scope'),
      lang: localStorage.getItem('yt_output_language')
    }));
    assert.equal(postResetStorage.mode, 'on', 'Sim Section 10: Reset All restores altTitleMode to on');
    assert.equal(postResetStorage.scope, 'all_pages', 'Sim Section 10: Reset All restores historyPageScope to all_pages');
    assert.equal(postResetStorage.lang, 'English', 'Sim Section 10: Reset All restores outputLanguage to English');
    await sDlg10.locator('.yt-win-close-btn').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 10 tests (${pageErrors.join('; ')})`);
    passed += 20;

    // 11. Summary Visual Cards (Video Frames & Diagrams) + Default Fact-Check & Verification Below Summary
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin11 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await simWin11.waitFor({ state: 'visible' });

    const frameCards11 = simWin11.locator('.yt-visual-card.yt-frame-card');
    const commonsCards11 = simWin11.locator('.yt-visual-card.yt-commons-card');
    assert.ok((await frameCards11.count()) >= 1, 'Sim Section 11: Renders embedded video frame cards inside summary');
    assert.ok((await commonsCards11.count()) >= 1, 'Sim Section 11: Renders embedded diagram cards inside summary');
    const frameRect11 = await frameCards11.first().locator('.yt-frame-preview').boundingBox();
    assert.ok(frameRect11 && frameRect11.width >= 150 && frameRect11.height >= 80, 'Sim Section 11: Video frame preview renders at readable 16:9 dimensions');

    // Clicking frame card seeks video player to its timestamp
    await frameCards11.first().locator('.yt-frame-preview').click();
    await simWin11.locator('[data-seek-banner]').waitFor({ state: 'visible' });
    assert.ok((await simWin11.locator('[data-seek-banner]').count()) === 1, 'Sim Section 11: Clicking frame card seeks player timestamp');

    // Fact-Check & Verification box renders below summary by default with verdict claims & sources
    const factBox11 = simWin11.locator('[data-testid="fact-check-box"]');
    await factBox11.waitFor({ state: 'visible' });
    const factBoxText11 = (await factBox11.textContent()) || '';
    assert.ok(factBoxText11.includes('Fact-check & Verification'), 'Sim Section 11: Fact-check box renders below summary by default');
    assert.ok(factBoxText11.includes('Supported'), 'Sim Section 11: Fact-check box displays verified claim verdicts');
    assert.ok((await factBox11.locator('.yt-sources-consulted .yt-source-item a').count()) >= 1, 'Sim Section 11: Grounded source links render inside fact-check box');

    // Re-run Fact Check works smoothly
    await factBox11.getByRole('button', { name: /Re-run Fact Check/i }).click();
    await page.waitForTimeout(420);
    assert.ok(((await factBox11.textContent()) || '').includes('Supported'), 'Sim Section 11: Re-run Fact Check completes without error');

    // Readability view also preserves visual figures and fact-check box
    await simWin11.locator('.yt-win-readability-btn').click();
    await simWin11.locator('.yt-readability-container').waitFor({ state: 'visible' });
    assert.ok((await simWin11.locator('.yt-readability-visual-card').count()) >= 1, 'Sim Section 11: Readability mode renders visual frame/diagram figures');
    assert.ok((await simWin11.locator('.yt-readability-fact-box').count()) === 1, 'Sim Section 11: Readability mode renders Fact-Check & Verification box');
    await simWin11.locator('.yt-readability-exit-btn').click();

    // Toggling off Fact-check & Images in Settings hides visuals & switches fact-check box to Enable & Run state
    await simWin11.locator('.yt-win-settings-btn').click();
    const sDlg11 = page.locator('.yt-settings-dialog-box');
    await sDlg11.waitFor({ state: 'visible' });
    await sDlg11.locator('[data-setting="default-opt-img"]').uncheck();
    await sDlg11.locator('[data-setting="default-opt-fc"]').uncheck();
    await sDlg11.locator('[data-setting="default-opt-src"]').uncheck();
    await sDlg11.locator('.yt-win-close-btn').click();

    assert.equal(await simWin11.locator('.yt-visual-card').count(), 0, 'Sim Section 11: Unchecking Images & diagrams hides visual cards');
    assert.ok(await factBox11.getByRole('button', { name: /Enable & Run Fact-Check/i }).isVisible(), 'Sim Section 11: Turning off Fact-check shows Enable & Run Fact-Check prompt');
    await factBox11.getByRole('button', { name: /Enable & Run Fact-Check/i }).click();
    await page.waitForTimeout(420);
    assert.ok(((await factBox11.textContent()) || '').includes('Supported'), 'Sim Section 11: Enable & Run Fact-Check restores verification');

    await simWin11.locator('button[aria-label="Close window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 11 tests (${pageErrors.join('; ')})`);
    passed += 13;

    // 12. Header Title Toggle, Auto Fact-Check + Ladder Fallback, Follow-Up Edit/Regen/< 1 / N > Pager & Multi-Part Podcast
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // A) Header Title Switch Button (AI <-> Original)
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin12 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await simWin12.waitFor({ state: 'visible' });

    const headerLink12 = simWin12.locator('.yt-win-title-link');
    const titleToggleBtn12 = simWin12.locator('.yt-win-title-switch-btn');
    const titleAiInitial = (await headerLink12.textContent())?.trim() || '';
    assert.ok(titleAiInitial.includes('RISC-V'), 'Sim Section 12: Window header opens with AI descriptive title');
    await titleToggleBtn12.click();
    const titleOrigAfterClick = (await headerLink12.textContent())?.trim() || '';
    assert.ok(titleOrigAfterClick.includes('Intel & AMD'), 'Sim Section 12: Clicking header switch toggles to original video title');
    await titleToggleBtn12.click();
    const titleBackToAi = (await headerLink12.textContent())?.trim() || '';
    assert.equal(titleBackToAi, titleAiInitial, 'Sim Section 12: Clicking header switch again toggles back to AI title');

    // B) Settings Auto Fact-Check Default ON -> Toggle OFF -> Deferred Run + Simulated Unavailable Ladder Step-Down
    await simWin12.locator('.yt-win-settings-btn').click();
    const sDlg12 = page.locator('.yt-settings-dialog-box');
    await sDlg12.waitFor({ state: 'visible' });
    const autoFcCheck12 = sDlg12.locator('[data-setting="default-opt-autofc"]');
    assert.equal(await autoFcCheck12.isChecked(), true, 'Sim Section 12: Auto Fact-Check after summary defaults checked');
    await autoFcCheck12.uncheck();
    await sDlg12.locator('.yt-win-close-btn').click();
    await simWin12.locator('button[aria-label="Close window"]').click();

    await page.locator('[data-card-video-id="D_quantum_101"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin12Fc = page.locator('.yt-window-box[data-video-id="D_quantum_101"]');
    await simWin12Fc.waitFor({ state: 'visible' });
    const factBox12 = simWin12Fc.locator('[data-testid="fact-check-box"]');
    await factBox12.waitFor({ state: 'visible' });
    assert.equal(await factBox12.locator('.yt-fact-deferred').count(), 1, 'Sim Section 12: Disabling Auto Fact-Check defers automatic verification on new summaries');

    await factBox12.locator('[data-testid="sim-factcheck-unavailable"]').check();
    await factBox12.locator('.yt-fact-retry-btn').click();
    await factBox12.locator('.yt-fact-fallback-note').waitFor({ state: 'visible' });
    const fcFallbackNote12 = (await factBox12.locator('.yt-fact-fallback-note').textContent()) || '';
    assert.ok(fcFallbackNote12.includes('stepped down') && ((await factBox12.textContent()) || '').includes('Supported'), 'Sim Section 12: Unavailable fact-check model steps down ladder and completes claims');

    // C) Follow-Up Question Edit, Regenerate with Different Model, and Gemini-Style < 1 / N > Version Pager
    const composerInput12 = simWin12Fc.locator('.yt-composer-textarea');
    const composerSend12 = simWin12Fc.locator('.yt-composer-send-btn');
    await composerInput12.fill('First question on error correction?');
    await composerSend12.click();
    const turn0 = simWin12Fc.locator('.yt-turn-block[data-turn-idx="0"]');
    await turn0.waitFor({ state: 'visible' });

    const originalUserText = (await turn0.locator('.yt-user-bubble').textContent())?.trim() || '';
    assert.ok(originalUserText.includes('First question on error correction?'), 'Sim Section 12: Initial question renders in turn 0');

    await turn0.locator('.yt-turn-edit-btn').click();
    await turn0.locator('.yt-turn-edit-input').fill('Edited question on Majorana braiding?');
    await turn0.locator('.yt-turn-edit-save-btn').click();
    await turn0.locator('.yt-turn-ver-label').waitFor({ state: 'visible' });
    await page.waitForFunction(
      () => (document.querySelector('.yt-window-box[data-video-id="D_quantum_101"] .yt-turn-ver-label')?.textContent || '').trim() === '2 / 2'
    );

    assert.equal((await turn0.locator('.yt-turn-ver-label').textContent())?.trim(), '2 / 2', 'Sim Section 12: Editing & saving appends version 2 / 2');
    assert.ok(((await turn0.locator('.yt-user-bubble').textContent()) || '').includes('Edited question on Majorana braiding?'), 'Sim Section 12: Active turn reflects edited question text');

    // Switch model selector and click Regenerate directly -> 3 / 3
    await simWin12Fc.locator('.yt-composer-model-select').selectOption('gemini-3.5-flash-lite');
    await turn0.locator('.yt-turn-regen-btn').click();
    await page.waitForFunction(
      () => (document.querySelector('.yt-window-box[data-video-id="D_quantum_101"] .yt-turn-ver-label')?.textContent || '').trim() === '3 / 3'
    );
    assert.equal((await turn0.locator('.yt-turn-ver-label').textContent())?.trim(), '3 / 3', 'Sim Section 12: Direct Regenerate appends version 3 / 3 with selected model');
    assert.ok(((await turn0.locator('.yt-turn-model-pill').textContent()) || '').includes('gemini-3.5-flash-lite'), 'Sim Section 12: Version 3 / 3 displays regenerated model badge');

    // Navigate back to 1 / 3 via Previous arrow & confirm original question/answer history kept
    await turn0.locator('.yt-turn-ver-prev').click();
    assert.equal((await turn0.locator('.yt-turn-ver-label').textContent())?.trim(), '2 / 3', 'Sim Section 12: Stepping prev moves pager to 2 / 3');
    await turn0.locator('.yt-turn-ver-prev').click();
    assert.equal((await turn0.locator('.yt-turn-ver-label').textContent())?.trim(), '1 / 3', 'Sim Section 12: Stepping prev moves pager to 1 / 3');
    assert.ok(((await turn0.locator('.yt-user-bubble').textContent()) || '').includes('First question on error correction?'), 'Sim Section 12: Version 1 / 3 preserves original question text');
    await turn0.locator('.yt-turn-ver-next').click();
    assert.equal((await turn0.locator('.yt-turn-ver-label').textContent())?.trim(), '2 / 3', 'Sim Section 12: Next arrow restores 2 / 3');
    await simWin12Fc.locator('button[aria-label="Close window"]').click();

    // D) Multi-Part Full-Summary Podcast Generation + Zero Speaker Self-Names
    await page.locator('[data-card-video-id="D_long_lecture"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin12Pod = page.locator('.yt-window-box[data-video-id="D_long_lecture"]');
    await simWin12Pod.waitFor({ state: 'visible' });
    await simWin12Pod.locator('.yt-podcast-mode-btn').click();
    await simWin12Pod.locator('.yt-podcast-generate-btn').click();
    await simWin12Pod.locator('.yt-podcast-turn').first().waitFor({ state: 'visible' });

    const podBadge = simWin12Pod.locator('[data-testid="podcast-gen-badge"]');
    await podBadge.waitFor({ state: 'visible' });
    await page.waitForFunction(
      () => (document.querySelector('.yt-window-box[data-video-id="D_long_lecture"] [data-testid="podcast-gen-badge"]')?.textContent || '').includes('Full summary')
    );
    const badgeText = (await podBadge.textContent()) || '';
    const podTurnsText = await simWin12Pod.locator('.yt-podcast-turn-text').allTextContents();
    assert.ok(badgeText.includes('Full summary'), `Sim Section 12: Long lecture podcast finishes multi-part generation (${badgeText})`);
    assert.ok(podTurnsText.length >= 6, `Sim Section 12: Multi-part podcast spans full summary turns (${podTurnsText.length})`);
    assert.equal(
      podTurnsText.some((t) => /^(Alex|Maya|Sam|Jordan)\s*:|\b(I'm|I am)\s+(Alex|Maya|Sam|Jordan)\b/i.test(t.trim())),
      false,
      'Sim Section 12: Podcast turns never start with hosts saying their own names'
    );

    await simWin12Pod.locator('button[aria-label="Close window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 12 tests (${pageErrors.join('; ')})`);
    passed += 18;

    // 13. UI Accent Color Wheel & 12 Pastel Swatches + Continue Audio on Minimize with Dock Mini-Controls
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // A) Settings Appearance: Color Wheel, 12 Pastel Swatches, Hex Input, Reset Accent (Dark + Light themes)
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    const sDlg13 = page.locator('.yt-settings-dialog-box');
    await sDlg13.waitFor({ state: 'visible' });

    const pastelBtns13 = sDlg13.locator('[data-testid="sim-pastel-swatches"] button');
    assert.equal(await pastelBtns13.count(), 12, 'Sim Section 13: Settings Appearance renders 12 pastel accent swatches');
    assert.equal(await sDlg13.locator('[data-testid="sim-accent-color-wheel"]').isVisible(), true, 'Sim Section 13: Color Wheel is visible in Settings Appearance');

    // Click Rose Pastel (#FDA4AF) & check Dark theme token first
    await sDlg13.locator('button[data-app-theme="dark"]').click();
    await sDlg13.locator('[data-testid="sim-pastel-swatches"] button[data-accent-hex="#FDA4AF"]').click();
    const darkRosePrimary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim());
    const hexInputVal = (await sDlg13.locator('[data-testid="sim-accent-hex-input"]').inputValue()).toUpperCase();
    assert.equal(hexInputVal, '#FDA4AF', 'Sim Section 13: Selecting Rose Pastel updates accent hex input');
    assert.ok(darkRosePrimary.startsWith('#') && darkRosePrimary.toLowerCase() !== '#a3c9ff', `Sim Section 13: Dark mode primary token updates for Rose Pastel (${darkRosePrimary})`);

    // Switch to Light theme and confirm primary token recomputes for light contrast
    await sDlg13.locator('button[data-app-theme="light"]').click();
    const lightRosePrimary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim());
    assert.ok(lightRosePrimary.startsWith('#') && lightRosePrimary !== darkRosePrimary, `Sim Section 13: Light mode primary token recomputes cleanly (${lightRosePrimary})`);

    // Interact with Color Wheel via pointer click near right edge (red/pink sector)
    const wheelBox = await sDlg13.locator('[data-testid="sim-accent-color-wheel"]').boundingBox();
    assert.ok(wheelBox && wheelBox.width > 40, 'Sim Section 13: Color wheel has interactive geometry');
    await page.mouse.click(wheelBox.x + wheelBox.width * 0.85, wheelBox.y + wheelBox.height * 0.5);
    const wheelAccentAttr = await page.evaluate(() => document.documentElement.getAttribute('data-ui-accent') || '');
    assert.ok(wheelAccentAttr.startsWith('#') && wheelAccentAttr.toUpperCase() !== '#FDA4AF', `Sim Section 13: Clicking Color Wheel picks a new accent (${wheelAccentAttr})`);

    // Reset Accent
    await sDlg13.locator('[data-action="reset-accent"]').click();
    const afterResetAccent = await page.evaluate(() => document.documentElement.getAttribute('data-ui-accent') || '');
    assert.equal(afterResetAccent, 'default', 'Sim Section 13: Reset Accent restores data-ui-accent="default"');

    // Switch back to Blue Pastel for visual/audio continuity & check synchronized continue-audio checkboxes
    await sDlg13.locator('[data-testid="sim-pastel-swatches"] button[data-accent-hex="#93C5FD"]').click();
    const contCbs = sDlg13.locator('.yt-continue-audio-minimize-checkbox');
    assert.equal(await contCbs.count(), 2, 'Sim Section 13: Podcast & Transcript/TTS sections both render Continue Audio on Minimize toggle');
    assert.equal(await contCbs.nth(0).isChecked(), true, 'Sim Section 13: Continue Audio on Minimize defaults checked');
    assert.equal(await contCbs.nth(1).isChecked(), true, 'Sim Section 13: Transcript/TTS checkbox mirrors default checked state');

    await sDlg13.locator('.yt-win-close-btn').click();

    // B) Minimize window while Podcast is playing -> stays playing with dock mini-controls
    await page.locator('[data-card-video-id="D_quantum_101"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin13 = page.locator('.yt-window-box[data-video-id="D_quantum_101"]');
    await simWin13.waitFor({ state: 'visible' });
    await simWin13.locator('.yt-podcast-mode-btn').click();
    await simWin13.locator('.yt-podcast-generate-btn').click();
    await simWin13.locator('.yt-podcast-turn').first().waitFor({ state: 'visible' });
    await simWin13.locator('.yt-podcast-play-btn').click();

    // Minimize while Podcast is playing
    await simWin13.locator('button[aria-label="Minimize window"]').click();
    await simWin13.waitFor({ state: 'hidden' });

    const dockTab13 = page.locator('.yt-dock-tab[data-dock-video-id="D_quantum_101"]');
    await dockTab13.waitFor({ state: 'visible' });
    const badge13 = page.locator('[data-testid="dock-audio-badge-D_quantum_101"]');
    assert.equal((await badge13.textContent())?.trim(), 'Podcast Playing', 'Sim Section 13: Dock tab displays Podcast Playing badge while minimized');

    // Click Pause on dock without restoring window
    await dockTab13.locator('[data-action="dock-audio-toggle"]').click();
    assert.equal((await badge13.textContent())?.trim(), 'Podcast Paused', 'Sim Section 13: Dock toggle pauses playback without restoring window');
    assert.equal(await simWin13.isVisible(), false, 'Sim Section 13: Clicking dock pause does not maximize window');

    // Click Resume on dock
    await dockTab13.locator('[data-action="dock-audio-toggle"]').click();
    assert.equal((await badge13.textContent())?.trim(), 'Podcast Playing', 'Sim Section 13: Dock toggle resumes background playback');

    // Click Stop on dock
    await dockTab13.locator('[data-action="dock-audio-stop"]').click();
    assert.equal(await badge13.count(), 0, 'Sim Section 13: Dock stop button clears background playback badge');

    // Turn setting OFF -> Minimizing stops active TTS/Podcast
    await dockTab13.locator('button[title="Restore window"]').click();
    await simWin13.waitFor({ state: 'visible' });
    await simWin13.locator('.yt-win-settings-btn').click();
    await sDlg13.waitFor({ state: 'visible' });
    await sDlg13.locator('.yt-continue-audio-minimize-checkbox').first().uncheck();
    assert.equal(await sDlg13.locator('.yt-continue-audio-minimize-checkbox').nth(1).isChecked(), false, 'Sim Section 13: Unchecking in Podcast syncs Transcript/TTS toggle');
    await sDlg13.locator('.yt-win-close-btn').click();

    await simWin13.locator('.yt-podcast-play-btn').click();
    await simWin13.locator('button[aria-label="Minimize window"]').click();
    await simWin13.waitFor({ state: 'hidden' });
    assert.equal(await badge13.count(), 0, 'Sim Section 13: Minimizing stops playback when Continue Audio on Minimize is unchecked');

    await dockTab13.locator('button[aria-label="Close docked window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 13 tests (${pageErrors.join('; ')})`);
    passed += 17;

    // 14. Settings "UI Accent Color" at top of All Settings & Appearance tabs + Fullscreen hides lower-right dock tabs & History tab
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    const sDlg14 = page.locator('.yt-settings-dialog-box');
    await sDlg14.waitFor({ state: 'visible' });

    // A) All Settings tab: UI Accent Color box appears above Material You UI Theme
    const accentBoxAll = await sDlg14.locator('[data-testid="sim-accent-picker"]').boundingBox();
    const themeBtnAll = await sDlg14.locator('button[data-app-theme="system"]').boundingBox();
    assert.ok(accentBoxAll && themeBtnAll && accentBoxAll.y < themeBtnAll.y, `Sim Section 14: UI Accent Color sits at top above Material You UI Theme in All Settings (${accentBoxAll?.y} < ${themeBtnAll?.y})`);

    // Scroll settings body down, then switch to Appearance tab -> scrolls back to top with UI Accent Color first
    await sDlg14.locator('.yt-settings-scroll-body').evaluate((el) => { el.scrollTop = 220; });
    await sDlg14.locator('button[data-settings-tab="appearance"]').click();
    const scrollAfterSwitch14 = await sDlg14.locator('.yt-settings-scroll-body').evaluate((el) => el.scrollTop);
    const accentBoxApp = await sDlg14.locator('[data-testid="sim-accent-picker"]').boundingBox();
    const themeBtnApp = await sDlg14.locator('button[data-app-theme="system"]').boundingBox();
    assert.equal(scrollAfterSwitch14, 0, 'Sim Section 14: Switching to Appearance tab resets scrollTop to 0');
    assert.ok(accentBoxApp && themeBtnApp && accentBoxApp.y < themeBtnApp.y, `Sim Section 14: UI Accent Color renders at top of Appearance tab (${accentBoxApp?.y} < ${themeBtnApp?.y})`);
    await sDlg14.locator('.yt-win-close-btn').click();

    // B) Lower-right minimized dock tab & History tab disappear in fullscreen and reappear on exit
    await page.locator('[data-card-video-id="D_quantum_101"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin14 = page.locator('.yt-window-box[data-video-id="D_quantum_101"]');
    await simWin14.waitFor({ state: 'visible' });
    // Ensure a closed history item exists and keep one active minimized tab
    await simWin14.locator('button[aria-label="Close window"]').click();
    await page.locator('[data-card-video-id="D_quantum_101"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    await simWin14.waitFor({ state: 'visible' });
    await simWin14.locator('button[aria-label="Minimize window"]').click();
    await simWin14.waitFor({ state: 'hidden' });

    const bottomDock14 = page.locator('[data-testid="sim-bottom-dock"]');
    const dockTab14 = page.locator('.yt-dock-tab[data-dock-video-id="D_quantum_101"]');
    const histTab14 = page.locator('.yt-dock-history-tab');
    assert.equal(await bottomDock14.isVisible(), true, 'Sim Section 14: Bottom dock is visible before fullscreen');
    assert.equal(await dockTab14.isVisible(), true, 'Sim Section 14: Minimized tab is visible before fullscreen');
    assert.equal(await histTab14.isVisible(), true, 'Sim Section 14: History tab is visible before fullscreen');

    // Enter fullscreen
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-sim-fullscreen', 'true');
      document.dispatchEvent(new Event('fullscreenchange', { bubbles: true }));
    });
    await bottomDock14.waitFor({ state: 'detached' });
    assert.equal(await bottomDock14.count(), 0, 'Sim Section 14: Lower-right dock container disappears in fullscreen');
    assert.equal(await page.locator('.yt-dock-tab').count(), 0, 'Sim Section 14: Minimized tabs disappear in fullscreen');
    assert.equal(await histTab14.count(), 0, 'Sim Section 14: History button disappears in fullscreen');

    // Exit fullscreen -> both minimized tab and History tab reappear
    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-sim-fullscreen');
      document.dispatchEvent(new Event('fullscreenchange', { bubbles: true }));
    });
    await bottomDock14.waitFor({ state: 'visible' });
    assert.equal(await dockTab14.isVisible(), true, 'Sim Section 14: Minimized tab reappears after exiting fullscreen');
    assert.equal(await histTab14.isVisible(), true, 'Sim Section 14: History button reappears after exiting fullscreen');

    await dockTab14.locator('button[aria-label="Close docked window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 14 tests (${pageErrors.join('; ')})`);
    passed += 11;

    // 15. YouTube AI-Generated Thumbnail Label ("ⓘ AI: synthetic media"), Hover Tooltip & Clean Overview Titles
    const aiCard15 = page.locator('[data-card-video-id="D_ai_synthetic"]');
    await aiCard15.waitFor({ state: 'visible' });
    const aiBadgeHost15 = aiCard15.locator('[role="img"][aria-label="AI: Content was made with AI"]');
    const aiBadgeText15 = (await aiCard15.locator('.ytBadgeShapeText').textContent())?.trim();
    const cardAiTitle15 = (await aiCard15.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(await aiBadgeHost15.isVisible(), true, 'Sim Section 15: AI-generated simulator card renders YouTube AI disclosure badge');
    assert.equal(aiBadgeText15, 'AI', 'Sim Section 15: AI badge displays exact "AI" label');
    assert.equal(cardAiTitle15.startsWith('[AI made]'), false, `Sim Section 15: AI-tagged card does NOT prepend [AI made] to title (${cardAiTitle15})`);
    assert.equal(cardAiTitle15.includes('Wait look at how crazy'), false, 'Sim Section 15: Card title summarizes overall video instead of opening transcript banter');

    // Verify upper-right thumbnail label, duration font/opacity match, and hover tooltip
    const thumbLabel15 = aiCard15.locator('[data-testid="ai-synthetic-thumb-label"]');
    await thumbLabel15.waitFor({ state: 'visible' });
    const thumbLabelText15 = (await thumbLabel15.textContent())?.trim() || '';
    assert.equal(thumbLabelText15, 'ⓘ AI: synthetic media', `Sim Section 15: Thumbnail label displays "ⓘ AI: synthetic media" (${thumbLabelText15})`);
    const styleAndPos15 = await aiCard15.evaluate((cardEl) => {
      const lbl = cardEl.querySelector('[data-testid="ai-synthetic-thumb-label"]');
      const dur = cardEl.querySelector('[data-testid="card-duration-label"]');
      const thumb = dur?.parentElement;
      if (!lbl || !dur || !thumb) return null;
      const lblStyle = window.getComputedStyle(lbl);
      const durStyle = window.getComputedStyle(dur);
      const lblRect = lbl.getBoundingClientRect();
      const thumbRect = thumb.getBoundingClientRect();
      return {
        fontFamilyMatches: lblStyle.fontFamily === durStyle.fontFamily,
        fontSizeMatches: lblStyle.fontSize === durStyle.fontSize,
        fontWeightMatches: lblStyle.fontWeight === durStyle.fontWeight,
        bgMatches: lblStyle.backgroundColor === durStyle.backgroundColor,
        isUpperRight:
          lblRect.top >= thumbRect.top &&
          lblRect.top <= thumbRect.top + 30 &&
          lblRect.right <= thumbRect.right + 1 &&
          lblRect.right >= thumbRect.right - 30
      };
    });
    assert.ok(styleAndPos15?.isUpperRight, 'Sim Section 15: Thumbnail AI label renders in upper-right corner of thumbnail');
    assert.ok(
      styleAndPos15?.fontFamilyMatches && styleAndPos15?.fontSizeMatches && styleAndPos15?.fontWeightMatches,
      'Sim Section 15: Thumbnail AI label font matches duration label font'
    );
    assert.ok(styleAndPos15?.bgMatches, 'Sim Section 15: Thumbnail AI label background opacity matches duration label');

    // Hover label to verify tooltip "Ai: content was made with Ai"
    const thumbTooltip15 = aiCard15.locator('[data-testid="ai-synthetic-thumb-tooltip"]');
    assert.equal(await thumbTooltip15.count(), 0, 'Sim Section 15: Tooltip hidden before hover');
    await thumbLabel15.hover();
    await thumbTooltip15.waitFor({ state: 'visible' });
    assert.equal((await thumbTooltip15.textContent())?.trim(), 'Ai: content was made with Ai', 'Sim Section 15: Hover tooltip reads "Ai: content was made with Ai"');
    await aiCard15.locator('.yt-card-display-title').hover();
    assert.equal(await thumbTooltip15.count(), 0, 'Sim Section 15: Tooltip hides on mouse leave');

    // Card title switch toggles cleanly to original title and back without [AI made]
    await aiCard15.locator('.yt-alt-title-btn').click();
    const cardOrigTitle15 = (await aiCard15.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(cardOrigTitle15.startsWith('[AI made]'), false, `Sim Section 15: Original title mode omits [AI made] prefix (${cardOrigTitle15})`);
    await aiCard15.locator('.yt-alt-title-btn').click();
    const cardBackToAi15 = (await aiCard15.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(cardBackToAi15.startsWith('[AI made]'), false, 'Sim Section 15: Switching card back keeps clean overview title without [AI made]');
    assert.equal(await thumbLabel15.isVisible(), true, 'Sim Section 15: Thumbnail label stays visible regardless of title toggle');

    // Open Summary Window for AI-tagged video and check header switch
    await aiCard15.locator('button[title="Action menu"]').click();
    await aiCard15.locator('span:text-is("Summarize")').click();
    const simWin15 = page.locator('.yt-window-box[data-video-id="D_ai_synthetic"]');
    await simWin15.waitFor({ state: 'visible' });
    const winHeaderAi15 = (await simWin15.locator('.yt-win-title-link').textContent())?.trim() || '';
    assert.equal(winHeaderAi15.startsWith('[AI made]'), false, `Sim Section 15: Summary window header displays clean AI title (${winHeaderAi15})`);
    await simWin15.locator('.yt-win-title-switch-btn').click();
    const winHeaderOrig15 = (await simWin15.locator('.yt-win-title-link').textContent())?.trim() || '';
    assert.equal(winHeaderOrig15.startsWith('[AI made]'), false, 'Sim Section 15: Summary window toggle flips back to original video title');
    await simWin15.locator('button[aria-label="Close window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 15 tests (${pageErrors.join('; ')})`);
    passed += 14;

    // 16. Large-Window Representative Title Synthesis & MutationObserver AI Badge Thumbnail Label Detection in App.tsx
    const synthTitle16 = (await aiCard15.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.ok(
      !synthTitle16.startsWith('[AI made]') &&
        /diffusion|crowd solver/i.test(synthTitle16) &&
        !/floating bench|smash that subscribe|CloudRender Pro|CITY50/i.test(synthTitle16),
      `Sim Section 16: App.tsx synthesizes representative summary title from large transcript window (${synthTitle16})`
    );

    // Verify D_quantum_101 starts without thumbnail AI label before badge injection
    const quantumCard16 = page.locator('[data-card-video-id="D_quantum_101"]');
    const quantumBeforeBadge = (await quantumCard16.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(
      quantumBeforeBadge.startsWith('[AI made]'),
      false,
      `Sim Section 16: Non-AI video starts without [AI made] prefix (${quantumBeforeBadge})`
    );
    assert.equal(
      await quantumCard16.locator('[data-testid="ai-synthetic-thumb-label"]').count(),
      0,
      'Sim Section 16: Non-AI video starts without upper-right AI synthetic media thumbnail label'
    );

    // Open Summary Window for D_quantum_101 while monitoring live badge update via MutationObserver
    await quantumCard16.locator('button[title="Action menu"]').click();
    await quantumCard16.locator('span:text-is("Summarize")').click();
    const quantumWin16 = page.locator('.yt-window-box[data-video-id="D_quantum_101"]');
    await quantumWin16.waitFor({ state: 'visible' });

    // Dynamically inject YouTube's "AI: Content was made with AI" badge into [data-card-video-id="D_quantum_101"]
    await page.evaluate(() => {
      const card = document.querySelector('[data-card-video-id="D_quantum_101"]');
      if (!card) return;
      const host = document.createElement('ytd-badge-supported-renderer');
      host.setAttribute('data-test-injected-ai-badge', 'true');
      const supported = document.createElement('yt-badge-supported-renderer');
      supported.className = 'ytBadgeSupportedRendererHost';
      const metaBadge = document.createElement('yt-metadata-badge-renderer');
      metaBadge.className = 'ytMetadataBadgeRendererHost';
      const shape = document.createElement('badge-shape');
      shape.className = 'ytBadgeShapeHost ytBadgeShapeDefault ytBadgeShapeModern ytBadgeShapeTypography';
      shape.setAttribute('role', 'img');
      shape.setAttribute('aria-label', 'AI: Content was made with AI');
      const txt = document.createElement('div');
      txt.className = 'ytBadgeShapeText';
      txt.textContent = 'AI';
      shape.appendChild(txt);
      metaBadge.appendChild(shape);
      supported.appendChild(metaBadge);
      host.appendChild(supported);
      card.appendChild(host);
    });

    const quantumThumbLabel16 = quantumCard16.locator('[data-testid="ai-synthetic-thumb-label"]');
    await quantumThumbLabel16.waitFor({ state: 'visible' });
    const quantumCardAfterBadge = (await quantumCard16.locator('.yt-card-display-title').textContent())?.trim() || '';
    const quantumWinAfterBadge = (await quantumWin16.locator('.yt-win-title-link').textContent())?.trim() || '';
    assert.equal(quantumCardAfterBadge.startsWith('[AI made]'), false, `Sim Section 16: MutationObserver keeps card title clean without [AI made] (${quantumCardAfterBadge})`);
    assert.equal(quantumWinAfterBadge.startsWith('[AI made]'), false, `Sim Section 16: MutationObserver keeps open summary window title clean (${quantumWinAfterBadge})`);
    assert.equal((await quantumThumbLabel16.textContent())?.trim(), 'ⓘ AI: synthetic media', 'Sim Section 16: MutationObserver renders upper-right thumbnail AI label dynamically');

    // Remove the injected AI badge -> MutationObserver removes the thumbnail label cleanly
    await page.evaluate(() => {
      document.querySelector('[data-card-video-id="D_quantum_101"] [data-test-injected-ai-badge="true"]')?.remove();
    });
    await page.waitForFunction(() => {
      return document.querySelectorAll('[data-card-video-id="D_quantum_101"] [data-testid="ai-synthetic-thumb-label"]').length === 0;
    });
    await quantumWin16.locator('button[aria-label="Close window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 16 tests (${pageErrors.join('; ')})`);
    passed += 7;

    // 17. DeArrow cbShowOriginal Preservation/Direct Switchback, Regenerate Video Title Buttons & Smooth Focus Transition
    const clickbaitCard17 = page.locator('[data-card-video-id="D_clickbait_chip"]');
    await clickbaitCard17.waitFor({ state: 'visible' });
    const dearrowBtn17 = clickbaitCard17.locator('button.cbShowOriginal.cbButton');
    assert.equal(await dearrowBtn17.isVisible(), true, 'Sim Section 17: DeArrow cbShowOriginal button visible before AI title');

    // Toggle to AI title -> DeArrow cbShowOriginal MUST stay visible and NOT disappear
    await clickbaitCard17.locator('.yt-alt-title-btn').click();
    const cbAfterAi17 = (await clickbaitCard17.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.ok(!cbAfterAi17.includes('New RISC-V 128-Core'), `Sim Section 17: AI title displayed on D_clickbait_chip (${cbAfterAi17})`);
    assert.equal(await dearrowBtn17.isVisible(), true, 'Sim Section 17: DeArrow cbShowOriginal remains visible when AI title is displayed');

    // Click cbShowOriginal while AI title is displayed -> switches back directly to DeArrow title (NOT trapped in AI/Original binary)
    await dearrowBtn17.click();
    const cbBackToDearrow17 = (await clickbaitCard17.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(cbBackToDearrow17, 'New RISC-V 128-Core Server Processor Announced', 'Sim Section 17: Clicking cbShowOriginal in AI mode returns directly to DeArrow title');

    // Click cbShowOriginal again -> flips DeArrow -> Original; click again -> Original -> DeArrow
    await dearrowBtn17.click();
    const cbOrig17 = (await clickbaitCard17.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.ok(cbOrig17.includes('THIS CHANGES EVERYTHING'), `Sim Section 17: Second DeArrow click shows Original title (${cbOrig17})`);
    await dearrowBtn17.click();
    assert.equal((await clickbaitCard17.locator('.yt-card-display-title').textContent())?.trim(), 'New RISC-V 128-Core Server Processor Announced', 'Sim Section 17: Third DeArrow click returns to DeArrow title');

    // Test Regenerate Title button on card (quantum + AI-tagged)
    const quantumCard17 = page.locator('[data-card-video-id="D_quantum_101"]');
    const quantumBeforeRegen = (await quantumCard17.locator('.yt-card-display-title').textContent())?.trim() || '';
    await quantumCard17.locator('[data-testid="regen-title-btn"]').click();
    const quantumAfterRegen = (await quantumCard17.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.notEqual(quantumAfterRegen, quantumBeforeRegen, `Sim Section 17: Regenerate button updates D_quantum_101 title (${quantumAfterRegen})`);

    const aiCard17 = page.locator('[data-card-video-id="D_ai_synthetic"]');
    const aiBeforeRegen = (await aiCard17.locator('.yt-card-display-title').textContent())?.trim() || '';
    await aiCard17.locator('[data-testid="regen-title-btn"]').click();
    const aiAfterRegen = (await aiCard17.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(aiAfterRegen.startsWith('[AI made]'), false, `Sim Section 17: Regenerated AI-tagged card title stays clean without [AI made] (${aiAfterRegen})`);
    assert.equal(await aiCard17.locator('[data-testid="ai-synthetic-thumb-label"]').isVisible(), true, 'Sim Section 17: Regenerating title preserves upper-right thumbnail AI label');
    assert.notEqual(aiAfterRegen, aiBeforeRegen, `Sim Section 17: Regenerated AI-tagged card title updates to fresh facet (${aiAfterRegen})`);

    // Test Summary Window Regenerate Title button & Smooth Focus Scale + Drop-Shadow animation managed by React state
    await quantumCard17.locator('button[title="Action menu"]').click();
    await quantumCard17.locator('span:text-is("Summarize")').click();
    const winQuantum17 = page.locator('.yt-window-box[data-video-id="D_quantum_101"]');
    await winQuantum17.waitFor({ state: 'visible' });
    await winQuantum17.locator('button[aria-label="Minimize window"]').click();
    await winQuantum17.waitFor({ state: 'hidden' });

    await clickbaitCard17.locator('button[title="Action menu"]').click();
    await clickbaitCard17.locator('span:text-is("Summarize")').first().click();
    const winChip17 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await winChip17.waitFor({ state: 'visible' });

    // Stagger winChip17 right+left margin via grip so both windows have wide unobscured click regions after restore
    const chipGrip17 = winChip17.locator('.yt-win-drag-grip');
    await chipGrip17.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');

    await page.locator('.yt-dock-tab[data-dock-video-id="D_quantum_101"] button[title="Restore window"]').click();
    await winQuantum17.waitFor({ state: 'visible' });

    // Focus winChip17 first (right-hand exposed region), then click left-hand exposed region of winQuantum17
    const chipBox17 = await winChip17.boundingBox();
    await winChip17.click({ position: { x: Math.max(20, (chipBox17?.width || 400) - 24), y: 120 } });
    assert.equal(await winChip17.getAttribute('data-focused'), 'true', 'Sim Section 17: Clicking second window transfers focus to D_clickbait_chip');

    await winQuantum17.click({ position: { x: 24, y: 120 } });
    assert.equal(await winQuantum17.getAttribute('data-focused'), 'true', 'Sim Section 17: Focused window sets data-focused="true"');
    assert.equal(await winQuantum17.getAttribute('data-focus-animating'), 'true', 'Sim Section 17: Focus click sets React data-focus-animating="true"');
    const winStyles17 = await winQuantum17.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        transitionDuration: cs.transitionDuration,
        boxShadow: cs.boxShadow,
        transform: cs.transform,
        hasFocusedClass: el.classList.contains('yt-window-focused')
      };
    });
    assert.equal(winStyles17.hasFocusedClass, true, 'Sim Section 17: Focused window gets .yt-window-focused class');
    assert.notEqual(winStyles17.transitionDuration, '0s', `Sim Section 17: Smooth CSS transition duration active (${winStyles17.transitionDuration})`);
    assert.notEqual(winStyles17.boxShadow, 'none', 'Sim Section 17: Focused window applies enhanced drop-shadow');
    assert.ok(winStyles17.transform.includes('1.015') || winStyles17.transform.includes('matrix'), `Sim Section 17: Desktop focused window applies slight scale (${winStyles17.transform})`);

    // Focus animation settles to false after timer
    await page.waitForFunction(() => {
      const el = document.querySelector('.yt-window-box[data-video-id="D_quantum_101"]');
      return el?.getAttribute('data-focus-animating') === 'false';
    });

    // Header regenerate title button inside summary window updates header title
    const headerBefore17 = (await winQuantum17.locator('.yt-win-title-link').textContent())?.trim() || '';
    await winQuantum17.locator('[data-testid="win-regen-title-btn"]').click();
    const headerAfter17 = (await winQuantum17.locator('.yt-win-title-link').textContent())?.trim() || '';
    assert.notEqual(headerAfter17, headerBefore17, `Sim Section 17: Summary window regenerate title button refreshes header title (${headerAfter17})`);

    await winQuantum17.locator('button[aria-label="Close window"]').click();
    await winChip17.locator('button[aria-label="Close window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 17 tests (${pageErrors.join('; ')})`);
    passed += 17;

    // 18. Free-Only Model Purge, Non-Freezing Error Recovery, Cached Chat History + Single/Clear Delete,
    // Translate + Translated Transcript, Live Conversation, Voice Design Studio & gemini-decision-1 Session Revert
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // A) Settings Modal: verify free-only dropdowns, Voice Design Studio profile creation & Coordinator controls
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    const sDlg18 = page.locator('.yt-settings-dialog-box');
    await sDlg18.waitFor({ state: 'visible' });

    const settingsModels18 = await sDlg18.evaluate((dlg) => {
      const getOpts = (sel) => Array.from(dlg.querySelectorAll(`${sel} option`)).map((o) => o.value);
      return {
        summaryOpts: getOpts('[data-setting="default-summary-model"]'),
        imgOpts: getOpts('[data-setting="default-img-model"]'),
        ttsOpts: getOpts('[data-setting="default-tts-model"]'),
        transcribeOpts: getOpts('[data-setting="default-transcribe-model"]'),
        translateOpts: getOpts('[data-setting="default-translate-model"]'),
        liveOpts: getOpts('[data-setting="default-live-followup-model"]'),
        coordChecked: Boolean(dlg.querySelector('[data-setting="decision-coordinator-enabled"]')?.checked),
        coordStatusText: dlg.querySelector('[data-testid="decision-coordinator-status"]')?.textContent || ''
      };
    });
    const removedPaid = [
      'gemini-4-argon',
      'gemini-3.1-pro-preview',
      'gemini-3.7-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash',
      'gemini-3-pro-image',
      'gemini-nano-banana-2.1',
      'gemini-3.1-flash-image',
      'gemini-3.8-flash-lite-tts'
    ];
    for (const paid of removedPaid) {
      assert.equal(settingsModels18.summaryOpts.includes(paid), false, `Sim Section 18: Paid model ${paid} purged from Summary dropdown`);
    }
    assert.deepEqual(settingsModels18.imgOpts.filter(Boolean), ['gemini-3.1-flash-lite-image'], 'Sim Section 18: Only Nano Banana 2 Lite in Image dropdown');
    assert.deepEqual(settingsModels18.ttsOpts, ['gemini-3.8-flash-tts', 'gemini-3.8-flash-tts-preview', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'], 'Sim Section 18: All 4 free TTS models listed');
    assert.deepEqual(settingsModels18.transcribeOpts, ['gemini-3.5-transcribe', 'gemini-3.5-transcribe-live', 'gemini-3.5-live-translate-preview'], 'Sim Section 18: Free transcribe models listed');
    assert.deepEqual(settingsModels18.liveOpts, ['gemini-3.8-live', 'gemini-3.8-live-extended-thinking'], 'Sim Section 18: Live follow-up models listed');
    assert.equal(settingsModels18.coordChecked, true, 'Sim Section 18: gemini-decision-1 coordinator enabled by default');

    // Add Voice Design Studio custom profile
    await sDlg18.locator('[data-setting="voice-design-name"]').fill('Studio Breeze');
    await sDlg18.locator('[data-setting="voice-design-base"]').selectOption('Zephyr');
    await sDlg18.locator('[data-setting="voice-design-prompt"]').fill('Warm articulate science podcast host');
    await sDlg18.locator('[data-setting="voice-design-add-btn"]').click();
    assert.ok(((await sDlg18.locator('[data-testid="voice-design-studio"]').textContent()) || '').includes('Studio Breeze'), 'Sim Section 18: Voice Design Studio saves custom profile');
    await sDlg18.locator('.yt-win-close-btn').click();

    // B) Summary Window: Non-freezing error recovery, Chat history cache + Single/Full Delete, Live Conversation, Translate & gemini-decision-1 revert
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin18 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await simWin18.waitFor({ state: 'visible' });

    // 1. Trigger 429 Rate Limit fault -> recovery bar appears AND composer stays unlocked
    await simWin18.locator('[data-testid="sim-followup-error-kind"]').selectOption('rate_limit');
    await simWin18.locator('.yt-composer-textarea').fill('First test question under rate limit');
    await simWin18.locator('.yt-composer-send-btn').click();
    await simWin18.locator('[data-testid="followup-error-recovery"]').waitFor({ state: 'visible' });
    assert.equal(await simWin18.locator('.yt-composer-textarea').isDisabled(), false, 'Sim Section 18: Composer remains enabled after 429 rate limit');
    assert.equal(await simWin18.locator('.yt-composer-model-select').isDisabled(), false, 'Sim Section 18: Model selector remains unlocked after 429 rate limit');

    // Switch fault to none and click Try Next Free Model -> answer succeeds immediately!
    await simWin18.locator('[data-testid="sim-followup-error-kind"]').selectOption('none');
    await simWin18.locator('[data-testid="followup-next-model-btn"]').click();
    await simWin18.locator('.yt-turn-block[data-turn-idx="1"]').waitFor({ state: 'visible' });
    assert.equal(await simWin18.locator('.yt-turn-block').count(), 2, 'Sim Section 18: Try Next Free Model resolves follow-up cleanly');

    // 2. Ask Live Conversation turn & verify caching across close/reopen + reload
    await simWin18.locator('button[data-followup-mode="live"]').click();
    await simWin18.locator('[data-testid="live-session-toggle-btn"]').click();
    await simWin18.locator('.yt-composer-textarea').fill('How does vector tiling scale in real time?');
    await simWin18.locator('.yt-composer-send-btn').click();
    await simWin18.locator('.yt-turn-block[data-turn-idx="2"]').waitFor({ state: 'visible' });

    await simWin18.locator('button[aria-label="Close window"]').click();
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const simWin18Reopened = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await simWin18Reopened.waitFor({ state: 'visible' });
    await simWin18Reopened.locator('.yt-turn-block[data-turn-idx="2"]').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await simWin18Reopened.locator('.yt-turn-block').count(), 3, 'Sim Section 18: Follow-up chat history persists across window close and page reload');

    // Single turn delete & Clear entire chat history
    await simWin18Reopened.locator('[data-testid="delete-turn-btn-0"]').click();
    assert.equal(await simWin18Reopened.locator('.yt-turn-block').count(), 2, 'Sim Section 18: Single delete removes targeted turn only');
    await simWin18Reopened.locator('[data-testid="clear-chat-history-btn"]').click();
    assert.equal(await simWin18Reopened.locator('.yt-turn-block').count(), 0, 'Sim Section 18: Clear Chat History empties entire thread');

    // 3. Translate Summary & Translated Transcript + gemini-decision-1 session revert
    await simWin18Reopened.locator('[data-testid="sim-decision-unavailable"]').check();
    assert.ok(((await simWin18Reopened.locator('[data-testid="win-decision-status"]').textContent()) || '').includes('Ladder'), 'Sim Section 18: Decision coordinator offline reverts window badge to Ladder');
    await simWin18Reopened.locator('[data-testid="translate-lang-select"]').selectOption('Spanish');
    await simWin18Reopened.locator('[data-testid="translate-action-btn"]').click();
    await simWin18Reopened.locator('[data-testid="translation-toggle-btn"]').waitFor({ state: 'visible' });
    const summaryBodyTxt18 = (await simWin18Reopened.locator('.yt-summary-text-body').textContent()) || '';
    const toggleBtnTxt18 = (await simWin18Reopened.locator('[data-testid="translation-toggle-btn"]').textContent()) || '';
    assert.ok(summaryBodyTxt18.includes('[Spanish]') && toggleBtnTxt18.includes('Spanish'), 'Sim Section 18: Translate button renders translated summary');

    // Switch to Transcript mode -> enable Translated Transcript
    await simWin18Reopened.locator('button[data-mode="transcript"]').click();
    await simWin18Reopened.locator('[data-testid="translated-transcript-toggle"]').click();
    await page.waitForTimeout(100);
    assert.ok(((await simWin18Reopened.locator('[data-testid="translated-transcript-toggle"]').textContent()) || '').includes('ON'), 'Sim Section 18: Translated Transcript toggle activates');

    // Close window & check Settings Restore Coordinator button resets session unavailability
    await simWin18Reopened.locator('.yt-win-settings-btn').click();
    const sDlg18b = page.locator('.yt-settings-dialog-box');
    await sDlg18b.waitFor({ state: 'visible' });
    await sDlg18b.locator('[data-testid="restore-decision-coordinator-btn"]').click();
    assert.ok(((await sDlg18b.locator('[data-testid="decision-coordinator-status"]').textContent()) || '').includes('Active'), 'Sim Section 18: Restore Coordinator resets gemini-decision-1 session state');
    await sDlg18b.locator('.yt-win-close-btn').click();
    await simWin18Reopened.locator('button[aria-label="Close window"]').click();

    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 18 tests (${pageErrors.join('; ')})`);
    passed += 18;

    // 19. Real DeArrow DOM Parity (.cbCustomTitle + hidden original sibling) & Watch Page Header Toggle
    const clickbaitCard19 = page.locator('[data-card-video-id="D_clickbait_chip"]');
    const hasCustomClass19 = await clickbaitCard19.locator('.yt-card-display-title.cbCustomTitle').count();
    const hiddenOrigText19 = (await clickbaitCard19.locator('.yt-dearrow-original-sibling').textContent())?.trim() || '';
    assert.equal(hasCustomClass19, 1, 'Sim Section 19: DeArrow card renders .cbCustomTitle display node');
    assert.ok(hiddenOrigText19.includes('THIS CHANGES EVERYTHING'), 'Sim Section 19: Hidden original sibling keeps original clickbait title');

    // Switch to Video Page context -> Watch Page Header appears with DeArrow title + original switcher + non-DeArrow auto-AI switcher
    await page.locator('[data-sim-page="video"]').click();
    const watchHeader19 = page.locator('[data-testid="sim-watch-page-header"]');
    await watchHeader19.waitFor({ state: 'visible' });
    assert.equal((await watchHeader19.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(), 'dearrow', 'Sim Section 19: Watch Page DeArrow video defaults to dearrow mode');
    await watchHeader19.locator('[data-testid="sim-watch-alt-title-btn"]').click();
    assert.equal((await watchHeader19.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(), 'ai', 'Sim Section 19: Watch Page button generates/switches to AI title');
    await watchHeader19.locator('[data-testid="sim-watch-dearrow-btn"]').click();
    assert.equal((await watchHeader19.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(), 'dearrow', 'Sim Section 19: Watch Page cbShowOriginal restores DeArrow title');

    // Switch Watch Page video to D_quantum_101 (no DeArrow) -> auto-generates AI title, toggle back to Original
    await watchHeader19.locator('[data-sim-watch-video="D_quantum_101"]').click();
    assert.equal((await watchHeader19.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(), 'ai', 'Sim Section 19: Non-DeArrow Watch Page video starts in auto-AI mode');
    await watchHeader19.locator('[data-testid="sim-watch-alt-title-btn"]').click();
    assert.equal((await watchHeader19.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(), 'original', 'Sim Section 19: Non-DeArrow Watch Page button toggles back to original title');
    await page.locator('[data-sim-page="home"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 19 tests (${pageErrors.join('; ')})`);
    passed += 8;

    // 20. Minimized History Dock Tab 80% Opacity & Settings Export/Import (with Optional API Keys Toggle)
    const simHistoryTab20 = page.locator('[data-testid="sim-history-dock-tab"]');
    await simHistoryTab20.waitFor({ state: 'visible' });
    const simTabOpacity20 = await simHistoryTab20.evaluate((el) => {
      const bg = getComputedStyle(el).backgroundColor || '';
      const rgbaMatch = bg.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\s*\)/i);
      const srgbMatch = bg.match(/color\([^)]*\/\s*([0-9.]+%?)\s*\)/i);
      let alpha = /^rgb\(/i.test(bg) ? 1 : -1;
      if (rgbaMatch) alpha = parseFloat(rgbaMatch[1]);
      else if (srgbMatch) {
        alpha = srgbMatch[1].endsWith('%') ? parseFloat(srgbMatch[1]) / 100 : parseFloat(srgbMatch[1]);
      }
      return { bg, alpha };
    });
    assert.ok(
      Math.abs(simTabOpacity20.alpha - 0.8) < 0.03,
      `Sim Section 20: Minimized History dock tab background opacity is ~0.8 (got ${simTabOpacity20.alpha} from ${simTabOpacity20.bg})`
    );

    // Open Settings -> configure custom accent, language, and temporary API key
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    const sDlg20 = page.locator('.yt-settings-dialog-box');
    await sDlg20.waitFor({ state: 'visible' });

    await sDlg20.locator('[data-settings-tab="all"]').click();
    await sDlg20.locator('[data-setting="output-language"]').fill('Portuguese');
    await sDlg20.locator('[data-setting="default-summary-persona"]').selectOption('technical');

    await sDlg20.locator('[data-setting="jump-export-import-btn"]').click();
    const includeKeysToggle20 = sDlg20.locator('[data-setting="export-include-keys"]');
    await includeKeysToggle20.waitFor({ state: 'visible' });
    assert.equal(await includeKeysToggle20.isChecked(), false, 'Sim Section 20: Include API keys toggle defaults to false');

    await sDlg20.getByLabel('New API key nickname').fill('Sim Export Key');
    await sDlg20.getByLabel('New API key secret').fill('AIzaSimExportSecret20');
    await sDlg20.getByRole('button', { name: 'Add Key' }).click();

    // 20a) Export WITHOUT API keys (real download event)
    const [dlNoKeys] = await Promise.all([
      page.waitForEvent('download'),
      sDlg20.locator('[data-setting="export-settings-btn"]').click()
    ]);
    const dlNoKeysPath = await dlNoKeys.path();
    const fsModule = await import('fs');
    const dlNoKeysJson = fsModule.readFileSync(dlNoKeysPath, 'utf8');
    const dlNoKeysObj = JSON.parse(dlNoKeysJson);
    assert.equal(dlNoKeysObj.includesApiKeys, false, 'Sim Section 20: Exported JSON without toggle sets includesApiKeys=false');
    assert.equal('apiKeys' in dlNoKeysObj, false, 'Sim Section 20: Exported JSON without toggle omits apiKeys');
    assert.equal(dlNoKeysObj.settings.outputLanguage, 'Portuguese', 'Sim Section 20: Exported JSON captures outputLanguage');

    // 20b) Toggle ON "Include API keys in export" -> Export WITH API keys
    await includeKeysToggle20.check();
    const [dlWithKeys] = await Promise.all([
      page.waitForEvent('download'),
      sDlg20.locator('[data-setting="export-settings-btn"]').click()
    ]);
    const dlWithKeysPath = await dlWithKeys.path();
    const dlWithKeysJson = fsModule.readFileSync(dlWithKeysPath, 'utf8');
    const dlWithKeysObj = JSON.parse(dlWithKeysJson);
    assert.equal(dlWithKeysObj.includesApiKeys, true, 'Sim Section 20: Exported JSON with toggle sets includesApiKeys=true');
    assert.ok(
      Array.isArray(dlWithKeysObj.apiKeys) && dlWithKeysObj.apiKeys.some((k) => k.key === 'AIzaSimExportSecret20'),
      'Sim Section 20: Exported JSON with toggle includes API key secret'
    );

    // 20c) Reset All & delete temporary key so we can test Import cleanly
    await sDlg20.locator('.yt-reset-all-settings-btn').click();
    const removeSimKeyBtn = sDlg20.getByRole('button', { name: /Delete API key Sim Export Key/i });
    if ((await removeSimKeyBtn.count()) > 0) {
      await removeSimKeyBtn.click();
    }
    await sDlg20.locator('[data-settings-tab="all"]').click();
    assert.equal(await sDlg20.locator('[data-setting="output-language"]').inputValue(), 'English', 'Sim Section 20: Output language reset to English');

    // 20d) Import key-less JSON via file upload input
    await sDlg20.locator('[data-setting="import-settings-file"]').setInputFiles({
      name: 'yfs-settings-nokeys.json',
      mimeType: 'application/json',
      buffer: Buffer.from(dlNoKeysJson, 'utf8')
    });
    const statusBanner20 = sDlg20.locator('[data-testid="settings-transfer-status"]');
    await statusBanner20.waitFor({ state: 'visible' });
    await page.waitForFunction(
      () => (document.querySelector('[data-testid="settings-transfer-status"]')?.textContent || '').includes('Imported'),
      null,
      { timeout: 4000 }
    );
    assert.ok(((await statusBanner20.textContent()) || '').includes('Imported'), 'Sim Section 20: File import confirms success');
    assert.equal(await sDlg20.locator('[data-setting="output-language"]').inputValue(), 'Portuguese', 'Sim Section 20: File import restores outputLanguage');
    assert.equal(await removeSimKeyBtn.count(), 0, 'Sim Section 20: Key-less import leaves keys untouched');

    // 20e) Test malformed JSON rejection & valid keyed JSON via Paste JSON box
    await sDlg20.locator('[data-setting="import-settings-paste-toggle"]').click();
    await sDlg20.locator('[data-setting="import-settings-json-input"]').fill('{bad json');
    await sDlg20.locator('[data-setting="apply-import-json-btn"]').click();
    assert.ok(((await statusBanner20.textContent()) || '').toLowerCase().includes('invalid'), 'Sim Section 20: Malformed JSON shows error banner');

    await sDlg20.locator('[data-setting="import-settings-json-input"]').fill(dlWithKeysJson);
    await sDlg20.locator('[data-setting="apply-import-json-btn"]').click();
    assert.equal(await removeSimKeyBtn.count(), 1, 'Sim Section 20: Keyed JSON import restores Sim Export Key');

    // Clean up temporary key and reset settings before finishing
    await removeSimKeyBtn.click();
    await sDlg20.locator('.yt-reset-all-settings-btn').click();
    await sDlg20.locator('.yt-win-close-btn').click();

    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 20 tests (${pageErrors.join('; ')})`);
    passed += 14;

    // 21. DeArrow vs Original Comparison (Format-Only Copy Auto-Generates AI Title While Keeping DeArrow/Original/Regen Switchers)
    const formatCopyCard21 = page.locator('[data-card-video-id="D_dearrow_format_copy"]');
    await formatCopyCard21.waitFor({ state: 'visible' });
    const initialCopyTitle21 = (await formatCopyCard21.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.ok(
      initialCopyTitle21.includes('Silica aerogel thermal barrier'),
      `Sim Section 21: Format-only DeArrow card displays AI-generated title on load (got "${initialCopyTitle21}")`
    );

    // Click DeArrow cbShowOriginal button from AI mode -> switches directly to DeArrow title
    await formatCopyCard21.locator('button.cbShowOriginal.cbButton').click();
    const afterCbDearrow21 = (await formatCopyCard21.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(
      afterCbDearrow21,
      'Why this aerogel insulation is impossible to melt',
      'Sim Section 21: cbShowOriginal switches from AI title to DeArrow title'
    );

    // Click cbShowOriginal again -> flips DeArrow -> Original YouTube title
    await formatCopyCard21.locator('button.cbShowOriginal.cbButton').click();
    const afterCbOrig21 = (await formatCopyCard21.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.equal(
      afterCbOrig21,
      'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!!',
      'Sim Section 21: Second cbShowOriginal click flips to original YouTube title'
    );

    // Click Regenerate button -> generates & shows AI title again
    await formatCopyCard21.locator('[data-testid="regen-title-btn"]').click();
    const afterRegen21 = (await formatCopyCard21.locator('.yt-card-display-title').textContent())?.trim() || '';
    assert.notEqual(
      afterRegen21,
      'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!!',
      'Sim Section 21: Regenerate button generates & displays new AI title'
    );

    // Verify Watch Page context on D_dearrow_format_copy behaves identically
    await page.locator('[data-sim-page="video"]').click();
    const watchHeader21 = page.locator('[data-testid="sim-watch-page-header"]');
    await watchHeader21.locator('[data-sim-watch-video="D_dearrow_format_copy"]').click();
    assert.equal(
      (await watchHeader21.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(),
      'ai',
      'Sim Section 21: Watch Page starts format-copy DeArrow video in AI mode'
    );
    await watchHeader21.locator('[data-testid="sim-watch-alt-title-btn"]').click();
    assert.equal(
      (await watchHeader21.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(),
      'dearrow',
      'Sim Section 21: Watch Page toggle switches format-copy video to DeArrow title'
    );
    await watchHeader21.locator('[data-testid="sim-watch-dearrow-btn"]').click();
    assert.equal(
      (await watchHeader21.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(),
      'original',
      'Sim Section 21: Watch Page cbShowOriginal switches to Original title'
    );
    await watchHeader21.locator('[data-testid="sim-watch-regen-btn"]').click();
    assert.equal(
      (await watchHeader21.locator('[data-testid="sim-watch-title-mode"]').textContent())?.trim(),
      'ai',
      'Sim Section 21: Watch Page Regenerate restores fresh AI title'
    );
    await page.locator('[data-sim-page="home"]').click();

    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 21 tests (${pageErrors.join('; ')})`);
    passed += 9;

    // 22. Paired Generated Video Title + Representative Video Frame / YouTube Heatmap "Most Replayed" Thumbnail
    // 22a) Format-copy DeArrow card D_dearrow_format_copy starts in AI mode with noBestStandoutFrame=true -> Most replayed · 03:40 heatmap peak
    const formatThumb22 = formatCopyCard21.locator('[data-testid="card-thumbnail"]');
    assert.equal(await formatThumb22.getAttribute('data-thumb-mode'), 'video_frame', 'Sim Section 22: Auto-AI card pairs video_frame thumbnail on load');
    assert.equal(await formatThumb22.getAttribute('data-frame-source'), 'most_replayed', 'Sim Section 22: No standout frame falls back to most_replayed heatmap peak');
    assert.equal(await formatThumb22.getAttribute('data-frame-ts'), '03:40', 'Sim Section 22: Heatmap peak resolves to 03:40');
    const formatFrameBadge22 = ((await formatCopyCard21.locator('[data-testid="card-frame-badge"]').textContent()) || '').trim();
    assert.ok(formatFrameBadge22.includes('Most replayed · 03:40'), `Sim Section 22: Badge displays "Most replayed · 03:40" (got "${formatFrameBadge22}")`);

    // Toggle pair via .yt-alt-title-btn -> switches BOTH title and thumbnail back to DeArrow, then back to AI frame
    const imgSrcBefore22 = await formatCopyCard21.locator('[data-testid="card-thumbnail-img"]').getAttribute('src');
    await formatCopyCard21.locator('.yt-alt-title-btn').click();
    assert.equal(await formatThumb22.getAttribute('data-thumb-mode'), 'dearrow', 'Sim Section 22: Toggle switches thumbnail back to DeArrow alongside title');
    assert.equal(await formatCopyCard21.locator('[data-testid="card-frame-badge"]').count(), 0, 'Sim Section 22: Frame badge disappears when showing DeArrow pair');
    const imgSrcDearrow22 = await formatCopyCard21.locator('[data-testid="card-thumbnail-img"]').getAttribute('src');
    assert.notEqual(imgSrcDearrow22, imgSrcBefore22, 'Sim Section 22: Thumbnail image data URI changes between AI frame and DeArrow');
    await formatCopyCard21.locator('.yt-alt-title-btn').click();
    assert.equal(await formatThumb22.getAttribute('data-thumb-mode'), 'video_frame', 'Sim Section 22: Toggle back restores paired video_frame thumbnail');

    // 22b) Synthetic AI media card D_ai_synthetic starts in AI mode with standout frame (04:10) and keeps top-right "ⓘ AI: synthetic media" non-overlapping
    const synCard22 = page.locator('[data-card-video-id="D_ai_synthetic"]');
    const synThumb22 = synCard22.locator('[data-testid="card-thumbnail"]');
    assert.equal(await synThumb22.getAttribute('data-thumb-mode'), 'video_frame', 'Sim Section 22: Synthetic card pairs standout video frame on load');
    assert.equal(await synThumb22.getAttribute('data-frame-source'), 'decision_model', 'Sim Section 22: Standout frame selected by decision_model');
    assert.equal(await synThumb22.getAttribute('data-frame-ts'), '04:10', 'Sim Section 22: Standout frame timestamp is 04:10');
    const synFrameBox22 = await synCard22.locator('[data-testid="card-frame-badge"]').boundingBox();
    const synAiBox22 = await synCard22.locator('[data-testid="ai-synthetic-thumb-label"]').boundingBox();
    const synDurBox22 = await synCard22.locator('[data-testid="card-duration-label"]').boundingBox();
    assert.ok(synFrameBox22 && synAiBox22 && synDurBox22, 'Sim Section 22: Frame badge, AI label, and duration badge all render with boxes');
    const noOverlapSynDur =
      synFrameBox22.x + synFrameBox22.width <= synDurBox22.x ||
      synDurBox22.x + synDurBox22.width <= synFrameBox22.x ||
      synFrameBox22.y + synFrameBox22.height <= synDurBox22.y ||
      synDurBox22.y + synDurBox22.height <= synFrameBox22.y;
    assert.equal(noOverlapSynDur, true, 'Sim Section 22: Bottom-left frame badge does not overlap bottom-right duration badge');
    const noOverlapSynAi = synFrameBox22.y > synAiBox22.y + synAiBox22.height;
    assert.equal(noOverlapSynAi, true, 'Sim Section 22: Bottom-left frame badge sits cleanly below top-right AI synthetic media label');

    // 22c) Distinct DeArrow card D_long_lecture yields on load, then toggling .yt-alt-title-btn switches title to AI AND thumbnail to Most replayed · 40:30
    const lectureCard22 = page.locator('[data-card-video-id="D_long_lecture"]');
    const lectureThumb22 = lectureCard22.locator('[data-testid="card-thumbnail"]');
    assert.equal(await lectureThumb22.getAttribute('data-thumb-mode'), 'dearrow', 'Sim Section 22: Distinct DeArrow card starts in dearrow thumbnail mode');
    await lectureCard22.locator('.yt-alt-title-btn').click();
    assert.equal(await lectureThumb22.getAttribute('data-thumb-mode'), 'video_frame', 'Sim Section 22: Toggling D_long_lecture pairs AI title with video_frame thumbnail');
    assert.equal(await lectureThumb22.getAttribute('data-frame-ts'), '40:30', 'Sim Section 22: D_long_lecture falls back to Most replayed · 40:30');
    await lectureCard22.locator('.yt-alt-title-btn').click();
    assert.equal(await lectureThumb22.getAttribute('data-thumb-mode'), 'dearrow', 'Sim Section 22: Toggling back restores D_long_lecture DeArrow thumbnail');

    // 22d) Watch Page synchronized thumbnail + title preview
    await page.locator('[data-sim-page="video"]').click();
    const watchHeader22 = page.locator('[data-testid="sim-watch-page-header"]');
    await watchHeader22.locator('[data-sim-watch-video="D_dearrow_format_copy"]').click();
    const watchThumb22 = watchHeader22.locator('[data-testid="sim-watch-thumbnail"]');
    assert.equal(await watchThumb22.getAttribute('data-thumb-mode'), 'video_frame', 'Sim Section 22: Watch Page preview renders paired video_frame thumbnail');
    assert.ok(
      ((await watchHeader22.locator('[data-testid="sim-watch-frame-badge"]').textContent()) || '').includes('Most replayed · 03:40'),
      'Sim Section 22: Watch Page preview badge displays Most replayed · 03:40'
    );
    await watchHeader22.locator('[data-testid="sim-watch-alt-title-btn"]').click();
    assert.equal(await watchThumb22.getAttribute('data-thumb-mode'), 'dearrow', 'Sim Section 22: Watch Page toggle switches preview thumbnail to dearrow');
    await watchHeader22.locator('[data-testid="sim-watch-alt-title-btn"]').click();
    assert.equal(await watchThumb22.getAttribute('data-thumb-mode'), 'video_frame', 'Sim Section 22: Watch Page toggle back restores video_frame thumbnail');
    await page.locator('[data-sim-page="home"]').click();

    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 22 tests (${pageErrors.join('; ')})`);
    passed += 19;

    // 23. Execution 3C-R1: Simulator Cross-Playback Exclusivity, TTS Lifecycle Parity & Non-Continuous Voice Capture
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // Install deterministic SpeechSynthesis & SpeechRecognition harnesses for Section 23
    await page.evaluate(() => {
      window.__s23Utterances = [];
      window.__s23CancelCount = 0;
      window.__s23PauseCount = 0;
      window.__s23ResumeCount = 0;
      window.__s23OrigUtteranceCtor = window.SpeechSynthesisUtterance;
      window.SpeechSynthesisUtterance = class MockSimUtterance {
        constructor(text = '') {
          this.text = String(text);
          this.rate = 1;
          this.pitch = 1;
          this.volume = 1;
          this.voice = null;
          this.onend = null;
          this.onerror = null;
          this.onboundary = null;
        }
      };
      window.__s23OrigSpeechSynth = {
        speak: window.speechSynthesis.speak.bind(window.speechSynthesis),
        cancel: window.speechSynthesis.cancel.bind(window.speechSynthesis),
        pause: window.speechSynthesis.pause.bind(window.speechSynthesis),
        resume: window.speechSynthesis.resume.bind(window.speechSynthesis),
        getVoices: window.speechSynthesis.getVoices.bind(window.speechSynthesis)
      };
      Object.defineProperty(window.speechSynthesis, 'getVoices', {
        configurable: true,
        value: () => [
          { name: 'Google US English', lang: 'en-US', localService: false, voiceURI: 'Google US English' },
          { name: 'Microsoft David Desktop', lang: 'en-US', localService: true, voiceURI: 'Microsoft David Desktop' }
        ]
      });
      Object.defineProperty(window.speechSynthesis, 'speak', {
        configurable: true,
        value: (utt) => {
          window.__s23Utterances.push(utt);
        }
      });
      Object.defineProperty(window.speechSynthesis, 'cancel', {
        configurable: true,
        value: () => {
          window.__s23CancelCount += 1;
        }
      });
      Object.defineProperty(window.speechSynthesis, 'pause', {
        configurable: true,
        value: () => {
          window.__s23PauseCount += 1;
        }
      });
      Object.defineProperty(window.speechSynthesis, 'resume', {
        configurable: true,
        value: () => {
          window.__s23ResumeCount += 1;
        }
      });
      window.speechSynthesis.onvoiceschanged?.(new Event('voiceschanged'));
    });

    // Open winA (D_clickbait_chip) and winB (D_space_webb), then position them cleanly side-by-side at 1440x900
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win23A = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await win23A.waitFor({ state: 'visible' });

    await win23A.locator('button[aria-label="Minimize window"]').click();
    await page.locator('[data-card-video-id="D_space_webb"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win23B = page.locator('.yt-window-box[data-video-id="D_space_webb"]');
    await win23B.waitFor({ state: 'visible' });

    // Resize win23B to 600px wide and move it cleanly to the right side of the 1440px viewport
    const box23B = await win23B.boundingBox();
    const seB = await win23B.locator('[data-resize-dir="se"]').boundingBox();
    if (box23B && seB) {
      await page.mouse.move(seB.x + seB.width / 2, seB.y + seB.height / 2);
      await page.mouse.down();
      await page.mouse.move(box23B.x + 600, box23B.y + 560, { steps: 6 });
      await page.mouse.up();
    }
    await win23B.locator('.yt-win-drag-grip').focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowRight');

    await page.locator('.yt-dock-tab[data-dock-video-id="D_clickbait_chip"] button[title="Restore window"]').click();
    await win23A.waitFor({ state: 'visible' });
    const box23A = await win23A.boundingBox();
    const seA = await win23A.locator('[data-resize-dir="se"]').boundingBox();
    if (box23A && seA) {
      await page.mouse.move(seA.x + seA.width / 2, seA.y + seA.height / 2);
      await page.mouse.down();
      await page.mouse.move(box23A.x + 600, box23A.y + 560, { steps: 6 });
      await page.mouse.up();
    }
    await win23A.locator('.yt-win-drag-grip').focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+ArrowLeft');

    // Generate & play Podcast on winB, then verify starting TTS on winA stops winB Podcast
    await win23B.locator('button[data-mode="podcast"]').click();
    await win23B.locator('.yt-podcast-generate-btn').click();
    await win23B.locator('.yt-podcast-play-btn').waitFor({ state: 'visible' });
    await win23B.locator('.yt-podcast-play-btn').click();
    await win23B.locator('.yt-podcast-play-btn:has-text("Pause")').waitFor({ state: 'visible' });

    const win23AToggleBtn = win23A.locator('.yt-tts-control-bar button').filter({ hasText: /Listen|Pause|Resume/ }).first();
    await win23AToggleBtn.click();
    await win23A.locator('.yt-tts-control-bar button:has-text("Pause")').waitFor({ state: 'visible' });
    assert.ok(
      ((await win23B.locator('.yt-podcast-play-btn').textContent()) || '').includes('Play Episode'),
      'Sim Section 23: Starting TTS on winA stops active Podcast on winB'
    );

    // Starting Podcast on winB stops active TTS on winA
    await win23B.locator('.yt-podcast-play-btn').click();
    await win23B.locator('.yt-podcast-play-btn:has-text("Pause")').waitFor({ state: 'visible' });
    assert.ok(
      ((await win23AToggleBtn.textContent()) || '').includes('Listen'),
      'Sim Section 23: Starting Podcast on winB stops active TTS on winA'
    );

    // Switch winA to Podcast mode -> Generate & Play -> stops winB Podcast
    await win23A.locator('button[data-mode="podcast"]').click();
    await win23A.locator('.yt-podcast-generate-btn').click();
    await win23A.locator('.yt-podcast-play-btn').waitFor({ state: 'visible' });
    await win23A.locator('.yt-podcast-play-btn').click();
    await win23A.locator('.yt-podcast-play-btn:has-text("Pause")').waitFor({ state: 'visible' });
    assert.ok(
      ((await win23B.locator('.yt-podcast-play-btn').textContent()) || '').includes('Play Episode'),
      'Sim Section 23: Starting Podcast on winA stops sibling Podcast on winB'
    );

    // Switch winA back to Summary -> Start TTS -> stops winA's own Podcast cleanly
    await win23A.locator('button[data-mode="summary"]').click();
    await win23AToggleBtn.click();
    await win23A.locator('.yt-tts-control-bar button:has-text("Pause")').waitFor({ state: 'visible' });

    // Skip forward 1 sentence on winA -> verify stepped utterance text differs from sentence 0
    const initialSpokenText23 = await page.evaluate(() => window.__s23Utterances[window.__s23Utterances.length - 1]?.text || '');
    await win23A.locator('.yt-tts-skip-btn').click();
    await page.waitForTimeout(90);
    const steppedSpokenText23 = await page.evaluate(() => window.__s23Utterances[window.__s23Utterances.length - 1]?.text || '');
    assert.ok(
      steppedSpokenText23.length > 0 && steppedSpokenText23.length < initialSpokenText23.length,
      'Sim Section 23: Skip forward steps TTS onto later sentences rather than replaying from index 0'
    );

    // Pause winA -> while paused, change voice, toggle Skip Silence, and change rate -> stays paused without auto-play, then Resume applies updated settings & sentence offset
    await win23AToggleBtn.click();
    await win23A.locator('.yt-tts-control-bar button:has-text("Resume")').waitFor({ state: 'visible' });
    const countWhilePausedBefore = await page.evaluate(() => window.__s23Utterances.length);

    await win23A.locator('.yt-tts-voice-select').selectOption('Google US English');
    await win23A.locator('.yt-tts-skip-silence-btn').click();
    await win23A.locator('.yt-tts-rate-btn[data-rate="1.5"]').click();
    await page.waitForTimeout(90);

    const countWhilePausedAfter = await page.evaluate(() => window.__s23Utterances.length);
    assert.equal(countWhilePausedAfter, countWhilePausedBefore, 'Sim Section 23: Changing voice/skipSilence/rate while paused does not auto-play');
    assert.ok(
      ((await win23AToggleBtn.textContent()) || '').includes('Resume'),
      'Sim Section 23: TTS remains in paused state across voice, skipSilence, and rate edits'
    );
    assert.equal(
      ((await win23A.locator('.yt-tts-speed-text').textContent()) || '').trim(),
      '1.5x',
      'Sim Section 23: Rate label updates cleanly while paused'
    );

    await win23AToggleBtn.click();
    await win23A.locator('.yt-tts-control-bar button:has-text("Pause")').waitFor({ state: 'visible' });
    const resumedUtt23 = await page.evaluate(() => {
      const last = window.__s23Utterances[window.__s23Utterances.length - 1];
      return { rate: last?.rate, voiceName: last?.voice?.name, textLen: (last?.text || '').length };
    });
    assert.equal(resumedUtt23.rate, 1.5, 'Sim Section 23: Resumed utterance uses updated 1.5x rate');
    assert.equal(resumedUtt23.voiceName, 'Google US English', 'Sim Section 23: Resumed utterance uses selected browser voice');
    assert.ok(resumedUtt23.textLen < initialSpokenText23.length, 'Sim Section 23: Resumed utterance preserves stepped sentence position');

    // Rapid rate change during pending delay timer cancels obsolete restart & speaks once with final rate
    const countBeforeRapid23 = await page.evaluate(() => window.__s23Utterances.length);
    await win23A.evaluate((box) => {
      box.querySelector('.yt-tts-rate-btn[data-rate="1.25"]')?.click();
      box.querySelector('.yt-tts-rate-btn[data-rate="1.75"]')?.click();
    });
    await page.waitForTimeout(110);
    const rapidResult23 = await page.evaluate((prevCount) => {
      const added = window.__s23Utterances.slice(prevCount);
      return { addedCount: added.length, lastRate: added[added.length - 1]?.rate };
    }, countBeforeRapid23);
    assert.equal(rapidResult23.addedCount, 1, 'Sim Section 23: Superseded delay timer is cancelled when rate changes again');
    assert.equal(rapidResult23.lastRate, 1.75, 'Sim Section 23: Latest rate 1.75x takes effect cleanly');

    // Focus idle winB and adjust volume/pitch + keyboard ArrowUp / } -> must NOT mutate winA's active utterance!
    await win23B.locator('button[data-mode="summary"]').click();
    await win23B.click({ position: { x: 24, y: 120 } });
    const ownerVolBefore23 = await page.evaluate(() => window.__s23Utterances[window.__s23Utterances.length - 1]?.volume);
    await win23B.locator('.yt-tts-volume-slider').fill('0.2');
    await win23B.locator('.yt-tts-pitch-slider').fill('1.6');
    await page.keyboard.press('}');
    const ownerVolPitchAfter23 = await page.evaluate(() => {
      const last = window.__s23Utterances[window.__s23Utterances.length - 1];
      return { volume: last?.volume, pitch: last?.pitch };
    });
    assert.equal(ownerVolPitchAfter23.volume, ownerVolBefore23, 'Sim Section 23: Volume change on non-playing winB does not mutate winA active utterance');
    assert.equal(ownerVolPitchAfter23.pitch, 1, 'Sim Section 23: Pitch change on non-playing winB does not mutate winA active utterance');

    // Stop winA TTS
    await win23A.locator('button[aria-label="Stop speech"]').click();
    assert.ok(((await win23AToggleBtn.textContent()) || '').includes('Listen'));

    // Non-continuous SpeechRecognition (continuous=false) without onend clearing composer + podcast mic state immediately onresult
    await page.evaluate(() => {
      window.__s23RecInstances = [];
      window.__s23OrigSpeechRec = window.SpeechRecognition;
      window.SpeechRecognition = class HangingEndSimRec {
        constructor() {
          this.continuous = false;
          this.interimResults = false;
          this.lang = '';
          this.onresult = null;
          this.onerror = null;
          this.onend = null;
          window.__s23RecInstances.push(this);
        }
        start() {}
        abort() {
          this.aborted = true;
        }
        stop() {
          this.stopped = true;
        }
      };
    });

    await win23A.locator('.yt-composer-mic-btn').click();
    await page.waitForFunction(() =>
      document.querySelector('.yt-window-box[data-video-id="D_clickbait_chip"] .yt-composer-mic-btn')?.classList.contains('yt-mic-recording')
    );
    await page.evaluate(() => {
      const rec = window.__s23RecInstances[0];
      rec.onresult?.({ results: [[{ transcript: 'Non-continuous captured note' }]] });
      // Fire duplicate late onresult WITHOUT ever firing onend
      rec.onresult?.({ results: [[{ transcript: 'Duplicate ignored' }]] });
    });
    await page.waitForFunction(() =>
      !document.querySelector('.yt-window-box[data-video-id="D_clickbait_chip"] .yt-composer-mic-btn')?.classList.contains('yt-mic-recording')
    );
    assert.equal(
      await win23A.locator('.yt-composer-textarea').inputValue(),
      'Non-continuous captured note',
      'Sim Section 23: Non-continuous composer mic finalizes listening and blocks duplicate onresult even when onend never fires'
    );

    // Same for podcast mic without onend
    await win23A.locator('button[data-mode="podcast"]').click();
    await win23A.locator('.yt-podcast-mic-btn').click();
    await page.waitForFunction(() =>
      document.querySelector('.yt-window-box[data-video-id="D_clickbait_chip"] .yt-podcast-mic-btn')?.classList.contains('yt-mic-recording')
    );
    await page.evaluate(() => {
      const podRec = window.__s23RecInstances[1];
      podRec.onresult?.({ results: [[{ transcript: 'Instant podcast interruption' }]] });
    });
    await page.waitForFunction(() =>
      !document.querySelector('.yt-window-box[data-video-id="D_clickbait_chip"] .yt-podcast-mic-btn')?.classList.contains('yt-mic-recording')
    );
    await win23A.locator('.yt-podcast-turn-user').waitFor({ state: 'visible' });

    // Restore original SpeechSynthesis / SpeechRecognition
    await page.evaluate(() => {
      if (window.__s23OrigUtteranceCtor) {
        window.SpeechSynthesisUtterance = window.__s23OrigUtteranceCtor;
      }
      if (window.__s23OrigSpeechSynth) {
        for (const [k, fn] of Object.entries(window.__s23OrigSpeechSynth)) {
          Object.defineProperty(window.speechSynthesis, k, { configurable: true, value: fn });
        }
      }
      if (window.__s23OrigSpeechRec !== undefined) window.SpeechRecognition = window.__s23OrigSpeechRec;
      else delete window.SpeechRecognition;
    });

    await win23A.locator('button[aria-label="Close window"]').click();
    await win23B.locator('button[aria-label="Close window"]').click();
    assert.equal(pageErrors.length, 0, `Zero runtime page errors after Section 23 tests (${pageErrors.join('; ')})`);
    passed += 16;

    // 24. Execution 3D (F-10): Real React Simulator Behavioral E2E & Strict CSP Trusted Types Enforcement
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // Open D_clickbait_chip summary window for React behavioral tests
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win24 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await win24.waitFor({ state: 'visible' });

    // 24a) React handleExportPdf: creates hidden iframe with literal text nodes, cleans up on afterprint and on print error
    await win24.locator('.yt-win-export-btn').click();
    await win24.getByRole('button', { name: /Export as PDF/i }).click();
    await page.waitForSelector('iframe', { state: 'attached' });
    const pdfCheck24 = await page.evaluate(async () => {
      const iframe = document.querySelector('iframe');
      if (!iframe) return { hasIframe: false };
      const bodyText = iframe.contentDocument?.body?.textContent || '';
      const scriptCount = iframe.contentDocument?.body?.querySelectorAll('script')?.length || 0;
      let printCalled = 0;
      iframe.contentWindow.print = () => {
        printCalled += 1;
        setTimeout(() => iframe.contentWindow?.dispatchEvent(new Event('afterprint')), 10);
      };
      await new Promise((r) => setTimeout(r, 340));
      return {
        hasIframe: true,
        hasHeadingText: bodyText.includes('YouTube Video Summary') && bodyText.includes('THIS CHANGES EVERYTHING'),
        scriptCount,
        printCalled,
        remainingAfterPrint: document.querySelectorAll('iframe').length
      };
    });
    assert.equal(
      pdfCheck24.hasIframe && pdfCheck24.hasHeadingText && pdfCheck24.scriptCount === 0,
      true,
      'Sim Section 24: React handleExportPdf builds safe text-node print iframe without injected scripts'
    );
    assert.equal(
      pdfCheck24.printCalled === 1 && pdfCheck24.remainingAfterPrint === 0,
      true,
      'Sim Section 24: React handleExportPdf removes iframe cleanly on afterprint'
    );
    passed += 2;

    await win24.locator('.yt-win-export-btn').click();
    await win24.getByRole('button', { name: /Export as PDF/i }).click();
    await page.waitForSelector('iframe', { state: 'attached' });
    const errRemaining24 = await page.evaluate(async () => {
      const iframe = document.querySelector('iframe');
      if (!iframe) return -1;
      iframe.contentWindow.print = () => {
        throw new Error('Print cancelled');
      };
      await new Promise((r) => setTimeout(r, 340));
      return document.querySelectorAll('iframe').length;
    });
    assert.equal(errRemaining24, 0, 'Sim Section 24: React handleExportPdf cleans up iframe cleanly when print throws');
    passed += 1;

    // 24b) React Follow-Up double-submit guard
    const initialTurns24 = await win24.locator('.yt-turn-block').count();
    await win24.locator('.yt-composer-textarea').fill('Rapid React double click check');
    await win24.evaluate((box) => {
      const sendBtn = box.querySelector('.yt-composer-send-btn');
      sendBtn?.click();
      sendBtn?.click();
    });
    await page.waitForFunction((expectedCount) => {
      const turns = document.querySelectorAll('.yt-window-box[data-video-id="D_clickbait_chip"] .yt-turn-block');
      return turns.length >= expectedCount;
    }, initialTurns24 + 1, { timeout: 4000 });
    await page.waitForTimeout(300);
    const turnCountAfterRapid24 = await win24.locator('.yt-turn-block').count();
    assert.equal(turnCountAfterRapid24, initialTurns24 + 1, 'Sim Section 24: React Follow-Up double-submit guard prevents duplicate turns');
    passed += 1;

    // 24c) Simulated rate_limit preserves composer draft and recovers cleanly on retry
    await win24.locator('[data-testid="sim-followup-error-kind"]').selectOption('rate_limit');
    await win24.locator('.yt-composer-textarea').fill('Draft survives React rate limit');
    await win24.locator('.yt-composer-send-btn').click();
    await win24.locator('.yt-followup-error-recovery').waitFor({ state: 'visible' });
    assert.equal(
      await win24.locator('.yt-composer-textarea').inputValue(),
      'Draft survives React rate limit',
      'Sim Section 24: React rate_limit preserves unfinished composer draft'
    );
    await win24.locator('[data-testid="sim-followup-error-kind"]').selectOption('none');
    await win24.locator('[data-testid="followup-retry-btn"]').click();
    await page.waitForFunction((expectedCount) => {
      const turns = document.querySelectorAll('.yt-window-box[data-video-id="D_clickbait_chip"] .yt-turn-block');
      return turns.length >= expectedCount;
    }, initialTurns24 + 2, { timeout: 4000 });
    assert.equal(
      await win24.locator('.yt-composer-textarea').inputValue(),
      '',
      'Sim Section 24: Retrying after rate_limit succeeds and clears draft cleanly'
    );
    passed += 2;

    // 24d) Simulated tool_limit + Live Conversation toggle + history reload persistence
    await win24.locator('[data-testid="sim-followup-error-kind"]').selectOption('tool_limit');
    await win24.locator('.yt-composer-textarea').fill('Tool quota bypass check');
    await win24.locator('.yt-composer-send-btn').click();
    await win24.locator('.yt-followup-fallback-note').waitFor({ state: 'visible' });
    assert.ok(
      ((await win24.locator('.yt-followup-fallback-note').textContent()) || '').includes('Search grounding limit bypassed'),
      'Sim Section 24: React tool_limit bypasses cleanly with fallback note without freezing model'
    );

    await win24.locator('button[data-followup-mode="live"]').click();
    await win24.locator('[data-testid="live-session-toggle-btn"]').click();
    assert.ok(
      ((await win24.locator('[data-testid="live-session-toggle-btn"]').textContent()) || '').includes('Live Active'),
      'Sim Section 24: Live session toggle activates Live Active indicator in React UI'
    );
    await win24.locator('button[data-followup-mode="standard"]').click();
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win24Reopened = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await win24Reopened.waitFor({ state: 'visible' });
    await win24Reopened.locator('.yt-turn-block').first().waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(
      await win24Reopened.locator('.yt-turn-block').count(),
      initialTurns24 + 3,
      'Sim Section 24: Saved follow-up turn history persists cleanly across reload'
    );
    await win24Reopened.locator('button[aria-label="Close window"]').click();
    passed += 3;

    // 24e) Real React Simulator under Strict CSP Trusted Types (require-trusted-types-for 'script')
    const ttContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const ttPage = await ttContext.newPage();
    const ttPageErrors = [];
    ttPage.on('pageerror', (err) => ttPageErrors.push(err?.message || String(err)));
    try {
      await ttPage.route('**/*', async (route) => {
        const reqUrl = route.request().url();
        if (route.request().resourceType() === 'document' && reqUrl.startsWith(baseUrl)) {
          const resp = await route.fetch();
          const body = await resp.text();
          return route.fulfill({
            status: resp.status(),
            headers: {
              ...resp.headers(),
              'content-security-policy': "require-trusted-types-for 'script'"
            },
            body
          });
        }
        return route.continue();
      });

      await ttPage.addInitScript(() => {
        window.__simTtViolations = [];
        window.__simPrintIframesSeen = 0;
        document.addEventListener('securitypolicyviolation', (ev) => {
          window.__simTtViolations.push({
            effectiveDirective: ev.effectiveDirective,
            violatedDirective: ev.violatedDirective,
            blockedURI: ev.blockedURI
          });
        });
        const obs = new MutationObserver((muts) => {
          for (const m of muts) {
            for (const n of m.addedNodes) {
              if (n && n.nodeName === 'IFRAME') {
                window.__simPrintIframesSeen += 1;
              }
            }
          }
        });
        if (document.documentElement) {
          obs.observe(document.documentElement, { childList: true, subtree: true });
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            obs.observe(document.documentElement, { childList: true, subtree: true });
          }, { once: true });
        }
      });

      await ttPage.goto(baseUrl, { waitUntil: 'networkidle' });
      await ttPage.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
      await ttPage.locator('span:text-is("Summarize")').first().click();
      const ttWin = ttPage.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
      await ttWin.waitFor({ state: 'visible' });
      await ttWin.locator('.yt-win-export-btn').click();
      await ttWin.getByRole('button', { name: /Export as PDF/i }).click();
      await ttPage.waitForFunction(
        () => (window.__simPrintIframesSeen || 0) >= 1 && document.querySelectorAll('iframe').length === 0,
        { timeout: 10000 }
      );
      const ttState24 = await ttPage.evaluate(() => ({
        seen: window.__simPrintIframesSeen || 0,
        remaining: document.querySelectorAll('iframe').length
      }));
      const ttViolations24 = await ttPage.evaluate(() => window.__simTtViolations || []);
      assert.equal(
        ttState24.seen >= 1 && ttState24.remaining === 0 && ttViolations24.length === 0,
        true,
        `Sim Section 24: React Simulator & handleExportPdf pass zero Trusted Types violations (${JSON.stringify(ttViolations24)})`
      );
      assert.equal(ttPageErrors.length, 0, `Sim Section 24: Zero pageerror events in React Trusted Types check (${ttPageErrors.join('; ')})`);
      passed += 2;
    } finally {
      await ttContext.close().catch(() => {});
    }

    // 25. Execution 3E (3C-R1-AUD-02 & 3C-R1-AUD-03): Simulator Idle Mic State Preservation & Podcast Keyboard Shortcut Isolation
    await page.locator('[data-card-video-id="D_space_webb"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win25 = page.locator('.yt-window-box[data-video-id="D_space_webb"]');
    await win25.waitFor({ state: 'visible' });

    await win25.evaluate(() => {
      window.__s25OrigRec = window.SpeechRecognition;
      window.__s25Utterances = [];
      window.__s25OrigUtt = window.SpeechSynthesisUtterance;
      window.SpeechSynthesisUtterance = class MockSim25Utt {
        constructor(text) {
          this.text = text;
          this.rate = 1;
          this.volume = 1;
          this.pitch = 1;
          window.__s25Utterances.push(this);
        }
      };
      window.SpeechRecognition = class MockPodIdleRec25 {
        constructor() {
          this.continuous = false;
          this.interimResults = false;
          this.lang = '';
          this.onresult = null;
          this.onerror = null;
          this.onend = null;
        }
        start() {}
        abort() {}
      };
    });

    await win25.locator('button[data-mode="podcast"]').click();
    await win25.locator('.yt-podcast-generate-btn').click();
    await win25.locator('.yt-podcast-play-btn').waitFor({ state: 'visible', timeout: 5000 });

    // 25a) 3C-R1-AUD-02: Activating voice question while podcast is 'idle' MUST NOT move it to 'paused'
    assert.ok(
      ((await win25.locator('.yt-podcast-play-btn').textContent()) || '').includes('Play Episode'),
      'Sim Section 25: Podcast starts in idle Play Episode state'
    );
    await win25.locator('.yt-podcast-mic-btn').click();
    await page.waitForTimeout(80);
    assert.ok(
      ((await win25.locator('.yt-podcast-play-btn').textContent()) || '').includes('Play Episode'),
      'Sim Section 25 (3C-R1-AUD-02): Activating podcast mic while idle keeps Play Episode (does not force paused)'
    );
    // Cancel listening cleanly before keyboard check
    await win25.locator('.yt-podcast-mic-btn').click();

    // 25b) 3C-R1-AUD-03: Pressing playback/rate/pitch/volume shortcuts while in podcast mode MUST NOT start or alter summary TTS
    await win25.evaluate(() => {
      document.activeElement?.blur?.();
      document.body.focus();
    });
    const initialTurnLabel25 = (await win25.locator('.yt-podcast-now-playing').textContent()) || '';
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press(']');
    await page.keyboard.press('}');
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(90);
    const nextTurnLabel25 = (await win25.locator('.yt-podcast-now-playing').textContent()) || '';
    assert.notEqual(
      nextTurnLabel25,
      initialTurnLabel25,
      'Sim Section 25 (3C-R1-AUD-03): ArrowRight in podcast mode steps podcast turn cleanly'
    );

    // Switch to Summary mode -> verify summary TTS stayed completely idle and rate/pitch stayed at defaults
    await win25.locator('button[data-mode="summary"]').click();
    const sim25TtsToggleBtn = win25.locator('.yt-tts-control-bar button').filter({ hasText: /Listen|Pause|Resume/ }).first();
    assert.ok(
      ((await sim25TtsToggleBtn.textContent()) || '').includes('Listen'),
      'Sim Section 25 (3C-R1-AUD-03): Summary TTS remains idle after keyboard presses in podcast mode'
    );
    assert.equal(
      ((await win25.locator('.yt-tts-speed-text').textContent()) || '').trim(),
      '1x',
      'Sim Section 25 (3C-R1-AUD-03): Summary TTS rate stays unmodified when brackets are pressed in podcast mode'
    );
    assert.equal(
      await win25.evaluate(() => (window.__s25Utterances || []).length),
      0,
      'Sim Section 25 (3C-R1-AUD-03): Summary TTS utterance count remains 0 after podcast keyboard presses'
    );

    await win25.evaluate(() => {
      if (window.__s25OrigUtt) window.SpeechSynthesisUtterance = window.__s25OrigUtt;
      if (window.__s25OrigRec !== undefined) window.SpeechRecognition = window.__s25OrigRec;
      else delete window.SpeechRecognition;
    });
    await win25.locator('button[aria-label="Close window"]').click();
    passed += 5;

    // 26. Execution 4B-R2 (WC-OBS-01 §8.1/§8.2, H-01 & M-01): Translated Header TTS Progress, Minimize Audio Edge Cases, Safe Media & Non-Blocking Confirm
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // Install deterministic SpeechSynthesis stub + window.open spy for Section 26
    await page.evaluate(() => {
      window.__s26Utterances = [];
      window.__s26OpenCalls = [];
      window.__s26OrigOpen = window.open;
      window.open = (...args) => {
        window.__s26OpenCalls.push(args.map((x) => String(x)));
        return null;
      };
      window.__s26OrigUtteranceCtor = window.SpeechSynthesisUtterance;
      window.SpeechSynthesisUtterance = class MockSim26Utterance {
        constructor(text = '') {
          this.text = String(text);
          this.rate = 1;
          this.pitch = 1;
          this.volume = 1;
          this.voice = null;
          this.onend = null;
          this.onerror = null;
          this.onboundary = null;
        }
      };
      window.__s26OrigSpeechSynth = {
        speak: window.speechSynthesis.speak.bind(window.speechSynthesis),
        cancel: window.speechSynthesis.cancel.bind(window.speechSynthesis),
        pause: window.speechSynthesis.pause.bind(window.speechSynthesis),
        resume: window.speechSynthesis.resume.bind(window.speechSynthesis),
        getVoices: window.speechSynthesis.getVoices.bind(window.speechSynthesis)
      };
      Object.defineProperty(window.speechSynthesis, 'getVoices', {
        configurable: true,
        value: () => [{ name: 'Google US English', lang: 'en-US', localService: false, voiceURI: 'Google US English' }]
      });
      Object.defineProperty(window.speechSynthesis, 'speak', {
        configurable: true,
        value: (utt) => {
          window.__s26Utterances.push(utt);
        }
      });
      Object.defineProperty(window.speechSynthesis, 'cancel', {
        configurable: true,
        value: () => {}
      });
      Object.defineProperty(window.speechSynthesis, 'pause', {
        configurable: true,
        value: () => {}
      });
      Object.defineProperty(window.speechSynthesis, 'resume', {
        configurable: true,
        value: () => {}
      });
      window.speechSynthesis.onvoiceschanged?.(new Event('voiceschanged'));
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win26 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await win26.waitFor({ state: 'visible' });

    // 26a) WC-OBS-01 §8.1: Header Translated-Transcript TTS Progress Bar
    const hdrProg26 = win26.locator('[data-testid="header-translated-tts-progress"]');
    assert.equal(await hdrProg26.count(), 0, 'Sim Section 26 (§8.1): Header TTS progress hidden in idle summary mode');

    // Podcast playback does not render translated-transcript header progress
    await win26.locator('button[data-mode="podcast"]').click();
    await win26.locator('.yt-podcast-generate-btn').click();
    await win26.locator('.yt-podcast-play-btn').waitFor({ state: 'visible' });
    await win26.locator('.yt-podcast-play-btn').click();
    await win26.locator('.yt-podcast-play-btn:has-text("Pause")').waitFor({ state: 'visible' });
    assert.equal(await hdrProg26.count(), 0, 'Sim Section 26 (§8.1): Header TTS progress stays hidden during podcast playback');
    await win26.locator('.yt-podcast-play-btn').click();

    // Non-translated Summary TTS does not render header translated progress
    await win26.locator('button[data-mode="summary"]').click();
    const ttsToggle26 = win26.locator('.yt-tts-control-bar button').filter({ hasText: /Listen|Pause|Resume/ }).first();
    await ttsToggle26.click();
    await win26.locator('.yt-tts-control-bar button:has-text("Pause")').waitFor({ state: 'visible' });
    assert.equal(await hdrProg26.count(), 0, 'Sim Section 26 (§8.1): Header TTS progress stays hidden for untranslated summary TTS');
    await win26.locator('button[aria-label="Stop speech"]').click();

    // Switch to transcript & translate -> visible at 0% idle state before TTS starts
    await win26.locator('button[data-mode="transcript"]').click();
    await win26.locator('[data-testid="translate-action-btn"]').click();
    await win26.locator('[data-testid="translation-toggle-btn"]').waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(
      (await hdrProg26.count()) === 1 &&
        (await hdrProg26.getAttribute('data-tts-status')) === 'idle' &&
        (await hdrProg26.getAttribute('data-progress-percent')) === '0' &&
        (await hdrProg26.getAttribute('data-current-segment')) === '0',
      true,
      'Sim Section 26 (§8.1): Header TTS progress initializes at 0% idle in translated transcript view before TTS starts'
    );

    // Start TTS -> progress visible, advancing, rewinding, pausing, persisting across minimize/focus
    await ttsToggle26.click();
    await hdrProg26.waitFor({ state: 'visible' });
    const pStart26 = Number(await hdrProg26.getAttribute('data-progress-percent'));
    const segStart26 = Number(await hdrProg26.getAttribute('data-current-segment'));
    const totalSegs26 = Number(await hdrProg26.getAttribute('data-total-segments'));
    assert.ok(
      (await hdrProg26.getAttribute('data-tts-status')) === 'playing' && segStart26 === 1 && totalSegs26 >= 2 && pStart26 > 0 && pStart26 < 100,
      `Sim Section 26 (§8.1): Translated transcript TTS progress initializes cleanly (${segStart26}/${totalSegs26}, ${pStart26}%)`
    );

    await win26.locator('.yt-tts-skip-btn').click();
    await page.waitForTimeout(80);
    const segAfterSkip26 = Number(await hdrProg26.getAttribute('data-current-segment'));
    const pAfterSkip26 = Number(await hdrProg26.getAttribute('data-progress-percent'));
    await win26.locator('.yt-tts-rewind-btn').click();
    await page.waitForTimeout(80);
    const segAfterRew26 = Number(await hdrProg26.getAttribute('data-current-segment'));
    assert.ok(
      segAfterSkip26 > segStart26 && pAfterSkip26 > pStart26 && segAfterRew26 < segAfterSkip26,
      `Sim Section 26 (§8.1): Progress advances on skip (${segAfterSkip26}/${totalSegs26}) and steps back on rewind (${segAfterRew26})`
    );

    await win26.locator('.yt-tts-skip-btn').click();
    await page.waitForTimeout(60);
    await ttsToggle26.click();
    await win26.locator('.yt-tts-control-bar button:has-text("Resume")').waitFor({ state: 'visible' });
    const pausedPct26 = await hdrProg26.getAttribute('data-progress-percent');
    const pausedAria26 = (await hdrProg26.locator('[role="progressbar"]').getAttribute('aria-label')) || '';
    await win26.locator('button[aria-label="Minimize window"]').click();
    await page.locator('[data-card-video-id="D_space_webb"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win26Sib = page.locator('.yt-window-box[data-video-id="D_space_webb"]');
    await win26Sib.waitFor({ state: 'visible' });
    await page.locator('.yt-dock-tab[data-dock-video-id="D_clickbait_chip"] button[title="Restore window"]').click();
    await win26.waitFor({ state: 'visible' });
    assert.ok(
      (await hdrProg26.getAttribute('data-tts-status')) === 'paused' &&
        (await hdrProg26.getAttribute('data-progress-percent')) === pausedPct26 &&
        pausedAria26.includes('Paused TTS') &&
        (await win26Sib.locator('[data-testid="header-translated-tts-progress"]').count()) === 0,
      'Sim Section 26 (§8.1): Paused header progress survives minimize/restore and isolates from sibling windows'
    );

    await win26.locator('button[aria-label="Stop speech"]').click();
    await win26.locator('[data-testid="translation-toggle-btn"]').click();
    const hiddenAfterOriginalToggle = await hdrProg26.count();
    await win26.locator('[data-testid="translation-toggle-btn"]').click();
    assert.equal(
      (await hdrProg26.getAttribute('data-tts-status')) === 'idle' &&
        (await hdrProg26.getAttribute('data-progress-percent')) === '0' &&
        hiddenAfterOriginalToggle === 0,
      true,
      'Sim Section 26 (§8.1): Stop speech resets header progress to 0% idle and switching to original hides it'
    );
    passed += 8;

    // 26b) WC-OBS-01 §8.2: Continue Audio When Minimized Edge Cases
    await page.locator('.yt-dock-tab[data-dock-video-id="D_space_webb"] button[aria-label="Close docked window"]').click();
    await win26.locator('button[data-mode="summary"]').click();
    await ttsToggle26.click();
    await win26.locator('.yt-tts-control-bar button:has-text("Pause")').waitFor({ state: 'visible' });
    await win26.locator('button[aria-label="Minimize window"]').click();
    const dockTab26 = page.locator('.yt-dock-tab[data-dock-video-id="D_clickbait_chip"]');
    const dockBadge26 = page.locator('[data-testid="dock-audio-badge-D_clickbait_chip"]');
    await dockBadge26.waitFor({ state: 'visible' });
    assert.equal(await win26.isVisible(), false, 'Sim Section 26 (§8.2): Window minimizes while TTS badge shows playing in dock');
    await dockTab26.locator('[data-action="dock-audio-toggle"]').click();
    await page.waitForTimeout(80);
    assert.equal(
      ((await dockBadge26.textContent()) || '').trim() === 'TTS Paused' && (await win26.isVisible()) === false,
      true,
      'Sim Section 26 (§8.2): Dock toggle pauses minimized TTS without restoring window'
    );

    // Toggle setting OFF while ALREADY minimized & paused -> immediately stops & clears badge
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    const sDlg26 = page.locator('.yt-settings-dialog-box');
    await sDlg26.waitFor({ state: 'visible' });
    const contCb26 = sDlg26.locator('[data-setting="continue-audio-on-minimize"]');
    await contCb26.uncheck();
    await sDlg26.locator('button[aria-label="Close settings"]').click();
    await page.waitForTimeout(80);
    assert.equal(
      (await dockBadge26.count()) === 0 && (await dockTab26.getAttribute('data-dock-audio-state')) === 'idle',
      true,
      'Sim Section 26 (§8.2): Toggling setting OFF while minimized stops audio immediately and clears dock badge'
    );

    // Toggling back ON does NOT auto-resume stopped playback
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    await sDlg26.waitFor({ state: 'visible' });
    await sDlg26.locator('[data-setting="continue-audio-on-minimize"]').check();
    await page.waitForTimeout(60);
    assert.equal(await dockTab26.getAttribute('data-dock-audio-state'), 'idle', 'Sim Section 26 (§8.2): Re-enabling setting does not auto-resume stopped audio');

    // Persistence check across page.reload() when set to false, then restored true
    await sDlg26.locator('[data-setting="continue-audio-on-minimize"]').uncheck();
    await sDlg26.locator('button[aria-label="Close settings"]').click();
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(() => {
      window.__s26Utterances = [];
      window.SpeechSynthesisUtterance = class MockSim26UtteranceReload {
        constructor(text = '') {
          this.text = String(text);
          this.rate = 1;
          this.pitch = 1;
          this.volume = 1;
          this.voice = null;
          this.onend = null;
          this.onerror = null;
          this.onboundary = null;
        }
      };
      Object.defineProperty(window.speechSynthesis, 'getVoices', {
        configurable: true,
        value: () => [{ name: 'Google US English', lang: 'en-US', localService: false, voiceURI: 'Google US English' }]
      });
      Object.defineProperty(window.speechSynthesis, 'speak', {
        configurable: true,
        value: (utt) => {
          window.__s26Utterances.push(utt);
        }
      });
      Object.defineProperty(window.speechSynthesis, 'cancel', { configurable: true, value: () => {} });
      Object.defineProperty(window.speechSynthesis, 'pause', { configurable: true, value: () => {} });
      Object.defineProperty(window.speechSynthesis, 'resume', { configurable: true, value: () => {} });
      window.speechSynthesis.onvoiceschanged?.(new Event('voiceschanged'));
    });
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    await sDlg26.waitFor({ state: 'visible' });
    assert.equal(
      await sDlg26.locator('[data-setting="continue-audio-on-minimize"]').isChecked(),
      false,
      'Sim Section 26 (§8.2): continueAudioOnMinimize=false persists across page reload'
    );
    await sDlg26.locator('[data-setting="continue-audio-on-minimize"]').check();
    await sDlg26.locator('button[aria-label="Close settings"]').click();

    // Cross-window exclusivity on minimized podcast + closing docked tab clears state
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    await win26.waitFor({ state: 'visible' });
    await win26.locator('button[data-mode="podcast"]').click();
    await win26.locator('.yt-podcast-generate-btn').click();
    await win26.locator('.yt-podcast-play-btn').waitFor({ state: 'visible' });
    await win26.locator('.yt-podcast-play-btn').click();
    await win26.locator('.yt-podcast-play-btn:has-text("Pause")').waitFor({ state: 'visible' });
    await win26.locator('button[aria-label="Minimize window"]').click();
    await dockBadge26.waitFor({ state: 'visible' });
    await page.locator('[data-card-video-id="D_space_webb"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    await win26Sib.waitFor({ state: 'visible' });
    await win26Sib.locator('.yt-tts-control-bar button').filter({ hasText: /Listen|Pause|Resume/ }).first().click();
    await page.waitForTimeout(80);
    assert.equal(await dockBadge26.count(), 0, 'Sim Section 26 (§8.2): Cross-window TTS stops minimized sibling podcast');

    await dockTab26.locator('button[aria-label="Close docked window"]').click();
    await page.waitForTimeout(80);
    assert.equal(await dockTab26.count(), 0, 'Sim Section 26 (§8.2): Closing minimized dock tab removes dock entry cleanly');
    passed += 6;

    // 26c) H-01 & M-01 Simulator E2E: Safe links/lightbox + Non-blocking alertdialog confirmation
    await win26Sib.locator('button[aria-label="Close window"]').click(); // moves D_space_webb to History
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    await win26.waitFor({ state: 'visible' });

    const headerWatchLink26 = win26.locator('a[href*="youtube.com/watch?v=D_clickbait_chip"]').first();
    assert.equal(
      (await headerWatchLink26.getAttribute('rel')) || '',
      'noopener noreferrer',
      'Sim Section 26 (H-01): External watch link enforces rel="noopener noreferrer"'
    );

    // Follow-up AI diagram image -> click opens lightbox (not window.open), Escape closes only lightbox
    await page.evaluate(() => {
      window.__s26OpenCalls = [];
      window.open = (...args) => {
        window.__s26OpenCalls.push(args);
        return null;
      };
    });
    await win26.locator('.yt-composer-textarea').fill('Draw an architecture diagram');
    await win26.locator('.yt-composer-send-btn').click();
    await win26.locator('.yt-ai-img').first().waitFor({ state: 'visible', timeout: 4000 });
    await win26.locator('.yt-ai-img').first().click();
    const lightbox26 = page.locator('.yt-image-lightbox-scrim');
    await lightbox26.waitFor({ state: 'visible' });
    assert.equal(
      await page.evaluate(() => (window.__s26OpenCalls || []).length),
      0,
      'Sim Section 26 (H-01): Generated image click opens in-app lightbox without calling window.open'
    );
    await page.keyboard.press('Escape');
    await lightbox26.waitFor({ state: 'detached' });
    assert.equal(await win26.isVisible(), true, 'Sim Section 26 (H-01): Escape closes image lightbox without closing summary window');

    // Start TTS on open win26 so M-01 verifies active audio/window preservation
    await win26.locator('.yt-tts-control-bar button').filter({ hasText: /Listen|Pause|Resume/ }).first().click();
    await win26.locator('.yt-tts-control-bar button:has-text("Pause")').waitFor({ state: 'visible' });

    // History -> Clear All History opens accessible alertdialog, default focus Cancel, Tab traps focus
    await page.locator('[data-testid="sim-history-dock-tab"]').click();
    const histClearBtn26 = page.locator('.yt-history-clear-all-btn');
    await histClearBtn26.waitFor({ state: 'visible' });
    await histClearBtn26.click();
    const simConfirm26 = page.locator('[data-testid="sim-confirm-dialog-scrim"]');
    await simConfirm26.waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.activeElement?.classList.contains('yt-confirm-cancel-btn'));
    assert.equal(
      (await simConfirm26.getAttribute('role')) === 'alertdialog' &&
        (await simConfirm26.getAttribute('aria-modal')) === 'true' &&
        (await page.evaluate(() => document.activeElement?.classList.contains('yt-confirm-cancel-btn'))) === true &&
        dialogTriggered === false,
      true,
      'Sim Section 26 (M-01): Clear All History opens accessible alertdialog with Cancel focus and zero native confirm()'
    );

    // Tab moves to Confirm, Escape closes ONLY confirm dialog keeping History open, cache preserved, TTS active
    await page.keyboard.press('Tab');
    const focusMovedConfirm26 = await page.evaluate(() => document.activeElement?.classList.contains('yt-confirm-accept-btn'));
    await page.keyboard.press('Escape');
    await simConfirm26.waitFor({ state: 'detached' });
    assert.equal(
      focusMovedConfirm26 &&
        (await histClearBtn26.isVisible()) &&
        (await win26.isVisible()) &&
        (await win26.locator('.yt-tts-control-bar button:has-text("Pause")').count()) === 1,
      true,
      'Sim Section 26 (M-01): Escape closes only confirm dialog, preserves History modal, cache, open window & active TTS'
    );

    // Confirm clears history while leaving open window & active TTS running
    await histClearBtn26.click();
    await simConfirm26.waitFor({ state: 'visible' });
    await simConfirm26.locator('.yt-confirm-accept-btn').click();
    await simConfirm26.waitFor({ state: 'detached' });
    assert.equal(
      (await histClearBtn26.isDisabled()) &&
        ((await page.locator('.yt-history-dialog-box').textContent()) || '').includes('0 saved summar') &&
        (await page.locator('[data-testid="sim-history-dock-tab"]').count()) === 0 &&
        (await win26.isVisible()) &&
        (await win26.locator('.yt-tts-control-bar button:has-text("Pause")').count()) === 1,
      true,
      'Sim Section 26 (M-01): Confirming Clear All History clears cache while leaving open window & TTS running'
    );

    // Close History & open window (moves D_clickbait_chip to History), then test Settings Clear All History
    await page.locator('.yt-history-footer button:has-text("Close")').click();
    await win26.locator('button[aria-label="Close window"]').click();
    await page.locator('.yt-topbar-launcher-btn[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box .yt-quick-open-settings-btn').click();
    await sDlg26.waitFor({ state: 'visible' });
    const sClearBtn26 = sDlg26.locator('.yt-settings-clear-history-btn');
    await sClearBtn26.click();
    await simConfirm26.waitFor({ state: 'visible' });
    await simConfirm26.locator('.yt-confirm-accept-btn').click();
    await simConfirm26.waitFor({ state: 'detached' });
    assert.equal(
      (await sClearBtn26.isDisabled()) && dialogTriggered === false,
      true,
      'Sim Section 26 (M-01): Settings Clear All History uses alertdialog cleanly and never triggers native confirm()'
    );
    await sDlg26.locator('button[aria-label="Close settings"]').click();
    passed += 6;

    // 27) H-04 Simulator E2E: Asynchronous Workflow Ownership, Cancellation & Lifecycle Safety
    const simErrors27 = [];
    const onPageErr27 = (err) => simErrors27.push(`pageerror:${err?.message || err}`);
    const onConsoleErr27 = (msg) => {
      if (msg.type() === 'error') simErrors27.push(`console:${msg.text()}`);
    };
    page.on('pageerror', onPageErr27);
    page.on('console', onConsoleErr27);

    // 27.1 Rapid translation language switch ('Spanish' -> 'Japanese') supersedes cleanly
    await page.locator('[data-card-video-id="D_space_webb"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win27 = page.locator('.yt-window-box[data-video-id="D_space_webb"]');
    await win27.waitFor({ state: 'visible' });
    const langSel27 = win27.locator('[data-testid="translate-lang-select"]');
    const trBtn27 = win27.locator('[data-testid="translate-action-btn"]');
    await langSel27.selectOption('Spanish');
    await trBtn27.click();
    await langSel27.selectOption('Japanese');
    const switchEnabled27 = await trBtn27.isEnabled();
    await trBtn27.click();
    await win27.locator('[data-testid="translation-toggle-btn"]').waitFor({ state: 'visible', timeout: 4000 });
    await page.waitForTimeout(600); // wait longer than initial Spanish timeout to ensure Spanish does NOT overwrite Japanese
    const finalToggleText27 = (await win27.locator('[data-testid="translation-toggle-btn"]').textContent()) || '';
    assert.equal(
      switchEnabled27 && finalToggleText27.includes('Japanese') && !finalToggleText27.includes('Spanish'),
      true,
      'Sim Section 27 (H-04): Rapid translation switch keeps target switch clickable and applies only latest language'
    );

    // 27.2 Podcast interaction cancelled cleanly when switching mode away from podcast mid-flight
    await win27.locator('button[data-mode="podcast"]').click();
    await win27.locator('.yt-podcast-generate-btn').click();
    await win27.locator('.yt-podcast-play-btn').waitFor({ state: 'visible', timeout: 4000 });
    const turnCountBeforeQa27 = await win27.locator('.yt-podcast-turn-card').count();
    await win27.locator('.yt-podcast-qa-input').fill('Should cancel on mode switch');
    await win27.locator('.yt-podcast-ask-btn').click();
    await win27.locator('button[data-mode="summary"]').click();
    await page.waitForTimeout(350);
    await win27.locator('button[data-mode="podcast"]').click();
    const turnCountAfterSwitch27 = await win27.locator('.yt-podcast-turn-card').count();
    assert.equal(
      turnCountAfterSwitch27,
      turnCountBeforeQa27,
      'Sim Section 27 (H-04): Switching away from podcast mid-interaction cancels response without splicing turns or playing'
    );

    // 27.3 Superseding Q&A or regenerating episode cancels prior interaction cleanly
    await win27.locator('.yt-podcast-qa-input').fill('First superseded question');
    await win27.locator('.yt-podcast-ask-btn').click();
    await win27.locator('.yt-podcast-generate-btn').click();
    await page.waitForTimeout(450);
    await win27.locator('.yt-podcast-play-btn').waitFor({ state: 'visible', timeout: 4000 });
    const bodyTextAfterRegen27 = (await win27.textContent()) || '';
    assert.equal(
      !bodyTextAfterRegen27.includes('First superseded question'),
      true,
      'Sim Section 27 (H-04): Regenerating podcast episode cancels pending interaction from previous episode'
    );

    // 27.4 Closing window mid-flight during podcast generation & fact-check does not leak on reopen
    await win27.locator('.yt-podcast-qa-input').fill('Canceled by window close');
    await win27.locator('.yt-podcast-ask-btn').click();
    await win27.locator('button[aria-label="Close window"]').click();
    await page.waitForTimeout(300);
    assert.equal(await win27.count(), 0, 'Sim Section 27 (H-04): Closing window mid-interaction keeps window closed cleanly');

    // 27.5 Reopen, verify no leaked Q&A, minimize during background fact-check cleanly, zero runtime errors
    await page.locator('[data-card-video-id="D_space_webb"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    await win27.waitFor({ state: 'visible' });
    await win27.locator('button[aria-label="Minimize window"]').click();
    await page.waitForTimeout(200);
    await page.locator('.yt-dock-tab[data-dock-video-id="D_space_webb"] button[title="Restore window"]').click();
    await win27.waitFor({ state: 'visible' });
    await win27.locator('button[aria-label="Close window"]').click();
    page.off('pageerror', onPageErr27);
    page.off('console', onConsoleErr27);
    assert.equal(
      simErrors27.length,
      0,
      `Sim Section 27 (H-04): Zero pageerror or console.error emissions across async cancellation flows (${simErrors27.join('; ')})`
    );
    passed += 5;

    // 28) M-02 Simulator E2E: Tiered Z-Index, Lightbox Portal, Settings Tab Trap, Escape Stack & Detached Opener Fallback
    const simErrors2829 = [];
    const onPageErr28 = (err) => simErrors2829.push(`pageerror:${err?.message || err}`);
    const onConsoleErr28 = (msg) => {
      if (msg.type() === 'error') simErrors2829.push(`console:${msg.text()}`);
    };
    page.on('pageerror', onPageErr28);
    page.on('console', onConsoleErr28);

    // 28.1 Open summary window, QuickMenu, History, Settings, and ConfirmDialog -> verify strictly disjoint z-index tiers
    await page.locator('[data-card-video-id="D_space_webb"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win28 = page.locator('.yt-window-box[data-video-id="D_space_webb"]');
    await win28.waitFor({ state: 'visible' });
    await win28.locator('.yt-win-drag-grip').focus();
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    for (let k = 0; k < 6; k++) await page.keyboard.press('Shift+ArrowRight');

    if ((await page.locator('.yt-quick-menu-box').count()) === 0) {
      await page.locator('[data-ytais-launcher="true"]').click();
      await page.locator('.yt-quick-menu-box').waitFor({ state: 'visible' });
    }
    await page.locator('header button[title="Browse previous summaries (History)"]').click();
    await page.locator('.yt-history-dialog-box').waitFor({ state: 'visible' });
    if ((await page.locator('.yt-quick-menu-box').count()) === 0) {
      await page.locator('[data-ytais-launcher="true"]').click();
      await page.locator('.yt-quick-menu-box').waitFor({ state: 'visible' });
    }
    await page.locator('.yt-quick-open-settings-btn').click();
    await page.locator('.yt-settings-dialog-scrim').waitFor({ state: 'visible' });
    const clearBtn28 = page.locator('.yt-settings-dialog-scrim .yt-settings-clear-history-btn');
    if (await clearBtn28.isDisabled()) {
      await page.keyboard.press('Escape');
      await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
      await page.locator('span:text-is("Summarize")').first().click();
      await page.locator('.yt-window-box[data-video-id="D_clickbait_chip"] button[aria-label="Close window"]').click();
      if ((await page.locator('.yt-history-dialog-box').count()) === 0) {
        await page.locator('header button[title="Browse previous summaries (History)"]').click();
      }
      if ((await page.locator('.yt-quick-menu-box').count()) === 0) {
        await page.locator('[data-ytais-launcher="true"]').click();
      }
      await page.locator('.yt-quick-open-settings-btn').click();
    }
    await clearBtn28.click();
    await page.locator('[data-testid="sim-confirm-dialog-scrim"]').waitFor({ state: 'visible' });

    const zCheck28 = await page.evaluate(() => {
      const zOf = (sel) => {
        const el = document.querySelector(sel);
        return el ? parseInt(window.getComputedStyle(el).zIndex || el.style.zIndex || '0', 10) : -1;
      };
      return {
        win: zOf('.yt-window-box[data-video-id="D_space_webb"]'),
        dock: zOf('[data-testid="sim-bottom-dock"]'),
        hist: zOf('.yt-history-dialog-box'),
        settings: zOf('.yt-settings-dialog-scrim'),
        confirm: zOf('[data-testid="sim-confirm-dialog-scrim"]'),
        settingsAriaModal: document.querySelector('.yt-settings-dialog-scrim')?.getAttribute('aria-modal'),
        histAriaModal: document.querySelector('.yt-history-dialog-box')?.getAttribute('aria-modal')
      };
    });
    assert.equal(
      zCheck28.win >= 30 &&
        zCheck28.win <= 49 &&
        zCheck28.dock >= 55 &&
        zCheck28.dock <= 69 &&
        zCheck28.hist >= 80 &&
        zCheck28.hist <= 99 &&
        zCheck28.settings >= 100 &&
        zCheck28.settings <= 119 &&
        zCheck28.confirm >= 140 &&
        zCheck28.confirm <= 149 &&
        zCheck28.win < zCheck28.dock &&
        zCheck28.dock < zCheck28.hist &&
        zCheck28.hist < zCheck28.settings &&
        zCheck28.settings < zCheck28.confirm &&
        zCheck28.settingsAriaModal === 'true' &&
        zCheck28.histAriaModal === 'false',
      true,
      `Sim Section 28 (M-02): Disjoint Simulator z-index tiers and accurate ARIA attrs verified (${JSON.stringify(zCheck28)})`
    );

    // 28.2 Escape unwinds Confirm -> Settings (verify Tab stays trapped inside Settings!) -> History
    await page.keyboard.press('Escape');
    await page.locator('[data-testid="sim-confirm-dialog-scrim"]').waitFor({ state: 'detached' });
    await page.keyboard.press('Shift+Tab');
    const trappedInsideSettings28 = await page.evaluate(() =>
      Boolean(document.activeElement?.closest('.yt-settings-dialog-box'))
    );
    assert.equal(
      trappedInsideSettings28,
      true,
      'Sim Section 28 (M-02): SettingsModal traps Shift+Tab focus cleanly inside dialog box'
    );
    await page.keyboard.press('Escape');
    await page.locator('.yt-settings-dialog-scrim').waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await page.locator('.yt-history-dialog-box').waitFor({ state: 'detached' });

    // 28.3 Follow-up inline edit + Export popover Escape priority + Lightbox portal directly under document.body
    await win28.locator('.yt-composer-textarea').waitFor({ state: 'visible', timeout: 5000 });
    await win28.locator('.yt-composer-textarea').fill('Quick follow-up question 28');
    await win28.locator('.yt-composer-send-btn').click();
    await win28.locator('.yt-turn-edit-btn').first().waitFor({ state: 'visible', timeout: 5000 });
    await win28.locator('.yt-turn-edit-btn').first().click();
    await win28.locator('.yt-turn-edit-input').focus();
    await page.keyboard.press('Escape');
    // Editing state commits before the requestAnimationFrame that restores focus.
    // Wait for observable postconditions, without reissuing Escape or forcing focus.
    await win28.locator('.yt-turn-edit-input').waitFor({ state: 'detached', timeout: 5000 });
    assert.equal(await win28.isVisible(), true, 'Sim Section 28 (M-02): Escape from inline edit preserves the open summary window');
    await win28.locator('.yt-turn-edit-btn').first()
      .and(win28.locator('.yt-turn-edit-btn:focus'))
      .waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(
      await win28.locator('.yt-turn-edit-btn').first().evaluate((button) => document.activeElement === button),
      true,
      'Sim Section 28 (M-02): Escape from inline edit restores focus to the original edit button'
    );
    assert.equal(await win28.locator('.yt-turn-edit-input').count(), 0, 'Sim Section 28 (M-02): Inline editor remains detached after focus restoration');
    assert.equal(await win28.isVisible(), true, 'Sim Section 28 (M-02): Summary remains visible after edit focus restoration');

    await win28.locator('.yt-win-export-btn').click();
    await win28.locator('.yt-export-popover').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await win28.locator('.yt-export-popover').waitFor({ state: 'detached', timeout: 5000 });
    assert.equal(await win28.isVisible(), true, 'Sim Section 28 (M-02): Escape dismisses the Export popover without minimizing the summary window');

    // Open image preview lightbox if visual present -> verify portaled under body & Escape closes only lightbox
    const imgBtnCount28 = await win28.locator('.yt-ai-image-card button').count();
    if (imgBtnCount28 > 0) {
      await win28.locator('.yt-ai-image-card button').first().click();
      await page.locator('.yt-image-lightbox-scrim').waitFor({ state: 'visible', timeout: 5000 });
      const portalInfo28 = await page.evaluate(() => {
        const scrim = document.querySelector('.yt-image-lightbox-scrim');
        return {
          parentIsBody: scrim?.parentElement === document.body,
          zIndex: scrim ? parseInt(window.getComputedStyle(scrim).zIndex || '0', 10) : 0
        };
      });
      assert.equal(portalInfo28.parentIsBody, true, 'Sim Section 28 (M-02): Image lightbox is portaled directly under document.body');
      assert.ok(portalInfo28.zIndex >= 120 && portalInfo28.zIndex <= 139, `Sim Section 28 (M-02): Image lightbox uses z-index tier 120–139 (actual: ${portalInfo28.zIndex})`);
      await page.keyboard.press('Escape');
      await page.locator('.yt-image-lightbox-scrim').waitFor({ state: 'detached', timeout: 5000 });
      assert.equal(await win28.isVisible(), true, 'Sim Section 28 (M-02): Escape dismisses the image lightbox without minimizing the summary window');
    } else {
      console.log('Section 28.3: No image card in this fixture; existing dedicated lightbox coverage remains in Section 26.');
    }

    // 28.4 Escape closes active window, and Escape dismisses QuickMenu even when zero summary windows are open
    await page.keyboard.press('Escape');
    await win28.waitFor({ state: 'detached' });
    await page.locator('[data-ytais-launcher="true"]').click();
    await page.locator('.yt-quick-menu-box').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.locator('.yt-quick-menu-box').waitFor({ state: 'detached' });
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('data-ytais-launcher') === 'true',
      null,
      { timeout: 2000 }
    ).catch(() => {});
    const zeroWinEscapeOk28 = await page.evaluate(
      () => document.activeElement?.getAttribute('data-ytais-launcher') === 'true'
    );
    assert.equal(
      zeroWinEscapeOk28,
      true,
      'Sim Section 28 (M-02): Escape dismisses QuickMenu when zero summary windows are open and restores launcher focus'
    );
    passed += 4;

    // 29) H-03 Simulator DOM Preservation Under Frequent State Updates
    await page.locator('[data-card-video-id="D_fusion_breakthrough"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win29 = page.locator('.yt-window-box[data-video-id="D_fusion_breakthrough"]');
    await win29.waitFor({ state: 'visible' });
    await win29.locator('.yt-rating-bar').waitFor({ state: 'visible', timeout: 5000 });

    const domPreserved29 = await page.evaluate(async () => {
      const box = document.querySelector('.yt-window-box[data-video-id="D_fusion_breakthrough"]');
      const comp = box?.querySelector('.yt-composer-textarea');
      const body = box?.querySelector('.yt-win-body');
      if (!box || !comp || !body) return false;
      window.__sim29CompRef = comp;
      window.__sim29BodyRef = body;
      comp.focus();
      return document.activeElement === comp;
    });
    await win29.locator('.yt-composer-textarea').type('Simulator draft intact');
    await page.evaluate(() => {
      const comp = document.querySelector('.yt-window-box[data-video-id="D_fusion_breakthrough"] .yt-composer-textarea');
      const body = document.querySelector('.yt-window-box[data-video-id="D_fusion_breakthrough"] .yt-win-body');
      comp?.setSelectionRange(4, 9);
      if (body) body.scrollTop = 120;
    });
    const scrollBefore29 = await page.evaluate(
      () => document.querySelector('.yt-window-box[data-video-id="D_fusion_breakthrough"] .yt-win-body')?.scrollTop || 0
    );
    // Trigger sibling window header/rating state update via DOM click without Playwright auto-scrolling .yt-win-body
    await win29.locator('.yt-rating-bar button').first().evaluate((btn) => btn.click());
    await win29.locator('.yt-rating-status').waitFor({ state: 'visible', timeout: 3000 });
    const afterRating29 = await page.evaluate(() => {
      const comp = document.querySelector('.yt-window-box[data-video-id="D_fusion_breakthrough"] .yt-composer-textarea');
      const body = document.querySelector('.yt-window-box[data-video-id="D_fusion_breakthrough"] .yt-win-body');
      return {
        sameComp: comp === window.__sim29CompRef,
        sameBody: body === window.__sim29BodyRef,
        draft: comp?.value,
        selStart: comp?.selectionStart,
        selEnd: comp?.selectionEnd,
        scrollAfter: body?.scrollTop || 0
      };
    });
    assert.equal(
      domPreserved29 &&
        afterRating29.sameComp &&
        afterRating29.sameBody &&
        afterRating29.draft === 'Simulator draft intact' &&
        afterRating29.selStart === 4 &&
        afterRating29.selEnd === 9 &&
        Math.abs(afterRating29.scrollAfter - scrollBefore29) <= 2,
      true,
      `Sim Section 29 (H-03): Simulator preserves composer DOM identity, draft, selection, and body scroll across state updates (${JSON.stringify(afterRating29)})`
    );

    await win29.locator('button[aria-label="Close window"]').click();
    page.off('pageerror', onPageErr28);
    page.off('console', onConsoleErr28);
    assert.equal(
      simErrors2829.length,
      0,
      `Sim Section 29 (H-03/M-02): Zero console/page errors across stacked dialog & preservation flows (${simErrors2829.join('; ')})`
    );
    passed += 2;

    // 30) M-03 / M-04 / ASYNC-OBS-02 Simulator Persistent Storage, Reload Durability, Class E Q&A Protection & Failure Resilience
    const simErrors30 = [];
    const onPageErr30 = (err) => simErrors30.push(`pageerror:${err?.message || err}`);
    const onConsoleErr30 = (msg) => {
      if (msg.type() === 'error') simErrors30.push(`console:${msg.text()}`);
    };
    page.on('pageerror', onPageErr30);
    page.on('console', onConsoleErr30);

    // 30.1 Generate/open a card window -> close -> verify saved in History & persists after delete + reload
    await page.evaluate(() => {
      localStorage.removeItem('yt_summariser_storage_schema');
      localStorage.removeItem('yt_summariser_cache_v1');
      localStorage.removeItem('yt_summariser_cache_index');
      localStorage.removeItem('yt_summariser_cache_meta');
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('[data-card-video-id="D_clickbait_chip"] button[title="Action menu"]').click();
    await page.locator('span:text-is("Summarize")').first().click();
    const win30 = page.locator('.yt-window-box[data-video-id="D_clickbait_chip"]');
    await win30.waitFor({ state: 'visible', timeout: 8000 });
    await win30.locator('.yt-summary-text-body').waitFor({ state: 'visible', timeout: 8000 });
    await win30.locator('button[aria-label="Close window"]').click();

    await page.locator('[data-testid="sim-history-dock-tab"]').click();
    const histDlg30 = page.locator('.yt-history-dialog-box');
    await histDlg30.waitFor({ state: 'visible' });
    const clickbaitCard30 = histDlg30.locator('.yt-history-card').filter({ has: page.locator('a[href*="D_clickbait_chip"]') });
    const hasClickbait30 = (await clickbaitCard30.count()) === 1;
    await clickbaitCard30.locator('.yt-history-del-btn').click();
    await page.locator('.yt-history-footer button:has-text("Close")').click();

    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('[data-testid="sim-history-dock-tab"]').click();
    await histDlg30.waitFor({ state: 'visible' });
    const postDelCount = await histDlg30.locator('.yt-history-del-btn').count();
    const clickbaitAfterDel30 = await histDlg30.locator('.yt-history-card').filter({ has: page.locator('a[href*="D_clickbait_chip"]') }).count();
    assert.equal(
      hasClickbait30 && postDelCount === 1 && clickbaitAfterDel30 === 0,
      true,
      `Sim Section 30.1 (M-03): Saved summary & single-item deletion persist accurately across page.reload() (remaining=${postDelCount}, targetAfter=${clickbaitAfterDel30})`
    );
    await page.locator('.yt-history-footer button:has-text("Close")').click();

    // 30.2 Class E Q&A legacy podcast & Class A draft/chat/keys survive Clear All History + reload, while closed AI-only podcast is deleted & cleared history does not re-seed
    await page.evaluate(() => {
      localStorage.setItem('yt_summariser_pod_D_legacy_qa_30', JSON.stringify({
        title: 'Legacy QA 30',
        createdAt: 5000,
        turns: [
          { speaker: 'Alex', text: 'Intro' },
          { speaker: 'You', text: 'Preserve my Q&A?', isUser: true }
        ]
      }));
      localStorage.setItem('yt_summariser_pod_D_regen_ai_30', JSON.stringify({
        episodeId: 'pod_regen_30',
        title: 'AI Only 30',
        hostCount: 2,
        hosts: [{ name: 'Alex', voice: 'alloy' }, { name: 'Maya', voice: 'nova' }],
        turns: [{ speaker: 'Alex', text: 'Pure AI line' }],
        createdAt: 4000,
        updatedAt: 4000,
        isComplete: true,
        generatedParts: 1,
        totalParts: 1
      }));
      localStorage.setItem('yt_summariser_draft_D_keep30', 'Protected draft 30');
      localStorage.setItem('yt_summariser_chat_D_keep30', JSON.stringify([{ speaker: 'You', text: 'Protected chat 30', isUser: true }]));
    });
    await page.locator('[data-testid="sim-history-dock-tab"]').click();
    await histDlg30.waitFor({ state: 'visible' });
    await page.locator('.yt-history-clear-all-btn').click();
    await page.locator('[data-testid="sim-confirm-dialog-scrim"] .yt-confirm-accept-btn').click();
    await page.locator('[data-testid="sim-confirm-dialog-scrim"]').waitFor({ state: 'detached' });
    await page.locator('.yt-history-footer button:has-text("Close")').click();

    await page.reload({ waitUntil: 'networkidle' });
    const postClearPersist30 = await page.evaluate(() => ({
      qaPod: localStorage.getItem('yt_summariser_pod_D_legacy_qa_30'),
      aiPod: localStorage.getItem('yt_summariser_pod_D_regen_ai_30'),
      draft: localStorage.getItem('yt_summariser_draft_D_keep30'),
      chat: localStorage.getItem('yt_summariser_chat_D_keep30'),
      cacheData: JSON.parse(localStorage.getItem('yt_summariser_cache_v1') || '{}'),
      dockTabCount: document.querySelectorAll('[data-testid="sim-history-dock-tab"]').length
    }));
    assert.equal(
      Boolean(postClearPersist30.qaPod?.includes('Preserve my Q&A')) &&
        postClearPersist30.aiPod === null &&
        postClearPersist30.draft === 'Protected draft 30' &&
        Boolean(postClearPersist30.chat?.includes('Protected chat 30')) &&
        Object.keys(postClearPersist30.cacheData).length === 0 &&
        postClearPersist30.dockTabCount === 0,
      true,
      `Sim Section 30.2 (M-04 / ASYNC-OBS-02): Legacy Q&A podcast + Class A draft/chat survive Clear All History & reload; cleared summaries stay empty and AI-only podcast is deleted (${JSON.stringify(postClearPersist30)})`
    );

    // 30.3 Corrupted JSON recovery & Future Schema version >= 2 read-only deferral in live browser
    await page.evaluate(() => {
      localStorage.setItem('yt_summariser_cache_v1', '{corrupt-json!!!');
      localStorage.setItem('yt_summariser_cache_index', '{bad-index');
      localStorage.setItem('yt_summariser_storage_schema', JSON.stringify({ version: 1, status: 'in_progress', startedAt: 100 }));
    });
    await page.reload({ waitUntil: 'networkidle' });
    const recovered30 = await page.evaluate(() => JSON.parse(localStorage.getItem('yt_summariser_storage_schema') || '{}'));

    await page.evaluate(() => {
      localStorage.setItem('yt_summariser_storage_schema', JSON.stringify({ version: 2, status: 'complete' }));
      localStorage.setItem('yt_future_sentinel_30', 'untouched');
    });
    await page.reload({ waitUntil: 'networkidle' });
    const deferred30 = await page.evaluate(() => ({
      schema: JSON.parse(localStorage.getItem('yt_summariser_storage_schema') || '{}'),
      sentinel: localStorage.getItem('yt_future_sentinel_30')
    }));

    assert.equal(
      recovered30.status === 'complete' && deferred30.schema.version === 2 && deferred30.sentinel === 'untouched',
      true,
      `Sim Section 30.3 (M-03 / M-04): Corrupted storage recovers on reload and future schema v2 defers cleanly without dropping keys`
    );

    // Clean up & restore clean v1 storage
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) {
        if (k.includes('_30') || k.includes('D_keep30')) localStorage.removeItem(k);
      }
      localStorage.removeItem('yt_future_sentinel_30');
      localStorage.removeItem('yt_summariser_storage_schema');
      localStorage.removeItem('yt_summariser_cache_v1');
      localStorage.removeItem('yt_summariser_cache_index');
      localStorage.removeItem('yt_summariser_cache_meta');
    });

    page.off('pageerror', onPageErr30);
    page.off('console', onConsoleErr30);
    assert.equal(
      simErrors30.length,
      0,
      `Sim Section 30 (M-03 / M-04): Zero console/page errors across reload persistence, clear & recovery flows (${simErrors30.join('; ')})`
    );
    passed += 4;

    // =========================================================================
    // 31. MOCK FEED KEYWORD SEARCH INPUT & EMPTY STATE
    // =========================================================================
    const searchInput31 = page.getByTestId('feed-search-input');
    await searchInput31.waitFor({ state: 'visible' });
    const totalCardsBefore31 = await page.locator('[data-card-video-id]').count();
    assert.ok(totalCardsBefore31 >= 6, 'Sim Section 31.1: Simulator displays all mock videos before filtering');

    await searchInput31.fill('Webb');
    const filteredIds31 = await page.locator('[data-card-video-id]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-card-video-id'))
    );
    assert.deepEqual(
      filteredIds31,
      ['D_space_webb'],
      'Sim Section 31.2: Keyword search filters mock videos down to matching card'
    );
    const countText31 = (await page.getByTestId('feed-search-count').textContent()) || '';
    assert.ok(
      countText31.includes(`Showing 1 of ${totalCardsBefore31}`),
      `Sim Section 31.2: Live count reflects filtered subset (${countText31})`
    );

    await searchInput31.fill('zzzznonexistent999');
    await page.getByTestId('feed-search-empty').waitFor({ state: 'visible' });
    assert.equal(
      await page.locator('[data-card-video-id]').count(),
      0,
      'Sim Section 31.3: Non-matching query displays empty state with 0 video cards'
    );

    await page.getByTestId('feed-search-empty-clear').click();
    assert.equal(
      await searchInput31.inputValue(),
      '',
      'Sim Section 31.4: Empty-state Clear search button resets keyword input'
    );
    assert.equal(
      await page.locator('[data-card-video-id]').count(),
      totalCardsBefore31,
      'Sim Section 31.4: Clearing search restores all mock videos'
    );
    passed += 5;

    // =========================================================================
    // 32. PERSISTED FEED FILTERS/SORT & DEARROW/AI TITLE COMPARISON MODAL
    // =========================================================================
    const simErrors32 = [];
    const onPageErr32 = (err) => simErrors32.push(`pageerror:${err?.message || err}`);
    const onConsoleErr32 = (msg) => {
      if (msg.type() === 'error') simErrors32.push(`console:${msg.text()}`);
    };
    page.on('pageerror', onPageErr32);
    page.on('console', onConsoleErr32);

    // Ensure clean starting prefs
    await page.evaluate(() => {
      localStorage.removeItem('yt_sim_feed_search_prefs_v1');
      localStorage.removeItem('yt_channel_title_rules');
    });
    await page.reload({ waitUntil: 'networkidle' });

    const topicSel32 = page.getByTestId('feed-topic-filter');
    const typeSel32 = page.getByTestId('feed-type-filter');
    const sortSel32 = page.getByTestId('feed-sort-select');
    const searchIn32 = page.getByTestId('feed-search-input');

    // 32.1 Sort by longest duration & shortest duration reorders cards
    await sortSel32.selectOption('duration_desc');
    const longestFirstIds = await page.locator('[data-card-video-id]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-card-video-id'))
    );
    assert.equal(
      longestFirstIds[0],
      'D_long_lecture',
      `Sim Section 32.1: Sorting by duration_desc places longest lecture first (got ${longestFirstIds[0]})`
    );

    await sortSel32.selectOption('views_desc');
    const mostViewedFirstIds = await page.locator('[data-card-video-id]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-card-video-id'))
    );
    assert.ok(
      mostViewedFirstIds.length >= 6 && mostViewedFirstIds[0] === 'D_music_exempt',
      `Sim Section 32.1: Sorting by views_desc places highest-view music video first (got ${mostViewedFirstIds[0]})`
    );

    // 32.2 Combine type filter (dearrow) + search query + sort and verify reload persistence
    await typeSel32.selectOption('dearrow');
    await searchIn32.fill('aerogel');
    await page.waitForFunction(
      () => document.querySelectorAll('[data-card-video-id]').length === 1
    );
    await page.reload({ waitUntil: 'networkidle' });

    const persistedAfterReload32 = await page.evaluate(() => ({
      raw: localStorage.getItem('yt_sim_feed_search_prefs_v1'),
      cards: Array.from(document.querySelectorAll('[data-card-video-id]')).map((el) =>
        el.getAttribute('data-card-video-id')
      )
    }));
    assert.deepEqual(
      persistedAfterReload32.cards,
      ['D_dearrow_format_copy'],
      'Sim Section 32.2: Persisted feed search/filter/sort restores filtered card across reload'
    );
    const parsedPrefs32 = JSON.parse(persistedAfterReload32.raw || '{}');
    assert.equal(parsedPrefs32.typeFilter, 'dearrow', 'Sim Section 32.2: Persists typeFilter');
    assert.equal(parsedPrefs32.sortBy, 'views_desc', 'Sim Section 32.2: Persists sortBy');
    assert.equal(parsedPrefs32.query, 'aerogel', 'Sim Section 32.2: Persists query');

    // 32.3 Reset filters restores full card list and clears active prefs
    await page.getByTestId('feed-filters-reset').click();
    assert.equal(await searchIn32.inputValue(), '', 'Sim Section 32.3: Reset clears keyword input');
    assert.equal(await typeSel32.inputValue(), 'all', 'Sim Section 32.3: Reset clears type filter');
    assert.equal(await topicSel32.inputValue(), 'all', 'Sim Section 32.3: Reset clears topic filter');
    assert.equal(await sortSel32.inputValue(), 'default', 'Sim Section 32.3: Reset restores default sort');
    assert.ok((await page.locator('[data-card-video-id]').count()) >= 6, 'Sim Section 32.3: Reset restores all cards');

    // 32.4 Open DeArrow & AI Title Comparison Modal from per-card Compare button
    const formatCopyCard32 = page.locator('[data-card-video-id="D_dearrow_format_copy"]');
    await formatCopyCard32.getByTestId('card-compare-titles-btn').click();
    const cmpModal32 = page.getByTestId('title-comparison-modal');
    await cmpModal32.waitFor({ state: 'visible' });

    const traceText32 = (await cmpModal32.getByTestId('title-comparison-trace').textContent()) || '';
    assert.ok(
      traceText32.includes('Format-only copy') && traceText32.includes('Active Winner: AI'),
      `Sim Section 32.4: Comparison modal flags DeArrow format-only copy and Auto-AI winner (got "${traceText32}")`
    );
    assert.ok(
      (await cmpModal32.getByTestId('compare-col-original').isVisible()) &&
        (await cmpModal32.getByTestId('compare-col-dearrow').isVisible()) &&
        (await cmpModal32.getByTestId('compare-col-ai').isVisible()),
      'Sim Section 32.4: Comparison modal renders all 3 title columns'
    );

    // 32.5 Switch mode to Original inside modal and verify card reflects it
    await cmpModal32.getByTestId('compare-apply-original').click();
    const traceAfterOrig32 = (await cmpModal32.getByTestId('title-comparison-trace').textContent()) || '';
    assert.ok(
      traceAfterOrig32.includes('Active Winner: ORIGINAL'),
      'Sim Section 32.5: Clicking Use Original updates active winner trace'
    );

    // Switch video inside modal to D_clickbait_chip and test channel rule toggle
    await cmpModal32.getByTestId('title-comparison-video-select').selectOption('D_clickbait_chip');
    await cmpModal32.locator('[data-compare-rule-option="force_ai"]').click();
    const traceAfterRule32 = (await cmpModal32.getByTestId('title-comparison-trace').textContent()) || '';
    assert.ok(
      traceAfterRule32.includes('Active Winner: AI') && traceAfterRule32.includes('Always AI'),
      `Sim Section 32.5: Toggling channel rule to Always AI updates decision trace (got "${traceAfterRule32}")`
    );

    // 32.6 Toggle Diff Highlights view and verify removed/added token spans
    await cmpModal32.getByTestId('compare-view-diff').click();
    const diffView32 = cmpModal32.getByTestId('title-comparison-diff-view');
    await diffView32.waitFor({ state: 'visible' });
    const diffCard32 = diffView32.getByTestId('diff-orig-dearrow');
    const removedCount32 = await diffCard32.locator('[data-diff-kind="removed"]').count();
    const addedCount32 = await diffCard32.locator('[data-diff-kind="added"]').count();
    assert.ok(
      removedCount32 >= 1 && addedCount32 >= 1,
      `Sim Section 32.6: Diff Highlights view renders removed/added tokens (removed=${removedCount32}, added=${addedCount32})`
    );
    assert.ok(
      (await diffView32.getByTestId('diff-orig-ai').isVisible()) &&
        (await diffView32.getByTestId('diff-dearrow-ai').isVisible()),
      'Sim Section 32.6: Diff Highlights view renders all 3 comparison diff cards'
    );
    await cmpModal32.getByTestId('compare-view-side-by-side').click();
    await cmpModal32.getByTestId('compare-col-original').waitFor({ state: 'visible' });

    // 32.7 Prev/Next navigation buttons, position counter, and ArrowLeft/ArrowRight keys
    const posBefore32 = (await cmpModal32.getByTestId('title-comparison-position').textContent())?.trim() || '';
    await cmpModal32.getByTestId('title-comparison-next').click();
    const posAfterNext32 = (await cmpModal32.getByTestId('title-comparison-position').textContent())?.trim() || '';
    assert.notEqual(posAfterNext32, posBefore32, 'Sim Section 32.7: Next button advances comparison position');
    await cmpModal32.getByTestId('title-comparison-prev').click();
    const posAfterPrev32 = (await cmpModal32.getByTestId('title-comparison-position').textContent())?.trim() || '';
    assert.equal(posAfterPrev32, posBefore32, 'Sim Section 32.7: Prev button returns to original comparison position');
    await page.keyboard.press('ArrowRight');
    const posAfterArrow32 = (await cmpModal32.getByTestId('title-comparison-position').textContent())?.trim() || '';
    assert.equal(posAfterArrow32, posAfterNext32, 'Sim Section 32.7: ArrowRight keyboard shortcut steps to next video');
    await page.keyboard.press('ArrowLeft');

    // 32.8 Changed-only filter narrows visible list and Copy diff summary copies cleanly
    const allPosText32 = (await cmpModal32.getByTestId('title-comparison-position').textContent())?.trim() || '';
    const allTotal32 = Number((allPosText32.split('/')[1] || '0').trim());
    await cmpModal32.getByTestId('compare-filter-changed').click();
    const changedPressed32 = await cmpModal32.getByTestId('compare-filter-changed').getAttribute('aria-pressed');
    assert.equal(changedPressed32, 'true', 'Sim Section 32.8: Changed-only filter sets aria-pressed=true');
    const changedPosText32 = (await cmpModal32.getByTestId('title-comparison-position').textContent())?.trim() || '';
    const changedTotal32 = Number((changedPosText32.split('/')[1] || '0').trim());
    assert.ok(
      changedTotal32 > 0 && changedTotal32 < allTotal32,
      `Sim Section 32.8: Changed-only filter hides unchanged videos (${changedTotal32} < ${allTotal32})`
    );
    await cmpModal32.getByTestId('compare-filter-changed').click();

    await cmpModal32.getByTestId('compare-copy-diff-summary').click();
    await cmpModal32.getByTestId('compare-copy-diff-summary').filter({ hasText: 'Copied!' }).waitFor({ timeout: 3000 });
    const copyBtnText32 = (await cmpModal32.getByTestId('compare-copy-diff-summary').textContent())?.trim() || '';
    assert.ok(
      copyBtnText32.includes('Copied!'),
      `Sim Section 32.8: Copy diff summary button confirms copy (got "${copyBtnText32}")`
    );

    // 32.9 Live Sandbox tests custom titles, presets, and DeArrow rule overrides
    await cmpModal32.getByTestId('compare-view-sandbox').click();
    const sandbox32 = cmpModal32.getByTestId('title-comparison-sandbox');
    await sandbox32.waitFor({ state: 'visible' });
    const defaultTrace32 = (await sandbox32.getByTestId('sandbox-result-trace').textContent()) || '';
    assert.ok(
      defaultTrace32.includes('Winning Title: DEARROW'),
      `Sim Section 32.9: Default sandbox preset selects DeArrow winner (got "${defaultTrace32}")`
    );

    await sandbox32.getByTestId('sandbox-preset-format_copy').click();
    const formatTrace32 = (await sandbox32.getByTestId('sandbox-result-trace').textContent()) || '';
    assert.ok(
      formatTrace32.includes('Winning Title: AI') && formatTrace32.includes('Format-only copy'),
      `Sim Section 32.9: Format-copy preset switches winner to AI (got "${formatTrace32}")`
    );

    await sandbox32.getByTestId('sandbox-preset-substantive').click();
    await sandbox32.locator('[data-sandbox-rule="force_ai"]').click();
    const forcedTrace32 = (await sandbox32.getByTestId('sandbox-result-trace').textContent()) || '';
    assert.ok(
      forcedTrace32.includes('Winning Title: AI'),
      `Sim Section 32.9: Always AI rule overrides DeArrow in sandbox (got "${forcedTrace32}")`
    );

    await sandbox32.getByTestId('sandbox-input-ai').fill('Custom factual benchmark title for sandbox check');
    const customActiveTitle32 = (await sandbox32.getByTestId('sandbox-active-title').textContent())?.trim() || '';
    assert.equal(
      customActiveTitle32,
      'Custom factual benchmark title for sandbox check',
      'Sim Section 32.9: Editing AI title input updates winning title live'
    );

    await sandbox32.getByTestId('sandbox-toggle-music').check();
    const forcedMusicTrace32 = (await sandbox32.getByTestId('sandbox-result-trace').textContent()) || '';
    assert.ok(
      forcedMusicTrace32.includes('Winning Title: AI') &&
        forcedMusicTrace32.includes('overrides default music exemption'),
      `Sim Section 32.9: Always AI rule overrides music exemption with accurate reason (got "${forcedMusicTrace32}")`
    );

    await sandbox32.locator('[data-sandbox-rule="default"]').click();
    const musicTrace32 = (await sandbox32.getByTestId('sandbox-result-trace').textContent()) || '';
    assert.ok(
      musicTrace32.includes('Winning Title: ORIGINAL'),
      `Sim Section 32.9: Music video toggle exempts title back to ORIGINAL under Default rule (got "${musicTrace32}")`
    );

    // 32.10 Custom Sandbox Preset Persistence across Reload
    await sandbox32.getByTestId('sandbox-save-name').fill('Saved Music Case');
    await sandbox32.getByTestId('sandbox-save-btn').click();
    await sandbox32.getByTestId('sandbox-saved-presets').waitFor({ state: 'visible' });
    const savedBtn32 = sandbox32.locator('[data-preset-label="Saved Music Case"]');
    assert.equal(await savedBtn32.count(), 1, 'Sim Section 32.10: Saving custom sandbox preset displays chip');

    // Reload page and reopen Title Comparison -> Sandbox -> verify saved preset persists
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-testid^="card-compare-titles-"]').first().waitFor({ state: 'visible' });
    await page.locator('[data-testid^="card-compare-titles-"]').first().click();
    const cmpModalReload32 = page.getByTestId('title-comparison-modal');
    await cmpModalReload32.waitFor({ state: 'visible' });
    await cmpModalReload32.getByTestId('compare-view-sandbox').click();
    const sandboxReload32 = cmpModalReload32.getByTestId('title-comparison-sandbox');
    await sandboxReload32.waitFor({ state: 'visible' });
    const savedChipReload32 = sandboxReload32.locator('[data-preset-label="Saved Music Case"]');
    assert.equal(await savedChipReload32.count(), 1, 'Sim Section 32.10: Custom sandbox preset persists across reload');

    // Click saved chip to restore custom values even after switching preset
    await sandboxReload32.getByTestId('sandbox-preset-substantive').click();
    await savedChipReload32.click();
    const reloadedActiveTitle32 = (await sandboxReload32.getByTestId('sandbox-active-title').textContent())?.trim() || '';
    assert.equal(
      reloadedActiveTitle32,
      'THIS GPU CHANGES EVERYTHING!! 🤯',
      'Sim Section 32.10: Clicking saved sandbox preset restores custom rule state'
    );

    // Delete saved preset and confirm removal persists in storage
    const savedTestId32 = (await savedChipReload32.getAttribute('data-testid')) || '';
    const savedId32 = savedTestId32.replace('sandbox-saved-preset-', '');
    await sandboxReload32.getByTestId(`sandbox-delete-preset-${savedId32}`).click();
    assert.equal(
      await sandboxReload32.locator('[data-preset-label="Saved Music Case"]').count(),
      0,
      'Sim Section 32.10: Deleting saved sandbox preset removes chip'
    );

    // Press Escape to close modal & verify focus/dismissal
    await page.keyboard.press('Escape');
    await cmpModalReload32.waitFor({ state: 'hidden' });

    // Clean up test prefs/rules and check zero errors
    await page.evaluate(() => {
      localStorage.removeItem('yt_sim_feed_search_prefs_v1');
      localStorage.removeItem('yt_channel_title_rules');
      localStorage.removeItem('yt_sim_title_sandbox_presets_v1');
    });
    page.off('pageerror', onPageErr32);
    page.off('console', onConsoleErr32);
    assert.equal(
      simErrors32.length,
      0,
      `Sim Section 32: Zero console/page errors across filter persistence & title comparison modal (${simErrors32.join('; ')})`
    );
    passed += 31;

    const notExecuted = Math.max(0, EXPECTED_TOTAL - passed);
    const total = passed + notExecuted;
    console.log(`✓ Suite 5 completed: ${passed}/${total} checks verified.`);
    return {
      passed,
      failed: 0,
      skipped: 0,
      unsupported: 0,
      notExecuted,
      expectedTotal: EXPECTED_TOTAL,
      total
    };
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
  }
}

const isDirectCli = (() => {
  if (!process.argv[1]) return false;
  const argvPath = path.resolve(process.argv[1]);
  const modPath = path.resolve(fileURLToPath(import.meta.url));
  return process.platform === 'win32' ? argvPath.toLowerCase() === modPath.toLowerCase() : argvPath === modPath;
})();

if (isDirectCli) {
  runSimulatorUiTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
