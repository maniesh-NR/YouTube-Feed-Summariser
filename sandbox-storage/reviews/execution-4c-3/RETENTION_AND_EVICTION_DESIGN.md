# Execution 4C-3 — M-03 & M-04 Retention, Indexing & Eviction Policy Design

**Execution ID:** `execution-4c-3-storage-integrity-and-retention`  
**Version Locked:** `2.12.0`

---

## 1. Honest Accounting Caveat: Serialized Character Length vs. Physical Browser Storage

Browser `GM_*` (`GM_getValue`/`GM_setValue`) and Web `localStorage` APIs do **not** expose physical storage bytes, compression ratios, UTF-16 vs UTF-8 SQLite/LevelDB overhead, or quota headroom synchronously.
Therefore, all byte budgets in 4C-3 use **`estimateSerializedBytes(key, value)`**, defined deterministically as:
- `key.length + (typeof value === 'string' ? value.length : JSON.stringify(value).length)` (plus fallback estimate on unserializable inputs).
- All documentation, tests, and diagnostics describe this strictly as **approximate serialized payload size** — never physical browser quota usage.

---

## 2. Explicit Retention Quotas & Rationale

| Namespace | Entry Cap | Approx. Serialized Byte Cap | Per-Entry Guard | Protected? | Rationale |
|---|---|---|---|---|---|
| **Summary & Transcript Cache** (`sum:*`, `sut:*`, `trn:*`, `trt:*`) | **100** (`CONFIG.cacheMax`) | **4 MiB** (`4,194,304` chars) | **750 KiB** (`768,000` chars) | Active `win:<id>` | Preserves existing 100-entry expectation (`CONFIG.cacheMax`) while bounding total payload when multi-image/large summaries exist. Oversized entries with large base64 `images` automatically strip bulky inline image data (leaving a bounded note) to fit inside 750 KiB; if still larger than budget or quota rejects, skip persistence gracefully without losing live in-window view. |
| **Podcast Episodes** (`pod:*` via `pod_index`) | **40** (`MAX_PODCAST_CACHE`) | **2 MiB** (`2,097,152` chars) | **256 KiB** (`262,144` chars) | Active `win:<id>` **AND** any episode with user Q&A turns (`isUser`/`isVoiceInput`/`isResponse`) | Typical multi-turn podcast JSON is 5–25 KB. 40 episodes easily holds recent listening history under ~1–2 MB while eliminating unbounded `pod:` growth. User-interacted podcasts are Class E hybrid data and protected from automatic LRU eviction. |
| **AI-Made Flags** (`ai_made:*` via `ai_made_index`) | **500** (`MAX_AI_MADE_CACHE`) | Unbounded boolean (~40 B/entry = ~20 KB total) | N/A | No (regenerable) | Matches `MAX_ALT_TITLES_CACHE = 500` (~20 KB total footprint); prevents infinite per-video scroll accumulation over months of YouTube browsing. |
| **Alt Titles** (`alt_title:*` via `alt_title_index`) | **500** (`MAX_ALT_TITLES_CACHE`) | (~75 KB total) | N/A | No | Preserves existing `test_cache_and_tabs.js` AUD-01 contract (`=== 500`). |
| **Follow-up Drafts** (`draft:*` via `draft_index`) | **200** (`MAX_DRAFTS_CACHE`) | N/A | N/A | **Yes** (Class A) | Preserves existing AUD-01 limit while exempting drafts from `clearAllCache()`. |
| **Follow-up Chats** (`chat:*` via `chat_index`) | **100** (`MAX_CHAT_CACHE`) | N/A | N/A | **Yes** (Class A) | Protected from `clearAllCache()` and cache eviction; `deleteCachedVideo()` now updates `chat_index` cleanly. |
| **Response Ratings** (`response_ratings`) | **500** (`MAX_RATINGS_CACHE`) | N/A | N/A | **Yes** (Class A) | Already bounded by `updatedAt`; protected from `clearAllCache()`. |
| **Models Cache** (`models_cache`) | **25** key entries | (~40 KB total) | N/A | Current stored API `keyId`s preferred | Prunes entries older than **7 days** or belonging to removed API keys, capped at 25 most-recent entries. |
| **Stale Window Registry** (`win:<id>`) | Active only | ~4 KB/window | N/A | **Yes** while open/busy | Stale orphaned `win:<id>` records with `!busy` and last activity (`hb`/`created`) older than **7 days** are pruned during maintenance/reconciliation so crashed orphaned tabs do not permanently lock cache slots. |

---

## 3. Cache Index Architecture & Invariants (`M-03`)

1. **Backward-Compatible Index Shape:**
   - `cache_index` remains `{ [cacheKey]: number }` (Unix ms timestamp) so existing consumers/tests reading `typeof cache_index[k] === 'number'` continue working without breakage.
   - `cache_meta` stores `{ entryBytes: Record<string, number>, invalidationSeq: number, videoInvalidatedAt: Record<string, number>, repairedAt: number }`.
2. **Reconciliation (`reconcileCacheIndexSnapshot`):**
   - **Prune dangling entries:** Any `k` in `cache_index` missing from storage or holding invalid/non-object value (missing `text`) is removed from `cache_index` and `cache_meta.entryBytes`.
   - **Adopt orphans:** Any existing `sum:/sut:/trn:/trt:` key missing from `cache_index` is adopted using `entry.ts2 || entry.ts || fallbackNow` (clamped if malformed/future-NaN) so closed cached summaries and preserved open-window entries are never invisible to History/LRU.
   - **Repair corrupted/non-object index:** Non-object or array `cache_index` / invalid timestamp values are normalized deterministically.
   - **Bounded scan policy:** Routine `readCache()` and `getCachedSummariesCount()` do **NOT** call `GM_listValues()`. Full storage key scan (`reconcileCacheIndex()`) runs on:
     1. Startup migration/reconciliation (`onDomReady`),
     2. Explicit clear/delete (`clearAllCache()`),
     3. Explicit `getAllCachedSummaries()` History inspection (which repairs any newly discovered drift lazily), or
     4. Explicit test/repair triggers.
3. **Dock Count Accuracy (`getCachedSummariesCount()`):**
   - Counts unique valid cached `videoId`s directly from `cache_index` (in O(N) over the clean index map without `GM_listValues()`). History UI also filters/verifies entries cleanly.

---

## 4. Cache-Clear Semantics (`clearAllCache` / History / Settings / Single Delete)

| Action | Target | Preserved Items | Deleted Items | Open-Window & Async Effects |
|---|---|---|---|---|
| **Clear All History / Clear All Saved History / Menu Clear Cache** (`clearAllCache`) | Regenerable closed summaries & regenerable podcasts | Active `win:<id>` cache entries (re-indexed in `cache_index` & `cache_meta`!), **all** `chat:*`, `draft:*`, `response_ratings`, `keys`, settings, `alt_title:*`, and `pod:<id>` episodes with user Q&A interactions | Closed-window `sum:/sut:/trn:/trt:` keys, orphaned cache keys, and closed-window regenerable `pod:<id>` without user Q&A | Bumps `cache_meta.invalidationSeq` and clears only closed keys; active windows & active TTS/summary/fact-check jobs remain untouched; pre-clear pending operations on cleared closed videos cannot resurrect deleted entries! |
| **Per-Video Delete** (`deleteCachedVideo(videoId)`) | Specific cached video in History modal | Protected user `draft:` / `response_ratings` (unless cleared separately); other videos untouched | All `sum:/sut:/trn:/trt:` keys for `videoId`, `pod:<id>` (via `pod_index`), `chat:<id>` (and updates `chat_index`!) | Records `cache_meta.videoInvalidatedAt[videoId] = invalidationSeq`; active-epoch async checks suppress stale writes after delete. |
| **Cancel in Confirmation Dialog** (`M-01`) | Any clear action | **100% unchanged** | **None** | Cancelled `alertdialog` performs zero `GM_*` / `localStorage` mutations; confirmed handler runs once. |
| **Clear Cached AI Titles** (`clearAltTitlesCache`) | Feed AI title cache | All summaries, podcasts, user content, settings | `alt_title:*` & resets `alt_title_index` | Refreshes feed cards cleanly. |

---

## 5. Deterministic Eviction Algorithm (`planBoundedEviction`)

Given a managed index `{ [key]: ts }`, per-entry approximate bytes `{ [key]: bytes }`, `maxEntries`, optional `maxBytes`, and `protectedKeys: Set<string>`:
1. Sort keys deterministically ascending by **`(tsA - tsB) || a.localeCompare(b)`** (sanitizing missing/invalid/NaN `ts` to `0`, making malformed recency metadata earliest candidates rather than sticky).
2. Iterate sorted candidates, skipping keys in `protectedKeys` and an optional `currentKey`.
3. Evict until **both** `remainingCount <= maxEntries` **and** `(maxBytes <= 0 || remainingBytes <= maxBytes)`.
4. If stopping because no unprotected candidates remain while limits are exceeded:
   - Return `status: 'all_protected'` alongside evicted list, kept map, and diagnostic metadata (`protectedCount`, `remainingCount`, `remainingBytes`).
   - **Never delete protected entries** and **never enter an eviction retry loop**!

---

## 6. Cross-Workflow Async Invalidation Rules (`4C-1` Integration)

1. Capture `const expectedCacheEpoch = getCacheInvalidationEpoch()` and `const expectedVideoEpoch = getVideoInvalidatedEpoch(videoId)` before `await` in secondary async workflows (`runFactCheck`, `generatePodcastFromSummary`, `continuePodcastGeneration`, `submitPodcastInteraction`) and primary `onDone` (`job` stores starting `cacheEpoch`).
2. When `clearAllCache()` or `deleteCachedVideo(videoId)` runs:
   - Any background operation belonging to an active **open** window whose `win:<videoId>` is protected continues normally; it may still update its live window and write to cache if `win:` protects that `videoId`.
   - Any stale operation for a closed or explicitly deleted video (where `!activeWindows.has(videoId)` and `!GM_getValue('win:' + videoId)`) whose captured `cacheEpoch < currentCacheEpoch` (or `videoEpoch < currentVideoInvalidatedEpoch(videoId)`) **must not resurrect** the deleted cache entry (`writeCache()` / `writePodcastEpisode()` refuses stale resurrection or skips cache write safely).
   - Evicting a regenerable cache entry due to LRU/byte quota **never** cancels open windows or deletes in-memory UI state.
