# Execution 4C-3 — Storage Migration, Recovery & Compatibility Specification

**Execution ID:** `execution-4c-3-storage-integrity-and-retention`  
**Version Locked:** `2.12.0`

---

## 1. Versioned Schema & Journaled Migration (`ytais_storage_schema`)

Both userscript (`ytais_storage_schema`) and Simulator (`yt_summariser_storage_schema`) store a lightweight schema & recovery record:

```json
{
  "version": 1,
  "status": "complete",
  "startedAt": 1765700000000,
  "completedAt": 1765700000025,
  "migratedNamespaces": ["cache_index", "pod_index", "ai_made_index", "models_cache", "podcast_legacy_lazy"],
  "repairedCount": 0,
  "skippedFutureVersion": false,
  "lastError": ""
}
```

### 1.1 Conservative Future-Version Handling
- Current supported version: `CURRENT_STORAGE_SCHEMA_VERSION = 1`.
- If stored `schema.version > 1`:
  - **DO NOT** downgrade `version`, rewrite indexes destructively, prune unknown fields, or delete keys.
  - Record read-only result `{ status: 'future_version_deferred', version: stored.version }` in memory for diagnostics/tests, allowing safe forward compatibility.

### 1.2 Interrupted Migration Recovery (`copy / validate / commit / journal`)
- Because neither `GM_setValue` nor `localStorage.setItem` supports multi-key atomic transactions:
  1. Migration marks `status: 'in_progress'` and writes `journal: { stage, candidateIndexes }` before committing reconciled index structures.
  2. Candidate indexes (`cache_index`, `cache_meta`, `pod_index`, `ai_made_index`) are constructed and validated in memory **without deleting data keys first**.
  3. Values of unrecognized namespaces (any key not matching known managed prefixes) are **never** modified or removed.
  4. If startup sees `status === 'in_progress'`, migration re-runs idempotently from source-of-truth values + existing indexes (`reconcileCacheIndex`), adopts any unindexed valid entries, prunes genuinely missing keys, and commits `status: 'complete'`.
  5. Repeated startup after `status === 'complete'` and `version === 1` skips full `GM_listValues()` enumeration unless an unindexed/repair trigger is flagged (or `ensureMigration` runs idempotently).

---

## 2. Carried-Forward Legacy Podcast Compatibility (`ASYNC-OBS-02`)

Execution `4C-1` added `episodeId` and `updatedAt` fields to newly generated podcast episodes. Older persisted episodes in `pod:<videoId>` (or simulator `yt_summariser_pod_<videoId>`) may lack either or both fields.

### 2.1 Requirements & Guarantees (`normalizeLegacyPodcastEpisode`)
1. **Lazy Read Normalization:** `readPodcastEpisode(videoId)` runs pure `normalizeLegacyPodcastEpisode(raw, videoId)`:
   - Rejects null/non-object payloads or payloads without an array `turns` cleanly (returning `null` without crashing).
   - **Stable Deterministic `episodeId`:** If `raw.episodeId` is missing or blank, derives a deterministic stable ID from content:
     - `pod_legacy_${fnv1aHex(`${videoId}|${title}|${createdAt}|${turns.length}`)}`
     - Repeated reads on the same legacy episode yield the **exact same `episodeId`** across reloads — never generating a fresh random ID on every read!
   - **Deterministic `updatedAt`:** Preserves `raw.updatedAt` if finite positive number, otherwise falls back to `raw.createdAt` if valid, otherwise `0` (so LRU ordering treats truly timestamp-less legacy records deterministically without claiming `Date.now()` touched them on read!).
   - **Zero Unnecessary Rewrites:** Reading a legacy episode does **not** trigger a storage write unless the user mutates/interacts with it or explicit migration runs; user Q&A turns (`isUser`, `isVoiceInput`, `isResponse`) remain completely untouched.
   - **Ownership Compatibility:** Once normalized in memory, `window.podcastEpisode.episodeId` is populated immediately, enabling 4C-1 `continuePodcastGeneration` and `submitPodcastInteraction` identity guards (`isAsyncContextMatch`) to protect older episodes reliably.
   - **Retention Protection:** `hasPodcastUserInteractions(episode)` checks `episode.turns.some(t => t && (t.isUser || t.isVoiceInput || t.isResponse))` so legacy Q&A episodes are classified as **Class E (Protected)** cleanly.

---

## 3. Cross-Window & Cross-Tab Consistency (Honest Boundary Model)

- Userscript `GM_*` and Simulator `localStorage` do **not** provide cross-tab mutexes or atomic multi-key compare-and-set.
- **Practical Mitigations:**
  1. **Read-Modify-Merge on Index Updates:** Before writing `cache_index`, `pod_index`, `ai_made_index`, or `cache_meta`, re-read the latest stored index so concurrent tabs writing disjoint `videoId`s preserve each other's latest entries rather than overwriting from a stale closure cache.
  2. **Debounced Cross-Tab Reconciliation Without Feedback Loops:** Listen to remote `cache_index` / `pod_index` / `ytais_storage_schema` `GM_addValueChangeListener` events (`remote === true`) or `window.addEventListener('storage')` in Simulator to update in-memory UI/History dock counts cleanly **without** re-emitting writes back to storage (`skipWrite` / guard `remote === true`).
  3. **Window Isolation:** Multi-window operations on distinct videos preserve independent `win:<videoId>` and `pod:<videoId>` state; closing one window or updating one window's cache never drops another open window's cache record or index entry.

---

## 4. Storage Failure, Quota Exhaustion & Corrupt Data Handling

1. **QuotaExceededError / Storage API Exceptions:**
   - Wrapped `safeStorageGet`, `safeStorageSet`, `safeStorageDelete`, `safeStorageList` catch DOM/GM quota and serialization exceptions cleanly.
   - On write quota error for a regenerable key (`sum:*`, `pod:*`, `alt_title:*`, `ai_made:*`, `models_cache`):
     1. Attempt bounded compaction/eviction of **only unprotected regenerable** candidates once (never touching Class A user content/API keys or active `win:*` entries, never entering an infinite loop).
     2. Retry write at most once. If still rejected (`QuotaExceededError` or `all_protected`), keep the generated result usable in live window memory, show an honest non-blocking toast (`Cached summary could not be saved permanently (storage quota full)` — never claiming false saved success!), and return `{ ok: false, reason: 'quota_exceeded' | 'all_protected' }`.
   - On write failure for Class A protected user data (`chat:*`, `draft:*`, `response_ratings`, `keys`):
     - Never drop existing protected data silently; try freeing regenerable Class D entries once, retry once, and report honest warning status if storage still fails.
2. **Corrupted JSON / Unexpected Types:**
   - Both GM and `localStorage` readers validate schema type/shape before use (`isPlainObject`, `Array.isArray`, finite timestamp checks). Corrupted index objects or unexpected primitive values fall back safely without throwing uncaught exceptions and repair lazily on next valid write/reconcile.
   - All error logs route through H-02 `redactSensitiveLogText` / `sanitizeLogArg` — never logging raw user Q&A text or Gemini API keys.
