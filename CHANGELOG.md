# Changelog

All notable changes to Kahawa Trail are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning is
[semver](https://semver.org/) and tracks the `expo.version` field in
`app.json` — every release tagged here ships an in-app "What's New"
card to users via `src/components/ChangelogModal.tsx`.

## [Unreleased]

## [1.0.0] — 2026-05-17

### Added
- Initial release of Kahawa Trail.
- Login flow against any Frappe / ERPNext instance with stored sid + CSRF token.
- Dashboard with greeting, today's bucket counts, pending pickups, drying
  status, open bookings, and recent activity lists.
- Harvest Log entry with cached harvester/block lookups and offline-tolerant
  network handling.
- Tractor Pickups with multi-block weighbridge entry, auto-submit when marked
  Weighed.
- Daily Moisture readings with per-table drop-curve visualization.
- Drying assignments view: occupancy heatmap, per-batch yield metrics,
  status filter.
- Bookings with grower picker, parchment-type chips (P1/P2/P3/PL/Mbuni/Naturals/
  Estate Cured), CAFE/RA certification toggles, and internal/outgrower flag.
- Outturn Statement read-only listing (parchment-in → output → loss).
- Coffee Payments with auto-detect of unpaid bucket balance per harvester.
- Reports: per-block cherry & cost summary, plus Coffee Dispatch Summary and
  Cherry-to-Clean Conversion via Frappe `query_report.run`.
- Drawer navigation with "What's New" and "How to Use" entry points.
- Updated styling and motion language mirrors Upande Harvest exactly.
- OTA-update prompt powered by `expo-updates` (configure project ID before
  shipping).
