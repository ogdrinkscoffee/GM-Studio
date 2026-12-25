#!/usr/bin/env bash
# Base + DLC Leak Guard for Grandmaster Studio.
#
# Verifies that Base release bundles (Android .apk, Windows .exe/resource dir,
# or apps/web/dist) bundle ONLY promoted Base assets (`books/book.bin`,
# `resources/puzzles/starter_puzzles.sqlite` on desktop, single native SF19),
# NEVER ship heavy optional DLC payloads (`maia3-79m.onnx`, 6.2M `lichess_puzzles.sqlite`,
# Syzygy tablebases), NEVER duplicate Stockfish WASM inside native packages,
# and optionally enforce strict Base byte bounds (--min-base-bytes / --max-base-bytes).
#
# Usage:
#   bash scripts/check-base-leak.sh <path> [--mode android|windows|web] [--min-base-bytes N] [--max-base-bytes N]
#
# Exit codes:
#   0 = clean (zero leaks and within optional size bounds)
#   1 = leak detected, unexpected ABI, or size bound violation

set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <path-to-apk-exe-zip-or-dir> [--mode android|windows|web] [--min-base-bytes N] [--max-base-bytes N]" >&2
  exit 1
fi

TARGET="$1"
MODE="generic"
MIN_BASE_BYTES="0"
MAX_BASE_BYTES="0"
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
    --min-base-bytes)
      if [ "$#" -lt 2 ]; then
        echo "ERROR: --min-base-bytes requires a byte integer." >&2
        exit 1
      fi
      MIN_BASE_BYTES="$2"
      shift 2
      ;;
    --max-base-bytes)
      if [ "$#" -lt 2 ]; then
        echo "ERROR: --max-base-bytes requires a byte integer." >&2
        exit 1
      fi
      MAX_BASE_BYTES="$2"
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

python3 - "$TARGET" "$MODE" "$MIN_BASE_BYTES" "$MAX_BASE_BYTES" <<'PY'
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

target = sys.argv[1]
mode = sys.argv[2]
min_bytes = int(sys.argv[3])
max_bytes = int(sys.argv[4])

entries = []  # (byte_size, rel_path)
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
        entries.append((total_bytes, os.path.basename(target)))

allowed_base_book_re = {
    "android": re.compile(r"^(?:assets/)?books/book\.bin$", re.I),
    "windows": re.compile(r"^(?:resources/)?books/book\.bin$", re.I),
    "web": re.compile(r"^books/book\.bin$", re.I),
    "generic": re.compile(r"^(?:assets/|resources/)?books/book\.bin$", re.I),
}[mode]

allowed_base_sqlite_re = {
    "windows": re.compile(r"^(?:resources/)?puzzles/starter_puzzles\.sqlite$", re.I),
    "web": re.compile(r"^puzzles/starter_puzzles\.sqlite$", re.I),
    "android": None,
    "generic": re.compile(r"^(?:resources/)?puzzles/starter_puzzles\.sqlite$", re.I),
}[mode]

always_forbidden_patterns = [
    (re.compile(r"(^|/)maia3[-_]?79m.*\.onnx$", re.I), "Maia-3 79M DLC (maia3-79m.onnx)"),
    (re.compile(r"(^|/)lichess_puzzles\.sqlite(\.zst)?$", re.I), "Full 6.2M Lichess puzzle DB DLC"),
    (re.compile(r"\.onnx$", re.I), "ONNX neural model file (must be DLC)"),
    (re.compile(r"\.csv\.zst$", re.I), "Raw Lichess CSV zst dump (banned from Base)"),
    (re.compile(r"\.(?:rtbw|rtbz)$", re.I), "Syzygy tablebase file (strictly opt-in DLC)"),
]

if mode in ("android", "windows"):
    always_forbidden_patterns.extend([
        (re.compile(r"(^|/)stockfish-19(-single)?\.wasm$", re.I), "Duplicate Stockfish 19 WASM inside native Base bundle"),
        (re.compile(r"(^|/)stockfish-19-lite(-single)?\.wasm$", re.I), "Duplicate Stockfish 19 Lite WASM inside native Base bundle"),
        (re.compile(r"(^|/)(?:assets|resources)/(models|downloads)/", re.I), "DLC directory leaked into native Base bundle"),
    ])

if mode == "android":
    always_forbidden_patterns.append(
        (re.compile(r"(^|/)assets/puzzles/", re.I), "Puzzle archive directory leaked into Android Base assets/")
    )

violations = []
seen_abis = set()

for size, path in entries:
    norm = path.lstrip("./")
    for regex, reason in always_forbidden_patterns:
        if regex.search(norm):
            violations.append((norm, size, reason))

    if re.search(r"(^|/)book\.bin$", norm, re.I):
        if not allowed_base_book_re.match(norm):
            violations.append((norm, size, f"book.bin outside promoted Base slot for mode={mode}"))

    if re.search(r"\.sqlite(\.zst)?$|\.sqlite3(\.zst)?$|\.db\.zst$", norm, re.I):
        if allowed_base_sqlite_re is None or not allowed_base_sqlite_re.match(norm):
            violations.append((norm, size, f"Non-Base SQLite archive leaked into mode={mode}"))

    if mode == "android":
        m = re.match(r"^(?:jniLibs/)?lib/([^/]+)/", norm) or re.match(r"^([^/]+)/libstockfish19\.so$", norm)
        if m:
            seen_abis.add(m.group(1))

if mode == "android" and seen_abis and seen_abis != {"arm64-v8a"}:
    violations.append((
        f"lib/[{', '.join(sorted(seen_abis))}]",
        0,
        "Android Base APK must include arm64-v8a ONLY (found unexpected ABIs)",
    ))

# Detect unstripped ELF debug symbols in APK lib/*.so when llvm-readelf / readelf is present
readelf_bin = shutil.which("llvm-readelf") or shutil.which("readelf")
if mode == "android" and readelf_bin and zipfile.is_zipfile(target):
    with zipfile.ZipFile(target, "r") as zf:
        for info in zf.infolist():
            if info.filename.endswith(".so"):
                with tempfile.NamedTemporaryFile(suffix=".so") as tmp:
                    tmp.write(zf.read(info.filename))
                    tmp.flush()
                    proc = subprocess.run([readelf_bin, "-S", tmp.name], capture_output=True, text=True)
                    if ".debug_info" in proc.stdout or ".debug_line" in proc.stdout:
                        violations.append((info.filename, info.file_size, "Unstripped ELF debug sections detected in APK"))

if min_bytes > 0 and total_bytes < min_bytes:
    violations.append((target, total_bytes, f"Total size {total_bytes:,} B is below Base minimum {min_bytes:,} B"))

if max_bytes > 0 and total_bytes > max_bytes:
    violations.append((target, total_bytes, f"Total size {total_bytes:,} B exceeds Base maximum {max_bytes:,} B"))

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
    print("\nFAIL: Base bundle policy / leak violations detected:", file=sys.stderr)
    for path, size, reason in violations:
        print(f"  - {path} ({size:,} B): {reason}", file=sys.stderr)
    sys.exit(1)

print("\nPASS: Zero DLC leaks, verified Base asset placement, and clean size bounds.")
PY
