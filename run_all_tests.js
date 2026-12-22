import { runE2eSuites } from './scripts/e2e-runner.mjs';
import { runMenuAndUiTests } from './test_menu_and_ui.js';
import { runCacheAndTabsTests } from './test_cache_and_tabs.js';
import { runPipelineAndApiTests } from './test_pipeline_and_api.js';
import { runAskAndImagesTests } from './test_ask_and_images.js';
import { runSimulatorUiTests } from './test_simulator_ui.js';

export const DEFAULT_E2E_SUITES = [
  {
    id: 'suite-1-menu-and-ui',
    name: 'Menu Integration & UI Mechanics',
    expectedTotal: 810,
    run: runMenuAndUiTests
  },
  {
    id: 'suite-2-cache-and-tabs',
    name: 'Caching & Cross-Tab Synchronization',
    expectedTotal: 19,
    run: runCacheAndTabsTests
  },
  {
    id: 'suite-3-pipeline-and-api',
    name: 'Gemini API Pipeline, Options, & Transcripts',
    expectedTotal: 40,
    run: runPipelineAndApiTests
  },
  {
    id: 'suite-4-ask-and-images',
    name: 'YouTube Ask Provider & Image Pipeline',
    expectedTotal: 41,
    run: runAskAndImagesTests
  },
  {
    id: 'suite-5-simulator-ui',
    name: 'SolidJS Simulator Parity, Accessibility & Mobile Stress',
    expectedTotal: 376,
    run: runSimulatorUiTests
  }
];

async function main() {
  console.log('===============================================================');
  console.log(' YouTube Feed Summariser (Gemini) v2.13.0 — Acceptance Test Suite');
  console.log('===============================================================\n');

  const summary = await runE2eSuites(DEFAULT_E2E_SUITES);
  const elapsed = (summary.durationMs / 1000).toFixed(2);

  console.log(`E2E_SUMMARY_JSON:${JSON.stringify(summary)}`);

  if (summary.allPassed) {
    console.log('\n===============================================================');
    console.log(
      ` ALL ACCEPTANCE CHECKS PASSED: ${summary.totalPassed}/${summary.totalChecks} across ${summary.suitesPassed}/${summary.suitesTotal} suites in ${elapsed}s`
    );
    console.log('===============================================================\n');
    process.exit(0);
  }

  console.error('\n===============================================================');
  console.error(
    ` ❌ E2E VERIFICATION FAILED: ${summary.totalPassed}/${summary.totalChecks} passed, ${summary.totalFailed} failed, ${summary.totalSkipped} skipped, ${summary.totalUnsupported} unsupported, ${summary.totalNotExecuted} not_executed (${summary.suitesPassed}/${summary.suitesTotal} suites passed) in ${elapsed}s`
  );
  console.error('===============================================================\n');
  process.exit(1);
}

main();
