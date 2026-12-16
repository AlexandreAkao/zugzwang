// Checks whether the rook on c6 was en prise before 21.Rxa6 (SEE with Black to move).
//   node see-check.mjs <projectRoot> <positionsJson>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const [root, posFile] = process.argv.slice(2);
const positions = JSON.parse(readFileSync(posFile, 'utf8'));
const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);
const server = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
try {
  const { staticExchange } = await server.ssrLoadModule('/src/features/review/moveClass.ts');
  const { Chess } = await server.ssrLoadModule('chess.js');
  const fen = positions[40].fen;
  const p = fen.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-';
  const passed = new Chess(p.join(' '));
  console.log('before 21.Rxa6:', fen);
  for (const sq of ['c6', 'a4', 'e5']) console.log(`SEE for Black on ${sq}:`, staticExchange(passed, sq));
  console.log('lines:', JSON.stringify(positions[40].lines.map((l) => ({ score: l.score, pv: l.pv.slice(0, 6) }))));
} finally {
  await server.close();
}
