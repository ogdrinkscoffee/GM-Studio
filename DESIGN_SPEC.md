# Design Specification — Grandmaster Studio (`GM-Studio`)

**Phase:** 0 (Visual Identity Freeze — Read-Only Extraction)
**Date:** 2026-12-25
**Rule:** Preserve this exact visual identity during the clean-room rewrite unless an explicit micro-upgrade is approved in `DECISIONS.md`.

---

## 1. Typography System

Self-hosted locally via `@fontsource-variable/*` (zero remote `fonts.googleapis.com` links):

| Role | CSS Token | Family Stack | Notes |
| --- | --- | --- | --- |
| Display / Headings | `--font-display` | `'Outfit Variable', 'Outfit', 'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif` | `letter-spacing: -0.02em; text-wrap: balance;` |
| Body / UI | `--font-sans` | `'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif` | `line-height: 1.5; font-feature-settings: "cv02", "cv03", "cv04", "cv11";` |
| Clocks / Eval / SAN / Mono | `--font-mono` | `'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` | `font-variant-numeric: tabular-nums lining-nums; font-variant-ligatures: none; font-feature-settings: "zero" 1;` |

---

## 2. Core Theme & Surface Tokens (`studio_charcoal` Default Dark)

Extracted verbatim from `/apps/web/src/index.css`:

| Token | Value | Role |
| --- | --- | --- |
| `--gm-bg` / `--bg-color` | `#161512` | Primary canvas background |
| `--gm-header` | `rgba(22, 21, 18, 0.94)` | Sticky top header bar |
| `--gm-card` | `#201F1C` | Primary elevated card / sidebar surface |
| `--gm-card-2` | `#262522` | Secondary raised control / bone surface |
| `--gm-border` | `rgba(255, 255, 255, 0.06)` | Hairline structural border |
| `--gm-accent` | `#4E78C9` | Primary interactive accent |
| `--gm-accent-2` | `#2E3543` | Tonal secondary accent container |
| `--gm-accent-text` | `#FFFFFF` | Foreground on accent fill |
| `--gm-text` | `#E6E4DF` | Primary body/heading text |
| `--gm-text-2` | `#9E9B93` | Secondary descriptive text |
| `--gm-muted` | `#6E6B64` | Muted labels / scrollbar hover |
| `--gm-hover` | `rgba(255, 255, 255, 0.05)` | Subtle row/control hover state |

**Light Mode Boot Defaults (`prefers-color-scheme: light`):**
`--gm-bg: #F3F1EC`, `--gm-card: #FFFFFF`, `--gm-card-2: #E9E6DF`, `--gm-border: rgba(15, 23, 42, 0.1)`, `--gm-text: #1B1A17`, `--gm-accent: #3B66B8`.

**Matte M3 Restraint Rule:** Under `:root[data-theme='lichess_obsidian']` and `:root[data-theme='studio_charcoal']`, thick 3D extrusions and specular sheen overlays are flattened to `box-shadow: 0 1px 2px rgba(0, 0, 0, 0.24)` on `.gm-panel` and crisp `120ms cubic-bezier(0.2, 0, 0, 1)` micro-press (`scale(0.985)`) feedback.

---

## 3. Board Tokens, Proportions & Themes

### Default Square & Coordinate Tokens
| Token | Value |
| --- | --- |
| `--square-light` | `#f0d9b5` |
| `--square-dark` | `#b58863` |
| `--square-selected` | `rgba(214, 165, 79, 0.85)` |
| `--square-last-move` | `rgba(228, 184, 92, 0.45)` |
| `--coord-light` | `#b58863` |
| `--coord-dark` | `#f0d9b5` |
| Premove light / dark | `#991b1b` / `#7f1d1d` |

### Theme Catalog (`/apps/web/src/theme/themes.ts`)
- **15 Classic Color Boards:** `emerald`, `wood` (Walnut), `obsidian`, `abyssal_slate`, `slate`, `glass`, `marble`, `crimson`, `ocean`, `desert` (Sahara), `forest` (Evergreen), `sunset`, `amethyst`, `mocha`, `monochrome`.
- **Signature Framed Boards (with SVG ornaments & perimeter rails):** Including `sig_neo` (Arena), `sig_modern` (Electric conduit chassis with `solar` and `tesla` palettes + standard/inverted variants), plus 14 additional signature skins.
- **Bezel & Frame Geometry:** `--bezel-pad: 4.6%`, `--sig-radius: 10px`, recessed well `border-radius: 5px`, bezel coordinate font `clamp(7px, 1.35vw, 9.5px)` uppercase monospace.
- **Piece Dragging Optimization:** `.chess-board-dragging` strips `filter`, `transition`, `box-shadow`, and `backdrop-filter` across squares/pieces/frame during active pointer drag.

---

## 4. Radii, Depth, Motion & Reduced-Motion Contract

- **Boot / Panel Radii:** `12px` top bar, `14px` cards/bones, `10px` board chassis, `5px` board well, `9999px` scrollbars & orbs.
- **Motion Curves:**
  - `--gm-spring: cubic-bezier(0.34, 1.56, 0.64, 1)`
  - `--gm-ease-out: cubic-bezier(0.16, 1, 0.3, 1)`
  - Piece settle/glide: `100ms cubic-bezier(0.2, 0, 0, 1)` (`transform: translate3d(...) scale(...)` only)
  - Modal reveal: `180ms cubic-bezier(0.16, 1, 0.3, 1)`
  - Move impact ripple/burst: `320ms` subtle / `420ms` arcade
- **Accessibility Overrides:**
  - `@media (prefers-reduced-motion: reduce)` disables all piece, impact, ornament, conduit, capture-ring, and 3D hover animations (`animation: none !important; transition: none !important;`).
  - `@media (prefers-reduced-transparency: reduce)` disables all `backdrop-filter` blurs and forces solid header/backdrop fills.
  - Visible `:focus-visible` ring: `outline: 2px solid color-mix(in srgb, var(--gm-accent) 78%, #fff 22%); outline-offset: 3px;`.

---

## 5. Responsive Layout & Breakpoints (`/apps/web/src/hooks/useViewportTier.ts`)

| Tier | Width Rule | Shell Geometry | Vertical Chrome Reserve (`computeLockedBoardOffsetPx`) |
| --- | --- | --- | --- |
| `phone` | `< 768px` | Isolated `100dvh` board workspace + bottom action bar | `274px` base (`-8px` no plating, `+30px` eval bar, `+52px` banner) |
| `tablet` | `768px–1199px` | Compact `72px` vertical rail + split workspace | Landscape: `154px`; Portrait: `336px` (`h < 920`) / `366px` (`h >= 920`) |
| `desktop` | `>= 1200px` | Collapsible `240px` primary sidebar + `1440px` max studio container | `210px` |

---

## 6. Navigation & Screen Inventory

Primary shell tabs & key views:
- **Home / Dashboard:** `HomeView.tsx`, `DashboardView.tsx`, `Achievements.tsx`, `GlobalSearch.tsx`
- **Play:** `PlayView.tsx` (`PlayDesktopView.tsx`, `PlayTabletView.tsx`, `PlayMobileView.tsx`, `PlayStudioParts.tsx`), `VariantsView.tsx`, `CustomVariantStudio.tsx`, `TournamentView.tsx`, `EngineMatch.tsx`, `BotRosterModal.tsx`
- **Puzzles:** `PuzzlesView.tsx`, `PuzzleBattleView.tsx`, `VisionTrainer.tsx`, `SoloChessView.tsx`
- **Learn / Coach:** `CoachView.tsx`, `OpeningTrainer.tsx`, `TrapTrainer.tsx`, `GuessTheMoveView.tsx`, `EndgameDrills.tsx`, `StudiesView.tsx`, `CoursesView.tsx`
- **Analyze:** `GameReviewView.tsx`, `AnalysisBoard.tsx`, `BlunderBusterView.tsx`, `Scouting360View.tsx`, `BatchAnalyzerView.tsx`, `BoardEditor.tsx`, `PositionEditor.tsx`
- **Modals & Overlays:** `SettingsModal.tsx`, `BoardVariantModal.tsx`, `ImportPgnModal.tsx`, `OnlineGamesModal.tsx`, `AuthModal.tsx`, `KeyboardShortcutsModal.tsx`, `LegalModal.tsx`, `AndroidUpdateBanner.tsx`, `CookieConsentBanner.tsx`

---

## 7. Baseline Visual Snapshots Status

- **Automated Playwright screenshots (desktop + mobile):** **`Unverified`** (`playwright` is not installed in this container).
- **Existing mobile reference image on disk:** `/public/assets/aistudio/Screenshot_20261225_152713_Chrome_c3a0af6f.jpg` (Hexapawn 3×3 mobile viewport reference).
