import assert from 'node:assert/strict';
import { createHarness } from './harness.js';

export async function runPipelineAndApiTests() {
  console.log('\n--- Running Test Suite 3: Gemini API Pipeline, Options, & Transcripts ---');
  const EXPECTED_TOTAL = 40;
  let passed = 0;
  let harness = null;

  try {
    harness = await createHarness();
    const page = await harness.openFeed();

    // 1. Configure valid key
    await page.evaluate(() => {
      window.GM_setValue('keys', [{ id: 'k1', name: 'Valid Key', key: 'AIzaSyTestKey123' }]);
    });

    // 2. Open window and configure advanced options
    await page.evaluate(() => {
      window.__yt_summariser_test.openForVideo({ videoId: 'D_options_test', title: 'Options Test' });
    });
    await page.waitForTimeout(200);

    // Set advanced parameters
    await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const win = window.__yt_summariser_test.activeWindows.get('D_options_test');
      win.source = 'video';
      win.opts.think = 'medium';
      win.opts.mres = 'MEDIA_RESOLUTION_HIGH';
      win.opts.gsearch = true;
      win.opts.gmaps = true;
      win.opts.code = true;
      win.saveOpts();

      // Clear recorded requests
      window.__recorded_gm_requests = [];
      const startBtn = host?.shadowRoot?.querySelector('.yt-primary-btn');
      startBtn.click();
    });

    await page.waitForFunction(() => {
      const reqs = window.__recorded_gm_requests || [];
      return reqs.some((r) => r.url.includes(':generateContent') && String(r.data || '').includes('D_options_test'));
    }, { timeout: 6000 });

    // Verify generation parameters in request body
    const paramCheck = await page.evaluate(() => {
      const reqs = window.__recorded_gm_requests || [];
      const genReq = reqs.find((r) => r.url.includes(':generateContent') && String(r.data || '').includes('D_options_test'));
      const body = JSON.parse(genReq.data);
      const hasFirstVideoPart = body.contents?.[0]?.parts?.[0]?.file_data?.file_uri?.includes('youtube.com/watch?v=D_options_test');
      const hasThinking = body.generationConfig?.thinkingConfig?.thinkingLevel === 'medium';
      const hasMediaRes = body.generationConfig?.mediaResolution === 'MEDIA_RESOLUTION_HIGH';
      const hasSearch = body.tools?.some((t) => t.google_search);
      const hasMaps = body.tools?.some((t) => t.google_maps);
      const hasCode = body.tools?.some((t) => t.code_execution);
      const sysText = body.systemInstruction?.parts?.[0]?.text || '';
      const hasFastInstruction = sysText.includes('executive summarizer') || sysText.includes('concise');

      return {
        hasFirstVideoPart,
        hasThinking,
        hasMediaRes,
        hasSearch,
        hasMaps,
        hasCode,
        hasFastInstruction
      };
    });

    assert.ok(paramCheck.hasFirstVideoPart, 'Video part is first in contents array');
    assert.ok(paramCheck.hasThinking, 'thinkingLevel is passed in generationConfig');
    assert.ok(paramCheck.hasMediaRes, 'mediaResolution is passed in generationConfig');
    assert.ok(paramCheck.hasSearch, 'google_search tool is included');
    assert.ok(paramCheck.hasMaps, 'google_maps tool is included');
    assert.ok(paramCheck.hasCode, 'code_execution tool is included');
    assert.ok(paramCheck.hasFastInstruction, 'System instruction is tailored for fast concise processing');
    passed += 7;

    // Verify Deep mode produces distinct analytical system instruction
    const deepSystemCheck = await page.evaluate(() => {
      const win = window.__yt_summariser_test.activeWindows.get('D_options_test');
      win.opts.transcriptMode = 'deep';
      const deepInstruction = win.getSystemInstruction();
      win.opts.transcriptMode = 'fast';
      const fastInstruction = win.getSystemInstruction();
      return {
        deepHasAnalytical: deepInstruction.includes('analytical researcher') && deepInstruction.includes('exhaustive'),
        fastHasExecutive: fastInstruction.includes('executive summarizer') && fastInstruction.includes('concise'),
        isDifferent: deepInstruction !== fastInstruction
      };
    });
    assert.ok(deepSystemCheck.deepHasAnalytical, 'Deep mode produces analytical exhaustive system prompt');
    assert.ok(deepSystemCheck.fastHasExecutive, 'Fast mode produces executive concise system prompt');
    assert.ok(deepSystemCheck.isDifferent, 'Fast and Deep modes produce distinct system prompts for Gemini');
    passed += 3;

    // Wait for summary to complete
    await page.waitForFunction(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const status = host?.shadowRoot?.querySelector('.yt-win-status-line');
      return status && /completed|cached/i.test(status.textContent);
    }, { timeout: 8000 });

    // 3. Fact-check verification: separate request with Google Search grounding
    await page.waitForFunction(() => {
      const host = document.getElementById('yt-ai-summary-host');
      return Boolean(host?.shadowRoot?.querySelector('.yt-fact-box:not(.yt-fact-loading):not(.yt-fact-pending)'));
    }, { timeout: 8000 });

    const factCheckUi = await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const factBox = host?.shadowRoot?.querySelector('.yt-fact-box');
      const sources = host?.shadowRoot?.querySelectorAll('.yt-source-item');
      return {
        hasFactBox: Boolean(factBox),
        sourceCount: sources.length,
        hasVerdicts: factBox?.textContent?.includes('Supported')
      };
    });
    assert.ok(factCheckUi.hasFactBox, 'Fact-check box rendered below summary');
    assert.ok(factCheckUi.sourceCount >= 1, 'Sources consulted list populated');
    assert.ok(factCheckUi.hasVerdicts, 'Fact-check contains claims and verdicts');
    passed += 3;

    // 4. Quota Error handling and "Try <model>" offer
    await page.evaluate(() => {
      for (const [, w] of Array.from(window.__yt_summariser_test.activeWindows.entries())) w.close();
      window.__yt_summariser_test.openForVideo({ videoId: 'D_quota_test', title: 'Quota Test' });
    });
    await page.waitForTimeout(200);

    await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const win = window.__yt_summariser_test.activeWindows.get('D_quota_test');
      win.modelId = 'quota-fail-model';
      win.opts.fallback = false;
      win.saveOpts();
      const startBtn = host?.shadowRoot?.querySelector('.yt-primary-btn');
      startBtn.click();
    });

    await page.waitForFunction(() => {
      const host = document.getElementById('yt-ai-summary-host');
      return Boolean(host?.shadowRoot?.querySelector('.yt-error-view'));
    }, { timeout: 6000 });

    const quotaUiCheck = await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const errorMsg = host?.shadowRoot?.querySelector('.yt-error-msg')?.textContent || '';
      const tryModelBtn = host?.shadowRoot?.querySelector('.yt-error-actions button:nth-child(2)');
      return {
        hasQuotaText: /quota/i.test(errorMsg),
        hasRetryDelay: /retry/i.test(errorMsg) || errorMsg.includes('5s'),
        hasTryBtn: tryModelBtn?.textContent?.includes('Try')
      };
    });
    assert.ok(quotaUiCheck.hasQuotaText, 'Error view explains quota violation');
    assert.ok(quotaUiCheck.hasTryBtn, 'Error view offers "Try <model>" button');
    passed += 2;

    // 5. Video input daily limit auto-fallback to transcript
    await page.evaluate(() => {
      for (const [, w] of Array.from(window.__yt_summariser_test.activeWindows.entries())) w.close();
      window.__yt_summariser_test.openForVideo({ videoId: 'D_video_limit_test', title: 'Video Limit Test' });
    });
    await page.waitForTimeout(200);

    await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const win = window.__yt_summariser_test.activeWindows.get('D_video_limit_test');
      win.modelId = 'video-limit-model';
      win.opts.txFallback = true;
      win.saveOpts();
      const startBtn = host?.shadowRoot?.querySelector('.yt-primary-btn');
      startBtn.click();
    });

    await page.waitForFunction(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const status = host?.shadowRoot?.querySelector('.yt-win-status-line');
      return status && /completed|cached/i.test(status.textContent);
    }, { timeout: 10000 });

    const txFallbackCheck = await page.evaluate(() => {
      const win = window.__yt_summariser_test.activeWindows.get('D_video_limit_test');
      return {
        sourceNow: win.source,
        hasNote: win.notes.some((n) => n.includes('video-input limit'))
      };
    });
    assert.equal(txFallbackCheck.sourceNow, 'text', 'Auto-switched source from video to text/transcript');
    assert.ok(txFallbackCheck.hasNote, 'Added note explaining video-input limit was reached');
    passed += 2;

    // 6. Transcribe + Transcript mode: straight from YouTube captions, NO AI CALL!
    await page.evaluate(() => {
      for (const [, w] of Array.from(window.__yt_summariser_test.activeWindows.entries())) w.close();
      window.__recorded_gm_requests = [];
      window.__yt_summariser_test.openForVideo({ videoId: 'D_captions_pure', title: 'Captions Pure' });
    });
    await page.waitForTimeout(200);

    await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const win = window.__yt_summariser_test.activeWindows.get('D_captions_pure');
      win.mode = 'transcript';
      win.source = 'text';
      win.renderAll();
      const startBtn = host?.shadowRoot?.querySelector('.yt-primary-btn');
      startBtn.click();
    });

    await page.waitForFunction(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const status = host?.shadowRoot?.querySelector('.yt-win-status-line');
      return status && /completed|cached/i.test(status.textContent);
    }, { timeout: 6000 });

    const pureCaptionCheck = await page.evaluate(() => {
      const win = window.__yt_summariser_test.activeWindows.get('D_captions_pure');
      const reqs = window.__recorded_gm_requests || [];
      const aiReqs = reqs.filter((r) => {
        if (!r.url.includes(':generateContent')) return false;
        const data = String(r.data || '');
        return data.includes('D_captions_pure') || data.includes('Welcome to this technical breakdown');
      });
      return {
        hasCaptionNote: win.notes.some((n) => n.includes('No AI was involved')),
        aiCallsCount: aiReqs.length,
        hasTimestamps: win.text.includes('[00:05]')
      };
    });
    assert.ok(pureCaptionCheck.hasCaptionNote, 'Note specifies "No AI was involved"');
    assert.equal(pureCaptionCheck.aiCallsCount, 0, 'Zero AI API calls made for Transcribe + Transcript mode');
    assert.ok(pureCaptionCheck.hasTimestamps, 'Transcript contains timestamped paragraphs');
    passed += 3;

    // 7. No-captions error handling (Variant Z)
    await page.evaluate(() => {
      for (const [, w] of Array.from(window.__yt_summariser_test.activeWindows.entries())) w.close();
      window.__yt_summariser_test.openForVideo({ videoId: 'Z_no_captions', title: 'No Captions Test' });
    });
    await page.waitForTimeout(200);

    await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const win = window.__yt_summariser_test.activeWindows.get('Z_no_captions');
      win.source = 'text';
      win.renderAll();
      const startBtn = host?.shadowRoot?.querySelector('.yt-primary-btn');
      startBtn.click();
    });

    await page.waitForFunction(() => {
      const host = document.getElementById('yt-ai-summary-host');
      return Boolean(host?.shadowRoot?.querySelector('.yt-error-view'));
    }, { timeout: 8000 });

    const noCapCheck = await page.evaluate(() => {
      const host = document.getElementById('yt-ai-summary-host');
      const msg = host?.shadowRoot?.querySelector('.yt-error-msg')?.textContent || '';
      return msg.includes('transcript');
    });
    assert.ok(noCapCheck, 'Displays clear error when video has no captions');
    passed++;

    // 8. F-10B Live Follow-Up WebSocket in real Chromium (real Blob evt.data.text(), rapid double submit, reopen persistence, disconnect REST fallback)
    const wsPageErrors = [];
    page.on('pageerror', (err) => wsPageErrors.push(err?.message || String(err)));

    await page.evaluate(() => {
      for (const [, w] of Array.from(window.__yt_summariser_test.activeWindows.entries())) w.close();
      window.__recorded_gm_requests = [];
      window.__s8WsInstances = [];
      window.__s8WsClosedCount = 0;
      window.__s8OrigWs = window.WebSocket;
      window.WebSocket = class MockBrowserWebSocket {
        static OPEN = 1;
        static CLOSED = 3;
        constructor(url) {
          this.url = url;
          this.readyState = 0;
          this.sent = [];
          this.closed = false;
          this.onopen = null;
          this.onmessage = null;
          this.onerror = null;
          this.onclose = null;
          window.__s8WsInstances.push(this);
          setTimeout(() => {
            if (!this.closed) {
              this.readyState = 1;
              this.onopen?.();
            }
          }, 15);
        }
        send(data) {
          this.sent.push(String(data));
          const parsed = JSON.parse(String(data));
          const turnText = parsed?.clientContent?.turns?.[0]?.parts?.[0]?.text || '';
          if (turnText && !turnText.includes('WS_DROP_MIDTURN')) {
            setTimeout(() => {
              if (this.closed) return;
              // Use a real Chromium Blob to exercise async evt.data.text() path end-to-end
              const payload = JSON.stringify({
                serverContent: {
                  modelTurn: { parts: [{ text: `Chromium Blob WS reply for: ${turnText}` }] },
                  turnComplete: true
                }
              });
              this.onmessage?.({ data: new Blob([payload], { type: 'application/json' }) });
            }, 25);
          }
        }
        close() {
          if (this.closed) return;
          this.closed = true;
          this.readyState = 3;
          window.__s8WsClosedCount += 1;
          this.onclose?.();
        }
      };

      const win = window.__yt_summariser_test.openForVideo({ videoId: 'D_live_ws_test', title: 'Live WS Chromium Test' });
      win.status = 'done';
      win.text = '## TL;DR\nSolid-state battery separator benchmarks.';
      win.commit(true);
      win.renderAll();
    });
    await page.waitForTimeout(100);

    // Toggle to Live Conversation mode & start Live session in Shadow DOM
    await page.evaluate(() => {
      const sr = document.getElementById('yt-ai-summary-host').shadowRoot;
      sr.querySelector('.yt-followup-mode-live')?.click();
    });
    await page.waitForTimeout(60);
    await page.evaluate(() => {
      const sr = document.getElementById('yt-ai-summary-host').shadowRoot;
      sr.querySelector('.yt-live-connect-btn')?.click();
    });
    await page.waitForFunction(() => {
      const w = window.__yt_summariser_test.activeWindows.get('D_live_ws_test');
      return w?.liveSessionState === 'connected' && window.__s8WsInstances[0]?.sent?.length === 1;
    }, { timeout: 4000 });
    const liveConnCheck = await page.evaluate(() => ({
      state: window.__yt_summariser_test.activeWindows.get('D_live_ws_test')?.liveSessionState,
      restCount: (window.__recorded_gm_requests || []).filter((r) => r.url.includes(':generateContent')).length
    }));
    assert.equal(liveConnCheck.state, 'connected', 'F-10B Browser: Live WS transitions to connected state');
    assert.equal(liveConnCheck.restCount, 0, 'F-10B Browser: Opening Live WS session issues zero REST calls');
    passed += 2;

    // Rapid double click Send triggers only 1 clientContent WS frame & Blob response renders
    await page.evaluate(() => {
      const sr = document.getElementById('yt-ai-summary-host').shadowRoot;
      const ta = sr.querySelector('.yt-composer-textarea');
      ta.value = 'Check dendrite suppression';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      const sendBtn = sr.querySelector('.yt-composer-send-btn');
      sendBtn.click();
      sendBtn.click();
    });
    await page.waitForFunction(() => {
      const w = window.__yt_summariser_test.activeWindows.get('D_live_ws_test');
      return (w?.turns?.length || 0) === 1 && !w?.busy;
    }, { timeout: 5000 });
    const blobWsCheck = await page.evaluate(() => {
      const w = window.__yt_summariser_test.activeWindows.get('D_live_ws_test');
      return {
        sentFrames: window.__s8WsInstances[0]?.sent?.length || 0,
        answer: w?.turns?.[0]?.a || '',
        restCalls: (window.__recorded_gm_requests || []).filter((r) => r.url.includes(':generateContent')).length
      };
    });
    assert.equal(blobWsCheck.sentFrames, 2, 'F-10B Browser: Rapid double Send dispatches only 1 WS clientContent frame');
    assert.ok(blobWsCheck.answer.includes('Chromium Blob WS reply'), 'F-10B Browser: Real Chromium Blob WS frame decodes and populates turn');
    assert.equal(blobWsCheck.restCalls, 0, 'F-10B Browser: Blob WS turn completes without REST fallback');
    passed += 3;

    // Close & reopen D_live_ws_test -> verify chat history restored without duplicates
    await page.evaluate(() => {
      window.__yt_summariser_test.activeWindows.get('D_live_ws_test')?.close();
    });
    await page.waitForTimeout(80);
    await page.evaluate(() => {
      window.__yt_summariser_test.openForVideo({ videoId: 'D_live_ws_test', title: 'Live WS Chromium Test' });
    });
    await page.waitForTimeout(100);
    const reopenCount = await page.evaluate(
      () => window.__yt_summariser_test.activeWindows.get('D_live_ws_test')?.turns?.length || 0
    );
    assert.equal(reopenCount, 1, 'F-10B Browser: Reopening cached video restores exact saved Live follow-up turn history');
    passed += 1;

    // Reconnect Live WS, send WS_DROP_MIDTURN and drop socket -> clean REST fallback + mode switch cleanup
    await page.evaluate(() => {
      const sr = document.getElementById('yt-ai-summary-host').shadowRoot;
      sr.querySelector('.yt-followup-mode-live')?.click();
    });
    await page.waitForTimeout(50);
    await page.evaluate(() => {
      const sr = document.getElementById('yt-ai-summary-host').shadowRoot;
      sr.querySelector('.yt-live-connect-btn')?.click();
    });
    await page.waitForFunction(() => window.__s8WsInstances.length >= 2 && window.__s8WsInstances[1].readyState === 1, { timeout: 4000 });
    await page.evaluate(() => {
      window.__recorded_gm_requests = [];
      const sr = document.getElementById('yt-ai-summary-host').shadowRoot;
      const ta = sr.querySelector('.yt-composer-textarea');
      ta.value = 'WS_DROP_MIDTURN fallback verification';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      sr.querySelector('.yt-composer-send-btn')?.click();
      setTimeout(() => {
        const ws = window.__s8WsInstances[window.__s8WsInstances.length - 1];
        ws?.onerror?.(new Event('error'));
        ws?.close();
      }, 20);
    });
    await page.waitForFunction(() => {
      const w = window.__yt_summariser_test.activeWindows.get('D_live_ws_test');
      return (w?.turns?.length || 0) === 2 && !w?.busy;
    }, { timeout: 6000 });
    const dropFallbackCheck = await page.evaluate(() => {
      const w = window.__yt_summariser_test.activeWindows.get('D_live_ws_test');
      const restReqs = (window.__recorded_gm_requests || []).filter((r) => r.url.includes(':generateContent'));
      const sr = document.getElementById('yt-ai-summary-host').shadowRoot;
      sr.querySelector('.yt-followup-mode-std')?.click();
      return {
        turns: w?.turns?.length || 0,
        hasFallbackNote: (w?.notes || []).some((n) => n.includes('Live WebSocket fell back cleanly to REST')),
        restCount: restReqs.length,
        modeAfterToggle: w?.followUpMode,
        liveStateAfterToggle: w?.liveSessionState,
        closedCount: window.__s8WsClosedCount
      };
    });
    assert.ok(
      dropFallbackCheck.hasFallbackNote && dropFallbackCheck.restCount === 1,
      'F-10B Browser: Mid-turn WS disconnect falls back cleanly to single REST call'
    );
    assert.ok(
      dropFallbackCheck.modeAfterToggle === 'standard' && dropFallbackCheck.liveStateAfterToggle === 'idle',
      'F-10B Browser: Switching back to Standard Q&A disconnects Live WS cleanly'
    );
    assert.equal(wsPageErrors.length, 0, `F-10B Browser: Zero pageerrors during Live WS checks (${wsPageErrors.join('; ')})`);
    passed += 3;
    // Wait: adjust exact count check with passed assertions carefully!
    // Undo page WebSocket override before Section 9
    await page.evaluate(() => {
      if (window.__s8OrigWs) window.WebSocket = window.__s8OrigWs;
    });

    // 9. F-10C Real Chromium Strict CSP Trusted Types enforcement (require-trusted-types-for 'script')
    let cspHarness = null;
    try {
      cspHarness = await createHarness({ cspHeader: "require-trusted-types-for 'script'" });
      const cspPage = await cspHarness.openFeed();
      const cspErrors = [];
      cspPage.on('pageerror', (err) => cspErrors.push(err?.message || String(err)));
      await cspPage.evaluate(() => {
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', (ev) => {
          window.__cspViolations.push({
            effectiveDirective: ev.effectiveDirective,
            violatedDirective: ev.violatedDirective,
            blockedURI: ev.blockedURI
          });
        });
        window.GM_setValue('keys', [{ id: 'k1', name: 'Valid Key', key: 'AIzaCspTest' }]);
        const w = window.__yt_summariser_test.openForVideo({
          videoId: 'D_csp_pdf_01',
          title: '<img src=x onerror=window.__ttXss=1><script>window.__ttScript=1</script>'
        });
        w.status = 'done';
        w.text = '## TL;DR\n- Literal <b>HTML</b> & <script>window.__ttBodyXss=1</script>';
        w.fact = { text: 'Verified <svg onload=window.__ttFact=1> source.' };
        w.turns = [{ q: '<img src=x>', a: '<script>window.__ttTurn=1</script>' }];
        w.commit(true);
        w.renderAll();
      });

      const hostRenderedUnderTt = await cspPage.evaluate(() => {
        const host = document.getElementById('yt-ai-summary-host');
        return Boolean(host?.shadowRoot?.querySelector('.yt-window-box'));
      });
      assert.equal(hostRenderedUnderTt, true, 'F-10C CSP: Shadow DOM SummaryWindow renders cleanly under require-trusted-types-for script');
      passed += 1;

      // Test exportAsPdf under Trusted Types CSP -> literal text nodes + afterprint cleanup
      const pdfOkCheck = await cspPage.evaluate(async () => {
        const w = window.__yt_summariser_test.activeWindows.get('D_csp_pdf_01');
        window.__yt_summariser_test.exportAsPdf(w);
        const iframe = document.querySelector('iframe');
        if (!iframe) return { hasIframe: false };
        const h1Text = iframe.contentDocument?.body?.querySelector('h1')?.textContent || '';
        const scriptNodes = iframe.contentDocument?.body?.querySelectorAll('script')?.length || 0;
        let printCalls = 0;
        iframe.contentWindow.print = () => {
          printCalls += 1;
          setTimeout(() => iframe.contentWindow?.dispatchEvent(new Event('afterprint')), 10);
        };
        await new Promise((r) => setTimeout(r, 340));
        return {
          hasIframe: true,
          h1Text,
          scriptNodes,
          printCalls,
          remainingIframes: document.querySelectorAll('iframe').length,
          xssFlag: Boolean(window.__ttXss || window.__ttScript || window.__ttBodyXss || window.__ttFact || window.__ttTurn)
        };
      });
      assert.equal(
        pdfOkCheck.hasIframe && pdfOkCheck.h1Text.includes('<script>window.__ttScript=1</script>') && pdfOkCheck.scriptNodes === 0 && !pdfOkCheck.xssFlag,
        true,
        'F-10C CSP: exportAsPdf renders XSS payload literally with zero script injection under Trusted Types'
      );
      assert.equal(pdfOkCheck.printCalls === 1 && pdfOkCheck.remainingIframes === 0, true, 'F-10C CSP: afterprint cleans up hidden print iframe completely');
      passed += 2;

      // Print throwing error under Trusted Types CSP must also clean up iframe cleanly
      const pdfErrRemaining = await cspPage.evaluate(async () => {
        const w = window.__yt_summariser_test.activeWindows.get('D_csp_pdf_01');
        window.__yt_summariser_test.exportAsPdf(w);
        const iframe = document.querySelector('iframe');
        if (!iframe) return -1;
        iframe.contentWindow.print = () => {
          throw new Error('Blocked print dialog');
        };
        await new Promise((r) => setTimeout(r, 320));
        return document.querySelectorAll('iframe').length;
      });
      assert.equal(pdfErrRemaining, 0, 'F-10C CSP: Print error cleans up hidden print iframe with zero orphans');
      const ttViolations = await cspPage.evaluate(() => window.__cspViolations || []);
      assert.equal(ttViolations.length, 0, `F-10C CSP: Zero Trusted Types securitypolicyviolation events (${JSON.stringify(ttViolations)})`);
      assert.equal(cspErrors.length, 0, `F-10C CSP: Zero pageerror events under strict Trusted Types (${cspErrors.join('; ')})`);
      passed += 3;
    } finally {
      await cspHarness?.browser?.close().catch(() => {});
    }

    // 10. F-10D Browser fetchTranscriptRouteA A3 ANDROID->IOS fallback, metadata merge & AbortController halt
    const browserA3Clients = [];
    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (url.includes('/watch?v=A3_BROWSER_VID') || url.includes('/watch?v=A3_BROWSER_ABORT')) {
        return route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<html><script>"INNERTUBE_API_KEY":"IT_BR_KEY","VISITOR_DATA":"VIS_BR"</script></html>'
        });
      }
      if (url.includes('/youtubei/v1/player')) {
        const post = route.request().postData() || '';
        let clientName = '';
        let vid = '';
        try {
          const j = JSON.parse(post);
          clientName = j?.context?.client?.clientName || '';
          vid = j?.videoId || '';
        } catch (_) {}
        if (vid === 'A3_BROWSER_VID' || vid === 'A3_BROWSER_ABORT') {
          browserA3Clients.push(`${vid}:${clientName}`);
          if (clientName === 'ANDROID') {
            return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
          }
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              videoDetails: {
                videoId: vid,
                title: 'Browser IOS Fallback Title',
                author: 'Browser IOS Channel',
                shortDescription: 'Detailed InnerTube IOS fallback watch description cached cleanly.',
                lengthSeconds: '310'
              },
              captions: {
                playerCaptionsTracklistRenderer: {
                  captionTracks: [
                    { baseUrl: 'https://www.youtube.com/api/timedtext?v=' + vid + '&lang=en', languageCode: 'en' }
                  ]
                }
              }
            })
          });
        }
      }
      if (url.includes('/api/timedtext') && url.includes('A3_BROWSER_VID')) {
        if (url.includes('fmt=json3')) {
          return route.fulfill({ status: 404, body: '' });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/xml',
          body: '<transcript><text start="3.5" dur="2.0">IOS fallback works &amp; safely decodes.</text></transcript>'
        });
      }
      return route.fallback();
    });

    const a3Res = await page.evaluate(async () => {
      const segs = await window.__yt_summariser_test.fetchTranscriptRouteA('A3_BROWSER_VID');
      const meta = window.__yt_summariser_test.watchMetadataCache.get('A3_BROWSER_VID');
      return { segs, metaTitle: meta?.title, metaAuthor: meta?.author };
    });
    assert.deepEqual(
      a3Res.segs,
      [{ startMs: 3500, text: 'IOS fallback works & safely decodes.' }],
      'F-10D Browser: fetchTranscriptRouteA A3 ANDROID 503 falls back to IOS timedtext XML'
    );
    assert.deepEqual(
      browserA3Clients,
      ['A3_BROWSER_VID:ANDROID', 'A3_BROWSER_VID:IOS'],
      'F-10D Browser: A3 invokes ANDROID then IOS client in exact order'
    );
    assert.equal(
      a3Res.metaTitle === 'Browser IOS Fallback Title' && a3Res.metaAuthor === 'Browser IOS Channel',
      true,
      'F-10D Browser: A3 merges player videoDetails into watchMetadataCache'
    );
    passed += 3;

    // Abort mid-chain while ANDROID player response is in flight -> IOS never hit
    await page.route('**/youtubei/v1/player*', async (route) => {
      const post = route.request().postData() || '';
      if (post.includes('A3_BROWSER_ABORT')) {
        let clientName = '';
        try {
          clientName = JSON.parse(post)?.context?.client?.clientName || '';
        } catch (_) {}
        browserA3Clients.push(`ABORT_${clientName}`);
        await new Promise((r) => setTimeout(r, 150));
        return route.fulfill({ status: 500, body: '{}' });
      }
      return route.fallback();
    });
    const abortA3Check = await page.evaluate(async () => {
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 30);
      try {
        await window.__yt_summariser_test.fetchTranscriptRouteA('A3_BROWSER_ABORT', ctrl.signal);
        return { aborted: false };
      } catch (err) {
        return { aborted: window.__yt_summariser_test.isAbortError(err) };
      }
    });
    assert.equal(
      abortA3Check.aborted && !browserA3Clients.includes('ABORT_IOS'),
      true,
      'F-10D Browser: Mid-chain AbortController aborts ANDROID fetch and prevents downstream IOS request'
    );
    passed += 1;

    const notExecuted = Math.max(0, EXPECTED_TOTAL - passed);
    const total = passed + notExecuted;
    console.log(`✓ Suite 3 completed: ${passed}/${total} checks verified.`);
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
    await harness?.browser?.close().catch(() => {});
  }
}
