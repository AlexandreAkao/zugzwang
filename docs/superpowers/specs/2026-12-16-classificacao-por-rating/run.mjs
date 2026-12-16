// Runs a PGN through Zugzwang's own review pipeline (engine + buildGameReview)
// and prints per-move win% loss and classes. Usage:
//   node run.mjs <projectRoot> <pgnFile> <outDir> [depth] [multiPv]
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, pgnFile, outDir, depthArg = '18', mpvArg = '2'] = process.argv.slice(2);
const pgn = readFileSync(pgnFile, 'utf8');
const settings = { depth: Number(depthArg), movetimeMs: null, multiPv: Number(mpvArg) };
const cacheFile = join(outDir, `positions-d${settings.depth}-mpv${settings.multiPv}.json`);

const require = createRequire(join(root, 'package.json'));
const sf = require('stockfish');
const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);
const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
});

try {
  const load = (p) => server.ssrLoadModule(p);
  const A = await load('/src/features/review/analyze.ts');
  const C = await load('/src/features/review/classify.ts');
  const { parseGame } = await load('/src/features/review/pgn.ts');
  const { loadBook } = await load('/src/features/review/book.ts');
  const book = await loadBook();
  const game = parseGame(pgn);

  let positions;
  if (existsSync(cacheFile)) {
    positions = JSON.parse(readFileSync(cacheFile, 'utf8'));
  } else {
    const { StockfishEngine } = await load('/src/engine/stockfish.ts');
    const makeWorker = () => {
      const w = { onmessage: null, onerror: null };
      const eng = sf('lite-single', (line) => w.onmessage?.({ data: line }));
      w.postMessage = (cmd) => eng.processCommand(cmd);
      w.terminate = () => eng.terminate();
      return w;
    };
    const engine = new StockfishEngine(makeWorker);
    const t0 = Date.now();
    positions = await A.analyzePositions(game.fens, engine, settings, {
      moves: game.plies.map((p) => p.uci),
      onProgress: (p) => process.stderr.write(`\r${p.done}/${p.total} ${((Date.now() - t0) / 1000).toFixed(0)}s`),
    });
    process.stderr.write('\n');
    engine.dispose();
    writeFileSync(cacheFile, JSON.stringify(positions));
  }

  const fmt = (s) => C.formatScore(s);
  const report = (label) => {
    const r = A.buildGameReview('diag', pgn, positions, settings, new Date().toISOString(), { book });
    const rows = r.moves.map((m) => ({
      n: `${m.moveNumber}${m.color === 'white' ? '.' : '...'}`,
      san: m.san,
      before: fmt(m.evalBefore),
      after: fmt(m.evalAfter),
      winB: m.winBefore.toFixed(1),
      winA: m.winAfter.toFixed(1),
      loss: m.winLoss.toFixed(1),
      acc: m.accuracy.toFixed(0),
      cls: m.classification,
      judged: m.judged,
      best: m.bestSan ?? '',
    }));
    return { label, accuracy: r.accuracy, counts: r.counts, rows };
  };

  const base = report('lichess thresholds (current)');
  C.THRESHOLDS.blunder = 20;
  const b20 = report('blunder >= 20');
  C.THRESHOLDS.blunder = 15;

  writeFileSync(join(outDir, `report-d${settings.depth}-mpv${settings.multiPv}.json`), JSON.stringify({ base, b20 }, null, 2));
  for (const rep of [base, b20]) {
    console.log(`\n=== ${rep.label} ===`);
    console.log('accuracy', rep.accuracy);
    for (const side of ['white', 'black']) {
      const c = Object.entries(rep.counts[side]).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(' ');
      console.log(side, c);
    }
  }
  console.log('\nper move (current classifier):');
  console.table(base.rows.map((r, i) => ({ ...r, b20: b20.rows[i].cls === r.cls ? '' : b20.rows[i].cls })));
} finally {
  await server.close();
}
