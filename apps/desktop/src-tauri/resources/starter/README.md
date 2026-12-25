# Starter Base Resources (Offline Cold-Start Only)

HARD RULE: Place ONLY compact starter assets here (<= 5 MB total).
Never copy optional DLC payloads (`book.bin`, `maia3-79m.onnx`,
`lichess_puzzles.sqlite`, `*.onnx`, `*.sqlite*`, `*.zst`) or duplicate
Stockfish WASM bundles into this directory.

Heavy optional packs are published separately by
`.github/workflows/stage-dlc-packs.yml` to the GitHub Releases `dlc-latest`
tag and installed on demand into `$APPDATA/dlc/`.
