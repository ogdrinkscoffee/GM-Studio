# Forensic Audit — Grandmaster Studio (`GM-Studio`)

**Phase:** 0 (Read-Only Forensic Audit & Visual Baseline Freeze)
**Date:** 2026-12-25
**Application Source Edits:** None (hard stop pending `DECISIONS.md`)

---

## 1. Environment & Toolchain Inventory

| Tool | Status | Observed Detail |
| --- | --- | --- |
| `node`, `npm`, `npx`, `tsx` | PRESENT | Node.js/Vite Web runtime available |
| `cargo`, `rustc`, `wasm-pack` | MISSING | Rust crates (`crates/app-core`, `app-wasm`, `app-ffi`) cannot be built here — **Unverified** |
| `java`, `gradle`, `apkanalyzer`, `adb` | MISSING | Android APK/Gradle/16KB page-size checks cannot run here — **Unverified** |
| `playwright` | MISSING | Automated screenshot baseline & pixel diff cannot run here — **Unverified** |

**Manual Verification Commands (for local machines with missing toolchains):**
```bash
# Rust / WASM build & tests
cargo test --workspace
cargo build --release -p app-wasm --target wasm32-unknown-unknown

# Android APK build & inspection (16KB page alignment & size breakdown)
cd apps/android && ./gradlew assembleRelease
apkanalyzer apk summary app/build/outputs/apk/release/app-release.apk
readelf -l app/build/intermediates/stripped_native_libs/release/out/lib/arm64-v8a/*.so | grep LOAD

# Web build & Playwright visual baseline capture
npm run build
ls -lh apps/web/dist/assets/
npx playwright test --update-snapshots
```

---

## 2. Repository & Exact Byte Inventory

- **Workspace root:** `/` (`package.json`, `server.ts`, `Cargo.toml`, `bun.lock` still present on disk, `apps/`, `crates/`, `scripts/`, `public/`, `.env.example`, `eslint.config.mjs`).
- **`apps/web/dist/`:** Does **not** currently exist on disk (`Unverified` until production build).
- **`apps/web/src/components/`:** 62 entries.

### Static / Engine Assets (`apps/web/public/`)
| Path | Size | Notes / License |
| --- | --- | --- |
| `stockfish/` | `1.9M` | `stockfish-19-lite-single.wasm` (`1.8M`, Stockfish 19.0.1 single-thread lite), `.js` (`28K`), `COPYING.txt` (`35K`, **GPL-3.0**) |
| `fairy-stockfish/` | `1.7M` | `stockfish.wasm` (`1.6M`), `stockfish.js` (`63K`), `stockfish.worker.js` (`3.3K`), `worker.js` (`1.7K`), `AUTHORS` (`4.9K`), `Copying.txt` (`35K`, **GPL-3.0**) |
| `fairy-stockfish-mv/` | `675K` | `stockfish.wasm` (`546K`, HCE 7 variants), `stockfish-mv.js` (`95K`), `Copying.txt` (`35K`, **GPL-3.0**) |
| `pwa-512x512.png` | `255K` | PWA icon |
| `pwa-maskable-512x512.png` | `172K` | Maskable PWA icon |
| `brand-logo.png` | `67K` | Brand logo |
| `pwa-192x192.png` | `39K` | PWA icon |
| `apple-touch-icon.png` | `34K` | iOS icon |
| `icon.svg` | `2.0K` | Vector icon |
| `manifest.json` | `1.0K` | 830 bytes |

### Bundled Datasets & Engine Code (`apps/web/src/engine/` & `crates/app-core/src/`)
| Path | Exact Size | Count / Role |
| --- | --- | --- |
| `apps/web/src/engine/puzzleBank.ts` | `388,484` bytes (`14,526` lines) | **1,000** Lichess tactical/endgame puzzles (JSON array) |
| `apps/web/src/engine/puzzleBankExtra.ts` | `209,509` bytes (`8,066` lines) | **620** extended tactical/endgame puzzles (JSON array) |
| `apps/web/src/engine/openings.ts` | `24,735` bytes (`402` lines) | **189** `eco:` entries + remote Lichess explorer fallback |
| `apps/web/src/engine/engineClient.ts` | `58,027` bytes (`1,679` lines) | Unified engine router / worker lane pool |
| `apps/web/src/engine/fairyStockfishClient.ts` | `21,365` bytes (`663` lines) | Fairy-Stockfish WASM/MV client |
| `apps/web/src/engine/stockfishClient.ts` | `15,714` bytes (`502` lines) | Stockfish 19 UCI Web Worker client |
| `apps/web/src/engine/puzzles.ts` | `23,992` bytes (`735` lines) | Curated puzzles, Glicko-2 meta, daily Lichess fetch |
| `apps/web/src/engine/masterGames.ts` | `22K` | Bundled master games corpus |
| `apps/web/src/utils/matchStorage.ts` | `6,105` bytes (`198` lines) | IndexedDB (`gm_studio_db`) + `localStorage` fallback |
| `apps/web/src/utils/asyncStorage.ts` | `9,381` bytes (`300` lines) | `localStorage` wrapper + `BroadcastChannel` sync |
| `crates/app-core/src/puzzle_bank.json` | `298K` | Rust core puzzle bank (MIT workspace) |
| `crates/app-core/src/*.rs` | `~450K` total | `custom_variant.rs` (`87K`), `chess.rs` (`61K`), `eval.rs` (`57K`), `state.rs` (`57K`), `bots.rs` (`39K`), `lib.rs` (`33K`), `puzzles.rs` (`29K`), `review.rs` (`29K`), `variants.rs` (`28K`), `types.rs` (`17K`), `training.rs` (`14K`) |

---

## 3. UI Control & Feature Matrix

Status legend: `REAL` | `MOCKED` | `STUBBED/DEAD` | `REMOTE-ONLY` | `BROKEN`

| Surface / Tab / Control | Implementation Anchor | Status | Observed Gap / Risk |
| --- | --- | --- | --- |
| Home Dashboard & Quick Play | `HomeView.tsx`, `DashboardView.tsx` | `REAL` | Local profile/stats; copy drift in metadata (`36` vs `76` variants) |
| Play: Arena vs Bots (Standard) | `PlayView.tsx`, `PlayMobileView.tsx`, `stockfishClient.ts` | `REAL` | Stockfish 19 lite WASM; falls back to main-thread `engineClient.ts` on worker failure |
| Play: Local 2P / Pass & Play | `PlayView.tsx`, `chess.js` | `REAL` | Full client-side rules |
| Play: Variants Catalog & Custom Studio (3×3–10×8, 76 variants) | `VariantsView.tsx`, `CustomVariantStudio.tsx`, `fairyStockfishClient.ts` | `REAL` | Without COOP/COEP (`SharedArrayBuffer`), uses `fairy-stockfish-mv` (7 variants) + `customVariantEngine` |
| Play: Tournaments | `TournamentView.tsx` | `REAL` | Client-side pairings/scoring vs bots |
| Play: Engine Match (Bot vs Bot) | `EngineMatch.tsx` | `REAL` | Shares engine client lane pool |
| Puzzles: Tactics / Daily / Battle / Vision / Solo | `PuzzlesView.tsx`, `PuzzleBattleView.tsx`, `VisionTrainer.tsx`, `SoloChessView.tsx`, `puzzles.ts` | `REAL` (Daily: hybrid `REMOTE-ONLY` + local fallback) | `fetchDailyLichessPuzzle` calls `https://lichess.org/api/puzzle/daily` then falls back silently to local bank; 1,620+ local puzzles |
| Learn: AI Coach Report (`/api/coach/analyze`) | `CoachView.tsx:381`, `server.ts:1155` | `REMOTE-ONLY` | Requires `GEMINI_API_KEY` (`gemini-4-hydrogen`); returns RFC 9457 `503` if missing |
| Learn: Offline Coach Breakdown (`/api/coach/offline`) | `CoachView.tsx:461`, `server.ts:1123` | `REAL` (requires local Node server) | Deterministic heuristic — breaks if deployed as pure static SPA without Express |
| Learn: Per-Move Cloud Explanation (`/api/coach/explain-move`) | `server.ts:1258` | `REMOTE-ONLY` | Requires `GEMINI_API_KEY`; returns RFC 9457 `503` if unconfigured |
| Learn: Opening Explorer & Trainer | `OpeningTrainer.tsx`, `openings.ts:360` | `REAL` (Explorer: hybrid `REMOTE-ONLY`) | 189 local `eco:` entries; live stats fetch `https://explorer.lichess.ovh/{masters,lichess}` |
| Learn: Traps, Guess GM, Studies | `TrapTrainer.tsx`, `GuessTheMoveView.tsx`, `StudiesView.tsx` | `REAL` | Local bundled data |
| Learn: Endgame Drills + Syzygy 7-piece | `EndgameDrills.tsx:147` | `REAL` (Tablebase: `REMOTE-ONLY`) | Queries `https://tablebase.lichess.ovh/standard?fen=...` when online; no local EGTB |
| Courses | `CoursesView.tsx` | `REAL` | Local content |
| Analyze: Overview, Blunders, Scouting, Review, Batch, Board, Editor | `GameReviewView.tsx`, `BlunderBusterView.tsx`, `Scouting360View.tsx`, `BatchAnalyzerView.tsx`, `AnalysisBoard.tsx`, `BoardEditor.tsx`, `PositionEditor.tsx` | `REAL` | Engine review shares `stockfishClient.ts` (`HASH_MB = 64` fixed) |
| Online Games Import (Chess.com / Lichess) | `OnlineGamesModal.tsx`, `server.ts:908-1018` | `REMOTE-ONLY` | Proxies via `/api/online-games/:platform` |
| PGN Import / Export | `ImportPgnModal.tsx` | `REAL` | Client-side parsing; needs annotation/size hardening verification |
| Cloud Sync (E2EE Vault) | `cloudSyncClient.ts:255,289`, `server.ts:1022-1120` | `REMOTE-ONLY` | Persists ciphertext to `.data/sync-vaults.json` (max 500 vaults, LRU, 2MB cap) |
| Android APK Updater | `AppUpdater.kt`, `AndroidUpdateBanner.tsx`, `server.ts:491` | `REMOTE-ONLY` | Hardcodes `ogdrinkstea/GM-Studio` releases & stale `europe-west2` host |
| Settings, Themes, Audio, Haptics, Shortcuts, Legal, Local Auth | `SettingsModal.tsx`, `AuthModal.tsx`, `LegalModal.tsx`, `sound.ts` | `REAL` | `localStorage` + `IndexedDB` (`gm_studio_db`) + Android Room/EncryptedSharedPreferences |
| Remote Google Fonts | `apps/web/index.html:18-20` | `REMOTE-ONLY` | Cold-start offline gap (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`) |

*(No `STUBBED/DEAD` buttons were definitively confirmed without runtime click-through; Playwright interactive sweep marked `Unverified`.)*

---

## 4. Baseline Visual Evidence

- **Automated Playwright screenshots (desktop + mobile):** **`Unverified`** (`playwright` is missing in this environment).
- **Attached user mobile reference:** `Screenshot_20261225_152713_Chrome.jpg` (3×3 Hexapawn mobile viewport) previously showed bottom player plate clipping behind `MobileActionBar` (fixed in the prior turn before this audit; must be verified visually after hardening).
- **Target freeze contract:** Zero CSS token, icon, color, typography, board-proportion, or layout changes during hardening unless explicitly authorized in `DECISIONS.md`.

---

## 5. Key Risks, Licensing, Security & Engineering Gaps

1. **License Conflict (HIGH):** `Cargo.toml` (`crates/app-core`, `app-wasm`, `app-ffi`) is **MIT**, while `apps/web/public/{stockfish,fairy-stockfish,fairy-stockfish-mv}` are all **GPL-3.0**. Distributing GPL-3.0 binaries (especially closed-source app stores) requires GPL compliance or separation/replacement.
2. **Tauri Desktop CSP Disabled (HIGH):** `apps/desktop/src-tauri/tauri.conf.json:24` has `"csp": null`.
3. **Stockfish Pre-Dispatch & Error Guard (MEDIUM):** `apps/web/src/engine/stockfishClient.ts:454` sends `position fen ${req.fen}${movesPart}` without pre-dispatch FEN/UCI format validation, and `onLine` (`lines 368–397`) does not trap `info string CRITICAL ERROR`. `HASH_MB = 64` is fixed (line 66) rather than scaled by device memory/battery mode. `warmUp()` silently swallows errors (line 157).
4. **Silent Fallback Paths (MEDIUM):**
   - `apps/web/src/engine/engineClient.ts:153-161,221` falls back silently to main-thread `runEngineRequest` after `MAX_LANE_FAILURES = 3`.
   - `apps/web/src/utils/asyncStorage.ts` has multi-line `catch` blocks returning `null` / ignoring errors (lines 89, 132, 154).
   - `apps/web/src/utils/matchStorage.ts` silently falls back to legacy/empty on IndexedDB read/clear failure (lines 123–125, 181–197).
   - `apps/web/src/engine/puzzles.ts:480-540` silently falls back to local daily puzzle on fetch/parse/legality error.
5. **COOP/COEP & SharedArrayBuffer (MEDIUM):** `server.ts:45-58` leaves COOP/COEP **disabled by default** (iframe-safe; opt-in via `ENABLE_COOP_COEP=1` or `?coep=1`). `fairyStockfishClient.ts:92-94` checks `typeof SharedArrayBuffer !== 'undefined'` without test-allocating a shared `WebAssembly.Memory`.
6. **Stale Hosts, Repo URL & Copy Drift (LOW–MEDIUM):**
   - `apps/android/app/build.gradle.kts:20,29,33` and `apps/web/src/utils/androidBridge.ts:100,102` hardcode `europe-west2` (`ais-pre-z3mzxgoiiw2tru6dl4z254-1035396464743.europe-west2.run.app`) instead of the active `europe-west1` host (`ais-pre-juhglasbie3ax5ryqh7h6s-528486795455.europe-west1.run.app`).
   - `server.ts:491,555` and `apps/android/app/build.gradle.kts:14` reference `ogdrinkstea/GM-Studio` vs imported repo `ogdrinkscoffee/GM-Studio`.
   - `apps/web/vite.config.ts:30` and `apps/web/index.html:15` still state `"36 chess variants"` while `CHESS_VARIANTS` contains **76**.
   - `bun.lock` remains at repo root alongside `package.json`.
7. **Offline Cold-Start Gaps (MEDIUM):**
   - Google Fonts (`apps/web/index.html:18-20`) are remote-only.
   - Daily puzzle, opening explorer live stats, Syzygy 7-piece tablebase, Gemini coach, Chess.com/Lichess imports, and E2EE sync vault are remote-only.
   - Workbox (`vite.config.ts:68`) precaches all `**/*.wasm` (~4MB) with a `12MB` limit.
8. **Static Security Scan (CLEAN baseline):** 0 hits found for `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, or single-line empty `catch {}`.
