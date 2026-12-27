#!/usr/bin/env python3
"""
Streaming binary APK delta generator and patcher (GMSD v1).

Format layout (all multi-byte integers are unsigned big-endian):
  Header (88 bytes):
    0..3   : Magic b"GMSD"
    4..7   : Version uint32 = 1
    8..15  : base_size uint64
    16..47 : base_sha256 (32 raw bytes)
    48..55 : target_size uint64
    56..87 : target_sha256 (32 raw bytes)

  Body (stream of variable-length records):
    0x00                       -> END of stream
    0x01 + src_off(u64) + len(u64) -> COPY len bytes from base file at src_off
    0x02 + comp_len(u64) + raw_len(u64) + <zstd frame bytes> -> INSERT_ZSTD
    0x03 + comp_len(u64) + raw_len(u64) + <zlib bytes>       -> INSERT_ZLIB
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import struct
import subprocess
import sys
import zipfile
import zlib
from pathlib import Path
from typing import BinaryIO, Dict, List, Optional, Tuple

MAGIC = b"GMSD"
FORMAT_VERSION = 1
HEADER_STRUCT = struct.Struct(">4sIQ32sQ32s")
COPY_STRUCT = struct.Struct(">BQQ")
INSERT_STRUCT = struct.Struct(">BQQ")

OP_END = 0x00
OP_COPY = 0x01
OP_INSERT_ZSTD = 0x02
OP_INSERT_ZLIB = 0x03

IO_CHUNK = 1024 * 1024
FALLBACK_BLOCK_SIZE = 4096
MIN_COPY_BYTES = 1024


def file_sha256_and_size(path: Path) -> Tuple[bytes, int]:
    h = hashlib.sha256()
    size = 0
    with path.open("rb") as f:
        while True:
            chunk = f.read(IO_CHUNK)
            if not chunk:
                break
            h.update(chunk)
            size += len(chunk)
    return h.digest(), size


def read_local_payload_range(f: BinaryIO, header_offset: int, compress_size: int) -> Optional[Tuple[int, int]]:
    f.seek(header_offset)
    lh = f.read(30)
    if len(lh) < 30 or lh[:4] != b"PK\x03\x04":
        return None
    name_len, extra_len = struct.unpack("<HH", lh[26:30])
    data_start = header_offset + 30 + name_len + extra_len
    return data_start, data_start + compress_size


def verify_equal_ranges(
    base_f: BinaryIO, base_off: int,
    target_f: BinaryIO, target_off: int,
    length: int
) -> bool:
    if length <= 0:
        return False
    remaining = length
    b_pos = base_off
    t_pos = target_off
    while remaining > 0:
        step = min(IO_CHUNK, remaining)
        base_f.seek(b_pos)
        target_f.seek(t_pos)
        b_buf = base_f.read(step)
        t_buf = target_f.read(step)
        if len(b_buf) != step or b_buf != t_buf:
            return False
        b_pos += step
        t_pos += step
        remaining -= step
    return True


def find_zip_entry_matches(base_path: Path, target_path: Path) -> List[Tuple[int, int, int]]:
    """
    Returns non-overlapping list of (target_start, target_end, base_start) spans
    matching identical ZIP entry payloads (stored or compressed) across base & target APKs.
    Also attempts whole local-entry (header + payload) extension when identical.
    """
    try:
        with zipfile.ZipFile(base_path, "r") as z_base, zipfile.ZipFile(target_path, "r") as z_target:
            base_by_key: Dict[Tuple[str, int, int, int], List[Tuple[int, int]]] = {}
            with base_path.open("rb") as bf:
                for info in z_base.infolist():
                    if info.compress_size < MIN_COPY_BYTES:
                        continue
                    pr = read_local_payload_range(bf, info.header_offset, info.compress_size)
                    if pr is None:
                        continue
                    key = (info.filename, info.CRC, info.compress_size, info.compress_type)
                    base_by_key.setdefault(key, []).append((pr[0], info.header_offset))

            raw_matches: List[Tuple[int, int, int]] = []
            with base_path.open("rb") as bf, target_path.open("rb") as tf:
                for info in z_target.infolist():
                    if info.compress_size < MIN_COPY_BYTES:
                        continue
                    key = (info.filename, info.CRC, info.compress_size, info.compress_type)
                    candidates = base_by_key.get(key)
                    if not candidates:
                        continue
                    tr = read_local_payload_range(tf, info.header_offset, info.compress_size)
                    if tr is None:
                        continue
                    t_data_start, t_data_end = tr
                    for b_data_start, b_header_off in candidates:
                        if verify_equal_ranges(bf, b_data_start, tf, t_data_start, info.compress_size):
                            # Check if local file header also matches cleanly for fewer instructions
                            t_header_len = t_data_start - info.header_offset
                            b_header_len = b_data_start - b_header_off
                            if (
                                t_header_len == b_header_len
                                and verify_equal_ranges(bf, b_header_off, tf, info.header_offset, t_header_len)
                            ):
                                raw_matches.append((info.header_offset, t_data_end, b_header_off))
                            else:
                                raw_matches.append((t_data_start, t_data_end, b_data_start))
                            break
            return coalesce_and_filter_matches(raw_matches)
    except zipfile.BadZipFile:
        return []


def find_block_matches(base_path: Path, target_path: Path, block_size: int = FALLBACK_BLOCK_SIZE) -> List[Tuple[int, int, int]]:
    """
    Fallback rolling-stride block matcher for non-ZIP binary inputs or tests.
    """
    base_size = base_path.stat().st_size
    target_size = target_path.stat().st_size
    if base_size < block_size or target_size < block_size:
        return []

    index: Dict[bytes, int] = {}
    with base_path.open("rb") as bf:
        offset = 0
        while offset + block_size <= base_size:
            bf.seek(offset)
            blk = bf.read(block_size)
            digest = hashlib.blake2b(blk, digest_size=16).digest()
            if digest not in index:
                index[digest] = offset
            offset += block_size

    raw_matches: List[Tuple[int, int, int]] = []
    with base_path.open("rb") as bf, target_path.open("rb") as tf:
        t_off = 0
        while t_off + block_size <= target_size:
            tf.seek(t_off)
            blk = tf.read(block_size)
            digest = hashlib.blake2b(blk, digest_size=16).digest()
            b_off = index.get(digest)
            if b_off is not None and verify_equal_ranges(bf, b_off, tf, t_off, block_size):
                # Extend forward greedily
                match_len = block_size
                while (
                    t_off + match_len < target_size
                    and b_off + match_len < base_size
                ):
                    step = min(65536, target_size - (t_off + match_len), base_size - (b_off + match_len))
                    bf.seek(b_off + match_len)
                    tf.seek(t_off + match_len)
                    b_chunk = bf.read(step)
                    t_chunk = tf.read(step)
                    if b_chunk == t_chunk:
                        match_len += step
                    else:
                        # Find first differing byte
                        diff_idx = 0
                        while diff_idx < step and b_chunk[diff_idx] == t_chunk[diff_idx]:
                            diff_idx += 1
                        match_len += diff_idx
                        break
                raw_matches.append((t_off, t_off + match_len, b_off))
                t_off += match_len
            else:
                t_off += block_size
    return coalesce_and_filter_matches(raw_matches)


def coalesce_and_filter_matches(raw_matches: List[Tuple[int, int, int]]) -> List[Tuple[int, int, int]]:
    if not raw_matches:
        return []
    raw_matches.sort(key=lambda item: (item[0], -(item[1] - item[0])))
    filtered: List[Tuple[int, int, int]] = []
    for t_start, t_end, b_start in raw_matches:
        if t_end <= t_start:
            continue
        if not filtered:
            filtered.append((t_start, t_end, b_start))
            continue
        prev_ts, prev_te, prev_bs = filtered[-1]
        if t_start < prev_te:
            # Trim overlapping head if tail extends past prev_te
            if t_end <= prev_te:
                continue
            delta = prev_te - t_start
            t_start += delta
            b_start += delta
        if (t_end - t_start) <= 0:
            continue
        prev_be = prev_bs + (prev_te - prev_ts)
        if prev_te == t_start and prev_be == b_start:
            filtered[-1] = (prev_ts, t_end, prev_bs)
        else:
            filtered.append((t_start, t_end, b_start))
    return filtered


def compress_payload(data: bytes, codec: str) -> Tuple[int, bytes]:
    if codec == "zstd":
        zstd_bin = shutil.which("zstd")
        if zstd_bin:
            proc = subprocess.run(
                [zstd_bin, "-19", "-q", "--no-progress", "-c"],
                input=data,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                check=True,
            )
            return OP_INSERT_ZSTD, proc.stdout
    return OP_INSERT_ZLIB, zlib.compress(data, level=9)


def write_insert_chunks(out_f: BinaryIO, target_f: BinaryIO, start: int, end: int, codec: str) -> None:
    """
    Writes one or more bounded INSERT instructions (max 4 MiB raw per chunk so
    Android streaming decompression never allocates huge buffers).
    """
    max_raw_chunk = 4 * 1024 * 1024
    pos = start
    while pos < end:
        raw_len = min(max_raw_chunk, end - pos)
        target_f.seek(pos)
        raw_bytes = target_f.read(raw_len)
        if len(raw_bytes) != raw_len:
            raise IOError(f"Short read from target at offset {pos}: expected {raw_len}, got {len(raw_bytes)}")
        op, comp_bytes = compress_payload(raw_bytes, codec)
        out_f.write(INSERT_STRUCT.pack(op, len(comp_bytes), raw_len))
        out_f.write(comp_bytes)
        pos += raw_len


def build_delta(base_path: Path, target_path: Path, out_path: Path, preferred_codec: str = "auto") -> dict:
    base_sha, base_size = file_sha256_and_size(base_path)
    target_sha, target_size = file_sha256_and_size(target_path)

    if preferred_codec == "auto":
        codec = "zstd" if shutil.which("zstd") else "zlib"
    else:
        codec = preferred_codec

    matches = find_zip_entry_matches(base_path, target_path)
    if not matches:
        matches = find_block_matches(base_path, target_path)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(out_path.suffix + ".tmp")

    copied_bytes = 0
    inserted_raw_bytes = 0
    with target_path.open("rb") as tf, tmp_path.open("wb") as out_f:
        out_f.write(HEADER_STRUCT.pack(MAGIC, FORMAT_VERSION, base_size, base_sha, target_size, target_sha))
        cursor = 0
        for t_start, t_end, b_start in matches:
            if t_start > cursor:
                write_insert_chunks(out_f, tf, cursor, t_start, codec)
                inserted_raw_bytes += (t_start - cursor)
            span_len = t_end - t_start
            out_f.write(COPY_STRUCT.pack(OP_COPY, b_start, span_len))
            copied_bytes += span_len
            cursor = t_end
        if cursor < target_size:
            write_insert_chunks(out_f, tf, cursor, target_size, codec)
            inserted_raw_bytes += (target_size - cursor)
        out_f.write(bytes([OP_END]))

    tmp_path.replace(out_path)

    # Mandatory round-trip self-verification before accepting patch
    verified_sha = verify_patch_in_memory(base_path, out_path)
    if verified_sha != target_sha.hex():
        out_path.unlink(missing_ok=True)
        raise RuntimeError(
            f"Delta self-verification failed: expected {target_sha.hex()}, got {verified_sha}"
        )

    patch_sha, patch_size = file_sha256_and_size(out_path)
    return {
        "baseBytes": base_size,
        "baseSha256": base_sha.hex(),
        "targetBytes": target_size,
        "targetSha256": target_sha.hex(),
        "patchBytes": patch_size,
        "patchSha256": patch_sha.hex(),
        "copiedBytes": copied_bytes,
        "insertedRawBytes": inserted_raw_bytes,
        "codec": codec,
    }


def decompress_insert(op: int, comp_bytes: bytes, raw_len: int) -> bytes:
    if op == OP_INSERT_ZSTD:
        zstd_bin = shutil.which("zstd")
        if not zstd_bin:
            raise RuntimeError("zstd binary is required to verify/apply INSERT_ZSTD records on this host")
        proc = subprocess.run(
            [zstd_bin, "-d", "-q", "-c"],
            input=comp_bytes,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=True,
        )
        raw = proc.stdout
    elif op == OP_INSERT_ZLIB:
        raw = zlib.decompress(comp_bytes)
    else:
        raise ValueError(f"Unsupported insert opcode: {op}")

    if len(raw) != raw_len:
        raise ValueError(f"Decompressed payload length mismatch: expected {raw_len}, got {len(raw)}")
    return raw


def apply_patch_stream(base_path: Path, patch_path: Path, out_f: Optional[BinaryIO]) -> str:
    actual_base_sha, actual_base_size = file_sha256_and_size(base_path)
    with patch_path.open("rb") as pf, base_path.open("rb") as bf:
        hdr = pf.read(HEADER_STRUCT.size)
        if len(hdr) != HEADER_STRUCT.size:
            raise ValueError("Truncated delta header")
        magic, version, base_size, base_sha, target_size, target_sha = HEADER_STRUCT.unpack(hdr)
        if magic != MAGIC or version != FORMAT_VERSION:
            raise ValueError(f"Unsupported delta header magic={magic!r} version={version}")
        if base_size != actual_base_size or base_sha != actual_base_sha:
            raise ValueError("Base file size or SHA-256 does not match delta header")

        target_hasher = hashlib.sha256()
        written = 0
        while True:
            op_raw = pf.read(1)
            if not op_raw:
                raise ValueError("Unexpected EOF without OP_END marker")
            op = op_raw[0]
            if op == OP_END:
                break
            elif op == OP_COPY:
                rest = pf.read(16)
                if len(rest) != 16:
                    raise ValueError("Truncated COPY instruction")
                src_off, span_len = struct.unpack(">QQ", rest)
                if src_off + span_len > actual_base_size:
                    raise ValueError("COPY instruction exceeds base file bounds")
                bf.seek(src_off)
                remaining = span_len
                while remaining > 0:
                    step = min(IO_CHUNK, remaining)
                    buf = bf.read(step)
                    if len(buf) != step:
                        raise IOError("Short read from base file during COPY")
                    target_hasher.update(buf)
                    if out_f is not None:
                        out_f.write(buf)
                    remaining -= step
                written += span_len
            elif op in (OP_INSERT_ZSTD, OP_INSERT_ZLIB):
                rest = pf.read(16)
                if len(rest) != 16:
                    raise ValueError("Truncated INSERT instruction")
                comp_len, raw_len = struct.unpack(">QQ", rest)
                comp_bytes = pf.read(comp_len)
                if len(comp_bytes) != comp_len:
                    raise ValueError("Truncated INSERT compressed payload")
                raw = decompress_insert(op, comp_bytes, raw_len)
                target_hasher.update(raw)
                if out_f is not None:
                    out_f.write(raw)
                written += raw_len
            else:
                raise ValueError(f"Unknown delta opcode: {op:#x}")

        if written != target_size:
            raise ValueError(f"Target size mismatch: expected {target_size}, got {written}")
        final_digest = target_hasher.digest()
        if final_digest != target_sha:
            raise ValueError("Target SHA-256 verification failed")
        return final_digest.hex()


def verify_patch_in_memory(base_path: Path, patch_path: Path) -> str:
    return apply_patch_stream(base_path, patch_path, None)


def apply_patch(base_path: Path, patch_path: Path, out_path: Path) -> dict:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_out = out_path.with_suffix(out_path.suffix + ".tmp")
    try:
        with tmp_out.open("wb") as out_f:
            sha_hex = apply_patch_stream(base_path, patch_path, out_f)
        tmp_out.replace(out_path)
    finally:
        tmp_out.unlink(missing_ok=True)
    return {
        "targetBytes": out_path.stat().st_size,
        "targetSha256": sha_hex,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Grandmaster Studio streaming binary APK delta tool (GMSD v1)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_diff = sub.add_parser("diff", help="Create a .gmsdelta patch from base APK to target APK")
    p_diff.add_argument("base", type=Path)
    p_diff.add_argument("target", type=Path)
    p_diff.add_argument("out", type=Path)
    p_diff.add_argument("--codec", choices=["auto", "zstd", "zlib"], default="auto")

    p_patch = sub.add_parser("patch", help="Apply a .gmsdelta patch to base APK to reconstruct target APK")
    p_patch.add_argument("base", type=Path)
    p_patch.add_argument("patch", type=Path)
    p_patch.add_argument("out", type=Path)

    p_verify = sub.add_parser("verify", help="Verify a .gmsdelta patch reconstructs the exact target SHA-256")
    p_verify.add_argument("base", type=Path)
    p_verify.add_argument("patch", type=Path)

    args = parser.parse_args()
    if args.cmd == "diff":
        meta = build_delta(args.base, args.target, args.out, preferred_codec=args.codec)
        print(json.dumps(meta))
    elif args.cmd == "patch":
        meta = apply_patch(args.base, args.patch, args.out)
        print(json.dumps(meta))
    elif args.cmd == "verify":
        sha_hex = verify_patch_in_memory(args.base, args.patch)
        print(json.dumps({"verified": True, "targetSha256": sha_hex}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
