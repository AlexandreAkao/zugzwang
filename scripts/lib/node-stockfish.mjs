/**
 * Loads the app's Stockfish (the `stockfish` package, `lite-single` build, the
 * same one `scripts/copy-engine.mjs` ships) in Node and wraps it in the app's
 * own `StockfishEngine`, so scripts talk to it through the `ChessEngine`
 * interface of src/engine/types.ts.
 *
 * Node ≥ 22.18 is needed to import the TypeScript engine files directly.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * @param {string} root project root (where `node_modules/stockfish` lives)
 * @returns {Promise<import('../../src/engine/types.ts').ChessEngine>}
 */
export async function createNodeEngine(root) {
  const require = createRequire(join(root, 'package.json'));
  const stockfish = require('stockfish');
  const { StockfishEngine } = await import(pathToFileURL(join(root, 'src/engine/stockfish.ts')).href);
  const makeWorker = () => {
    const worker = { onmessage: null, onerror: null };
    const engine = stockfish('lite-single', (line) => worker.onmessage?.({ data: line }));
    worker.postMessage = (command) => engine.processCommand(command);
    worker.terminate = () => engine.terminate();
    return worker;
  };
  const engine = new StockfishEngine(makeWorker);
  await engine.ready();
  return engine;
}
