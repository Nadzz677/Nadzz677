# Retro GitHub Profile README Design — `Nadzz677`

## Intent & Aesthetic
Transform `github.com/Nadzz677` into a cohesive dark pixel-art profile inspired by the GitSkins retro README reference:
- **Palette:** Midnight navy wall (`#0c1524`), deep slate card (`#0e1621`), subtle panel border (`#1e2d40`), terminal green accent (`#4ade80`), crisp ice-white text (`#eef2f7`), muted slate metadata (`#8b9bb4`), electric blue pixel icon (`#2563eb` / `#60a5fa`).
- **Typography:** Crisp monospace / pixel-block glyphs (custom pixel bitmap font paths for the nameplate and big stat numerals so they render identically on every OS and GitHub image proxy without relying on system fonts).

## Architecture (Approach A — Custom SVG Pack + Auto-Update Action)
Because GitHub strips `<script>` and external CSS from Markdown READMEs, every visual block is a **self-contained SVG** committed inside `assets/` and refreshed daily by a GitHub Action:

1. **`assets/hero.svg` (860 × 320)** — Cozy night-room pixel-art scene:
   - Rainy/starry night window with moon & clouds on the left
   - Framed pixel sign above the desk displaying **`NADZZ67`**
   - Glowing retro monitor scrolling the **latest real commits** across `Nadzz677`'s repos
   - Warm desk lamp, steaming coffee mug, desk, chair, potted pixel plant
   - Analog wall clock, bookshelf with colorful spines, 3 glowing pixel trophies, and a sleeping orange cat with animated floating `Z`
   - Subtle retro footer tag (`nadzz677.github.io` / `retro readme`)
2. **`assets/about.svg` (860 × 178)** — Terminal-style About card:
   - `> ABOUT` green prompt
   - Bold `Nadzz67` display heading
   - Real bio (`small passionate person working on fun & random projects. Connect with me by Linkedin link below!`)
   - Live metadata row (`@Nadzz677 · he/him · 1 follower · 14 repositories · LinkedIn`)
   - Framed **28×28 crisp pixel-art avatar** generated from `Nadzz677`'s real GitHub profile picture (`scripts/avatar-pixels.json`)
3. **`assets/stats.svg` (860 × 104)** — Retro stats strip:
   - Custom pixel-bitmap numerals for `COMMITS` (last year / fallback from public events + config), `PULL REQS`, `STARS`, and `BEST STREAK`
4. **`assets/repo-<name>.svg` (420 × 140 each, 6 cards)** — 2-column clickable grid in `README.md`:
   - `SubRadar` (TypeScript)
   - `Splitfair` (TypeScript)
   - `BurnerQR-Studio` (Svelte)
   - `EXIF-Stripper` (TypeScript)
   - `STOA` (TypeScript)
   - `ive-fan-app` (TypeScript)
   - Each card has a **unique pixel-art blue icon** (radar, split scales, QR matrix, shield/camera, classical column, music sparkle), description, green star count, and crisp language badge.

## Auto-Update Workflow
- `.github/workflows/update-readme.yml` runs on schedule (`0 0 * * *` daily UTC), on manual `workflow_dispatch`, and on push to `scripts/**` or `profile.config.json`.
- Uses Node.js 24 built-in `fetch` with zero npm dependencies.
- Queries public GitHub REST API (and GraphQL when `GITHUB_TOKEN` is available in Actions for exact contribution count & best streak!).
- All SVG text is strictly XML-escaped before interpolation to prevent SVG/XSS injection.
- Gracefully preserves existing values or falls back to `profile.config.json` defaults if the API rate-limits.

## Verification
- Generate all SVGs locally with real GitHub API data.
- Build a standalone `preview.html` (gitignored or kept in `docs/` for local checking) styled with GitHub Dark theme width so we can visually inspect every SVG in a real browser.
- Run a quick security check covering XML escaping, workflow permissions (`contents: write` only), and no hardcoded secrets.
