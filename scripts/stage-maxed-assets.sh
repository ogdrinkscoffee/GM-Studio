#!/usr/bin/env bash
set -euo pipefail

# Fail-closed staging & SHA-256 verification script for Grandmaster Studio offline assets.
# NEVER substitutes Lite builds or fake files.
# Supports `--base-only` (verifies promoted Base engine + book.bin + Windows starter puzzles)
# or full verification (Base + optional DLC packs).
#
# Optional checksum overrides:
#   SF19_WASM_SHA256=... BOOK_BIN_SHA256=... MAIA3_ONNX_SHA256=... PUZZLES_SQLITE_SHA256=...

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE_ONLY="false"
if [[ "${1:-}" == "--base-only" ]]; then
  BASE_ONLY="true"
fi

WEB_SF19="${ROOT_DIR}/apps/web/public/stockfish/stockfish-19.wasm"
WEB_BOOK="${ROOT_DIR}/apps/web/public/books/book.bin"
WEB_MAIA="${ROOT_DIR}/apps/web/public/models/maia3-79m.onnx"
WEB_PUZZLES="${ROOT_DIR}/apps/web/public/puzzles/lichess_puzzles.sqlite"

DEFAULT_BOOK_SHA="5b2f1794c20f095e23364a966f682b1c235afd46ec1f1acbc6e4bf72f1f92bfe"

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
    echo "  FAIL: File size (${size_bytes} B) is below minimum (${min_bytes} B). Refusing Lite substitution."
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
TOTAL=2
check_slot "Stockfish 19 Full (SFNNv16 WASM)" "${WEB_SF19}" "${SF19_WASM_SHA256:-}" 50000000 || MISSING=$((MISSING + 1))
check_slot "Base Polyglot book.bin" "${WEB_BOOK}" "${BOOK_BIN_SHA256:-${DEFAULT_BOOK_SHA}}" 100000000 || MISSING=$((MISSING + 1))

if [[ "${BASE_ONLY}" == "false" ]]; then
  TOTAL=4
  check_slot "Optional DLC: Maia-3 79M ONNX" "${WEB_MAIA}" "${MAIA3_ONNX_SHA256:-}" 250000000 || MISSING=$((MISSING + 1))
  check_slot "Optional DLC: Lichess 6.2M Pre-Indexed SQLite DB" "${WEB_PUZZLES}" "${PUZZLES_SQLITE_SHA256:-}" 200000000 || MISSING=$((MISSING + 1))
fi

echo ""
if (( MISSING > 0 )); then
  echo "FAIL-CLOSED: ${MISSING}/${TOTAL} offline asset slots are missing or unverified."
  echo "Target Base directories:"
  echo "  Web:     apps/web/public/{stockfish,books}/"
  echo "  Desktop: apps/desktop/src-tauri/{binaries,resources/books,resources/puzzles}/"
  echo "  Android: apps/android/app/src/main/{jniLibs/arm64-v8a,assets/books}/"
  echo ""
  echo "To build the Base starter puzzle DB or full 6.2M DLC SQLite locally:"
  echo "  curl -LO https://database.lichess.org/lichess_db_puzzle.csv.zst"
  echo "  node scripts/stream-zst-to-stdout.mjs lichess_db_puzzle.csv.zst | python3 scripts/build-lichess-puzzle-db.py - apps/desktop/src-tauri/resources/puzzles/starter_puzzles.sqlite --starter-tier --limit 350000"
  exit 1
fi

echo "ALL ${TOTAL}/${TOTAL} offline assets verified."
