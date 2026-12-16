// Flatter win% curve for the classes, Miss rule judged on the lichess curve.
//   node sweep2.mjs <projectRoot> <pgnFile> <positionsJson>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, pgnFile, posFile] = process.argv.slice(2);
const pgn = readFileSync(pgnFile, 'utf8');
const positions = JSON.parse(readFileSync(posFile, 'utf8'));
const settings = { depth: 18, movetimeMs: null, multiPv: 2 };
const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);

const MISS_HEAD = 'function isMiss(ctx: ClassifyContext): boolean {\n  const { judgement: j } = ctx;';
const HELPER = `
function __toLichess(j: MoveJudgement): MoveJudgement {
  const k0 = 0.00368208;
  const k = (globalThis as { __ZZ_K?: number }).__ZZ_K ?? k0;
  const map = (w: number) => (w <= 0 || w >= 100 ? w : 100 / (1 + Math.pow(100 / w - 1, k0 / k)));
  return { ...j, winBefore: map(j.winBefore), winAfter: map(j.winAfter) };
}
`;
const server = await createServer({
  root, configFile: false, logLevel: 'error', appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
  plugins: [{
    name: 'flat-curve', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/features/review/classify.ts')) {
        const out = code.replace('-0.00368208 * c', '-(globalThis.__ZZ_K ?? 0.00368208) * c');
        if (out === code) throw new Error('constant not found');
        return out;
      }
      if (id.endsWith('/features/review/moveClass.ts')) {
        if (!code.includes(MISS_HEAD)) throw new Error('isMiss not found');
        return code.replace(MISS_HEAD, 'function isMiss(ctx: ClassifyContext): boolean {\n  const j = __toLichess(ctx.judgement);') + HELPER;
      }
      return null;
    },
  }],
});

const ERR = ['inaccuracy', 'mistake', 'miss', 'blunder'];
const short = (c) => ERR.map((k) => `${k.slice(0, 4)}:${c[k] ?? 0}`).join(' ');
try {
  const A = await server.ssrLoadModule('/src/features/review/analyze.ts');
  const { loadBook } = await server.ssrLoadModule('/src/features/review/book.ts');
  const book = await loadBook();
  console.log('chess.com          W inac:3 mist:1 miss:3 blun:1 | B inac:1 mist:3 miss:0 blun:2   (59.9/63.7)');
  for (const mult of [1, 0.6, 0.55, 0.5, 0.45]) {
    globalThis.__ZZ_K = 0.00368208 * mult;
    const r = A.buildGameReview('diag', pgn, positions, settings, '', { book });
    const acc = `${r.accuracy.white.toFixed(1)}/${r.accuracy.black.toFixed(1)}`;
    console.log(`k×${mult.toFixed(2)} ${acc.padEnd(11)} W`, short(r.counts.white), '| B', short(r.counts.black));
    const errs = r.moves.filter((m) => ERR.includes(m.classification))
      .map((m) => `${m.moveNumber}${m.color === 'white' ? '.' : '...'}${m.san}=${m.classification.slice(0, 4)}`);
    console.log('    ', errs.join(' '));
  }
} finally {
  await server.close();
}
