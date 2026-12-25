#!/usr/bin/env node
/**
 * Pure Node v22 streaming decoder for multi-frame / skippable-frame .zst files
 * (such as Lichess database dumps: lichess_db_puzzle.csv.zst).
 * Zero external dependencies. Fails closed on unexpected magic or truncation.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';

const filePath = process.argv[2];
if (!filePath) {
  console.error('Usage: node scripts/stream-zst-to-stdout.mjs <input.zst>');
  process.exit(1);
}

process.stdout.on('error', (err) => {
  if (err && err.code === 'EPIPE') process.exit(0);
  console.error('STDOUT_ERROR:', err);
  process.exit(1);
});

const data = fs.readFileSync(filePath);
let pos = 0;

function writeAll(buf) {
  return new Promise((resolve) => {
    if (process.stdout.write(buf)) {
      resolve();
    } else {
      process.stdout.once('drain', resolve);
    }
  });
}

(async () => {
  while (pos + 4 <= data.length) {
    const magic = data.readUInt32LE(pos);
    if (magic >= 0x184d2a50 && magic <= 0x184d2a5f) {
      const fsize = data.readUInt32LE(pos + 4);
      pos += 8 + fsize;
      continue;
    }
    if (magic !== 0xfd2fb528) {
      console.error(`ERROR: Unexpected Zstd magic 0x${magic.toString(16)} at offset ${pos}`);
      process.exit(1);
    }
    const fStart = pos;
    pos += 4;
    const fhd = data[pos++];
    const fcsFlag = (fhd >> 6) & 3;
    const singleSeg = (fhd >> 5) & 1;
    const hasChecksum = (fhd >> 2) & 1;
    const dictFlag = fhd & 3;
    if (!singleSeg) pos += 1;
    pos += [0, 1, 2, 4][dictFlag];
    pos += [singleSeg ? 1 : 0, 2, 4, 8][fcsFlag];
    while (true) {
      const header = data[pos] | (data[pos + 1] << 8) | (data[pos + 2] << 16);
      pos += 3;
      const last = header & 1;
      const btype = (header >> 1) & 3;
      const bsize = header >> 3;
      if (btype === 1) pos += 1;
      else if (btype === 0 || btype === 2) pos += bsize;
      else {
        console.error(`ERROR: Reserved Zstd block type at offset ${pos}`);
        process.exit(1);
      }
      if (last) break;
    }
    if (hasChecksum) pos += 4;
    const out = zlib.zstdDecompressSync(data.subarray(fStart, pos));
    await writeAll(out);
  }
  if (pos !== data.length) {
    console.error(`ERROR: Truncated trailing bytes (${pos} != ${data.length})`);
    process.exit(1);
  }
  process.stdout.end();
})();
