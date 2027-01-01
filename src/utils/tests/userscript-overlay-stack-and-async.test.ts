import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createPodcastEpisodeId,
  isAsyncContextMatch,
  shouldSuppressAsyncWorkflowError,
  canPodcastInteractionPlayOnCompletion,
  DIALOG_Z_INDEX_TIERS,
  computeTieredOverlayZIndex,
  getOverlayTierPriority,
  resolveOverlayAriaAttrs,
  sortOverlayStackByPriority,
  getTopmostConnectedOverlay,
  resolveEscapeDismissTarget,
  resolveFocusTrapStep,
  resolveRenderAllAction,
  resolvePreserveBodyScrollTop
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';

test('126. H-04 async workflow ownership, error suppression, episodeId, and podcast playback eligibility + AUD-08 parity', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;

  // 1. createPodcastEpisodeId deterministic prefix + sequence + parity
  const idTs = 1735689600000;
  const expectedId = createPodcastEpisodeId(4, idTs);
  assert.equal(expectedId, `pod_ep_4_${idTs.toString(36)}`);
  assert.equal(u.createPodcastEpisodeId(4, idTs), expectedId, 'AUD-08 parity for createPodcastEpisodeId');
  assert.equal(createPodcastEpisodeId(-3, idTs), `pod_ep_0_${idTs.toString(36)}`);
  assert.equal(u.createPodcastEpisodeId(-3, idTs), createPodcastEpisodeId(-3, idTs));

  // 2. isAsyncContextMatch ownership and staleness checks
  const baseExpected = {
    opSeq: 2,
    genToken: 7,
    videoId: 'vid_4c1',
    mode: 'summary',
    source: 'transcript',
    sourceText: 'Summary v1',
    persona: 'default',
    targetLang: 'Japanese',
    episodeId: expectedId
  };
  const matchingCurrent = { ...baseExpected, closed: false, aborted: false };
  assert.equal(isAsyncContextMatch(baseExpected, matchingCurrent), true);
  assert.equal(u.isAsyncContextMatch(baseExpected, matchingCurrent), true, 'AUD-08 parity for matching context');

  const mismatchCases: Array<[string, Record<string, unknown>]> = [
    ['closed', { ...matchingCurrent, closed: true }],
    ['aborted', { ...matchingCurrent, aborted: true }],
    ['opSeq', { ...matchingCurrent, opSeq: 3 }],
    ['genToken', { ...matchingCurrent, genToken: 8 }],
    ['videoId', { ...matchingCurrent, videoId: 'vid_other' }],
    ['mode', { ...matchingCurrent, mode: 'podcast' }],
    ['source', { ...matchingCurrent, source: 'video' }],
    ['sourceText', { ...matchingCurrent, sourceText: 'Summary v2' }],
    ['persona', { ...matchingCurrent, persona: 'technical' }],
    ['targetLang', { ...matchingCurrent, targetLang: 'Spanish' }],
    ['episodeId empty', { ...matchingCurrent, episodeId: '' }],
    ['episodeId replaced', { ...matchingCurrent, episodeId: 'pod_ep_9_xyz' }]
  ];
  for (const [label, current] of mismatchCases) {
    assert.equal(isAsyncContextMatch(baseExpected, current), false, `TS helper rejects ${label}`);
    assert.equal(u.isAsyncContextMatch(baseExpected, current), false, `Userscript parity rejects ${label}`);
  }
  assert.equal(isAsyncContextMatch(null, matchingCurrent), false);
  assert.equal(u.isAsyncContextMatch(null, matchingCurrent), false);

  // 3. shouldSuppressAsyncWorkflowError behavior
  const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
  const canceledErr = Object.assign(new Error('Cancelled'), { code: 'ERR_CANCELED' });
  const networkErr = new Error('HTTP 500 timeout');
  assert.equal(shouldSuppressAsyncWorkflowError(networkErr, false), true, 'Stale owner suppresses any error');
  assert.equal(u.shouldSuppressAsyncWorkflowError(networkErr, false), true);
  assert.equal(shouldSuppressAsyncWorkflowError(abortErr, true), true, 'AbortError suppressed even if owner still matches');
  assert.equal(u.shouldSuppressAsyncWorkflowError(abortErr, true), true);
  assert.equal(shouldSuppressAsyncWorkflowError(canceledErr, true), true);
  assert.equal(u.shouldSuppressAsyncWorkflowError(canceledErr, true), true);
  assert.equal(shouldSuppressAsyncWorkflowError(networkErr, true), false, 'Real network error surfaces when owner active');
  assert.equal(u.shouldSuppressAsyncWorkflowError(networkErr, true), false);

  // 4. canPodcastInteractionPlayOnCompletion behavior
  const playCases: Array<[Record<string, unknown>, boolean]> = [
    [{ closed: false, mode: 'podcast', isOpen: true, continueAudioOnMinimize: false }, true],
    [{ closed: false, mode: 'podcast', isOpen: false, continueAudioOnMinimize: true }, true],
    [{ closed: false, mode: 'podcast', isOpen: false, continueAudioOnMinimize: false }, false],
    [{ closed: true, mode: 'podcast', isOpen: true, continueAudioOnMinimize: true }, false],
    [{ closed: false, mode: 'summary', isOpen: true, continueAudioOnMinimize: true }, false],
    [{ closed: false, mode: 'transcript', isOpen: true, continueAudioOnMinimize: true }, false]
  ];
  for (const [state, expected] of playCases) {
    assert.equal(canPodcastInteractionPlayOnCompletion(state), expected);
    assert.equal(u.canPodcastInteractionPlayOnCompletion(state), expected, `AUD-08 parity for play=${expected}`);
  }
});

test('127. H-03 / M-02 shared helpers, disjoint z-index tiers, Escape ladder, focus trap, renderAll action, and AUD-08 parity', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;
  const clonePlain = (v: unknown) => JSON.parse(JSON.stringify(v));

  // 1. DIALOG_Z_INDEX_TIERS strictly disjoint & monotonic on both platforms
  const orderedTiers = [
    'floating_window',
    'dock',
    'quick_menu',
    'history',
    'settings_modal',
    'lightbox',
    'confirm_dialog',
    'global_toast'
  ] as const;

  for (const plat of ['userscript', 'simulator'] as const) {
    let prevMax = -1;
    for (const tier of orderedTiers) {
      const spec = DIALOG_Z_INDEX_TIERS[plat][tier];
      assert.ok(spec.base <= spec.max, `${plat}.${tier} has valid bounds`);
      assert.ok(spec.base > prevMax, `${plat}.${tier} base (${spec.base}) strictly above previous tier max (${prevMax})`);
      prevMax = spec.max;
      assert.equal(
        computeTieredOverlayZIndex(tier, -10, plat),
        spec.base,
        `${plat}.${tier} negative offset clamps to base`
      );
      assert.equal(
        computeTieredOverlayZIndex(tier, 999999, plat),
        spec.max,
        `${plat}.${tier} large offset clamps to max`
      );
      assert.equal(
        u.computeTieredOverlayZIndex(tier, 3, plat),
        computeTieredOverlayZIndex(tier, 3, plat),
        `AUD-08 parity computeTieredOverlayZIndex(${plat}.${tier})`
      );
    }
  }
  assert.deepEqual(
    clonePlain(u.DIALOG_Z_INDEX_TIERS),
    clonePlain(DIALOG_Z_INDEX_TIERS),
    'AUD-08 parity DIALOG_Z_INDEX_TIERS'
  );

  // 2. getOverlayTierPriority & resolveOverlayAriaAttrs parity
  const priorityValues = orderedTiers.slice(1, 7).map((t) => getOverlayTierPriority(t));
  for (let i = 1; i < priorityValues.length; i++) {
    assert.ok(priorityValues[i] > priorityValues[i - 1], 'Tier priority monotonically increases toward blocking overlays');
  }
  for (const t of orderedTiers) {
    assert.equal(u.getOverlayTierPriority(t), getOverlayTierPriority(t));
  }
  assert.deepEqual(resolveOverlayAriaAttrs('confirm_dialog', 'userscript'), { role: 'alertdialog', ariaModal: 'true' });
  assert.deepEqual(resolveOverlayAriaAttrs('lightbox', 'simulator'), { role: 'dialog', ariaModal: 'true' });
  assert.deepEqual(resolveOverlayAriaAttrs('settings_modal', 'simulator'), { role: 'dialog', ariaModal: 'true' });
  assert.deepEqual(resolveOverlayAriaAttrs('settings_modal', 'userscript'), { role: 'dialog', ariaModal: 'false' });
  assert.deepEqual(resolveOverlayAriaAttrs('history', 'simulator'), { role: 'dialog', ariaModal: 'false' });
  assert.deepEqual(resolveOverlayAriaAttrs('quick_menu', 'userscript'), { role: 'dialog', ariaModal: 'false' });
  for (const kind of ['confirm_dialog', 'lightbox', 'settings_modal', 'history', 'quick_menu'] as const) {
    for (const plat of ['userscript', 'simulator'] as const) {
      assert.deepEqual(clonePlain(u.resolveOverlayAriaAttrs(kind, plat)), resolveOverlayAriaAttrs(kind, plat));
    }
  }

  // 3. sortOverlayStackByPriority & getTopmostConnectedOverlay ignore disconnected entries
  const stackInput = [
    { id: 'quick', tier: 'quick_menu', zIndex: 2147482101, seq: 1, connected: true },
    { id: 'stale_confirm', tier: 'confirm_dialog', zIndex: 2147482901, seq: 9, connected: false },
    { id: 'hist', tier: 'history', zIndex: 2147482201, seq: 2, connected: true },
    { id: 'settings', tier: 'settings_modal', zIndex: 2147482401, seq: 3, connected: true }
  ];
  const sorted = sortOverlayStackByPriority(stackInput);
  assert.deepEqual(sorted.map((s) => s.id), ['settings', 'hist', 'quick']);
  assert.equal(getTopmostConnectedOverlay(stackInput)?.id, 'settings');
  assert.equal(getTopmostConnectedOverlay([{ id: 'ghost', tier: 'lightbox', connected: false }]), null);
  assert.equal(u.getTopmostConnectedOverlay(stackInput)?.id, 'settings');
  assert.deepEqual(
    clonePlain(u.sortOverlayStackByPriority(stackInput)).map((s: any) => s.id),
    ['settings', 'hist', 'quick']
  );

  // 4. resolveEscapeDismissTarget full priority ladder
  assert.equal(resolveEscapeDismissTarget({ isComposing: true, hasActiveWindow: true }).action, 'ignore');
  assert.equal(resolveEscapeDismissTarget({ activeTagName: 'SELECT', hasActiveWindow: true }).action, 'ignore');
  const escBlocking = resolveEscapeDismissTarget({
    openOverlays: [{ id: 'cf1', tier: 'confirm_dialog', connected: true }, { id: 's1', tier: 'settings_modal', connected: true }],
    openPopoverKind: 'export',
    inInlineTurnEdit: true,
    hasActiveWindow: true
  });
  assert.equal(escBlocking.action, 'close_overlay');
  assert.equal(escBlocking.overlayId, 'cf1');
  assert.equal(escBlocking.reason, 'blocking_overlay');

  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
      openPopoverKind: 'overflow',
      inInlineTurnEdit: true,
      hasActiveWindow: true
    }).action,
    'close_popover'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
      inInlineTurnEdit: true,
      inTranscriptSearch: true,
      hasTranscriptSearchQuery: true,
      hasActiveWindow: true
    }).action,
    'cancel_turn_edit'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 'h1', tier: 'history', connected: true }],
      inTranscriptSearch: true,
      hasTranscriptSearchQuery: true,
      hasActiveWindow: true
    }).action,
    'clear_transcript_search'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 'h1', tier: 'history', connected: true }],
      inTranscriptSearch: true,
      hasTranscriptSearchQuery: false,
      inRatingNote: true,
      hasActiveWindow: true
    }).action,
    'close_rating_note'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 'h1', tier: 'history', connected: true }],
      inReadabilityMode: true,
      hasActiveWindow: true
    }).action,
    'close_overlay'
  );
  assert.equal(
    resolveEscapeDismissTarget({ inReadabilityMode: true, hasActiveWindow: true }).action,
    'exit_readability'
  );
  assert.equal(resolveEscapeDismissTarget({ hasActiveWindow: true }).action, 'minimize_window');
  assert.equal(resolveEscapeDismissTarget({ hasActiveWindow: false }).action, 'ignore');
  assert.deepEqual(
    clonePlain(
      u.resolveEscapeDismissTarget({
        openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
        inReadabilityMode: true,
        hasActiveWindow: true
      })
    ),
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
      inReadabilityMode: true,
      hasActiveWindow: true
    })
  );

  // 5. resolveFocusTrapStep
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 0, activeIndex: -1, shiftKey: false }), { shouldTrap: true, targetIndex: -1 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: -1, shiftKey: false }), { shouldTrap: true, targetIndex: 0 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: -1, shiftKey: true }), { shouldTrap: true, targetIndex: 2 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 2, shiftKey: false }), { shouldTrap: true, targetIndex: 0 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 0, shiftKey: true }), { shouldTrap: true, targetIndex: 2 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 1, shiftKey: false }), { shouldTrap: false, targetIndex: -1 });
  assert.deepEqual(
    clonePlain(u.resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 2, shiftKey: false })),
    { shouldTrap: true, targetIndex: 0 }
  );

  // 6. resolveRenderAllAction & resolvePreserveBodyScrollTop
  assert.equal(resolveRenderAllAction({ closed: true, isOpen: true, hasMountedDom: true }), 'skip_closed');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: false, isMaximized: false, hasMountedDom: true }), 'dock_only');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: false }), 'mount_modal');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: true, forceRebuild: true }), 'mount_modal');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: true }), 'update_incremental');
  assert.equal(u.resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: true }), 'update_incremental');

  assert.equal(resolvePreserveBodyScrollTop({ prevScrollTop: 245 }), 245);
  assert.equal(resolvePreserveBodyScrollTop({ prevScrollTop: 245, resetScroll: true }), 0);
  assert.equal(resolvePreserveBodyScrollTop({ prevScrollTop: 245, scrollToBottom: true }), null);
  assert.equal(u.resolvePreserveBodyScrollTop({ prevScrollTop: 245 }), 245);
});

test('128. H-03 / M-02 architectural wiring across userscript and Simulator components', () => {
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimController.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimControllerCore.ts'), 'utf8');
  const winSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/summary-window/SummaryImageLightbox.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
  const titleCompareSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleComparisonModal.tsx'), 'utf8');
  const paletteSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CommandPaletteModal.tsx'), 'utf8');
  const shortcutsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/KeyboardShortcutsModal.tsx'), 'utf8');
  const focusTrapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useFocusTrap.ts'), 'utf8');
  const historySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDock.tsx'), 'utf8');
  const quickSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickMenuWindow.tsx'), 'utf8');

  assert.ok(userscript.includes('updateHeaderIncremental'));
  assert.ok(userscript.includes('updateToolbarIncremental'));
  assert.ok(userscript.includes('updateComposerIncremental'));
  assert.ok(userscript.includes('registerOverlayDialog'));
  assert.ok(userscript.includes('pruneDisconnectedOverlays'));
  assert.ok(userscript.includes('if (win.closed) return;'));

  assert.ok(winSrc.includes('<Portal mount={document.body}>'), 'Simulator lightbox portals to document.body');
  assert.ok(winSrc.includes("computeTieredOverlayZIndex('lightbox'"));
  assert.ok(appSrc.includes('resolveEscapeDismissTarget'));
  assert.ok(appSrc.includes('resolveFocusTrapStep'));
  assert.ok(focusTrapSrc.includes('resolveFocusTrapStep'));
  assert.ok(settingsSrc.includes('useFocusTrap'));
  assert.ok(titleCompareSrc.includes('useFocusTrap'));
  assert.ok(paletteSrc.includes('useFocusTrap'));
  assert.ok(shortcutsSrc.includes('useFocusTrap'));
  assert.ok(historySrc.includes("computeTieredOverlayZIndex('dock'"));
  assert.ok(quickSrc.includes("resolveOverlayAriaAttrs('quick_menu', 'simulator')"));
});
