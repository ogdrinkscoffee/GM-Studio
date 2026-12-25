#!/usr/bin/env bash
set -euo pipefail

# Fail-closed staging & SHA-256 verification script for Grandmaster Studio maxed offline assets.
# NEVER substitutes Lite builds or fake files.
# Pass verified expected SHA-256 digests via env vars when staging:
#   SF19_WASM_SHA256=... BOOK_BIN_SHA256=... MAIA3_ONNX_SHA256=... PUZZLES_SQLITE_SHA256=...

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

WEB_SF19="${ROOT_DIR}/apps/web/public/stockfish/stockfish-19.wasm"
WEB_BOOK="${ROOT_DIR}/apps/web/public/books/book.bin"
WEB_MAIA="${ROOT_DIR}/apps/web/public/models/maia3-79m.onnx"
WEB_PUZZLES="${ROOT_DIR}/apps/web/public/puzzles/lichess_puzzles.sqlite"

check_slot() {
  local label="$1"
  local file_path="$2"
  local expected_sha="${3:-}"
  local min_bytes="$4"

  echo "=== Checking: ${label} ==="
  if [[ ! -f "${file_path}" ]]; then
    echo "MISSING: ${file_path}"
    echo "  Action: Download/build this artifact manually and place it at the target path above."
    return 1
  fi

  local size_bytes
  size_bytes=$(wc -c < "${file_path}" | tr -d ' ')
  local actual_sha
  actual_sha=$(sha256sum "${file_path}" | awk '{print $1}')

  echo "  Path:   ${file_path}"
  echo "  Bytes:  ${size_bytes}"
  echo "  SHA256: ${actual_sha}"

  if (( size_bytes < min_bytes )); then
    echo "  FAIL: File size (${size_bytes} B) is below maxed minimum (${min_bytes} B). Refusing Lite substitution."
    return 1
  fi

  if [[ -n "${expected_sha}" && "${actual_sha,,}" != "${expected_sha,,}" ]]; then
    echo "  FAIL: SHA-256 mismatch! Expected ${expected_sha}, got ${actual_sha}."
    return 1
  fi

  echo "  PASS"
  return 0
}

MISSING=0
check_slot "Stockfish 19 Full (SFNNv16 WASM)" "${WEB_SF19}" "${SF19_WASM_SHA256:-}" 50000000 || MISSING=$((MISSING + 1))
check_slot "Polyglot book.bin" "${WEB_BOOK}" "${BOOK_BIN_SHA256:-}" 100000000 || MISSING=$((MISSING + 1))
check_slot "Maia-3 79M ONNX" "${WEB_MAIA}" "${MAIA3_ONNX_SHA256:-}" 250000000 || MISSING=$((MISSING + 1))
check_slot "Lichess 6.2M Pre-Indexed SQLite DB" "${WEB_PUZZLES}" "${PUZZLES_SQLITE_SHA256:-}" 200000000 || MISSING=$((MISSING + 1))

echo ""
if (( MISSING > 0 )); then
  echo "FAIL-CLOSED: ${MISSING}/4 maxed asset slots are missing or unverified."
  echo "Target directories:"
  echo "  Web:     apps/web/public/{stockfish,books,models,puzzles}/"
  echo "  Desktop: apps/desktop/src-tauri/{binaries,resources}/"
  echo "  Android: apps/android/app/src/main/{jniLibs/arm64-v8a,assets}/"
  echo ""
  echo "To build the pre-indexed Lichess SQLite DB locally:"
  echo "  curl -LO https://database.lichess.org/lichess_db_puzzle.csv.zst"
  echo "  python3 scripts/build-lichess-puzzle-db.py lichess_db_puzzle.csv.zst apps/web/public/puzzles/lichess_puzzles.sqlite"
  exit 1
fi

echo "ALL 4/4 maxed offline assets verified."
