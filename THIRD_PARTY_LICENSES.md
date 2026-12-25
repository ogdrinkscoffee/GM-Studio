# Third-Party Licenses & Source Offers — Grandmaster Studio

This application bundles (or provides staging slots for) open-source engines, neural network weights, and public-domain chess datasets under the licenses listed below. **Copyleft obligations are preserved explicitly** per `DECISIONS.md` (Q03).

---

## 1. Stockfish 19 (GPL-3.0)
- **Role:** Primary classical chess engine (full SFNNv16 slot; current repo starter includes `stockfish-19-lite-single.wasm`).
- **License:** GNU General Public License v3.0 (GPL-3.0)
- **License text in repo:** `apps/web/public/stockfish/COPYING.txt`
- **Upstream Source:** https://github.com/official-stockfish/Stockfish
- **Source Offer:** Complete corresponding source code for any distributed Stockfish binary/WASM build is available upon request from the distribution repository (`https://github.com/ogdrinkscoffee/GM-Studio`) alongside exact build scripts and patches.

## 2. Fairy-Stockfish (GPL-3.0)
- **Role:** Chess variant engine (`fairy-stockfish/` and `fairy-stockfish-mv/`).
- **License:** GNU General Public License v3.0 (GPL-3.0)
- **License text in repo:** `apps/web/public/fairy-stockfish/Copying.txt`, `apps/web/public/fairy-stockfish-mv/Copying.txt`, `apps/web/public/fairy-stockfish/AUTHORS`
- **Upstream Source:** https://github.com/fairy-stockfish/Fairy-Stockfish

## 3. Maia-3 79M ONNX Human-Style Model (AGPL-3.0)
- **Role:** Staged human-style move prediction & WDL head (`maia3-79m.onnx`, ~316 MB — optional staging slot, never silently mocked).
- **License:** GNU Affero General Public License v3.0 (AGPL-3.0)
- **Upstream Source:** https://github.com/CSSLab/maia-chess (CSSLab / Maia Chess project)
- **Compliance Notice:** If you serve Maia-3 over a network or redistribute modified versions, you must provide complete corresponding source code and model-serving modifications under AGPL-3.0.

## 4. Lichess Puzzle Database (CC0-1.0)
- **Role:** Pre-indexed tactical puzzle database (`lichess_puzzles.sqlite`, derived from `lichess_db_puzzle.csv.zst`, ~6.2M puzzles) and starter puzzle bank (`puzzleBank.ts` / `puzzleBankExtra.ts`).
- **License:** Creative Commons CC0 1.0 Universal (Public Domain Dedication)
- **Upstream Source:** https://database.lichess.org/#puzzles

## 5. Polyglot Opening Book (`book.bin`)
- **Role:** Staged ~169.7 MB (~11.1M entries) binary Polyglot opening book queried via O(log N) binary seek.
- **Format Reference:** Fabien Letouzey / Harm Geert Muller Polyglot specification. Verify the license of your chosen `book.bin` source before redistribution (commonly CC0 / ODbL-1.0 depending on the game corpus used to compile it).

## 6. Core Libraries & Workspace Code
- **`crates/app-core`, `crates/app-wasm`, `crates/app-ffi`:** MIT License (kept decoupled from GPL-3.0 / AGPL-3.0 external binaries).
- **`chess.js`:** BSD-2-Clause License.
- **Fonts (`@fontsource-variable/outfit`, `@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/jetbrains-mono`):** SIL Open Font License 1.1 (OFL-1.1).
