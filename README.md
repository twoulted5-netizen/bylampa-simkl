# Lampa Sync

A single Lampa plugin integrating Simkl AUTH V2, playback scrobbling and bidirectional Watchlist synchronization with Lampa Watch Later.

**Status:** 3.0.0-alpha.1 — private single-user alpha. It has not yet been published or installed as the live replacement.

## Scope

- One active provider: Simkl.
- One installable bundle: Lampa-Sync.js.
- AUTH V2 Device Authorization, optional remembered refresh token and account-tier display.
- Playback scrobbling with a configurable 50–100% completion threshold (default 80%).
- Simkl status button on Lampa detail cards, all supported statuses for the resolved collection.
- Simkl Plan to Watch → Lampa Watch Later and Lampa Watch Later → Simkl Plan to Watch.
- One-time migration of the current user's authorization, settings, cache, links and checkpoints into lampa_sync_* keys.

There is no client-side multi-provider mode. Trakt and server-side broker functionality are not part of this release. History/rating sync are not implemented.

## Installation

The old bylampa-simkl install URLs are retired at cutover. The new installation address is:

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js

This URL becomes active after the GitHub repository is renamed to lampa-sync and GitHub Pages is deployed. Until that cutover is complete, this alpha is not a public installation.

## Development

Requirements: Node.js 22+ and npm.

    npm ci
    npm run check

npm run check runs 55+ unit/contract/regression tests, builds dist/Lampa-Sync.js, checks bundle syntax and verifies the Lampa metadata header version against Runtime/package version.

History extraction is retained only as a developer utility under tools/history-extractor.dev.js. It is not included in the installable bundle or Pages publication.

## Breaking-change policy

This is currently a single-user project. There are no compatibility shims, aliases, old plugin IDs or dual-publish window. Existing user state is preserved through one-time storage migration; old plugin code and install URLs are not preserved.

See ARCHITECTURE.md and docs/legacy-identifier-map.md for implementation and migration details.