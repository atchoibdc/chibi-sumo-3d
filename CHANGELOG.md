# Changelog

## 1.0.0 – Production readiness

### Added
- Roster **slider** on the home screen (replaces the card grid): touch swipe, mouse drag, arrow keys, prev/next
  buttons, position counter and status dots (green = in squad, gold = champion).
- Loading screen with progress while fighter models download.
- Friendly fallback screens for missing WebGL, WebGL context loss and repeated runtime errors; global error handler.
- Adaptive graphics tiers (`high` / `medium` / `low`), `?quality=` override and automatic FPS-based downgrade.
- Unit tests (Vitest), ESLint, and a headless Playwright smoke test; the Pages deploy is gated on all of them.
- Open Graph / Twitter tags, canonical URL, theme colour and a dedicated 404 page.
- Self-hosted fonts (Outfit, Yuji Boku) instead of Google Fonts.
- Accessibility: ARIA labels, keyboard support for roster cards, focus outlines, reduced-motion support, live regions.
- Persistent sound on/off preference.
- README, LICENSE, CHANGELOG.

### Changed
- Build output splits Three.js into its own chunk; confetti is loaded on demand.
- Production build meshopt-compresses GLB geometry (≈ 8.4 MB → ≈ 5.7 MB).
- Model files use normal HTTP caching instead of `no-cache`.
- Landing screen uses inline toasts instead of `alert()` dialogs.

### Fixed
- Picking a champion when the squad was full no longer leaves the champion out of the match.
- Benching the champion hands the title to the first remaining fighter.
