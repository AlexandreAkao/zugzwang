// Rebuilds the review from cached positions with a flatter win% curve
// (lichess constant × multiplier) to see how a rating-aware curve would shift classes.
//   node sweep.mjs <projectRoot> <pgnFile> <positionsJson>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, pgnFile, posFile] = process.argv.slice(2);
const pgn = readFileSync(pgnFile, 'utf8');
const positions = JSON.parse(readFileSync(posFile, 'utf8'));
const settings = { depth: 18, movetimeMs: null, multiPv: 2 };

const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);
const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  plugins: [
    {
      name: 'flat-curve',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/features/review/classify.ts')) return null;
        const out = code.replace('-0.00368208 * c', '-(globalThis.__ZZ_K ?? 0.00368208) * c');
        if (out === code) throw new Error('constant not found');
        return out;
      },
    },
  ],
});

const CHESSCOM = {
  white: { brilliant: 1, great: 2, book: 2, best: 6, excellent: 5, good: 1, inaccuracy: 3, mistake: 1, miss: 3, blunder: 1 },
  black: { great: 3, book: 1, best: 6, excellent: 5, good: 4, inaccuracy: 1, mistake: 3, miss: 0, blunder: 2 },
};
const ERR = ['inaccuracy', 'mistake', 'miss', 'blunder'];

try {
  const A = await server.ssrLoadModule('/src/features/review/analyze.ts');
  const { loadBook } = await server.ssrLoadModule('/src/features/review/book.ts');
  const book = await loadBook();
  const short = (c) => ERR.map((k) => `${k.slice(0, 4)}:${c[k] ?? 0}`).join(' ');
  console.log('chess.com     W', short(CHESSCOM.white), '| B', short(CHESSCOM.black));
  let base = null;
  for (const mult of [1, 0.85, 0.7, 0.6, 0.5]) {
    globalThis.__ZZ_K = 0.00368208 * mult;
    const r = A.buildGameReview('diag', pgn, positions, settings, '', { book });
    const acc = `${r.accuracy.white.toFixed(1)}/${r.accuracy.black.toFixed(1)}`;
    console.log(`k×${mult.toFixed(2)} ${acc.padEnd(10)} W`, short(r.counts.white), '| B', short(r.counts.black));
    if (!base) base = r;
    else {
      const changed = r.moves
        .map((m, i) => (m.classification !== base.moves[i].classification ? `${m.moveNumber}${m.color === 'white' ? '.' : '...'}${m.san} ${base.moves[i].classification}→${m.classification} (loss ${m.winLoss.toFixed(1)})` : null))
        .filter(Boolean);
      if (changed.length) console.log('   ', changed.join('; '));
    }
  }
} finally {
  await server.close();
}
