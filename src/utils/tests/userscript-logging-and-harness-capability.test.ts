import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSafeAskSendTimeoutDiagnostic,
  redactSensitiveLogText,
  sanitizeLogArg
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';

test('121. H-02 redactSensitiveLogText, sanitizeLogArg & buildSafeAskSendTimeoutDiagnostic scrub secrets and DOM dumps + AUD-08 parity', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;

  const urlSecret = 'Request failed at wss://generativelanguage.googleapis.com/ws?key=AIzaSyDummySecretValue1234567890&foo=bar';
  const hRedacted = redactSensitiveLogText(urlSecret);
  const uRedacted = u.redactSensitiveLogText(urlSecret);
  assert.equal(hRedacted, uRedacted, 'AUD-08 parity for URL secret redaction');
  assert.equal(hRedacted.includes('AIzaSyDummySecretValue'), false);
  assert.ok(hRedacted.includes('?key=[REDACTED]'));

  const headerSecret = 'Authorization: Bearer AIzaSyAnotherFakeToken987654321 x-goog-api-key=secretToken123';
  const hHeader = redactSensitiveLogText(headerSecret);
  assert.equal(hHeader, u.redactSensitiveLogText(headerSecret));
  assert.equal(hHeader.includes('AIzaSyAnotherFakeToken'), false);
  assert.equal(hHeader.includes('secretToken123'), false);

  const sanitized = sanitizeLogArg({
    tried: 'chips',
    outerHTML: '<div>secret dom</div>',
    htmlSnippet: '<button>chat</button>',
    apiKey: 'AIzaSySecretKey99999999999999',
    nested: { url: 'https://example.com/a?token=abc123xyz&ok=1' }
  }) as any;
  assert.deepEqual(JSON.parse(JSON.stringify(u.sanitizeLogArg({
    tried: 'chips',
    outerHTML: '<div>secret dom</div>',
    htmlSnippet: '<button>chat</button>',
    apiKey: 'AIzaSySecretKey99999999999999',
    nested: { url: 'https://example.com/a?token=abc123xyz&ok=1' }
  }))), sanitized);
  assert.equal(sanitized.outerHTML, '[OMITTED_HTML]');
  assert.equal(sanitized.htmlSnippet, '[OMITTED_HTML]');
  assert.equal(sanitized.apiKey, '[REDACTED]');
  assert.equal(sanitized.nested.url, 'https://example.com/a?token=[REDACTED]&ok=1');

  const diag = buildSafeAskSendTimeoutDiagnostic({
    tried: 'submit',
    textareaChars: 42.9,
    sendDisabled: false,
    sendAriaDisabled: 'false',
    formFound: true
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildSafeAskSendTimeoutDiagnostic({
      tried: 'submit',
      textareaChars: 42.9,
      sendDisabled: false,
      sendAriaDisabled: 'false',
      formFound: true
    }))),
    diag
  );
  assert.equal(diag.domDumpSuppressed, true);
  assert.equal('htmlSnippet' in diag, false);
});

test('122. H-02 unbootstrapped userscript refuses window/query test hooks, defaults debug=false, and gates debugWarn cleanly', () => {
  const vmDefault = loadUserscriptVmHarness();
  assert.equal(vmDefault.u.CONFIG.debug, false, 'Production CONFIG.debug defaults to false');
  assert.equal(vmDefault.u.isDebugLoggingEnabled(), false, 'Debug logging disabled by default');

  vmDefault.consoleWarns.length = 0;
  vmDefault.u.debugWarn('suppressed secret key=AIzaSySecret1234567890');
  assert.equal(vmDefault.consoleWarns.length, 0, 'debugWarn suppressed when debug=false');
  vmDefault.u.CONFIG.debug = true;
  vmDefault.u.debugWarn('allowed key=AIzaSySecret1234567890', { outerHTML: '<div>x</div>' });
  assert.equal(vmDefault.consoleWarns.length, 1);
  assert.equal(String(vmDefault.consoleWarns[0][0]).includes('AIzaSySecret'), false);
  assert.equal(vmDefault.consoleWarns[0][1]?.outerHTML, '[OMITTED_HTML]');
  vmDefault.u.CONFIG.debug = false;

  const vmAttacker = loadUserscriptVmHarness({
    authorizeTestHarness: false,
    locationHref: 'https://www.youtube.com/watch?v=testVid&yt_test=1&debug=true',
    windowOverrides: {
      __yt_summariser_test_bootstrap: { heartbeatMs: 100, debug: true },
      __yt_summariser_test_hook: true,
      __YTAIS_TEST_HARNESS_CAPABILITY__: { authorized: true, bootstrapConfig: { heartbeatMs: 100 } }
    }
  });
  assert.equal(vmAttacker.u, undefined, 'Page-poisoned capability/hooks never expose __yt_summariser_test');
  assert.equal('__yt_summariser_test_bootstrap' in vmAttacker.win, false, 'Untrusted __yt_summariser_test_bootstrap deleted');
  assert.equal('__yt_summariser_test_hook' in vmAttacker.win, false, 'Untrusted __yt_summariser_test_hook deleted');
});

test('123. H-02 source check verifies zero raw outerHTML timeout dumps and gated debugWarn coverage', () => {
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  assert.equal(/htmlSnippet\s*:.*outerHTML/.test(userscript), false, 'Ask timeout diagnostic no longer dumps outerHTML');
  assert.equal(userscript.includes('Details were written to the browser console.'), false, 'Error message no longer instructs end users to inspect browser console dumps');
  assert.ok(userscript.includes('hasGenuineHarnessBinding'), 'Test harness export uses lexical capability gate');
  assert.equal(/\bif\s*\(\s*CONFIG\.debug\s*\)\s*console\.warn/.test(userscript), false, 'All CONFIG.debug console.warn paths routed through debugWarn');
});
