# ByLampa ↔ Simkl

A community project to integrate ByLampa with Simkl.

The intended end state is a portable public plugin with bidirectional synchronization:
- ByLampa playback state and progress → Simkl;
- Simkl watched history and resumable progress → ByLampa;
- a user-configurable watched-completion threshold (default: 80%).

Development is incremental. The repository contains the ByLampa plugin with diagnostic capture and the first working integration stage, ByLampa → Simkl scrobbling. Simkl AUTH V2 Device/PIN authentication is implemented; no client secret is required. The reverse direction (Simkl → ByLampa) is not implemented yet.

## Current status

| Component | Status |
|---|---|
| ByLampa plugin | v0.2.12; optional persistent AUTH V2 refresh-token storage and automatic restore after restart |
| ByLampa → Simkl scrobbling | Real-account start, pause response and completion observed; start coalescing awaits re-test |
| Simkl → ByLampa history/progress | Not implemented |
| Simkl AUTH V2 Device/PIN authentication | Implemented; requires a V2 client_id |
| Configurable completion threshold | Implemented; default 80% |

Runtime testing confirmed correct series identification, HTML5 playback position capture and automatic episode transition. v0.1.6 demonstrated that ByLampa resets the video element before `player.destroy`, while the plugin retains the last valid position in `last_observed_video_state`. A full S02E17 → S02E18 transition was captured; the previous episode reached 100%, and the next episode was identified separately.

v0.2.1 added the first outbound integration stage with Simkl AUTH V2 Device/PIN authorization (`media:read media:write`), token refresh, and `/scrobble/start`, `/pause` and `/stop` on player events. v0.2.2 changes token handling to match Simkl's browser-client security guidance: access and refresh tokens now exist only in JavaScript memory, never in Lampa Storage. The access token is refreshed while the application remains open; after a full ByLampa restart the user must approve a new Device/PIN connection. If upgrading from v0.2.1, any old token record is migrated into memory once and removed from Lampa Storage.

v0.2.2 also enforces a 21-second minimum between scrobble writes to avoid Simkl's 20-second per-user lock. v0.2.6 introduced a version-independent runtime guard and delayed initialization. v0.2.7 called both `removeComponent()` and `removeParams()` before registering current parameters; in the inspected ByLampa implementation, `removeComponent()` already deletes the component and its parameter list, so the extra call is redundant. v0.2.8 changed action controls to triggers, but the inspected ByLampa implementation supports `button` controls as static rows. v0.2.9 registers settings under a fresh component ID (`bylampa_simkl_diag_v029`), removes the legacy ID, and records a sanitized snapshot of the registered parameters. v0.2.10 replaces the transient AUTH V2 device-code notification with a persistent modal that keeps the user code and verification URL visible, offers copy actions for both, can open the verification page, and remains open until authorization, expiration, or explicit cancellation. v0.2.11 delays queued `/scrobble/start` requests for up to three seconds and coalesces repeated starts, allowing ByLampa's initial play/pause/play sequence during saved-timeline restoration to settle before a start consumes Simkl's 21-second write slot. The queue scheduler now recalculates its timer when an action is updated, so a later pause or stop is not held behind a stale start timer. Successful scrobble logs now record both the requested action and Simkl's response action. v0.2.12 adds an opt-in “remember authorization on this device” setting. When enabled, only the long-lived Simkl AUTH V2 refresh token is stored in Lampa Storage; the short-lived access token is renewed automatically after startup. The setting is off by default, and the UI explicitly warns that other JavaScript running in the same ByLampa page can read the stored token. Disabling the setting deletes the saved refresh token; disconnecting Simkl also attempts to revoke it and always removes the local copy. This isolates the current settings definition from stale registrations under the old ID; it is a diagnostic isolation change, not yet confirmed on a live ByLampa instance. v0.2.5 had already replaced the Client ID field with Lampa's built-in `Lampa.Input.edit()` flow and added global error capture. v0.2.3 starts that cooldown when the HTTP scrobble request is actually sent, including after token refresh; disconnecting Simkl also disables scrobbling so no new calls are attempted. Pending actions for the same playback session are coalesced to the latest state; a confirmed pause is not followed by a redundant stop unless the watched threshold has been reached. A rate-limit response is retried once after the cooldown. There are no heartbeat requests. The Simkl completion threshold is configurable (default 80%). The plugin never logs the device code or user tokens.

The `final_video_state` remains the instantaneous read at destroy and can be reset. `last_observed_video_state` is the latest valid position received from actual video events. `last_known_playdata.timeline` is only a snapshot taken at player start/ready; it is not updated from every `video.timeupdate` and must not be treated as the final playback position. v0.2.0 needs a runtime re-test.

## Stable installation URL

Keep this permanent GitHub Pages URL in Lampa across releases:

https://twoulted5-netizen.github.io/bylampa-simkl/ByLampa-Simkl-Diagnostic.js

The URL is served by GitHub Pages with a JavaScript MIME type. New plugin versions are published to the same path, so the installed URL remains unchanged. The repository must have **Settings → Pages → Build and deployment → Source: GitHub Actions** enabled once; the deployment workflow downloads the source through the GitHub Contents API and publishes it as a static artifact without cloning the repository.

## Install the diagnostic plugin

1. Copy this plugin URL (GitHub Pages): https://twoulted5-netizen.github.io/bylampa-simkl/ByLampa-Simkl-Diagnostic.js
2. In ByLampa/Lampa, open **Settings → Extensions → Add plugin** (wording may differ between builds).
3. Paste the URL and confirm.
4. Restart the application.
5. After startup, the plugin registers a separate settings section named **ByLampa ↔ Simkl vX**.

## Collect diagnostic logs

1. Start a movie, let it play for a while, pause, then exit the player.
2. Repeat with one episode of a TV series.
3. Open **ByLampa ↔ Simkl — диагностика → Экспортировать журнал**.
4. Send the exported JSON files to the project maintainer for analysis.

Logs are stored locally using Lampa storage, with a maximum of 600 entries. Frequent `timeupdate` events are sampled at 15-second intervals.

The plugin sends playback events directly to `api.simkl.com` only when the user has connected Simkl AUTH V2 and enabled scrobbling. No intermediary server is used. Register a new AUTH V2 app at [Simkl Developer Settings](https://simkl.com/settings/developer/) and enter its public `client_id` in plugin settings. Choose `TV, devices & command line` when using Device/PIN exclusively. AUTH V1 client IDs are not accepted by AUTH V2. The app does not need a client secret. The plugin requests `media:read media:write`; the user approves the connection at `simkl.com/pin`.

The public `client_id` is stored as a normal setting and is safe to include in public source. The user access token and refresh token are kept in JavaScript memory only, not in Lampa Storage, files or diagnostic logs. This follows Simkl's guidance for browser apps without a backend; after fully restarting ByLampa, the user must authorize the Device/PIN connection again. Access tokens are refreshed in memory while ByLampa stays open.

The plugin sends scrobble events only on actual `play`, `pause`, player close/stop and valid `ended` events. It never sends periodic progress heartbeats. Seek events only update the local position used by the next player action. Requests are serialized and spaced by at least 21 seconds to avoid Simkl's per-user 20-second scrobble lock. Pending actions for the same playback session are coalesced. Simkl marks an item watched when `/scrobble/stop` reaches the configured threshold (80% by default); below that, it saves a resumable position.

Stream URLs are not collected from quality maps; strings containing URLs and common token/authorization fields are redacted. On upgrade, previously stored log entries are sanitized before being retained or exported.

## Repository layout

- `ByLampa-Simkl-Diagnostic.js` — plugin source: diagnostic capture, Simkl AUTH V2 and outbound scrobbling.
- `README.md` — project overview, status, installation and API behaviour.

Architecture and implementation notes will be added as the integration is developed and validated.
