# ByLampa ↔ Simkl

A public ByLampa plugin for synchronizing playback state with Simkl.

The project is being developed incrementally. The current implementation sends playback progress from ByLampa to Simkl. Importing Simkl history and resumable progress back into ByLampa is a separate next stage and is not implemented yet.

## Current status

| Component | Status |
|---|---|
| Main plugin | v0.2.13; renamed to **ByLampa ↔ Simkl**, with a persistent DEBUG switch |
| ByLampa → Simkl | Working outbound scrobbling, confirmed on a real ByLampa build and Simkl account |
| AUTH V2 Device/PIN | Implemented; a public AUTH V2 `client_id` is required |
| Remember authorization | Optional refresh-token persistence; off by default |
| Simkl → ByLampa | Not implemented; first step is to inspect the real Lampa history data model |
| Separate Timeline Diagnostics plugin | Planned as an independent tool; not part of the main plugin |
| Token broker | Possible future architecture direction only; not implemented |

## Verified behavior

On 2026-12-22, the project owner confirmed on a real ByLampa installation and Simkl account that v0.2.12:
- retained the Simkl connection across a full ByLampa restart when **Запоминать авторизацию на этом устройстве** was enabled;
- restored authorization automatically after restart;
- correctly changed the Simkl watched status after playback.

The same integration stage handles playback start, pause and stop/completion events. Simkl's API write cooldown is respected; the plugin does not send periodic heartbeat requests.

Earlier runtime testing also confirmed correct series identification, HTML5 playback-position capture, and automatic episode transitions. The plugin retains the last valid video position because ByLampa may reset the video element before emitting `player.destroy`.

## Installation

Use this stable GitHub Pages URL in ByLampa:

`https://twoulted5-netizen.github.io/bylampa-simkl/ByLampa-Simkl.js`

1. Open **Settings → Extensions → Add plugin** in ByLampa/Lampa (wording may differ between builds).
2. Paste the URL above and confirm.
3. Restart the application.
4. Open the **ByLampa ↔ Simkl** settings section.

The URL and filename are intended to remain stable across releases. New versions are published to the same URL. GitHub Pages must be configured once with **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Simkl setup

1. Register an application in [Simkl Developer Settings](https://simkl.com/settings/developer/).
2. Choose **TV, devices & command line** for Device/PIN authorization.
3. Enter its public AUTH V2 `client_id` in the plugin settings.
4. Use **Подключить Simkl** and approve the connection at `simkl.com/pin`.
5. Enable **Отправлять прогресс в Simkl**.

AUTH V1 client IDs are not accepted by AUTH V2. The application does not need a client secret. The plugin requests `media:read media:write`.

## Authorization storage and security

By default, user tokens are kept in JavaScript memory. The optional setting **Запоминать авторизацию на этом устройстве** allows the plugin to persist only the AUTH V2 refresh token in Lampa Storage and restore the connection after a restart. The short-lived access token is refreshed when needed and is not persisted.

This is a convenience option, not isolated secure storage: other JavaScript executing in the same ByLampa page may be able to read data in Lampa Storage. Keep the option disabled on shared or untrusted devices. Disabling it removes the stored refresh token; disconnecting Simkl also removes the local copy and attempts token revocation.

### Possible future token broker

A server-side token broker is a possible future direction for improving token custody: the plugin would not need to retain long-lived refresh tokens in browser-accessible storage, and token refresh/revocation could be handled by a separately secured service. This is an architectural intention only. There is no broker, server-side token storage, or broker dependency in the current project; its trust model and operational requirements would need to be designed before implementation.

## DEBUG logging

**DEBUG — подробный журнал** is enabled by default.

When enabled, the plugin records routine `INFO` and `DEBUG` events, including player lifecycle, sampled video events, and successful Simkl actions. `timeupdate` events are sampled at 15-second intervals.

When DEBUG is disabled, routine `INFO` and `DEBUG` entries are not written. `WARN` and `ERROR` entries continue to be recorded so authorization, network/API failures and runtime errors remain visible.

The journal is stored locally in Lampa Storage and limited to 600 entries. Use **Экспортировать журнал** to download a JSON file or **Очистить журнал** to remove stored entries. Stream URLs and common token/authorization fields are redacted before log data is stored or exported. The plugin never logs the Device Code or user tokens.

## Scrobbling behavior

The plugin sends events on actual playback actions: `play`, `pause`, player close/stop and valid `ended` events. It does not send periodic progress heartbeats. Seek events update the local position used by the next playback action.

Requests are serialized and spaced by at least 21 seconds to avoid Simkl's per-user 20-second scrobble lock. Pending actions for the same playback session are coalesced. Simkl marks an item watched when the stop request reaches the configured threshold (80% by default); below that threshold, it saves a resumable position.

## Timeline research and reverse synchronization

Before implementing Simkl → ByLampa, the project will collect actual Lampa timeline/history data and inspect how entries are represented, identified and persisted. This collection will live in a separate diagnostic plugin rather than expanding the main integration plugin. No write-back to Lampa's history will be attempted until the data model and supported interfaces are understood.

## Repository layout

- `ByLampa-Simkl.js` — main plugin source: Simkl AUTH V2, outbound scrobbling and configurable DEBUG logging.
- `README.md` — project status, installation and behavior.
- `.github/workflows/deploy-pages.yml` — publishes the plugin to GitHub Pages and verifies the published bytes and JavaScript MIME type.
