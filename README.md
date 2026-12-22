# ByLampa ↔ Simkl

A public ByLampa plugin for synchronizing playback state with Simkl.

The project is being developed incrementally. The current implementation sends playback progress from ByLampa to Simkl. Importing Simkl history and resumable progress back into ByLampa is a separate next stage and is not implemented yet.

## Current status

| Component | Status |
|---|---|
| Main plugin | v0.2.15-dev; AUTH V2, scrobbling and a narrow Sync API bridge for companion plugins |
| ByLampa → Simkl | Outbound scrobbling confirmed on a real ByLampa build and Simkl account |
| Simkl Watchlist plugin | v0.1.0-dev; separate card context-menu plugin for reading and changing Simkl statuses; runtime test pending |
| AUTH V2 Device/PIN | Implemented; a public AUTH V2 `client_id` is required |
| Remember authorization | Optional refresh-token persistence; off by default |
| Simkl → ByLampa | Not implemented; first step is to inspect the real Lampa history data model |
| Native History Extractor | v0.2.4; fixes movie-card crash in the final online last-episode statistics exports local history stores, Timeline from localStorage and IndexedDB reserve, CUB history per profile and bookmark caches |
| Token broker | Possible future architecture direction only; not implemented |

## Verified behavior

On 2026-12-22, the project owner confirmed on a real ByLampa installation and Simkl account that v0.2.12:
- retained the Simkl connection across a full ByLampa restart when **Запоминать авторизацию на этом устройстве** was enabled;
- restored authorization automatically after restart;
- correctly changed the Simkl watched status after playback.

The same integration stage handles playback start, pause and stop/completion events. Simkl's API write cooldown is respected; the plugin does not send periodic heartbeat requests.

Earlier runtime testing also confirmed correct series identification, HTML5 playback-position capture, and automatic episode transitions. The plugin retains the last valid video position because ByLampa may reset the video element before emitting `player.destroy`.

## Development split

During development, Simkl watchlist status management is kept in a separate plugin so it can be tested without changing the established scrobbling flow. The main plugin owns OAuth, tokens, refresh handling and the restricted Sync API bridge. The companion plugin uses `window.__bylampaSimkl.api` and does not store or handle tokens.

For testing this branch, install the development main plugin first, then the watchlist plugin:

- Main plugin development build: `https://raw.githubusercontent.com/twoulted5-netizen/bylampa-simkl/feature/separate-watchlist-plugin/ByLampa-Simkl.js`
- Separate watchlist plugin: `https://raw.githubusercontent.com/twoulted5-netizen/bylampa-simkl/feature/separate-watchlist-plugin/ByLampa-Simkl-Watchlist.js`

These temporary branch URLs do not replace the stable installation URL. After runtime validation, the two components are intended to be merged into one distributable plugin.

## Installation

### Main integration plugin

Use this stable GitHub Pages URL in ByLampa:

`https://twoulted5-netizen.github.io/bylampa-simkl/ByLampa-Simkl.js`

1. Open **Settings → Extensions → Add plugin** in ByLampa/Lampa (wording may differ between builds).
2. Paste the URL above and confirm.
3. Restart the application.
4. Open the **ByLampa ↔ Simkl** settings section.

### Native Lampa History Extractor

This read-only collector replaces the earlier Timeline Diagnostics export, which sampled only the active Timeline and was insufficient for resolving titles and profile boundaries.

Install or update it through the same stable URL:

`https://twoulted5-netizen.github.io/bylampa-simkl/ByLampa-Timeline-Diagnostics.js`

After installing and restarting, open **ByLampa History Extractor v0.2.4** and choose **Экспортировать данные истории Lampa (v0.2.4)**. It creates one JSON file containing:

- every `file_view` and `file_view_<profile_id>` store found in `localStorage` or the Lampa Storage IndexedDB reserve; standard and known profile-scoped keys are also probed directly when enumeration is unavailable;
- device-local `favorite`, `online_view`, `torrents_view`, `online_watched_last` and `online_last_balanser` stores, read through `Lampa.Storage.get()` so reserve values are included;
- the raw local `favorite` store even when CUB sync is enabled (it may be stale, but remains separate and labelled as device-local data);
- CUB `history/list` results for every known profile, using the profile header without changing the selected profile in the UI;
- per-profile CUB bookmark caches from `Lampa.Cache.getData('other', 'account_bookmarks_<profile_id>')`, including `history` and `viewed`;
- `online_watched_last` metadata joined to catalog cards using Lampa's `Utils.hash()` rule, including the last season/episode and selected provider/voice when present;
- `online_last_balanser` values joined by catalog card ID;
- a deduplicated matching index that retains all source labels while avoiding double-counting the same CUB card from both `history/list` and bookmark cache;
- card metadata and candidate matches between titles, Lampa's `Timeline.link()` card keys, legacy content hashes and stored progress records.

The export does not write to Lampa's viewing history or call `Lampa.Timeline.update()`. It does not export account tokens, email addresses or credentials. CUB history is fetched read-only; profile identity is supplied in the request header, so profiles are not switched in the UI.

The plugin URL and filename remain stable across releases. New versions are published to the same URL. GitHub Pages must be configured once with **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Simkl setup

1. Register an application in [Simkl Developer Settings](https://simkl.com/settings/developer/).
2. Choose **TV, devices & command line** for Device/PIN authorization.
3. Enter its public AUTH V2 `client_id` in the main plugin settings.
4. Use **Подключить Simkl** and approve the connection at `simkl.com/pin`.
5. Enable **Отправлять прогресс в Simkl**.

AUTH V1 client IDs are not accepted by AUTH V2. The application does not need a client secret. The plugin requests `media:read media:write`.

## Authorization storage and security

By default, user tokens are kept in JavaScript memory. The optional setting **Запоминать авторизацию на этом устройстве** allows the main plugin to persist only the AUTH V2 refresh token in Lampa Storage and restore the connection after a restart. The short-lived access token is refreshed when needed and is not persisted.

This is a convenience option, not isolated secure storage: other JavaScript executing in the same ByLampa page may be able to read data in Lampa Storage. Keep the option disabled on shared or untrusted devices. Disabling it removes the stored refresh token; disconnecting Simkl also removes the local copy and attempts token revocation.

### Possible future token broker

A server-side token broker is a possible future direction for improving token custody: the plugin would not need to retain long-lived refresh tokens in browser-accessible storage, and token refresh/revocation could be handled by a separately secured service. This is an architectural intention only. There is no broker, server-side token storage, or broker dependency in the current project; its trust model and operational requirements would need to be designed before implementation.

## DEBUG logging in the main plugin

**DEBUG — подробный журнал** is enabled by default.

When enabled, the main plugin records routine `INFO` and `DEBUG` events, including player lifecycle, sampled video events, and successful Simkl actions. `timeupdate` events are sampled at 15-second intervals.

When DEBUG is disabled, routine `INFO` and `DEBUG` entries are not written. `WARN` and `ERROR` entries continue to be recorded so authorization, network/API failures and runtime errors remain visible.

The journal is stored locally in Lampa Storage and limited to 600 entries. Use **Экспортировать журнал** to download a JSON file or **Очистить журнал** to remove stored entries. Stream URLs and common token/authorization fields are redacted before log data is stored or exported. The main plugin never logs the Device Code or user tokens.

## Scrobbling behavior

The main plugin sends events on actual playback actions: `play`, `pause`, player close/stop and valid `ended` events. It does not send periodic progress heartbeats. Seek events update the local position used by the next playback action.

Requests are serialized and spaced by at least 21 seconds to avoid Simkl's per-user 20-second scrobble lock. Pending actions for the same playback session are coalesced. Simkl marks an item watched when the stop request reaches the configured threshold (80% by default); below that threshold, it saves a resumable position.

## Timeline research and reverse synchronization

The reverse-sync investigation needs both the progress store and the metadata sources used by Lampa's History screen. The native History Extractor reads all discovered Timeline stores, local Favorite cards, CUB bookmark caches, CUB watch-history records and local online last-episode metadata for every known profile. It calculates candidate hashes with Lampa's own `Utils.hash()`, joins `online_watched_last` to cards, and reports matching progress records without counting the same card twice across the API and bookmark cache.

In the public Lampa source, Timeline uses `file_view` when `Account.Permit.sync` is false and `file_view_<profile_id>` when it is true. Records may be legacy numeric percentages or objects containing `percent`, `time`, `duration`, `profile`, `updated`, and optional `card`, `season`, `episode`. Separately, the History screen uses CUB `history/list` when account access is enabled and falls back to Favorite history cards when it is not. CUB bookmark caches are stored by profile in the IndexedDB cache under `account_bookmarks_<profile_id>`.

The export distinguishes account access enabled/disabled; Timeline sync enabled/disabled; shared device Timeline versus profile-scoped Timeline; CUB server history versus CUB bookmark cache versus device-local Favorite/online/torrent stores; and current versus non-current profiles. Local device data is exported even when CUB is active, because it may contain older history that is no longer shown by the active account. The target ByLampa runtime must still be checked against the first real export before the model is treated as verified.

No write-back to Lampa's history will be attempted until the exported data model and runtime behavior are confirmed.

## Repository layout

- `ByLampa-Simkl.js` — main plugin source: Simkl AUTH V2, outbound scrobbling, configurable DEBUG logging and the narrow companion-plugin API bridge.\n- `ByLampa-Simkl-Watchlist.js` — temporary standalone plugin for Simkl library statuses; intended to be merged into the main plugin after runtime validation.
- `ByLampa-Timeline-Diagnostics.js` — separate read-only Lampa Timeline collector.
- `README.md` — project status, installation and behavior.
- `.github/workflows/deploy-pages.yml` — publishes both plugins to GitHub Pages and verifies the published bytes and JavaScript MIME type.
