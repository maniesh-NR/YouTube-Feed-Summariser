import { Show, Suspense, lazy } from 'solid-js';
import { AppHeader } from './components/AppHeader';
import { AppSimulatorView } from './components/AppSimulatorView';
import { AppSecondaryOverlays } from './components/AppSecondaryOverlays';
import { useSimController } from './hooks/useSimController';
import {
  buildChatDrawerProps,
  buildCommandPaletteProps,
  buildConfigOverlaysProps,
  buildFeedProps,
  buildHistoryProps,
  buildWindowsProps
} from './utils/sim-view-props';

const LazySettingsDocsTabs = lazy(() =>
  import('./components/SettingsDocsTabs').then((mod) => ({ default: mod.SettingsDocsTabs }))
);

export default function App() {
  const {
    session,
    viewport,
    chrome,
    overlayHistory,
    userscriptCopy,
    chatDrawer,
    palette,
    confirm,
    viewCtx
  } = useSimController();

  return (
    <div class="min-h-screen bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] flex flex-col font-sans selection:bg-[var(--md-sys-color-primary)] selection:text-[var(--md-sys-color-on-primary)] overflow-x-clip transition-colors duration-200">
      <div
        data-ytais-live-region="true"
        data-announcement-seq={viewport.liveAnnouncementSeq()}
        aria-live="polite"
        aria-atomic="true"
        class="sr-only yt-live-region"
      >
        {viewport.liveAnnouncement()}
      </div>

      <AppHeader
        activeTab={session.activeTab()}
        onSelectTab={session.setActiveTab}
        quickMenuOpen={session.quickMenuOpen()}
        onToggleQuickMenu={() => {
          overlayHistory.bumpQuickMenuZIndex();
          session.setQuickMenuOpen((prev) => !prev);
        }}
        closedSummariesCount={overlayHistory.closedSummaries().length}
        onOpenHistory={() => {
          overlayHistory.bumpHistoryZIndex();
          overlayHistory.setHistoryOpen(true);
        }}
        copied={session.copied()}
        onCopyUserscript={userscriptCopy.copyUserscriptCode}
        chatDrawerOpen={chatDrawer.chatDrawerOpen()}
        onToggleChatDrawer={chatDrawer.toggleChatDrawer}
        onOpenCommandPalette={() => {
          palette.setShortcutsOpen(false);
          palette.setCommandPaletteOpen(true);
        }}
        onOpenShortcuts={() => {
          palette.setCommandPaletteOpen(false);
          palette.setShortcutsOpen(true);
        }}
      />

      <main class="flex-1 relative overflow-y-auto overflow-x-clip">
        <Show when={session.activeTab() === 'simulator'}>
          <AppSimulatorView
            containerRef={(el) => {
              session.simulatorContainerRef.current = el;
            }}
            feedProps={buildFeedProps(viewCtx)}
            windowsProps={buildWindowsProps(viewCtx)}
            historyProps={buildHistoryProps(viewCtx)}
          />
        </Show>

        <Show when={session.activeTab() !== 'simulator'}>
          <Suspense
            fallback={
              <div class="p-8 max-w-5xl mx-auto text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Loading view&hellip;
              </div>
            }
          >
            <LazySettingsDocsTabs
              activeTab={session.activeTab() as 'code' | 'docs' | 'tests'}
              copied={session.copied()}
              onCopyUserscript={userscriptCopy.copyUserscriptCode}
              testRunning={session.testRunning()}
              testOutput={session.testOutput()}
              onRunTestsFrontend={userscriptCopy.runAllTestsFrontend}
              appThemeMode={chrome.appThemeMode()}
              onSetAppThemeMode={chrome.handleSetAppThemeMode}
            />
          </Suspense>
        </Show>
      </main>

      <AppSecondaryOverlays
        configOverlaysProps={buildConfigOverlaysProps(viewCtx)}
        confirmDialogProps={{
          dialog: confirm.confirmDialog(),
          cancelBtnRef: confirm.confirmCancelBtnRef,
          acceptBtnRef: confirm.confirmAcceptBtnRef,
          onResolve: confirm.closeConfirmDialog
        }}
        chatDrawerProps={buildChatDrawerProps(viewCtx)}
        commandPaletteProps={buildCommandPaletteProps(viewCtx)}
        shortcutsProps={{
          open: palette.shortcutsOpen(),
          onClose: () => palette.setShortcutsOpen(false),
          onOpenCommandPalette: () => palette.setCommandPaletteOpen(true)
        }}
      />
    </div>
  );
}
