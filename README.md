# tinukMurai! • 3D Chibi Sumo Battle Royale

A browser-based 3D spectator game. Draft a stable of chibi sumo wrestlers, pick a champion to root for, and watch
the AI fighters shove each other off a crumbling Dohyo that shrinks with every knockout.

Built with [Three.js](https://threejs.org/) and [Vite](https://vite.dev/). Fighters are Unity-authored `.glb` models
with a procedural fallback.

**Play:** https://atchoibdc.github.io/chibi-sumo-3d/

## Features

- Swipeable roster slider (touch, mouse drag, arrow keys and buttons) with per-fighter stats
- Pick 2–10 fighters and a champion; fully autonomous AI brawl with physics, ring shrinking and slow-mo camera modes
- Adaptive graphics: auto-detects device capability and drops quality if the frame rate is poor
- Loading screen, WebGL/context-loss fallbacks and a global error handler
- Accessibility: keyboard navigable, ARIA labels, focus styles, reduced-motion support, persistent mute

## Getting started

```bash
npm install
npm run dev        # local dev server
npm run build      # production build into dist/
npm run preview    # serve the production build
```

Requires Node.js 20+ (CI uses 22).

## Quality checks

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint over source, tests and scripts |
| `npm test` | Vitest unit tests (physics, AI, roster/manifest integrity, squad rules, quality tiers) |
| `npm run test:smoke` | Headless Chromium smoke test against the production build (desktop and mobile viewports) |
| `npm run check` | All of the above plus a build |

The first time you run the smoke test locally, install the browser with `npx playwright install chromium`.

## Graphics quality

Quality is chosen automatically (`high`, `medium`, `low`) from the device. Force a tier with a query string, e.g.
`?quality=low`. If the frame rate stays under ~38 FPS the game steps down a tier on its own.

## Adding characters

See [`public/models/README.md`](public/models/README.md). Export a `.glb` into `public/models/`, add an entry in
`public/models/manifest.json`, and reference its id as `modelId` in `src/roster.js`. Fighters without a model render
with the default model / procedural body.

GLB files in `public/models/` stay exactly as exported. The production build compresses the geometry of the copies in
`dist/models/` with meshopt (see `scripts/optimize-models.mjs`), roughly a third smaller.

## Deployment

Pushes to `main` run `.github/workflows/deploy.yml`: lint → unit tests → build → headless smoke test → deploy to
GitHub Pages. Pull requests run the same checks without deploying.

One-time setup: in the repository settings, go to **Pages** and set **Source** to **GitHub Actions**.

If you move the site to another URL, update the canonical/Open Graph URLs in `index.html` and `public/404.html`.

## License

Code is MIT licensed (see [LICENSE](LICENSE)). Character models, textures and portraits in `public/models/` are
original artwork and are not covered by that license.
