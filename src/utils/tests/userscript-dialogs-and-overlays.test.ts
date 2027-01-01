import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadUserscriptVmHarness } from './vm-harness';

test('124. M-01 Userscript non-blocking confirm dialog (Escape priority, focus trap, cancel/confirm, active window/TTS preservation)', async () => {
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      'sum:vid_m1': { videoId: 'vid_m1', title: 'Alpha Video', text: 'Cached alpha', ts: Date.now() },
      'sum:vid_m2': { videoId: 'vid_m2', title: 'Beta Video', text: 'Cached beta', ts: Date.now() - 1000 }
    }
  });
  const { u, ctx, win } = vmEnv;

  // Spy on native window.confirm to ensure it is NEVER invoked
  let nativeConfirmCalls = 0;
  win.confirm = () => {
    nativeConfirmCalls += 1;
    return true;
  };
  ctx.confirm = win.confirm;

  // Keep an open SummaryWindow active and simulate TTS playback
  const openWin = new u.SummaryWindow('vid_open_m1', 'Open Window');
  openWin.text = 'Active summary text';
  openWin.isSpeaking = true;

  // Open History dialog and click "Clear All History"
  u.openHistoryDialog();
  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  assert.ok(shadow, 'Shadow root exists');
  const historyScrim = shadow.querySelector('.yt-history-dialog-scrim');
  assert.ok(historyScrim, 'History dialog opened');
  const clearAllBtn = historyScrim.querySelector('.yt-history-clear-all-btn');
  assert.ok(clearAllBtn, 'Clear All History button present');

  clearAllBtn.click();
  await new Promise((r) => setTimeout(r, 10));

  const confirmScrim = shadow.querySelector('.yt-confirm-dialog-scrim');
  assert.ok(confirmScrim, 'In-shadow non-blocking confirm scrim rendered');
  assert.equal(confirmScrim.getAttribute('role'), 'alertdialog');
  assert.equal(confirmScrim.getAttribute('aria-modal'), 'true');
  assert.equal(nativeConfirmCalls, 0, 'Native window.confirm must never be called');

  const cancelBtn = confirmScrim.querySelector('.yt-confirm-cancel-btn');
  const acceptBtn = confirmScrim.querySelector('.yt-confirm-accept-btn');
  assert.ok(cancelBtn && acceptBtn);
  assert.equal(shadow.activeElement === cancelBtn, true, 'Cancel button receives default focus');

  // Tab trap toggles between Cancel and Confirm
  const box = confirmScrim.querySelector('.yt-confirm-dialog-box');
  box.dispatchEvent({ type: 'keydown', key: 'Tab', preventDefault() {}, stopPropagation() {} });
  assert.equal(shadow.activeElement === acceptBtn, true, 'Tab moves focus from Cancel to Confirm');
  box.dispatchEvent({ type: 'keydown', key: 'Tab', preventDefault() {}, stopPropagation() {} });
  assert.equal(shadow.activeElement === cancelBtn, true, 'Tab wraps focus from Confirm back to Cancel');

  // Pressing Escape closes ONLY the confirm dialog, keeps History open, preserves cache & active TTS
  const hostEl = ctx.document.getElementById('yt-ai-summary-host');
  let escapeDefaultPrevented = false;
  win.dispatchEvent({
    type: 'keydown',
    key: 'Escape',
    isTrusted: true,
    composedPath: () => (hostEl ? [hostEl] : []),
    preventDefault() { escapeDefaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(escapeDefaultPrevented, true);
  assert.equal(shadow.querySelector('.yt-confirm-dialog-scrim'), null, 'Escape closed confirm dialog');
  assert.ok(shadow.querySelector('.yt-history-dialog-scrim'), 'History dialog remained open on Escape');
  assert.equal(u.getAllCachedSummaries().length, 2, 'Escape/cancel preserves cached summaries');
  assert.equal(openWin.isSpeaking, true, 'Active TTS remains uninterrupted');
  assert.equal(shadow.activeElement === clearAllBtn, true, 'Focus restores to trigger button on cancel');

  // Programmatic double-settlement lock check via showShadowConfirmDialog
  const directPromise = u.showShadowConfirmDialog({
    title: 'Confirm Test',
    message: 'Check single settlement',
    triggerEl: clearAllBtn
  });
  const scrim2 = shadow.querySelector('.yt-confirm-dialog-scrim');
  const accept2 = scrim2.querySelector('.yt-confirm-accept-btn');
  const cancel2 = scrim2.querySelector('.yt-confirm-cancel-btn');
  accept2.click();
  cancel2.click();
  assert.equal(await directPromise, true, 'First settlement wins and second click is ignored');

  // Confirm flow clears cache while keeping History scrim and open SummaryWindow intact
  clearAllBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  const confirmScrim3 = shadow.querySelector('.yt-confirm-dialog-scrim');
  confirmScrim3.querySelector('.yt-confirm-accept-btn').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(u.getAllCachedSummaries().length, 0, 'Confirm clears saved cache');
  assert.ok(shadow.querySelector('.yt-history-dialog-scrim'), 'History dialog stays open cleanly');
  assert.equal(Boolean(openWin.closed), false, 'Open SummaryWindow remains open');
  assert.equal(u.activeWindows.has('vid_open_m1'), true, 'Open SummaryWindow stays tracked in activeWindows');
  assert.equal(openWin.isSpeaking, true, 'Active TTS continues uninterrupted');

  // Programmatic closeHistory cleans up any active confirm dialog
  clearAllBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(shadow.querySelector('.yt-confirm-dialog-scrim'));
  historyScrim._ytaisClose();
  assert.equal(shadow.querySelector('.yt-confirm-dialog-scrim'), null, 'Closing History cleans up open confirm dialog');
});

test('125. M-01 zero native confirm() calls and Simulator/Userscript parity with 2.13.0 version lock', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  const meta = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'metadata.json'), 'utf8'));
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const secondaryOverlaysSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AppSecondaryOverlays.tsx'), 'utf8');
  const confirmModalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfirmDialogModal.tsx'), 'utf8');
  const historyDock =
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDock.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDialogModal.tsx'), 'utf8');
  const settingsDir = path.resolve(process.cwd(), 'src/components/settings');
  const settingsFiles = fs.existsSync(settingsDir)
    ? fs.readdirSync(settingsDir).map((f) => fs.readFileSync(path.join(settingsDir, f), 'utf8')).join('\n')
    : '';
  const settingsModal = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8') + '\n' + settingsFiles;

  assert.equal(pkg.version, '2.13.0');
  assert.ok(String(meta.name || '').length > 0);
  assert.ok(userscript.includes('// @version      2.13.0'));

  // Zero native confirm() anywhere in runtime code
  for (const [label, src] of [
    ['youtube-feed-summariser.user.js', userscript],
    ['src/App.tsx', appSrc],
    ['src/components/AppSecondaryOverlays.tsx', secondaryOverlaysSrc],
    ['src/components/ConfirmDialogModal.tsx', confirmModalSrc],
    ['src/components/HistoryDock.tsx', historyDock],
    ['src/components/SettingsModal.tsx', settingsModal]
  ] as const) {
    assert.equal(/(?<!\?)\b(?:window\.)?confirm\s*\((?!\?)/.test(src), false, `Found native confirm() in ${label}`);
  }

  assert.ok(userscript.includes('showShadowConfirmDialog'));
  assert.ok(userscript.includes('closeActiveConfirmDialog'));
  assert.ok(appSrc.includes('<AppSecondaryOverlays'));
  assert.ok(secondaryOverlaysSrc.includes('<ConfirmDialogModal'));
  assert.ok(confirmModalSrc.includes('role="alertdialog"'));
  assert.ok(confirmModalSrc.includes('sim-confirm-dialog-scrim'));
  assert.ok(historyDock.includes('onClearAllHistory(e.currentTarget)'));
  assert.ok(settingsModal.includes('onClearAllHistory(e.currentTarget)'));
});
