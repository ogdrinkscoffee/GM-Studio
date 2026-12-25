# Locked Architectural Decisions (`GM-Studio` Clean-Room Rewrite)

**Status:** LOCKED (40/40 answered via `ask_question` popup gate on 2026-12-25)
**Source Audit:** `/AUDIT.md`
**Visual Freeze:** `/DESIGN_SPEC.md`
**Rule:** Zero silent fallbacks, zero Lite substitutions for maxed slots, and zero application source drift outside the decisions recorded below.

---

| ID | Decision | Chosen Option | Architectural Impact | Verification Check |
| --- | --- | --- | --- | --- |
| Q01 | Target Platforms | Web PWA plus Windows Tauri and Android APK | Aligns clean-room core adapters across `apps/web`, `apps/desktop`, and `apps/android` | `npm run build` + config checks (`cargo`/`gradle` in Unverified Ledger) |
| Q02 | Shell Architecture | Keep Tauri v2 plus native Android Kotlin shell | Retains lightweight Tauri v2 desktop IPC and Kotlin WebView/native shell | `tauri.conf.json` & `build.gradle.kts` audit |
| Q03 | Licensing Posture | Accept GPL-3.0 and AGPL-3.0 with full notices | Ship `THIRD_PARTY_LICENSES.md` + Legal modal notices for SF19 (GPL-3.0), Maia-3 (AGPL-3.0), Lichess (CC0) | Verify license files & UI notice rendering |
| Q04 | Distribution Channel | Direct GitHub Releases and sideload builds | Allows ~500 MB+ maxed offline builds outside Play Store 200 MB base cap | Document sideload/store gap clearly in Phase 6 report |
| Q05 | Large Binary Management | Git LFS plus SHA-256 build-time asset staging | Never commit >90 MB raw blobs directly; stage & verify checksums via script | Staging script + `.gitattributes` LFS patterns + SHA-256 tests |
| Q06 | Visual Parity | Strict pixel parity with `DESIGN_SPEC.md` tokens | Freezes `#161512` / `#201F1C` / `#4E78C9` palette, typography, radii, and layout geometry | CSS token audit + `<=1%` diff (`playwright` in Unverified Ledger) |
| Q07 | Board Rendering Engine | GPU-composited HTML/SVG pieces with canvas arrows | Crisp SVG piece themes, accessibility, and 60/120fps transform-only dragging | Drag/animation code audit & component tests |
| Q08 | Responsive Breakpoints | Keep phone 768px and desktop 1200px breakpoints | Preserves `useViewportTier.ts` tiers, `100dvh` locking, and phone Hexapawn fix | Breakpoint & offset unit tests |
| Q09 | Animation Pacing | 100ms glides with 0ms reduced-motion override | `transform`/`opacity` only; instant degradation under `prefers-reduced-motion` & battery saver | CSS & motion unit checks |
| Q10 | Theme & Sound Catalog | Preserve all 15 classic and 16 signature themes | Retains full board, frame, piece, and Web Audio pack catalog | Theme preset integrity tests |
| Q11 | Stockfish 19 Runtime | Native SF19 sidecar on desktop/Android, full WASM web | Strictly ONE SF19 runtime per target; fail-closed until full SFNNv16 net is staged | Handshake test verifying SFNNv16 (rejecting Lite in maxed slot) |
| Q12 | WASM Threading Probe | Probe `crossOriginIsolated` and fall back to single WASM | Test-allocates shared `WebAssembly.Memory`; reports active mode & reason explicitly | Probe unit tests (isolated / non-isolated / blocked) |
| Q13 | Hash & Threads Scaling | Auto-scale Hash 16/64/128/256 MB and CPU threads | Dynamic device/battery-aware sizing with thermal safety limits | `computeEngineResources` unit tests |
| Q14 | MultiPV Bounds | Default 3 MultiPV lines with max 5 configurable | Clamps `[1, 5]` cleanly across analysis UI and engine adapter | MultiPV clamp unit tests |
| Q15 | Engine Crash UX | Explicit state badge with bounded auto-restart and retry | Discriminated `UNINITIALIZED\|LOADING\|READY\|DEGRADED\|ERROR` + `CRITICAL ERROR` guard | Crash recovery & malformed-FEN rejection tests |
| Q16 | Maia-3 Execution Providers | WebGPU or DirectML/NNAPI with WASM/CPU fallback | Reports selected EP explicitly in diagnostics; never silently mocks moves | EP selection & tensor adapter tests |
| Q17 | Maia-3 Calibration | Selectable Elo bands 1100–1900+ with temperature knob | Maps band + temperature cleanly onto policy logits with legal-move masking | Logit calibration & masking tests |
| Q18 | Maia vs SF UI Labels | Side-by-side cards with distinct Maia WDL vs SF labels | Clear visual separation of human move prediction (WDL) vs objective SF search | UI component label verification tests |
| Q19 | Maia-3 Loading Strategy | Load on demand with progress bar and memory check | Defers ~316 MB load until requested; checks estimated available RAM first | Memory guard & state transition tests |
| Q20 | Maia-3 Failure UX | Enter `DEGRADED`/`ERROR` state with retry and RAM hint | Zero random/minimax fallback on OOM or missing model | Missing-model & OOM error propagation tests |
| Q21 | Polyglot `book.bin` Reader | Binary seek/range reads over 16-byte sorted entries | O(log N) lookup without loading ~169.7 MB into JS heap | Polyglot binary search & Zobrist vector tests |
| Q22 | Opening Book Selection | Weighted random by book weight with top-move toggle | Supports deterministic top-move mode or seeded/weighted repertoire variety | Weighted & top-move selection tests |
| Q23 | Lichess Puzzle DB Scope | Full 6.2M pre-indexed SQLite DB with rating/theme idx | Never decompresses `.csv.zst` on first launch; queries pre-indexed schema directly | Schema & `Moves[0]` offset + mate-in-1 tests |
| Q24 | Puzzle Progression | Glicko-2 rating plus theme filter and spaced repetition | Persistent mastery tracking layered over indexed puzzle queries | Glicko-2 & spaced-repetition queue tests |
| Q25 | Opening Explorer Scope | Full offline book explorer plus transposition detection | Matches identical positions reached via different move orders using Zobrist keys | Transposition lookup unit tests |
| Q26 | Chess Variant Scope | Standard plus Chess960 and keep 76-variant catalog | Retains Fairy-Stockfish path + custom variants alongside SF19 | Variant rules & promotion regression tests |
| Q27 | Rules Library | `chess.js` on TS web with `shakmaty` parity fixtures | Proven legality, EP, castling, draws with cross-check fixture suite | Full rules & draw adjudication test suite |
| Q28 | Review Compute Budget | Adaptive depth/time budget by mobile vs desktop tier | Avoids overheating phones while maximizing desktop review depth | Adaptive budget unit tests |
| Q29 | Move Classification Math | Win-probability delta with expected-points accuracy | Consistent Lichess-style expected-points curve across phases | Classification & accuracy curve tests |
| Q30 | PGN Library Workflows | Multi-collection PGN library with comments, NAGs, export | Collections, search, safe comments, NAGs, variation trees, round-trip export | PGN parser, serializer & library tests |
| Q31 | State Architecture | Explicit typed state machines per subsystem plus store | Zero direct UI-to-UCI/ONNX/SQL coupling; typed discriminated states everywhere | Typecheck (0 `any` leaks) & circular-import check |
| Q32 | Persistence Layer | SQLite native/OPFS primary with IndexedDB fallback | Supports 10k+ indexed games/eval caches with explicit active backend reporting | Migration, index & fallback state tests |
| Q33 | Atomic Saves & Recovery | Atomic temp-write-rename plus checksummed backups | Eliminates torn writes and recovers cleanly from corrupted payloads | Corruption-resistance & atomic commit tests |
| Q34 | Offline Cold-Start Policy | 100% zero-network cold start with explicit offline tags | Zero failed network requests in Airplane Mode; remote tabs strictly opt-in | Offline cold-start & manifest verification |
| Q35 | Diagnostics Experience | Diagnostics drawer with copy/export JSON bundle | Surfaces all 5 subsystem states, active runtimes, checksums, and retry actions | Diagnostics bundle schema & export tests |
| Q36 | CSP & IPC Hardening | Strict CSP plus minimal Tauri IPC capability allowlist | No `csp: null`; least-privilege capabilities & safe server headers | Tauri config & header verification |
| Q37 | Untrusted PGN Security | Strict PGN plain-text sanitization, byte and depth caps | Strips HTML/control chars; rejects oversized or deeply nested inputs | Adversarial XSS/DoS PGN test suite |
| Q38 | Asset & Archive Integrity | Mandatory SHA-256 verification and zip-slip/ratio guards | Fail-closed checks on staged assets, downloaded packs, and imported archives | SHA-256 mismatch & zip-slip/ratio unit tests |
| Q39 | Android Packaging | Android `arm64-v8a` only with 16 KB ELF alignment | Prevents duplicating ~100 MB `.so` libs; sets `useLegacyPackaging = false` | Gradle config audit (`zipalign`/`readelf` Unverified) |
| Q40 | Release Verification Bar | Strict tests, `<=1%` visual diff, explicit Unverified list | Logs all missing-toolchain checks with exact copy-paste verification commands | Full test runner, build, lint & six-lens audit |
