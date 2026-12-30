import { Match, Suspense, Switch, lazy } from 'solid-js';
import type { AppThemeMode } from '../utils/userscript-helpers';

const LazyCodeTabPanel = lazy(() =>
  import('./tabs/CodeTabPanel').then((mod) => ({ default: mod.CodeTabPanel }))
);
const LazyTestsTabPanel = lazy(() =>
  import('./tabs/TestsTabPanel').then((mod) => ({ default: mod.TestsTabPanel }))
);
const LazyDocsTabPanel = lazy(() =>
  import('./tabs/DocsTabPanel').then((mod) => ({ default: mod.DocsTabPanel }))
);

interface SettingsDocsTabsProps {
  activeTab: 'code' | 'tests' | 'docs';
  copied: boolean;
  onCopyUserscript: () => void;
  testRunning: boolean;
  testOutput: string | null;
  onRunTestsFrontend: () => void;
  appThemeMode: AppThemeMode;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
}

export function SettingsDocsTabs(props: SettingsDocsTabsProps) {
  return (
    <Suspense
      fallback={
        <div class="p-8 max-w-5xl mx-auto text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Loading panel&hellip;
        </div>
      }
    >
      <Switch>
        <Match when={props.activeTab === 'code'}>
          <LazyCodeTabPanel
            copied={props.copied}
            onCopyUserscript={props.onCopyUserscript}
            appThemeMode={props.appThemeMode}
            onSetAppThemeMode={props.onSetAppThemeMode}
          />
        </Match>
        <Match when={props.activeTab === 'tests'}>
          <LazyTestsTabPanel
            testRunning={props.testRunning}
            testOutput={props.testOutput}
            onRunTestsFrontend={props.onRunTestsFrontend}
            appThemeMode={props.appThemeMode}
            onSetAppThemeMode={props.onSetAppThemeMode}
          />
        </Match>
        <Match when={props.activeTab === 'docs'}>
          <LazyDocsTabPanel
            appThemeMode={props.appThemeMode}
            onSetAppThemeMode={props.onSetAppThemeMode}
          />
        </Match>
      </Switch>
    </Suspense>
  );
}
