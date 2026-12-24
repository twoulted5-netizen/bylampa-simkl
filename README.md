# Lampa ↔ Simkl

A plugin integration between **Lampa and Simkl**. The project contains three independent add-ons: playback scrobbling, Simkl library status management, and a read-only Lampa history diagnostic exporter.

**Language:** [Русский](README.ru.md) · English

**UI language:** All three plugins support Russian and English. They read the configured Lampa language (`ru` or `en`) when building their interface. The main plugin localizes settings, authorization dialogs, notifications, and diagnostics; Watchlist localizes status labels, icons' accompanying text, menus, and diagnostics; History Extractor localizes its component name, export action, progress messages, and report warnings.

> All installation URLs are stable. Releases are published to the same URLs. Do not use Raw GitHub URLs.

## Project components

| Component | Version | Purpose |
|---|---:|---|
| **Lampa ↔ Simkl** | `0.2.24` | Simkl AUTH V2 authorization, playback scrobbling, and optional automatic addition of new shows to Watching. |
| **Lampa Simkl Watchlist** | `0.4.24` | Manage Simkl statuses and mirror Simkl Plan to Watch changes into Lampa Watch Later on schedule or on manual retry. CUB stores Anime cards in Lampa's Movie/TV namespaces; identity checks account for CUB removing plugin-only metadata. Saved Simkl links preserve Anime status lookup on normalized and freshly loaded detail cards using external IDs or an exact TMDB ID with Movie/TV namespace and year checks; Anime `/sync/all-items/anime` rows using the observed `show` plus `anime_type` shape are resolved in the Anime namespace; a missing detail-page poster is restored from the matching Watch Later item before Lampa builds the view; imported Anime posters are verified against TMDB and repaired through a confirmed CUB remove/insert when stale. Simkl response IDs are normalized from both `ids.simkl` and `ids.simkl_id` forms; when both records have canonical Simkl IDs, those IDs are authoritative and different Simkl entries are never merged through shared TMDB/IMDb aliases or title/year matches. The canonical Watchlist cache is shared by card status reads and reverse reconciliation; a manual Simkl → Lampa retry performs a full shows/movies/anime pull before reconciling Watch Later, even when activity timestamps are unchanged, and confirmed local removal is required before deleting a saved link. Automatic polling retains incremental activity/delta behavior. The settings include a single-use, redacted Anime response capture for investigating missing status. Requires the main plugin. |
| **Lampa History Extractor** | `0.2.6` | Read-only export of Lampa Timeline, local history, and per-profile CUB history for data-model investigation. It does not sync history. |

Versions are read from the source files on the `main` branch.

## Installation

All three add-ons are installed through **GitHub Pages**.

### 1. Main plugin — required

`https://twoulted5-netizen.github.io/bylampa-simkl/Lampa-Simkl.js`

### 2. Simkl Watchlist — status management

`https://twoulted5-netizen.github.io/bylampa-simkl/Lampa-Simkl-Watchlist.js`

Install it after the main plugin. Watchlist uses the main plugin's authorization and its internal API bridge for Simkl requests.

### 3. History Extractor — Lampa history diagnostics

`https://twoulted5-netizen.github.io/bylampa-simkl/Lampa-History-Extractor.js`

This add-on is optional. Install it when you need a diagnostic snapshot of Lampa history and playback progress.

### Installation steps

1. Open Lampa settings, go to the Extensions/Plugins section, and choose its add-plugin action. The exact menu wording depends on the Lampa build and its configured language.
2. Paste the required GitHub Pages URL and confirm.
3. Restart Lampa.
4. For the main plugin, open the **Lampa ↔ Simkl** settings section.

Repeat the same steps for Watchlist and History Extractor. The filenames changed when the plugins were renamed from ByLampa to Lampa. Remove the old plugin entries, install these new URLs, and restart the app. Existing plugin storage keys are retained, so authorization and saved synchronization state are not intentionally reset. Future releases will keep these URLs stable.

## Lampa compatibility

The plugins target the standard Lampa plugin interfaces; no ByLampa-only API is required by the current sources. The Watchlist uses Lampa's `Favorite` interface for the local Watch Later list. CUB bookmark synchronization and its cache-refresh recovery are optional integrations used only when `Lampa.Account.Bookmarks` is available. Without CUB, local Lampa list operations and Simkl requests remain the intended path.

The current automated tests use mocked Lampa APIs. Previous real-device checks were performed on a ByLampa build; compatibility with ordinary Lampa has not yet been confirmed by a real installation. Do not interpret the source audit as proof that every Lampa version behaves identically.

## Simkl setup

1. Open [Simkl Developer Settings](https://simkl.com/settings/developer/) and register an application.
2. For Device/PIN authorization, choose **TV, devices & command line**.
3. Copy the application's public **AUTH V2 Client ID**.
4. In **Lampa ↔ Simkl** settings, select **Simkl AUTH V2 Client ID** and enter the value.
5. Select **Подключить Simkl** (Russian) or **Connect Simkl** (English), then approve the connection on Simkl at `simkl.com/pin`. The code and URL can be copied from the localized authorization dialog.
6. After connecting, enable **Отправлять прогресс в Simkl** (Russian) or **Send progress to Simkl** (English) to send player events. **Add new shows to Watching** is enabled by default; disable it in the plugin settings if you only want scrobbling.

The plugin uses Simkl AUTH V2 with `media:read media:write` permissions. **A Client Secret is not required.** AUTH V1 client IDs are not compatible.

The settings section displays the Simkl account plan (**FREE / PRO / VIP**). The plan is read from `GET /users/settings` after authorization and refresh-token restoration. Use **Refresh account status** to check it manually. Only the plan, account ID, Client ID association, and last successful check time are cached locally; access and refresh tokens are not part of this cache. If a refresh fails, the UI marks the cached plan as last known rather than presenting it as current.

## Main plugin: playback scrobbling

The main plugin sends playback state **from Lampa to Simkl**.

- Sends playback start, pause, and stop/completion events.
- By default, checks the Simkl shows library when a new show starts. If it is not present in any status, adds it to `watching`. Existing Simkl statuses are never overwritten. This behavior can be disabled with **Add new shows to Watching**.
- Uses the actual HTML5 video position and duration.
- Does not send periodic heartbeat requests.
- A serialized queue keeps at least 21 seconds between scrobble requests to account for Simkl's 20-second lock.
- Pending actions for the same playback session are coalesced; a limited retry is used for rate-limit responses.
- When the completion threshold is reached, Simkl marks the item as watched. The default threshold is **80%**; values from 50% to 100% are available.
- Events from Lampa's internal player are tracked. Playback handed off to an external player does not expose that player's video events and is not scrobbled by this plugin.

Configure the threshold with **Порог завершения в Simkl** (Russian) or **Simkl completion threshold** (English). It applies when playback stops; a confirmed `ended` event counts as 100%.

### Not implemented yet

Full reverse synchronization of all statuses, watch history, and playback position **from Simkl to Lampa** is not implemented yet. The Watchlist companion supports a bidirectional exception: Simkl Plan to Watch ↔ Lampa Watch Later (`wath`).

## Watchlist: manage Simkl statuses

Watchlist lets you read and change the status of a movie, show, or anime from Lampa without opening the Simkl website.

1. Open a movie or show full card.
2. Select the Simkl button in the action row.
3. The button shows the current status with a dedicated icon and label. If the item is not in the library, it offers the add action.
4. Choose a status in the side menu. Menu icons match the card button icons; Lampa's native selection marker also indicates the current status.

| Simkl status | Meaning |
|---|---|
| `watching` | Watching |
| `plantowatch` | Plan to watch |
| `completed` | Completed |
| `hold` | On hold |
| `dropped` | Dropped |

Simkl does not support `watching` or `hold` for movies, so these options are hidden for movie cards. Shows and anime have all five statuses available.

Watchlist uses the main plugin API (main plugin v0.2.24 or later). Initial title matching uses Simkl AUTH V2 Search with the connected user's access token; the token remains inside the main plugin and is never exposed to Watchlist. It does not replace native CUB/Lampa buttons and does not require CUB synchronization to be enabled. Lampa's context-menu entry remains available as a fallback way to open the status picker. When you set a card to `plantowatch` from its Simkl status menu, the same card is also added to Lampa Watch Later. Existing entries are detected and not duplicated.

### Simkl Plan to Watch ↔ Lampa Watch Later

The first comparison is started manually from **Lampa Simkl Watchlist → Initial Watch Later sync** after connecting Simkl. It compares the existing Lampa Watch Later (`wath`) list with Simkl Plan to Watch:

- Lampa-only items are added to Simkl as `plantowatch`.
- Simkl Plan to Watch-only items are resolved to full TMDB cards and added to Lampa Watch Later.
- Setting a card's Simkl status to `plantowatch` directly from Lampa adds that card to Lampa Watch Later immediately after Simkl confirms the status update. Changing the status to any other Simkl status removes the card from Lampa Watch Later; changing it back to `plantowatch` adds it again. Existing matching cards are reused rather than duplicated; these user-initiated cards remain user-owned and are not treated as automatic imports.
- Items present in both lists with different statuses open a compact card-based conflict resolver before changes are applied. Each card shows both statuses and two clearly separated choices; a bulk choice can be applied to all cards and overridden individually. The resolver uses Lampa's native footer actions, and the result/confirmation dialogs can also be closed with Back. Choosing Lampa changes Simkl to `plantowatch`; choosing Simkl removes only the card from Lampa Watch Later and leaves the Simkl library entry untouched.
- Items already present in Simkl Plan to Watch are matched unchanged. Existing Lampa cards are preserved and not duplicated.
- Movies, shows, and anime are handled separately. Matching uses supported external IDs; IMDb/TVDB IDs are resolved through TMDB only when the result is unambiguous.
- The initial action is account-scoped and is marked complete only when all API/TMDB operations succeed. If an operation fails, the action can be retried; already completed operations are detected on the next run.
- Cards without supported external IDs, and cards whose supplied IDs do not match an existing Simkl library entry, can be resolved through Simkl's localized title aliases. Matching requires an exact normalized title and a release year within one calendar year; exact-year results take priority, and ambiguous matches are left unresolved. Successful title resolution replaces stale local IDs with canonical IDs returned by Simkl. If the Search API request fails, the sync aborts before applying changes and remains retryable.

After the initial comparison, Lampa additions are still sent to Simkl incrementally. The reverse direction now runs automatically while Lampa is open: the plugin checks `GET /sync/activities` every 20 minutes, once shortly after startup, and on application focus when at least 15 minutes have elapsed since the previous check. It first compares the global activity timestamp, then checks only the watchlist-related activity buckets. A relevant status change fetches the multi-type delta from `/sync/all-items?date_from=...`; a change to `removed_from_list` triggers an additional ID-only list request to identify deletions.

During video playback, the plugin sends only the small `/sync/activities` check. It does not download lists, resolve TMDB cards, or modify Lampa favorites while the player is open. Relevant changes detected during playback are held until the player closes; the delta fetch and Later update then run. Outside playback, detected changes can be applied immediately. No requests run while Lampa is closed; the startup check catches up on the next launch. A transient API or TMDB error leaves reconciliation pending for a later retry.

Accounts whose initial comparison was completed by version 0.4.4 or earlier need a one-time full cache bootstrap after upgrading, because those versions did not retain the complete library snapshot for delta synchronization. It is deferred until the player closes when playback is active; subsequent checks use the incremental delta only. New initial comparisons in 0.4.5 retain their Phase 1 lists and snapshot, so they do not need this second pull.

A Simkl item with `plantowatch` is added to Lampa Later if there is no matching card; existing matching cards are reused. The reverse importer waits for the matching card identity (media collection, ID, normalized title and year) to appear in `Favorite.get()` after the local update or CUB bookmark refresh before saving its link and reporting success. TMDB Movie and TV IDs are treated as separate namespaces; a numeric ID without a known media collection is not accepted as a reliable match. A same-ID card with a different title or media type opens an explicit conflict dialog: **Replace current card**, **Keep current card**, or **Later**. Replacement removes the old Lampa card and adds the Simkl card only after the user chooses it; if the add fails, the plugin attempts to restore the previous card. Keeping the existing card suppresses that Simkl import without deleting anything from Simkl. Choosing Later leaves the item pending for another attempt. The same protection and dialog are used during initial sync and incremental reverse sync. At startup and during later activity checks, the plugin also compares its cached Simkl Plan to Watch items with Lampa Later and retries missing imports even when Simkl activity timestamps have not changed. Diagnostic logging now records CUB `bookmarks/add` and changelog request outcomes, including business-limit flags and the local CUB premium-day value, without recording account tokens or full request payloads. A linked card is removed from Later when its Simkl status changes away from `plantowatch` or the item is removed from the Simkl library. Locally hidden items remain suppressed and are not re-imported automatically. Removing a card manually from Lampa only changes the local list; it does not delete a Simkl library entry, rating, memo, or history. Reverse sync mutations are local-only and are not echoed back to Simkl.

Status changes made through the Lampa Watchlist menu keep Watch Later aligned with `plantowatch`: every other status removes the linked card, and switching back to `plantowatch` restores it. This does not remove the title from the Simkl library. The menu also offers **Remove from Simkl** for items already in the library. After confirmation, this removes the title from the library and watch history; Simkl also deletes its rating and memo. The matching Lampa Watch Later card and local link are removed only after Simkl confirms the deletion. Cancelling or a failed Simkl request leaves the Lampa card untouched. This is a destructive removal, not another status.

### Watchlist diagnostics

The **Lampa Simkl Watchlist** settings section provides localized actions. **Retry Simkl → Lampa check** forces a fresh activity request and then a complete shows/movies/anime pull before reconciling Watch Later, even when activity timestamps are unchanged; it does not rerun initial sync or clear its completion marker. Automatic polling keeps the lighter activity/delta behavior. In English the other actions are **Copy Watchlist diagnostics**, **Clear Watchlist diagnostics**, and **Reset initial sync flag**; in Russian they are **Скопировать диагностику Watchlist**, **Очистить диагностику Watchlist**, and **Сбросить отметку начальной синхронизации**. The reset action only clears the completion marker for the current account; it preserves saved item links and local hide records. A second confirmation warns that the next manual run may add missing items to the lists and does not undo previous changes.

For a missing Anime status, use **Capture Simkl Anime response**, open the affected card once, wait for the status lookup, then use **Copy Watchlist diagnostics**. This single-use capture records only response shape, one bounded candidate, IDs, status location/value, matching outcome, cache metadata, and request/error metadata; it does not export titles or the full response.

The log keeps up to 120 recent events. Authorization fields and tokens are redacted before storage.

## History Extractor: export Lampa history

History Extractor is a separate read-only tool for investigating Lampa's history and progress data. It creates a JSON file and **does not modify viewing history, Timeline, or watch statuses**.

To run it, open **Lampa — Экспорт истории** (Russian) or **Lampa History Extractor** (English) settings and select **Экспортировать данные истории Lampa (v0.2.6)** (Russian) or **Export Lampa history data (v0.2.6)** (English).

The export collects data available in the current build:

- all discovered Timeline stores, `file_view` and `file_view_<profile_id>`, from localStorage and the IndexedDB reserve;
- local `favorite`, `online_view`, `torrents_view`, `online_watched_last`, and `online_last_balanser` stores;
- CUB `history/list` history for known profiles;
- per-profile CUB bookmark caches, including `history` and `viewed` lists;
- card metadata and matches between cards, Timeline records, and local last-playback sources;
- warnings and API/storage availability details observed during collection.

The exporter queries CUB history for each known profile using a profile header; it does not switch the active profile in the UI. Local stores are exported separately even when CUB sync is enabled, because local history may differ from server history.

**Important:** The JSON contains viewing history, card titles, and profile identifiers/metadata. Treat it as personal data and review it before sharing with anyone. Tokens and account credentials are not included.

This tool gathers evidence for reverse-sync research. It does not automatically import or reconcile history with Simkl.

## Main plugin logging and diagnostics

The **Lampa ↔ Simkl** settings section provides:

| Setting | Purpose |
|---|---|
| **DEBUG — подробный журнал** | Enabled by default. When disabled, routine INFO/DEBUG entries are skipped; WARN/ERROR entries are still stored. |
| **Экспортировать журнал** | Downloads a JSON log with player events, Simkl activity, and diagnostics. |
| **Очистить журнал** | Deletes stored log entries. |
| **Показать последнюю ошибку JavaScript** | Shows the last runtime error captured after the plugin started. |

The log is limited to 600 entries. `timeupdate` events are sampled rather than recorded for every position update. Stream URLs, the Device Code, and tokens must not be included in the log; sensitive fields are sanitized before storage/export.

For playback/scrobbling issues, export the main plugin log first. For status read/update issues, export Watchlist diagnostics.

## Authorization and security

By default, the access token and refresh token stay in the plugin's JavaScript memory. **Запоминать авторизацию на этом устройстве** (Russian) / **Remember authorization on this device** (English) is disabled by default.

When enabled, the main plugin stores only the refresh token in Lampa Storage so the connection can be restored after an app restart. The short-lived access token is not persisted and is refreshed when needed.

Lampa Storage is not isolated secure storage: other JavaScript code running on the same page may potentially read stored values. Enable remember authorization only on a trusted personal device. Leave it disabled on shared or untrusted devices.

Use **Отключить Simkl** (Russian) / **Disconnect Simkl** (English) to remove local tokens and initiate session revocation. Disabling **Запоминать авторизацию на этом устройстве** / **Remember authorization on this device** deletes the stored refresh token but does not terminate the current connection until the app is closed.

History Extractor does not write to history. However, its JSON contains personal viewing and profile data; do not publish it without reviewing the contents.

## Verified behavior and test boundaries

- On a real ByLampa build and Simkl account, version **0.2.12** was confirmed to restore authorization after a full restart when remember authorization was enabled, and to send start/pause/stop scrobble events. This evidence applies to that version; it does not automatically validate every later change.
- Watchlist status updates and reading an existing `completed` status have been checked in ByLampa.
- For current sources, GitHub Actions checks the header/runtime version match, runs `node --check`, deploys GitHub Pages, and compares the published bytes with the source file. These are syntax and deployment checks, not full runtime tests of every scenario inside ordinary Lampa.

## Security

See [SECURITY.md](SECURITY.md) for the vulnerability reporting process. Private vulnerability reporting is not confirmed as enabled for this repository; do not publish vulnerability details in an issue. CodeQL JavaScript analysis runs on pushes and pull requests to `main` (and can be started manually). Dependabot update automation is not configured because it requires a recurring schedule. Classic branch-protection status could not be verified through the available GitHub connection.

## Development and deployment

The repository publishes plugins directly from the `main` branch.

| Path | Purpose |
|---|---|
| `Lampa-Simkl.js` | Main plugin: AUTH V2, scrobbling, and logging. |
| `Lampa-Simkl-Watchlist.js` | Card-based Simkl status management and Watchlist diagnostics. |
| `Lampa-History-Extractor.js` | Read-only Lampa history and Timeline export. |
| `.github/workflows/deploy-pages.yml` | Source validation and GitHub Pages deployment. |

The workflow checks JavaScript syntax, uploads a Pages artifact, and verifies the published MIME type and byte-for-byte match with the sources. GitHub Pages must be configured once under **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### Architecture

- The main plugin owns Simkl AUTH V2 and all access/refresh tokens.
- Watchlist uses a narrow internal API bridge exposed by the main plugin. It provides connection status, Sync API requests, and authenticated title Search; it does not expose tokens.
- History Extractor works independently of Simkl and only reads Lampa data.
- There is no server-side token broker in this project. It is not part of the current architecture or an installation dependency.