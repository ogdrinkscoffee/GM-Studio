# Locked Architectural Decisions (`GM-Studio`)

**Status:** LOCKED (40/40 answered via `ask_question` on 2026-12-25)
**Source Audit:** `/AUDIT.md`
**Rule:** Zero application source drift outside the decisions recorded below.

---

| ID | Decision | Chosen Option | Architectural Impact | Verification Check |
| --- | --- | --- | --- | --- |
| Q01 | Platform Priority | Web PWA primary with Android and Tauri kept aligned | Focus runtime hardening on `apps/web` + `server.ts`; keep `apps/android` and `apps/desktop` configs aligned | `npm run build` + config review (`Unverified` native builds) |
| Q02 | Licensing Mode | Accept GPL-3.0 with full source offer and notices | Retain Stockfish/Fairy-Stockfish GPL-3.0 assets with complete `COPYING.txt`, `AUTHORS`, and Legal modal source-offer notice | Audit `LegalModal.tsx` & `public/*/COPYING.txt` |
| Q03 | Canonical Repo URL | Update all references to `ogdrinkscoffee/GM-Studio` | Replace `ogdrinkstea/GM-Studio` in `server.ts` and `apps/android/app/build.gradle.kts` | `grep -rn 'ogdrinkstea' .` returns 0 |
| Q04 | Production Origin | Update hardcoded `europe-west2` hosts to active `europe-west1` | Replace stale `europe-west2` URLs in `apps/web/src/utils/androidBridge.ts` and `apps/android/app/build.gradle.kts` | `grep -rn 'europe-west2' .` returns 0 |
| Q05 | Distribution Channel | Direct GitHub APK and web hosting (no store yet) | Align updater and manifest for direct APK + PWA install | Config review + `Unverified` APK install |
| Q06 | Engine Stack | Keep Stockfish 19 plus Fairy-Stockfish for all modes | Retain `stockfish-19-lite-single.wasm`, `fairy-stockfish`, and `fairy-stockfish-mv` | Engine router unit tests |
| Q07 | Threading & COOP/COEP | Keep COOP/COEP opt-in and probe `SharedArrayBuffer` safely | Add shared `WebAssembly.Memory` probe in `fairyStockfishClient.ts`; keep iframe-safe default in `server.ts` | Unit test probing fallback paths |
| Q08 | NNUE Tier | Ship 1.8 MB lite Stockfish default plus optional full net | Keep 1.8 MB lite default; support manifest-driven optional full NNUE download with SHA-256 check | Download manager unit tests |
| Q09 | Resource Caps | Scale `Hash` dynamically (16 MB battery, 64 MB mobile, 128 MB desktop) | Replace fixed `HASH_MB = 64` in `stockfishClient.ts` with device/battery-aware helper | Unit test for `computeEngineHashMb` |
| Q10 | Engine Failure Policy | Show explicit error and retry state when workers fail | Remove silent main-thread fallback in `engineClient.ts`; surface typed error + retry UI | Unit test for worker failure propagation |
| Q11 | Size Budget | Cap base precached web bundle at 12 MB total | Enforce Workbox `maximumFileSizeToCacheInBytes` and verify total precache manifest | Post-build `dist/` byte inventory check |
| Q12 | Precache Strategy | Precache core app plus both WASM engines on day one | Keep `**/*.wasm` in Workbox precache within 12 MB ceiling | Inspect generated `sw.js` / precache manifest |
| Q13 | Offline Typography | Self-host Google Fonts locally for full offline typography | Bundle `Outfit`, `Plus Jakarta Sans`, `JetBrains Mono` locally; remove remote `fonts.googleapis.com` links | `grep -rn 'fonts.googleapis.com' apps/web` returns 0 |
| Q14 | Puzzle Corpus | Keep 1,620 bundled puzzles and add optional downloadable packs | Preserve `puzzleBank.ts` (1,000) + `puzzleBankExtra.ts` (620); add verified pack loader interface | Puzzle catalog test + SHA-256 pack verification test |
| Q15 | Endgame Tablebase | Keep remote Syzygy API with clear offline notice | Keep `tablebase.lichess.ovh` query in `EndgameDrills.tsx`; display explicit offline/error state when unreachable | Component/helper offline-state test |
| Q16 | Visual Freeze | Strict pixel-level freeze except explicit error and offline states | Zero edits to existing design tokens, icons, colors, typography, or layout geometry | CSS/UI diff audit (`Unverified` Playwright pixel diff) |
| Q17 | Metadata Copy | Fix stale `36 variants` copy to match actual `76` variants | Update `apps/web/vite.config.ts` and `apps/web/index.html` to reflect 76 variants | `grep -rn '36 chess variants' apps/web` returns 0 |
| Q18 | Remote-Only UX | Keep remote buttons visible and show clear offline state when offline | Daily puzzle, Explorer stats, Online Games, Cloud Coach stay visible with clear offline notice | Offline-state unit tests |
| Q19 | Breakpoints | Preserve all current responsive breakpoints and phone Hexapawn fix | Freeze `useViewportTier.ts`, `useBoardContainerSize.ts`, and `PlayMobileView.tsx` sizing fixes | Existing layout/skeleton tests pass |
| Q20 | Motion & Media | Respect `prefers-reduced-motion` and preserve current themes and sounds | Gate transitions/particles with reduced-motion preference; keep audio/haptics/themes intact | Unit/CSS check for reduced-motion |
| Q21 | Variant Scope | Support all 76 variants including 3×3 Hexapawn and Minichess | Include all 76 catalog variants + 3×3–10×8 editor in regression tests | Variant catalog & promotion tests |
| Q22 | Rules Source | Keep `chess.js` on web with parity tests against `app-core` | Maintain `chess.js` + `customVariantEngine` on web; add cross-check fixtures against `crates/app-core` | Vitest suite (`cargo test` marked `Unverified`) |
| Q23 | Draw Adjudication | Support explicit draw claims plus automatic 5-fold and 75-move rules | Distinguish claimable 3-fold / 50-move draws from mandatory 5-fold / 75-move / insufficient-material draws | Behavioral rules unit tests |
| Q24 | PGN Hardening | Enforce strict size limits and safe plain-text PGN comments | Bound PGN byte size, ply count, game count, and strip unsafe control/markup chars | Failing-then-passing PGN parser tests |
| Q25 | Engine Command Guard | Validate FEN and UCI strictly before Stockfish and trap `CRITICAL ERROR` | Add pre-dispatch FEN + UCI regex/legality check and `info string CRITICAL ERROR` handling in `stockfishClient.ts` | Failing-then-passing `stockfishClient` tests |
| Q26 | Review Budget | Adaptive depth-or-time budget (faster on mobile, deeper on desktop) | Compute per-ply budget based on viewport/battery/CPU tier | Review budget unit test |
| Q27 | Classification Math | Win-probability delta thresholds with expected-points accuracy formula | Standardize move classification & accuracy % on win-prob / expected-points curve | Math regression unit tests |
| Q28 | MultiPV Limits | Default 3 MultiPV lines with max 5 configurable in analysis | Enforce `default = 3`, clamp `[1, 5]` in analysis settings and engine client | Unit test verifying MultiPV clamping |
| Q29 | Bot Calibration | Use `UCI_Elo` bounds plus `Skill Level` for sub-1320 bots | Calibrate `<1320` bots via `Skill Level` + bounded noise/depth, `>=1320` via `UCI_Elo` | Bot calibration unit tests |
| Q30 | Coach Mode | Local deterministic coach default plus opt-in Gemini cloud coach | Make local deterministic breakdown primary/offline-capable; Gemini cloud coach strictly opt-in | Coach fallback/offline unit tests |
| Q31 | Storage Backend | Keep IndexedDB `gm_studio_db` with explicit error surfacing | Remove silent `catch` swallowing in `asyncStorage.ts` and `matchStorage.ts`; emit typed storage errors | Storage failure unit tests |
| Q32 | PGN Library Scale | Support 1,000+ indexed PGN games with pagination and search | Upgrade `gm_studio_db` schema (v2) with individual game store + date/opponent/opening indexes and paginated search | IndexedDB migration & pagination tests |
| Q33 | Backup & Export | Atomic JSON plus PGN export with schema validation on restore | Validate restored backup JSON schema and write atomically (rollback on error) | Backup validation & round-trip tests |
| Q34 | Sync Strategy | Keep E2EE vault sync opt-in with server backup notes | Retain explicit opt-in E2EE sync; surface backup/retention limits clearly | Sync client error-handling tests |
| Q35 | Telemetry Policy | Zero telemetry with opt-in local diagnostic export only | Keep zero analytics/beacons; add opt-in downloadable local JSON diagnostic bundle | Diagnostic export unit test |
| Q36 | CSP & Security Headers | Add strict CSP to Tauri config and harden server headers | Replace `"csp": null` in `tauri.conf.json`; harden `server.ts` security headers | Config inspection + header test |
| Q37 | Supply-Chain Pinning | Require SHA-256 checksum verification for downloaded assets and APKs | Verify SHA-256 via Web Crypto / server manifest before accepting downloaded packs or APKs | Checksum verification unit tests |
| Q38 | Native Packaging | Enforce 16KB page-size alignment and ABI splits in Android config | Add ABI splits (`arm64-v8a`, `armeabi-v7a`) and 16KB linker/packaging flags in `apps/android/app/build.gradle.kts` | Config check (`gradlew`/`readelf` `Unverified`) |
| Q39 | Performance Targets | Target 60fps UI, zero main-thread stalls, and battery-aware search caps | Keep all engine work off main thread; throttle background searches in battery mode | Zero main-thread fallback test + code audit |
| Q40 | Verification Gate | Run vitest, lint, and build here and list missing-toolchain checks as `Unverified` | Run `vitest`, `compile_applet`, `lint_applet`, `dist/` byte audit; mark `cargo`/`gradle`/`playwright` as `Unverified` with exact commands | Final verification report |
