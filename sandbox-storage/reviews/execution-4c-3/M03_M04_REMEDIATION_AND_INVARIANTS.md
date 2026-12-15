# Execution 4C-3 — M-03, M-04 & ASYNC-OBS-02 Remediation and Storage Invariants

- **Execution ID:** `execution-4c-3-storage-integrity-and-retention`
- **Version Locked:** `2.12.0`
- **Scope:** Findings **M-03** (Cache index consistency, orphan reconciliation, non-destructive clear semantics) and **M-04** (Bounded persistent storage, deterministic LRU/byte eviction, Class A/E retention protection, quota & corruption resilience), plus **ASYNC-OBS-02** (Legacy podcast episode compatibility) and **AUD-08** React Simulator parity.

---

## 1. Remediated Storage & Retention Architecture

### 1.1 M-03: Index Integrity, Pruning, Orphan Reconciliation & Clear Semantics
1. **Indexed Keys & Metadata (`cache_index` / `cache_meta` & `pod_index` / `pod_meta`):**
   - Summary/transcript entries (`sum:`, `sut:`, `trn:`, `trt:` -> React Simulator `yt_summariser_cache_v1` / `yt_summariser_cache_index` / `yt_summariser_cache_meta`) and podcast episodes (`pod:` -> `yt_summariser_pod_*` / `yt_summariser_pod_index`) maintain parallel index + byte metadata maps.
   - Routine reads (`getCachedSummariesCount()`, `readCache()`, history badge counts) use the index in **O(1)** `GM_getValue('cache_index')` / cached index reads with **0** `GM_listValues()` scans and **0** routine payload deserialization (`listDeltaForCount: 0`, `getDeltaForCount: 1` observed in VM verification).
2. **Idempotent Index Reconciliation (`reconcileCacheIndexSnapshot` & `reconcilePodcastIndexSnapshot`):**
   - Prunes invalid/dangling/empty/corrupted index entries (`!isValidManagedCachePayload(val)` or malformed podcast structures) on migration or explicit history opens (`listCacheEntries()`).
   - Adopts legitimate unindexed orphans (`sum:`, `sut:`, `trn:`, `trt:`, `pod:`) bounded to namespaces recognized by the storage spec without disturbing arbitrary external keys.
3. **Safe `clearAllCache()` / `clearSimHistoryCache()`:**
   - Strictly deletes **closed** cached summaries and **closed, non-user-protected** podcast shells (`!hasPodcastUserInteractions(ep)`).
   - **Preserves open windows** (`openWindowIds`) and synchronizes `cache_index` + `cache_meta` / `pod_index` + `pod_meta` to reflect only remaining keys (`clearedCacheCount: 25, preservedCacheCount: 1, postClearIndexKeys: 1` in VM benchmark).
   - **Never touches Class A keys:** `keys`, `chat:*`, `draft:*`, `response_ratings`, `channel_title_rules`, `custom_voice_profiles`, user preferences, or `ai_made:*`.
4. **H-04 Async Epoch Suppression During Clear/Delete (`isCacheWriteSuppressed` / `isSimCacheWriteSuppressed`):**
   - Clearing history or deleting a video increments `cache_meta.invalidationSeq` and/or records `videoInvalidatedAt[videoId]`.
   - In-flight summary, transcript, translation, fact-check, or podcast generation completions started under an earlier epoch cannot resurrect deleted/cleared closed entries (`invalidated_during_flight`), whereas an explicitly active/re-opened window continues uninterrupted (`canPodcastInteractionPlayOnCompletion` & `openWindowIds`).

---

## 2. M-04 Bounded Retention, Eviction Order & Failure Resilience

### 2.1 Namespace Budgets & Protection Tiers
| Class | Namespaces | Budget / Eviction Policy | Protection Rule |
|---|---|---|---|
| **A — User Data** | `keys`, `chat:*`, `draft:*`, `response_ratings`, `channel_title_rules`, `custom_voice_profiles` | **Never auto-evicted by LRU or cache clear** | Explicit user delete / key remove only (`chat_index` only indexes metadata without dropping `chat:*`) |
| **B — Settings / Prefs** | Appearance, TTS prefs, personas, `continue_audio_on_minimize` | Bounded config objects; never evicted on cache pressure | Resettable via explicit Settings Reset |
| **C — Ephemeral UI State** | `win:<videoId>` | 7-day stale TTL for closed/non-busy entries (`isActiveWindowRecordForProtection`) | Protected while open or `generating` (`retry` not stale) |
| **D — Regenerable Caches** | `sum:/sut:/trn:/trt:` (100 entries / ~4 MiB + 750 KiB single-entry compaction), `ai_made:*` (500), `alt_title:*` (500), `models_cache` (25 / 7d TTL), AI-only `pod:*` (40 / ~2 MiB / 256 KiB per non-Q&A entry) | Deterministic LRU (`planBoundedEviction`: `(a.ts - b.ts) \|\| a.key.localeCompare(b.key)`) | Active open windows & Class E Q&A podcasts protected; `all_protected` status stops eviction safely without touching protected data |
| **E — Mixed User+AI Podcasts** | `pod:<videoId>` where `hasPodcastUserInteractions(ep)` is `true` (`isUser \|\| isResponse \|\| isVoiceInput`) | Retained across LRU budget & Clear All History | Explicitly deleted only if the user deletes or regenerates over it |

*Honest Budget Note:* Size limits use deterministic UTF-16 `.length` / serialized JSON string character-length approximations (`estimateSerializedBytes`) in JS memory/storage wrappers rather than browser physical IndexedDB/Extension Storage disk quota measurements, which cannot be queried uniformly across tampermonkey GM providers.

### 2.2 Quota Recovery, Corruption Tolerance & Future Schema Deferral
- **QuotaExceededError Recovery (`isQuotaExceededError`):** `safeGmSet` (and `simulator-storage.ts` writes) attempt bounded eviction of non-protected Class D entries once, then drop cleanly to in-memory window retention with non-blocking toast notification rather than crashing or wiping Class A user keys.
- **Corruption Resilience (`parseStoredJsonSafe`):** Corrupted JSON in `cache_index`, `cache_meta`, `pod_index`, `yt_summariser_cache_v1`, or `ytais_storage_schema` falls back safely and repairs cleanly on reconciliation/migration without throwing uncaught page errors.
- **Future Schema Deferral (`evaluateStorageSchemaState` / `isFutureStorageSchemaDeferred`):** When stored schema `version > 1` (`STORAGE_SCHEMA_VERSION = 1`), both startup migration (`runSimStorageMigration` / `migrateStorageSchemaIfNeeded`) and runtime GM setters/deleters (`safeGmSet` except diagnostic schema readback and `safeGmDelete`) defer conservatively in read-only mode so newer downgrade-incompatible layouts or unknown keys are never dropped or overwritten.

---

## 3. ASYNC-OBS-02 Legacy Podcast Normalization

- `hasPodcastUserInteractions()` detects legacy user turns using `isUser || isResponse || isVoiceInput`.
- `normalizeLegacyPodcastEpisode(raw, videoId)` lazily synthesizes a deterministic `pod_legacy_<hash>` `episodeId` and preserves all hosts, turns, Q&A turns, and metadata **on read in memory only**—never forcing unrequested writes during `getPodcastEpisode()` or migration scans.

---

## 4. Before-Fix vs. After-Fix Storage & Reconciliation Benchmarks

Measured in Node `vm` against `youtube-feed-summariser.user.js` (and pre-4C-3 baseline snapshot metrics from `PRE_FIX_BENCHMARK` / Execution 4C-2 baseline):

| Benchmark Case | Pre-4C-3 Behavior (Reference) | Post-4C-3 Measured Result |
|---|---|---|
| **Badge Count (`getCachedSummariesCount`)** | Enumerated keys / lacked reconciled meta byte accounting | `0` `GM_listValues()`, `1` `GM_getValue('cache_index')` in both `small_25` & `large_250` VM runs |
| **`small_25` Clear With Open Window + Orphan** | Unindexed orphans survived; `clearAllCache()` risked desyncing index vs storage | Startup `40.65 ms`; `cachedCount: 26` (25 + 1 adopted orphan); `clearAllCache()` deleted `25`, preserved `1` open window (`postClearIndexKeys: 1`, `postClearSumCount: 1`) |
| **`large_250` Migration & Bounded Retention** | Unbounded `pod:` (`250`), unbounded `ai_made:`, unindexed orphans | Startup+migration `14.94 ms`; summaries bounded `250 -> 100`; podcasts bounded `250 -> 40` with `5/5` Class E Q&A episodes preserved; `ai_made:` indexed cleanly (`<= 500`); `schema.status === 'complete'` |
| **`simulator-storage.ts` `505+` Key Pruning (`F-10D.10` / Test 130 / Check 18)** | `ai_made` & `models_cache` could grow unbounded / legacy `pod_legacy_*` missing normalization | Pruned `ai_made` `508 -> 500`, expired `models_cache` (>7d TTL) + orphan pruning, Class E `pod_legacy_*` deterministic `episodeId` preserved with 0 mutations on read |
