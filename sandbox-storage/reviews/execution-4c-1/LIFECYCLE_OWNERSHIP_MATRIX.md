# Execution 4C-1 — Lifecycle Ownership & Transition Matrix (H-04)

**Version Locked:** `2.12.0`
**Scope:** Deterministic rules governing async workflow execution, ownership tokens, `AbortSignal` cancellation, minimized survival, close/restart/mode-switch cleanup, and storage write authority.

---

## 1. Workflow Ownership Tokens & Context Tuples

| Workflow | Monotonic Token | AbortController | Captured Context Tuple |
|---|---|---|---|
| **Fact-Check** | `_factCheckOpSeq` | `_factCheckAbortCtrl` | `{ opSeq, videoId, mode: 'summary', source, sourceText, persona }` |
| **Translation** | `_translateOpSeq` | `_translateAbortCtrl` | `{ opSeq, videoId, mode, source, sourceText, targetLang }` |
| **Podcast Initial Gen + Continuation** | `podcastGenToken` | `_podcastGenAbortCtrl` | `{ genToken, videoId, episodeId, hostCount }` (`episodeId = createPodcastEpisodeId(genToken)`) |
| **Podcast Turn Prefetch** | `(podcastGenToken, episodeId)` | Entry `controller` in `podcastAudioPrefetch` + `_podcastAudioWaiters` | `{ videoId, genToken, episodeId, cacheKey }` |
| **Podcast Interaction** | `_podcastInteractOpSeq` | `_podcastInteractAbortCtrl` | `{ opSeq, videoId, episodeId, genToken }` |

---

## 2. Lifecycle Transition Matrix

| User / System Transition | Fact-Check (`UW-01` / `RW-01`) | Translation (`UW-02` / `RW-02`) | Podcast Gen & Cont. (`UW-03/04` / `RW-03`) | Podcast Prefetch (`UW-05`) | Podcast Interaction (`UW-06` / `RW-04`) |
|---|---|---|---|---|---|
| **Rapid Re-trigger / New Request** | Single-flight if same active mode+text; if invoked after cancel/restart starts new `opSeq` & `AbortController`. | **Supersede:** `cancelTranslation('Superseded')`, increment `_translateOpSeq`, abort prior `_translateAbortCtrl`, clear stale error, launch new request immediately (lang `<select>` stays enabled). | **Supersede:** `cancelPodcastGeneration('Regenerated')` increments `podcastGenToken`, aborts prior `_podcastGenAbortCtrl`, calls `abortPendingPodcastAudioRequests()`, also cancels any pending `podcastInteraction`. | **Reuse or Invalidate:** If `episodeId` & `genToken` match, coalesce waiters; on `genToken` change, abort waiters and purge map. | **Supersede:** `cancelPodcastInteraction('Superseded')` increments `_podcastInteractOpSeq`, aborts prior `_podcastInteractAbortCtrl`, starts new request with current `episodeId` & `genToken`. |
| **Window Minimized (`!isOpen && !closed`)** | **SURVIVES.** Fact-check completes, persists via `writeCache` with captured context, updates state (`fact`, `factStatus`), refreshes `updateDockHistoryTab()`, skips detached modal DOM work safely (`!this.bodyEl`). | **SURVIVES.** Translation completes, stores `translatedText`/`translatedLang`/`translationActive`, refreshes `renderBody()` safely if/when maximized. (Note: active audio obeys `continueAudioOnMinimize`). | **SURVIVES.** Initial + multi-part `continuePodcastGeneration` continues in background, persists turns to `writePodcastEpisode`, updates dock/player when restored, preserves audio if `continueAudioOnMinimize === true`. | **SURVIVES** while window open or minimized (`!this.closed`). | **SURVIVES** while window minimized if `mode === 'podcast'` and `episodeId` matches; `playPodcastFromTurn` only auto-plays if `this.mode === 'podcast'` AND (`this.isOpen` OR `getContinueAudioOnMinimize()`). |
| **Window Closed (`closed === true`)** | **CANCEL ALL.** Increment `_factCheckOpSeq`, abort `_factCheckAbortCtrl`, set `factStatus` idle if still loading. Late response ignored; **no cache write**, **no DOM mutation**. | **CANCEL ALL.** Increment `_translateOpSeq`, abort `_translateAbortCtrl`, set `translating = false`. Late response ignored; **no state/DOM mutation**. | **CANCEL ALL.** `podcastGenToken += 1`, abort `_podcastGenAbortCtrl`, `podcastGenerating = false`, `podcastGeneratingMore = false`, `podcastAutoGeneratePending = false`. Late Gemini / fallback **suppressed**; **no `writePodcastEpisode`**, **no `appendPodcastTurnDom`**. | **CANCEL ALL.** `abortPendingPodcastAudioRequests()` aborts every active TTS fetch controller and rejects signal-bound waiters; closed window never writes late entries into `podcastAudioPrefetch`. | **CANCEL ALL.** Increment `_podcastInteractOpSeq`, abort `_podcastInteractAbortCtrl`, `podcastInteracting = false`. Late Gemini / deterministic fallback **suppressed**; **no `writePodcastEpisode`**, **no playback**. |
| **Job Restarted (`startJob`)** | **CANCEL ALL** (`cancelFactCheck('Job restarted')`). Old summary's fact-check cannot bleed into regenerated summary. | **CANCEL ALL** (`cancelTranslation('Job restarted')`); clear stale `translatedText`/`translatedLang`/`translationActive`/`translateError`. | **CANCEL ALL** (`cancelPodcastGeneration('Job restarted')`) + `cancelPodcastInteraction('Job restarted')`. Old summary's podcast cannot bleed into new job (unless auto-podcast explicitly re-queued AFTER `startJob` setup). | **CANCEL ALL** via `abortPendingPodcastAudioRequests()` on gen restart. | **CANCEL ALL** (`cancelPodcastInteraction('Job restarted')`). |
| **Mode / Source Switch (`onModeOrSourceChanged` / `loadFromCache`)** | **CANCEL** (`cancelFactCheck('Mode or source changed')`). Reset `factStatus` cleanly unless cached entry has `fact`. | **CANCEL** (`cancelTranslation('Mode or source changed')`); clear transient `translatedText`/`translationActive`/`translateError` when mode/source changes so summary translation cannot corrupt transcript progress bar (`updateHeaderTranslatedTtsProgress`). | **SAFE BACKGROUND SURVIVAL OR CANCEL?** Podcast generation from resolved summary is independent of viewing Summary vs Transcript while reading, **except** if episode was explicitly replaced. Leave podcast gen running unless `close()` / `startJob()` / regenerate, **but** do NOT render summary/transcript DOM with podcast turns unless `mode === 'podcast'`. | Follows episode lifecycle (`episodeId` & `podcastGenToken`). | If switching **away** from `'podcast'` mode (`mode !== 'podcast'`), cancel pending `submitPodcastInteraction` (`cancelPodcastInteraction('Left podcast mode')`) OR block auto-playback if mode is not `'podcast'`. Cancelling on leaving podcast mode prevents unexpected audio interruption over Summary/Transcript! (Simulator matches: cancel interaction on `onChangeWinMode(m !== 'podcast')`). |
| **Aborted Error (`AbortError` / `signal.aborted`)** | Return silently. **Never** overwrite `factStatus = 'error'` or `factError` or `notes`. **Never** overwrite newer active loading state. | Return silently. **Never** set `translateError` or mutate `translationActive`. Clear `translating = false` **only if** `opSeq === this._translateOpSeq`. | Return silently. **Never** fall back to `buildDeterministicPodcastEpisodePart`! Clear `podcastGenerating`/`podcastGeneratingMore` **only if** `genToken === this.podcastGenToken`. | Reject/return `null` cleanly without polluting prefetch map. | Return silently. **Never** fall back to `buildDeterministicPodcastInteractionResponse`! Clear `podcastInteracting = false` **only if** `opSeq === this._podcastInteractOpSeq`. |

---

## 3. Shared AUD-08 Helper Contract (`src/utils/userscript-helpers.ts` <-> `youtube-feed-summariser.user.js`)

Pure, framework-agnostic functions to extract and mirror 1:1:
1. `createPodcastEpisodeId(genToken: unknown, timestampMs?: number): string`
2. `isAsyncContextMatch(expected: AsyncContextExpectation, current: AsyncContextSnapshot): boolean`
3. `shouldSuppressAsyncWorkflowError(err: unknown, isOwnerCurrent: boolean): boolean`
4. `canPodcastInteractionPlayOnCompletion(state: { closed?: boolean; mode?: unknown; isOpen?: boolean; continueAudioOnMinimize?: boolean }): boolean`

Note on Simulator parity: React Simulator also uses monotonic per-video sequence counters + registered `setTimeout` cleanup maps (`factCheckTimersRef`, `translateTimersRef`, `podcastGenTimersRef`, `podcastInteractTimersRef`, `followUpTimersRef`, `miscTimersRef`) + `isMountedRef` + `openWindowsRef` live lookup inside callbacks.
