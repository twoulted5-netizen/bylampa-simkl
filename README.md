# ByLampa ↔ Simkl

A community project to integrate ByLampa with Simkl.

The intended end state is a portable public plugin with bidirectional synchronization:
- ByLampa playback state and progress → Simkl;
- Simkl watched history and resumable progress → ByLampa;
- a user-configurable watched-completion threshold (default: 80%).

Development is incremental. The repository currently contains only the diagnostic plugin used to inspect real ByLampa player events and metadata. It does **not** synchronize with Simkl and does not request Simkl credentials.

## Current status

| Component | Status |
|---|---|
| Diagnostic plugin | v0.1.6; metadata and runtime version aligned |
| ByLampa → Simkl scrobbling | Not implemented |
| Simkl → ByLampa history/progress | Not implemented |
| Simkl authentication | Not implemented |
| Configurable completion threshold | Planned; default 80% |

The v0.1.1/v0.1.2 builds were exercised in a real ByLampa installation. v0.1.2 confirmed HTML5 playback position tracking and URL redaction. v0.1.3 adds safe metadata from the active Lampa activity/movie card and a final video-state snapshot at `player.destroy`. Runtime logs then showed that ByLampa may reset the HTML5 video element before the destroy callback reads it (`currentTime: 0`, `readyState: 0`). v0.1.4 retained the latest valid position observed from video events, but review identified an edge case where a reset `currentTime: 0` with a still-valid `readyState` could overwrite that value during destroy. v0.1.5 no longer promotes the destroy-time read into the last-observed state and also captures `seeking`/`seeked` events. v0.1.6 aligns the `@version` metadata with the runtime `VERSION` constant (both are 0.1.6). `final_video_state` remains the instantaneous read at destroy and can be reset. `last_observed_video_state` is the latest valid position received from actual video events. `last_known_playdata.timeline` is only a snapshot taken at player start/ready; it is not updated from every `video.timeupdate` and must not be treated as the final playback position. v0.1.6 needs a runtime re-test.

## Stable installation URL

Keep this permanent URL in Lampa across releases:

https://cdn.jsdelivr.net/gh/twoulted5-netizen/bylampa-simkl@main/ByLampa-Simkl-Diagnostic.js

The URL tracks the `main` branch. New plugin versions are published to the same file, so the installed URL remains unchanged. A GitHub Actions workflow automatically purges this exact jsDelivr cache entry whenever `ByLampa-Simkl-Diagnostic.js` changes on `main`, avoiding the CDN branch-cache delay. Lampa loads the installed URL again when the application starts.

## Install the diagnostic plugin

1. Copy this plugin URL (CDN): https://cdn.jsdelivr.net/gh/twoulted5-netizen/bylampa-simkl@main/ByLampa-Simkl-Diagnostic.js
2. In ByLampa/Lampa, open **Settings → Extensions → Add plugin** (wording may differ between builds).
3. Paste the URL and confirm.
4. Restart the application.
5. The plugin writes **ByLampa ↔ Simkl** into its installed-extension record. The diagnostic settings section is **ByLampa ↔ Simkl**.

## Collect diagnostic logs

1. Start a movie, let it play for a while, pause, then exit the player.
2. Repeat with one episode of a TV series.
3. Open **ByLampa ↔ Simkl — диагностика → Экспортировать журнал**.
4. Send the exported JSON files to the project maintainer for analysis.

Logs are stored locally using Lampa storage, with a maximum of 600 entries. Frequent `timeupdate` events are sampled at 15-second intervals.

The diagnostic plugin does not send data to any server. It makes no Simkl API calls and needs no Simkl Client ID or token. Stream URLs are not collected from quality maps; strings containing URLs and common token/authorization fields are redacted. On upgrade, previously stored log entries are sanitized before being retained or exported.

## Repository layout

- `ByLampa-Simkl-Diagnostic.js` — current diagnostic plugin.
- `README.md` — project overview and installation instructions.

Architecture and implementation notes will be added as the integration is developed and validated.
