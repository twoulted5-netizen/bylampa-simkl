# Lampa Sync

A single Lampa plugin integrating Simkl AUTH V2, playback scrobbling and bidirectional Watchlist synchronization with Lampa Watch Later.

**Status:** 0.1.0-alpha.5 — private single-user alpha. The plugin is published on GitHub Pages; real-device Lampa validation is not yet complete.

## Scope

- One active provider: Simkl.
- One installable bundle: Lampa-Sync.js.
- AUTH V2 Device Authorization, optional remembered refresh token, account-tier and daily API-quota display. The quota is read from existing AUTH V2 response headers; no polling request is made.
- Playback scrobbling with a configurable 50–100% completion threshold (default 80%).
- Optional automatic addition of newly played shows to Simkl Watching, independent of playback-progress scrobbling.
- Simkl status button on Lampa detail cards, all supported statuses for the resolved collection.
- Simkl Plan to Watch → Lampa Watch Later and Lampa Watch Later → Simkl Plan to Watch.
- One-time migration of the current user's authorization, settings, cache, links and checkpoints into lampa_sync_* keys.

There is no client-side multi-provider mode. Trakt and server-side broker functionality are not part of this release. History/rating sync are not implemented.

## Installation

The old bylampa-simkl install URLs are retired at cutover. The new installation address is:

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js

The plugin is published at this URL. This remains a private alpha; do not treat it as a stable release until validation on the live Lampa client is complete.

## Development

Requirements: Node.js 22+ and npm.

    npm ci
    npm run check

npm run check runs the unit/contract/regression suite, builds dist/Lampa-Sync.js, checks bundle syntax and verifies package.json as the single source for Runtime, Simkl app-version and plugin metadata.

History extraction is retained only as a developer utility under tools/history-extractor.dev.js. It is not included in the installable bundle or Pages publication.

## Breaking-change policy

This is currently a single-user project. There are no compatibility shims, aliases, old plugin IDs or dual-publish window. Existing user state is preserved through one-time storage migration; old plugin code and install URLs are not preserved.

See ARCHITECTURE.md and docs/legacy-identifier-map.md for implementation and migration details.

## Versioning and releases

package.json is the single source of truth for the plugin version. Before opening a PR that changes plugin code, build scripts, or the Pages deployment workflow, run npm run release:alpha once and commit both package.json and package-lock.json. This advances the alpha prerelease (for example, 0.1.0-alpha.2 to 0.1.0-alpha.3). Runtime display, Simkl app-version, and the generated plugin header all read this value. PR CI rejects deployable changes unless the version is greater than the base branch; Pages verifies the downloaded bundle against the version in package.json. Do not edit version strings in source files or workflows.