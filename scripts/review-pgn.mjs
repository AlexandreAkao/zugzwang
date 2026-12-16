#!/usr/bin/env node
/**
 * Runs one PGN through the app's own review pipeline and prints, per move, how
 * it was classified and why: final class, objective class (`judged`), objective
 * win% loss (`winLoss`), win% loss on the mover's rating curve (`ratedWinLoss`)
 * and the material the move gives up (`materialLost`); then the counts per side
 * and the accuracy. For checking a calibrated rating table (or a candidate `k`)
 * against a game whose verdict is known, e.g. the chess.com reference game of
 * docs/superpowers/specs/2026-12-16-classificacao-por-rating/.
 *
 * The app's modules (TypeScript) are loaded through Vite's `ssrLoadModule`, so
 * the review is built by the same `buildGameReview` the app uses, with the
 * opening book loaded the same way (`loadBook`). Without `--positions` the
 * game is analysed with the app's Stockfish (scripts/lib/node-stockfish.mjs).
 *
 * Usage:
 *   node scripts/review-pgn.mjs <pgn> [--depth 18] [--multipv 2] [--positions <json>] [--out <json>] [--k <factor of K0>]
 *
 *   --positions  stored engine evaluations (PositionEval[]); the engine is not run
 *   --out        writes the analysed positions there (when the engine ran)
 *   --k          same slope on both sides, as a fraction of K0 (rated game, injected
 *                curve); without it the curve comes from the PGN headers (`gameCurve`)
 *
 * Not part of the build or the tests. Node ≥ 22.18 is needed to import the
 * TypeScript files directly.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { createNodeEngine } from './lib/node-stockfish.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const args = { pgn: null, depth: 18, multipv: 2, positions: null, out: null, k: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      if (args.pgn) throw new Error(`argumento inesperado: ${arg}`);
      args.pgn = arg;
      continue;
    }
    const value = argv[++i];
    if (value === undefined) throw new Error(`falta o valor de ${arg}`);
    if (arg === '--depth') args.depth = Number(value);
    else if (arg === '--multipv') args.multipv = Number(value);
    else if (arg === '--positions') args.positions = resolve(value);
    else if (arg === '--out') args.out = resolve(value);
    else if (arg === '--k') args.k = Number(value);
    else throw new Error(`argumento desconhecido: ${arg}`);
  }
  if (!args.pgn) throw new Error('uso: node scripts/review-pgn.mjs <pgn> [--depth n] [--multipv n] [--positions json] [--out json] [--k fator]');
  for (const key of ['depth', 'multipv']) {
    if (!Number.isInteger(args[key]) || args[key] < 1) throw new Error(`valor inválido em --${key}`);
  }
  if (args.k !== null && !(args.k > 0 && Number.isFinite(args.k))) throw new Error('valor inválido em --k');
  return args;
}

const ERR = ['inaccuracy', 'mistake', 'miss', 'blunder'];
const label = (m) => `${m.moveNumber}${m.color === 'white' ? '.' : '...'}${m.san}`;
const fmtK = (k, k0) => `${(k / k0).toFixed(3)}·K0`;
/** Accuracy of one side; null when that side made no move (e.g. `1. e4 *`). */
const fmtAcc = (acc) => (acc === null || acc === undefined ? '—' : acc.toFixed(1));

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const pgn = readFileSync(resolve(args.pgn), 'utf8');
  const settings = { depth: args.depth, movetimeMs: null, multiPv: args.multipv };

  const cacheDir = mkdtempSync(join(tmpdir(), 'review-pgn-vite-'));
  const server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    cacheDir,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  try {
    const load = (path) => server.ssrLoadModule(path);
    const A = await load('/src/features/review/analyze.ts');
    const { parseGame } = await load('/src/features/review/pgn.ts');
    const { loadBook } = await load('/src/features/review/book.ts');
    const { gameCurve, ratingSite, K0 } = await load('/src/features/review/ratingCurve.ts');
    const book = await loadBook();
    const game = parseGame(pgn);

    let positions;
    if (args.positions) {
      positions = JSON.parse(readFileSync(args.positions, 'utf8'));
    } else {
      const engine = await createNodeEngine(ROOT);
      const t0 = Date.now();
      try {
        positions = await A.analyzePositions(game.fens, engine, settings, {
          moves: game.plies.map((p) => p.uci),
          onProgress: (p) => process.stderr.write(`\r${p.done}/${p.total} ${((Date.now() - t0) / 1000).toFixed(0)}s`),
        });
        process.stderr.write('\n');
      } finally {
        engine.dispose();
      }
      if (args.out) writeFileSync(args.out, JSON.stringify(positions));
    }

    const curve =
      args.k === null
        ? undefined
        : {
            white: args.k * K0,
            black: args.k * K0,
            average: args.k * K0,
            rated: true,
            site: ratingSite(game.headers.Site),
            ratings: { white: Number(game.headers.WhiteElo) || 0, black: Number(game.headers.BlackElo) || 0 },
          };
    const opts = curve ? { book, curve } : { book };
    const review = A.buildGameReview('review-pgn', pgn, positions, settings, new Date().toISOString(), opts);
    const used = curve ?? gameCurve(game.headers);

    console.log(`${args.pgn}  (${review.moves.length} lances, profundidade ${settings.depth}, multipv ${settings.multiPv})`);
    console.log(
      used.rated
        ? `k  brancas ${fmtK(used.white, K0)}  pretas ${fmtK(used.black, K0)}  média ${fmtK(used.average, K0)}${args.k === null ? '' : '  (injetado por --k)'}`
        : 'k  objetivo (sem curva por rating: K0 nos dois lados)',
    );
    console.log('');
    console.log('lance'.padEnd(12) + 'final'.padEnd(13) + 'objetiva'.padEnd(13) + 'perda obj'.padStart(10) + 'perda rating'.padStart(14) + 'material'.padStart(10));
    for (const m of review.moves) {
      console.log(
        label(m).padEnd(12) +
          m.classification.padEnd(13) +
          m.judged.padEnd(13) +
          m.winLoss.toFixed(1).padStart(10) +
          m.ratedWinLoss.toFixed(1).padStart(14) +
          String(m.materialLost).padStart(10),
      );
    }
    console.log('');
    const short = (c) => ERR.map((k) => `${k}:${c[k] ?? 0}`).join(' ');
    for (const side of ['white', 'black']) {
      console.log(`${side.padEnd(6)} ${fmtAcc(review.accuracy[side]).padStart(5)}  ${short(review.counts[side])}`);
    }
    console.log(`precisão ${fmtAcc(review.accuracy.white)} / ${fmtAcc(review.accuracy.black)}`);
    const flagged = review.moves.filter((m) => m.classification === 'brilliant' || ERR.includes(m.classification));
    console.log('lances marcados: ' + flagged.map((m) => `${label(m)}=${m.classification}`).join(' '));
  } finally {
    await server.close();
    rmSync(cacheDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
