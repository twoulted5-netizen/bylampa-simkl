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
| Diagnostic plugin | v0.1.1; ready for runtime testing |
| ByLampa → Simkl scrobbling | Not implemented |
| Simkl → ByLampa history/progress | Not implemented |
| Simkl authentication | Not implemented |
| Configurable completion threshold | Planned; default 80% |

The diagnostic plugin v0.1.0 passed JavaScript syntax validation and a mocked Lampa event/storage test. v0.1.1 adds explicit plugin naming; real ByLampa runtime validation is still pending. It has not yet been validated in a real ByLampa installation.

## Install the diagnostic plugin

1. Copy this plugin URL (CDN): https://cdn.jsdelivr.net/gh/twoulted5-netizen/bylampa-simkl@main/ByLampa-Simkl-Diagnostic.js
2. In ByLampa/Lampa, open **Settings → Extensions → Add plugin** (wording may differ between builds).
3. Paste the URL and confirm.
4. Restart the application.
5. Open settings and find **ByLampa ↔ Simkl — диагностика**.

## Collect diagnostic logs

1. Start a movie, let it play for a while, pause, then exit the player.
2. Repeat with one episode of a TV series.
3. Open **ByLampa ↔ Simkl — диагностика → Экспортировать журнал**.
4. Send the exported JSON files to the project maintainer for analysis.

Logs are stored locally using Lampa storage, with a maximum of 600 entries. Frequent `timeupdate` events are sampled at 15-second intervals.

The diagnostic plugin does not send data to any server. It makes no Simkl API calls and needs no Simkl Client ID or token. Stream URLs and common token/authorization fields are deliberately excluded or redacted from diagnostic output.

## Repository layout

- `ByLampa-Simkl-Diagnostic.js` — current diagnostic plugin.
- `README.md` — project overview and installation instructions.

Architecture and implementation notes will be added as the integration is developed and validated.
