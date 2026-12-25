#!/usr/bin/env python3
"""
Build-time pre-indexer for Lichess puzzle DB (lichess_db_puzzle.csv.zst or .csv).
Creates an indexed SQLite database so the app NEVER decompresses .csv.zst on launch.

Supports both full 6.2M+ DLC builds and curated Base starter builds (--starter-tier)
stratified evenly across Elo rating bands [400..2600] with strict popularity & play gates.

Usage:
  python3 scripts/build-lichess-puzzle-db.py <input.csv|.csv.zst> <output.sqlite> [--limit N] [--starter-tier]
"""
import argparse
import hashlib
import io
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS puzzles (
  id TEXT PRIMARY KEY,
  fen TEXT NOT NULL,
  moves TEXT NOT NULL,
  rating INTEGER NOT NULL,
  rating_deviation INTEGER NOT NULL,
  popularity INTEGER NOT NULL,
  nb_plays INTEGER NOT NULL,
  themes TEXT NOT NULL,
  game_url TEXT
);
CREATE TABLE IF NOT EXISTS puzzle_themes (
  theme TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  rating INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS puzzle_progress (
  puzzle_id TEXT PRIMARY KEY,
  reps INTEGER NOT NULL DEFAULT 0,
  interval_days INTEGER NOT NULL DEFAULT 0,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  due_at INTEGER NOT NULL,
  last_solved INTEGER
);
"""

INDEX_SQL = """
CREATE INDEX IF NOT EXISTS idx_puzzle_themes_lookup ON puzzle_themes(theme, rating, puzzle_id);
CREATE INDEX IF NOT EXISTS idx_puzzles_rating ON puzzles(rating);
CREATE INDEX IF NOT EXISTS idx_puzzles_popularity ON puzzles(popularity DESC);
CREATE INDEX IF NOT EXISTS idx_puzzle_progress_due ON puzzle_progress(due_at);
"""

STARTER_BAND_START = 400
STARTER_BAND_END = 2600
STARTER_BAND_STEP = 100
STARTER_BAND_COUNT = (STARTER_BAND_END - STARTER_BAND_START) // STARTER_BAND_STEP + 1


def open_csv_stream(path: Path):
    if str(path) == "-":
        return io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8", newline=""), None
    if path.suffix == ".zst":
        proc = subprocess.Popen(
            ["zstd", "-dc", str(path)],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        return io.TextIOWrapper(proc.stdout, encoding="utf-8", newline=""), proc
    return open(path, "r", encoding="utf-8", newline=""), None


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def rating_band_index(rating: int) -> int:
    if rating <= STARTER_BAND_START:
        return 0
    if rating >= STARTER_BAND_END:
        return STARTER_BAND_COUNT - 1
    return (rating - STARTER_BAND_START) // STARTER_BAND_STEP


def main():
    parser = argparse.ArgumentParser(description="Pre-index Lichess puzzle CSV/ZST into SQLite.")
    parser.add_argument("input_path", type=Path)
    parser.add_argument("output_sqlite", type=Path)
    parser.add_argument("--limit", type=int, default=0, help="Optional row cap for bounded builds.")
    parser.add_argument(
        "--min-popularity",
        type=int,
        default=-100,
        help="Minimum Lichess puzzle popularity score (-100..100).",
    )
    parser.add_argument(
        "--min-plays",
        type=int,
        default=0,
        help="Minimum nb_plays count required to include a puzzle.",
    )
    parser.add_argument(
        "--starter-tier",
        action="store_true",
        help="Build balanced curated Base starter DB (enforces popularity >= 60, nb_plays >= 500, and even Elo band quotas).",
    )
    args = parser.parse_args()

    min_pop = max(args.min_popularity, 60) if args.starter_tier else args.min_popularity
    min_plays = max(args.min_plays, 500) if args.starter_tier else args.min_plays
    limit = args.limit if args.limit > 0 else (350000 if args.starter_tier else 0)

    if str(args.input_path) != "-" and not args.input_path.is_file():
        print(f"ERROR: Input file not found: {args.input_path}", file=sys.stderr)
        sys.exit(1)

    args.output_sqlite.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = args.output_sqlite.with_suffix(".sqlite.tmp")
    if tmp_path.exists():
        tmp_path.unlink()

    conn = sqlite3.connect(str(tmp_path))
    conn.execute("PRAGMA journal_mode = OFF;")
    conn.execute("PRAGMA synchronous = OFF;")
    conn.execute("PRAGMA temp_store = MEMORY;")
    conn.execute("PRAGMA cache_size = -262144;")
    conn.execute("PRAGMA page_size = 8192;")
    conn.executescript(SCHEMA_SQL)

    stream, proc = open_csv_stream(args.input_path)
    puzzle_batch = []
    theme_batch = []
    inserted = 0
    band_counts = [0] * STARTER_BAND_COUNT
    per_band_cap = max(1, (limit + STARTER_BAND_COUNT - 1) // STARTER_BAND_COUNT) if (args.starter_tier and limit > 0) else 0

    try:
        header = stream.readline()
        if not header.startswith("PuzzleId,"):
            raise ValueError(f"Unexpected CSV header: {header!r}")
        for line in stream:
            cols = line.rstrip("\r\n").split(",")
            if len(cols) < 8:
                continue
            pid = cols[0]
            fen = cols[1]
            moves = cols[2]
            rating = int(cols[3])
            rd = int(cols[4])
            pop = int(cols[5])
            nb_plays = int(cols[6])
            themes_raw = cols[7]
            game_url = cols[8] if len(cols) > 8 else ""

            if pop < min_pop or nb_plays < min_plays:
                continue

            if args.starter_tier and per_band_cap > 0:
                band_idx = rating_band_index(rating)
                if band_counts[band_idx] >= per_band_cap:
                    if all(c >= per_band_cap for c in band_counts):
                        break
                    continue
                band_counts[band_idx] += 1

            puzzle_batch.append((pid, fen, moves, rating, rd, pop, nb_plays, themes_raw, game_url))
            for theme in themes_raw.split(" "):
                if theme:
                    theme_batch.append((theme, pid, rating))

            inserted += 1
            if len(puzzle_batch) >= 50000:
                conn.executemany(
                    "INSERT INTO puzzles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    puzzle_batch,
                )
                conn.executemany(
                    "INSERT INTO puzzle_themes VALUES (?, ?, ?)",
                    theme_batch,
                )
                puzzle_batch.clear()
                theme_batch.clear()
                if inserted % 250000 == 0:
                    print(f"Indexed {inserted:,} puzzles...", flush=True)

            if limit > 0 and inserted >= limit:
                break

        if puzzle_batch:
            conn.executemany(
                "INSERT INTO puzzles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                puzzle_batch,
            )
            conn.executemany(
                "INSERT INTO puzzle_themes VALUES (?, ?, ?)",
                theme_batch,
            )
        conn.commit()
        print("Building B-tree indexes...", flush=True)
        conn.executescript(INDEX_SQL)
        conn.commit()
    finally:
        stream.close()
        if proc is not None:
            proc.wait()
        conn.close()

    os.replace(tmp_path, args.output_sqlite)
    digest = sha256_file(args.output_sqlite)
    size_bytes = args.output_sqlite.stat().st_size
    print(f"DONE: {inserted:,} puzzles -> {args.output_sqlite} ({size_bytes:,} bytes)")
    print(f"SHA256: {digest}")


if __name__ == "__main__":
    main()
