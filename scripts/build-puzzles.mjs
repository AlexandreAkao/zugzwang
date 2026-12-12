#!/usr/bin/env node
// Builds src/features/tactics/puzzles.json from the Lichess puzzle database
// (CC0, https://database.lichess.org/#puzzles).
//
// It streams the .csv.zst (no full download), keeps well-rated puzzles and
// fills quotas per (theme, rating band), then stops early.
//
// Note: node:zlib stops after the first zstd frame of the seekable dump
// (~7 MiB of CSV, ~175k puzzles). That is enough to fill the quotas and keeps
// the output deterministic for a given dump. To scan more, decompress the
// dump yourself and pass `--csv lichess_db_puzzle.csv`.
//
// Usage:
//   node scripts/build-puzzles.mjs                 # stream from database.lichess.org
//   node scripts/build-puzzles.mjs --file dump.csv.zst
//   node scripts/build-puzzles.mjs --csv dump.csv      # already decompressed
import { createReadStream, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable, Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createZstdDecompress } from 'node:zlib';
import { Chess } from 'chess.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'features', 'tactics', 'puzzles.json');
const SOURCE_URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';

/** Themes we want represented, rarest first so they claim puzzles before the common ones. */
const FOCUS_THEMES = [
  'smotheredMate',
  'doubleCheck',
  'xRayAttack',
  'interference',
  'clearance',
  'capturingDefender',
  'intermezzo',
  'trappedPiece',
  'skewer',
  'attraction',
  'quietMove',
  'promotion',
  'backRankMate',
  'deflection',
  'discoveredAttack',
  'pin',
  'hangingPiece',
  'sacrifice',
  'mateIn3',
  'mateIn2',
  'fork',
  'mateIn1',
  'endgame',
];
const BANDS = [
  [800, 1200],
  [1200, 1600],
  [1600, 2000],
  [2000, 2200],
];
const PER_CELL = 8;
const MAX_LINES = 5_000_000;
/** Tags that only describe length/advantage/players — not useful for training filters. */
const DROP_TAGS = new Set(['short', 'long', 'veryLong', 'oneMove', 'crushing', 'advantage', 'equality', 'master', 'masterVsMaster', 'superGM']);

const passes = (p) =>
  p.rating >= 800 &&
  p.rating < 2200 &&
  p.rd <= 90 &&
  p.popularity >= 85 &&
  p.plays >= 300 &&
  p.moves.length >= 2 &&
  p.moves.length <= 8;

function replays(fen, moves) {
  try {
    const chess = new Chess(fen);
    for (const uci of moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return true;
  } catch {
    return false;
  }
}

/**
 * The dump uses the seekable zstd format, which starts with a skippable frame
 * (magic 0x184D2A5?) that node:zlib rejects. Drop leading skippable frames.
 */
function stripSkippableFrames() {
  let head = Buffer.alloc(0);
  let done = false;
  return new Transform({
    transform(chunk, _enc, cb) {
      if (done) return cb(null, chunk);
      head = Buffer.concat([head, chunk]);
      while (head.length >= 8 && (head.readUInt32LE(0) & 0xfffffff0) === 0x184d2a50) {
        const size = 8 + head.readUInt32LE(4);
        if (head.length < size) return cb();
        head = head.subarray(size);
      }
      if (head.length < 8) return cb();
      done = true;
      cb(null, head);
    },
  });
}

async function openStream() {
  const csvArg = process.argv.indexOf('--csv');
  if (csvArg !== -1) return { stream: createReadStream(process.argv[csvArg + 1]), abort: () => {}, plain: true };
  const fileArg = process.argv.indexOf('--file');
  if (fileArg !== -1) return { stream: createReadStream(process.argv[fileArg + 1]), abort: () => {} };
  const ctrl = new AbortController();
  const res = await fetch(SOURCE_URL, { signal: ctrl.signal });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  return { stream: Readable.fromWeb(res.body), abort: () => ctrl.abort() };
}

const cells = new Map(); // `${theme}|${band}` -> count
const total = FOCUS_THEMES.length * BANDS.length * PER_CELL;
const picked = [];
let lines = 0;
let header = null;

const { stream, abort, plain } = await openStream();
const decompressed = plain ? stream : stream.pipe(stripSkippableFrames()).pipe(createZstdDecompress());
const rl = createInterface({ input: decompressed, crlfDelay: Infinity });

try {
  for await (const line of rl) {
    if (!header) {
      header = line.split(',');
      continue;
    }
    if (++lines > MAX_LINES) break;
    const cols = line.split(',');
    if (cols.length < 8) continue; // blank or malformed row
    const get = (name) => cols[header.indexOf(name)] ?? '';
    const p = {
      id: get('PuzzleId'),
      fen: get('FEN'),
      moves: get('Moves').split(' '),
      rating: Number(get('Rating')),
      rd: Number(get('RatingDeviation')),
      popularity: Number(get('Popularity')),
      plays: Number(get('NbPlays')),
      themes: get('Themes').split(' ').filter(Boolean),
    };
    if (!passes(p)) continue;
    const band = BANDS.findIndex(([lo, hi]) => p.rating >= lo && p.rating < hi);
    const theme = FOCUS_THEMES.find((t) => p.themes.includes(t) && (cells.get(`${t}|${band}`) ?? 0) < PER_CELL);
    if (!theme || !replays(p.fen, p.moves)) continue;
    cells.set(`${theme}|${band}`, (cells.get(`${theme}|${band}`) ?? 0) + 1);
    picked.push([p.id, p.fen, p.moves.join(' '), p.rating, p.themes.filter((t) => !DROP_TAGS.has(t)).join(' ')]);
    if (picked.length >= total) break;
  }
} finally {
  rl.close();
  abort();
  decompressed.destroy();
  stream.destroy();
}

picked.sort((a, b) => (a[0] < b[0] ? -1 : 1));
const data = {
  source: 'Lichess puzzle database (CC0) — https://database.lichess.org/#puzzles',
  format: '[id, fen (before the opponent setup move), moves (UCI, first = opponent setup), rating, themes]',
  puzzles: picked,
};
writeFileSync(OUT, JSON.stringify(data));

console.log(`scanned ${lines} lines, picked ${picked.length}/${total}`);
for (const t of FOCUS_THEMES) {
  console.log(`  ${t.padEnd(18)} ${BANDS.map((_, b) => String(cells.get(`${t}|${b}`) ?? 0).padStart(2)).join(' ')}`);
}
