[Reading 144 lines from start (total: 144 lines, 0 remaining)]

# Lampa Sync — Architecture v3

**Status:** target architecture approved; module contracts and migration details are being defined. The current production code has not yet been migrated.

## 1. Product and scope

- Product and public plugin name: **Lampa Sync**.
- Target repository slug: **lampa-sync**.
- Current provider model: exactly one active provider at a time. Simkl is the current provider.
- Trakt may be added later as an alternative provider. A user selects one active provider; the local plugin does not reconcile multiple providers with one another.
- Simultaneous providers are out of scope. Reconsider them only as a separate future architecture with a full server-side broker between Lampa and providers.
- Distribution remains GitHub Pages. The source tree is modular; the build may produce one installable JavaScript artifact. Repository renaming is gated on preserving existing Pages install URLs.

## 2. Dependency model

Functional modules depend on stable Lampa and provider contracts. They must not import Simkl-specific authorization, endpoint, token, response, or identifier details. Provider adapters must not depend on Lampa UI, Favorites, player state, or plugin storage. Runtime composes the adapters and modules.

### Runtime

Owns plugin lifecycle, module registration, settings, storage access, localization, logging, UI composition, and startup/shutdown. It wires dependencies but does not contain feature-specific synchronization rules.

### Shared Lampa adapters

- Favorites adapter: read, search, add, remove, observe mutations, and reconcile Watch Later using Lampa's native Favorite API. Preserve ownership and distinguish user-created cards from cards imported by Lampa Sync.
- Playback adapter: expose playback start, pause, time updates, stop, completion, and session identity through one normalized event contract.
- Card/context adapter: normalize card data while preserving source, catalog/category context, technical media format, and namespaced external identifiers. Context must survive search → full-card transitions and CUB normalization.

### Functional modules

- Scrobbling: translate normalized playback events into provider operations and apply completion thresholds.
- Watchlist Sync: reconcile the active provider's list status with Lampa Watch Later; own conflict policy for this list only.
- History Sync: synchronize watch history when supported by the selected provider and Lampa adapter.
- Rating Sync: synchronize ratings only when supported and enabled.

Scrobbling is a feature module, not part of Runtime or a provider adapter. Each module is independently testable and must use the shared provider request path.

### Provider adapters

- Provider contract: normalized feature operations, normalized item identities, provider capabilities, and structured errors.
- Simkl adapter: AUTH V2 only; owns Device/PIN auth, access/refresh token lifecycle, Simkl endpoint details, response mapping, and provider-specific status/identity semantics.
- Trakt adapter: future alternative implementation of the same contracts; not part of the current implementation.
- Capability declarations describe supported media kinds, statuses, scrobbling, watchlist, history, ratings, removal, and provider-specific limits. Modules must query capabilities instead of assuming providers are equivalent.

### Transport and request governor

All provider HTTP traffic passes through one transport/request-governor boundary. No functional module may call provider HTTP directly.

The shared governor owns request serialization/concurrency, de-duplication where safe, per-account/provider quota accounting, cache policy, mutation invalidation, bounded retries, and rate-limit cooldowns. A provider-wide 429 or user-limit response stops all modules from issuing futile requests until the applicable cooldown/reset. Retry policy must respect Retry-After or provider reset metadata when available; it must not create retry storms or repeat non-idempotent mutations blindly.

## 3. Identity model

One media type is not enough to identify a title. Keep these dimensions separate:

- Lampa source and catalog/category (for example, the Anime catalog).
- Technical media format (movie, TV/show, episode, season, OVA, and other provider-specific forms).
- Namespaced external IDs (for example TMDB Movie ID is distinct from TMDB TV ID; MAL, AniDB, IMDb, TVDB, and other IDs retain their namespace).
- Provider collection/catalog (for Simkl: movies, shows, or anime).
- Provider canonical item ID (for Simkl: Simkl ID).

Never derive the provider collection solely from Lampa's movie/TV format. Anime is an independent catalog/category and can contain both movies and series. Preserve that category when a search result is opened as a full card; do not attempt to reconstruct it later from title, genre, or the technical movie/TV field.

Identity resolution follows strict precedence:

1. Existing persisted Lampa↔provider link scoped to the provider account.
2. Exact canonical provider ID, including its collection namespace.
3. Exact external ID matches in the correct namespace, followed by compatibility checks.
4. Conservative title/year matching only when the result is unique and consistent with all known metadata.

If two records have different canonical provider IDs, they are different provider records even when external IDs or titles overlap. An ambiguous match is unresolved; the resolver must not guess. A resolved link stores both sides' identity and provenance so the same card does not need to be rediscovered on every open.

Identity resolution is a shared domain service. UI handlers and individual feature modules do not implement their own matching rules.

## 4. Synchronization and conflict ownership

The Sync Engine coordinates scheduling, account scoping, retries, checkpoints, and application of changes. Feature modules define the meaning of their own synchronization domain (for example, Watchlist Sync owns the Watch Later conflict resolver). Provider adapters only execute normalized provider operations; they do not decide which side wins.

While Simkl is the active provider, Simkl remains authoritative for Simkl library statuses. Lampa remains authoritative for local card existence, local list ownership, and source/catalog context. Explicit user choices are preserved and are not silently converted into provider deletions.

All operations must be idempotent where possible. Partial failure must leave a retryable checkpoint and must not discard a saved identity link or locally owned card before the corresponding Lampa/provider operation is confirmed.

## 5. Storage and migration

New storage keys use the lampa_sync_ namespace. New globals, plugin IDs, component IDs, CSS namespaces, diagnostics parameters, and other internal identifiers use Lampa Sync naming and must not introduce the former ByLampa prefix.

Legacy keys with the old bylampa_ prefix are migration inputs only. New code must never write to them. Migration is one-way and idempotent:

1. Read a supported legacy key and validate its shape and account association.
2. Write the transformed value under the new key.
3. Read back and verify the new value.
4. Persist a versioned migration marker only after successful verification.
5. Remove the old key only after verification and only if the Lampa Storage API supports removal.

If any step fails, retain the legacy value, do not mark that key migrated, and do not clear authorization, settings, identity links, or synchronization state. Migration must be restart-safe and account-scoped. Do not perform a broad storage wipe or reauthorization as a migration strategy.

The detailed key map must be produced from the current source before implementation. It must distinguish persisted data from transient UI/component IDs, obsolete duplicates, and provider-specific cache entries.

## 6. Source layout and build

Target source organization:

- runtime/: lifecycle, settings, storage, localization, logging, dependency composition
- lampa/: Favorites, Playback, card/context adapters
- providers/contracts/: provider and capability contracts
- providers/simkl/: AUTH V2, API, mapper, capabilities
- providers/trakt/: future adapter placeholder only when implementation begins
- features/scrobbling/
- features/watchlist/
- features/history/
- features/ratings/
- sync/: engine, identity resolver, conflict/checkpoint policies
- infrastructure/: HTTP transport, request governor, cache
- tests/: contract, module, migration, integration, and regression tests

Source modules are independently testable. Build output is not the architecture: a single installable Lampa Sync bundle is supported without coupling modules together. The exact public artifact split, including whether the read-only History Extractor remains a separate developer utility, must be settled before packaging migration.

## 7. Migration sequence

1. Inventory the current implementation: storage keys and ownership, globals, plugin/component IDs, CSS classes, API calls, caches, UI labels, URLs, and tests. Record every persisted key and its current schema.
2. Define and test the Runtime, Lampa, provider, feature, identity, and request-governor contracts without changing production behavior.
3. Build the v3 Runtime and shared Lampa adapters in a separate source tree. Keep the current release operational during development.
4. Implement the Simkl provider adapter and shared request governor; route every Simkl request through them.
5. Port Scrobbling and Watchlist Sync, then add History/Rating modules only to the extent supported and already in scope. Preserve current user-visible behavior and regression coverage.
6. Add the one-time storage migration and test successful migration, interrupted migration, malformed legacy values, account mismatch, missing Storage.remove, and restart recovery.
7. Build and test the new installable artifact. Verify old and new install URLs and deployed bytes before cutover.
8. Rename the GitHub repository to lampa-sync only after a working compatibility route or stable custom domain preserves existing GitHub Pages installation URLs.

## 8. Release acceptance criteria

- Simkl AUTH V2 authorization and refresh-token recovery survive upgrade and full Lampa restart without user reauthorization.
- Existing settings, provider account association, saved identity links, Watchlist ownership/suppression state, and required caches survive storage migration.
- Anime catalog context survives Lampa search → full card; Anime movies and series resolve to the Simkl Anime collection and expose all five Anime statuses.
- Different canonical Simkl IDs never collapse because of shared TMDB/IMDb IDs or title aliases.
- Every Simkl request is accounted for by one governor; a provider-wide limit/cooldown prevents independent feature modules from continuing requests.
- Watch Later import/removal preserves user-owned entries and waits for confirmed Lampa/CUB mutations.
- RU/EN localization covers every visible label, setting, notification, and error.
- CI runs contract/regression tests, syntax checks, build validation, and verifies GitHub Pages MIME type and byte-for-byte artifact integrity.

## 9. Decisions still required before packaging cutover

- Whether Lampa Sync ships as one installable bundle or as a main bundle plus an explicitly optional developer diagnostics artifact.
- Final public filename and compatibility strategy for the existing three install URLs.
- Exact legacy-to-new storage key map, derived from the current source inventory.

These are packaging/migration details; they do not change the approved variant 3 component boundaries or the one-active-provider scope.

[executed on device: dc-agent (ab7f56f5-56c5-4ecb-91dc-9e8ba30589cf)]