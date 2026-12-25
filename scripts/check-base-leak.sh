#!/usr/bin/env bash
# Base + DLC Leak Guard for Grandmaster Studio.
#
# Verifies that Base release bundles (Android .apk, Windows .exe/resource dir,
# or apps/web/dist) NEVER ship heavy optional DLC payloads or duplicate
# Stockfish 19 runtimes. Prints exact byte size and Top 20 largest entries.
#
# Usage:
#   bash scripts/check-base-leak.sh <path-to-apk-zip-or-dir> [--mode android|windows|web]
#
# Exit codes:
#   0 = clean (zero leaks)
#   1 = leak detected or invalid input

set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <path-to-apk-zip-or-dir> [--mode android|windows|web]" >&2
  exit 1
fi

TARGET="$1"
MODE="generic"
shift

while [ "$#" -gt 0 ]; do
  case "$1" in
    --mode)
      if [ "$#" -lt 2 ]; then
        echo "ERROR: --mode requires an argument (android|windows|web)." >&2
        exit 1
      fi
      MODE="$2"
      shift 2
      ;;
    *)
      echo "ERROR: Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

case "$MODE" in
  android|windows|web|generic) ;;
  *)
    echo "ERROR: Unsupported mode '${MODE}'. Expected android|windows|web|generic." >&2
    exit 1
    ;;
esac

if [ ! -e "$TARGET" ]; then
  echo "ERROR: Target not found: ${TARGET}" >&2
  exit 1
fi

python3 - "$TARGET" "$MODE" <<'PY'
import os
import re
import sys
import zipfile

target = sys.argv[1]
mode = sys.argv[2]

entries = []  # (byte_size, path)
total_bytes = 0

if os.path.isdir(target):
    for root, _, files in os.walk(target):
        for fname in files:
            full = os.path.join(root, fname)
            rel = os.path.relpath(full, target).replace("\\", "/")
            size = os.path.getsize(full)
            entries.append((size, rel))
            total_bytes += size
else:
    total_bytes = os.path.getsize(target)
    if zipfile.is_zipfile(target):
        with zipfile.ZipFile(target, "r") as zf:
            for info in zf.infolist():
                if not info.is_dir():
                    entries.append((info.file_size, info.filename.replace("\\", "/")))
    else:
        print(f"ERROR: Target '{target}' is neither a directory nor a ZIP/APK archive.", file=sys.stderr)
        sys.exit(1)

forbidden_patterns = [
    (re.compile(r"(^|/)book\.bin$", re.I), "Full Polyglot book DLC (book.bin)"),
    (re.compile(r"(^|/)maia3[-_]?79m.*\.onnx$", re.I), "Maia-3 79M DLC (maia3-79m.onnx)"),
    (re.compile(r"(^|/)lichess_puzzles\.sqlite(\.zst)?$", re.I), "Full Lichess puzzle DB DLC"),
    (re.compile(r"\.onnx$", re.I), "ONNX neural model file (must be DLC)"),
    (re.compile(r"\.sqlite(\.zst)?$|\.sqlite3(\.zst)?$|\.db\.zst$", re.I), "SQLite database archive (must be DLC)"),
    (re.compile(r"\.csv\.zst$", re.I), "Raw Lichess CSV zst dump (banned from Base)"),
]

if mode in ("android", "windows"):
    forbidden_patterns.extend([
        (re.compile(r"(^|/)stockfish-19(-single)?\.wasm$", re.I), "Duplicate Stockfish 19 WASM inside native Base bundle"),
        (re.compile(r"(^|/)stockfish-19-lite(-single)?\.wasm$", re.I), "Duplicate Stockfish 19 Lite WASM inside native Base bundle"),
        (re.compile(r"(^|/)assets/(books|models|puzzles)/", re.I), "DLC directory leaked into Android assets/"),
    ])

violations = []
seen_abis = set()

for size, path in entries:
    for regex, reason in forbidden_patterns:
        if regex.search(path):
            violations.append((path, size, reason))

    if mode == "android":
        m = re.match(r"^lib/([^/]+)/", path)
        if m:
            seen_abis.add(m.group(1))

if mode == "android" and seen_abis and seen_abis != {"arm64-v8a"}:
    violations.append((
        f"lib/[{', '.join(sorted(seen_abis))}]",
        0,
        "Android Base APK must include arm64-v8a ONLY (found unexpected ABIs)"
    ))

print(f"=== Base Leak Guard Report ({mode}) ===")
print(f"Target: {target}")
print(f"Total file/archive size: {total_bytes:,} bytes ({total_bytes / (1024 * 1024):.2f} MiB)")
print(f"Entry count: {len(entries):,}")
if mode == "android":
    print(f"Detected native ABIs: {', '.join(sorted(seen_abis)) if seen_abis else '(none)'}")

print("\n--- Top 20 Largest Entries ---")
for size, path in sorted(entries, key=lambda x: x[0], reverse=True)[:20]:
    print(f"  {size:12,d} B  ({size / (1024 * 1024):6.2f} MiB)  {path}")

if violations:
    print("\nFAIL: Forbidden DLC or duplicate runtime leaks detected:", file=sys.stderr)
    for path, size, reason in violations:
        print(f"  - {path} ({size:,} B): {reason}", file=sys.stderr)
    sys.exit(1)

print("\nPASS: Zero DLC payloads or forbidden duplicate runtimes detected.")
PY
