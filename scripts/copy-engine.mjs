// Copies the single-threaded "lite" Stockfish WASM build into public/engine so
// Vite serves it in dev and copies it into dist on build. No COOP/COEP needed.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'node_modules', 'stockfish', 'bin');
const outDir = join(root, 'public', 'engine');
const files = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

if (!existsSync(srcDir)) {
  console.warn('[copy-engine] node_modules/stockfish not found; skipping');
  process.exit(0);
}
mkdirSync(outDir, { recursive: true });
for (const file of files) {
  const from = join(srcDir, file);
  const to = join(outDir, file);
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
  copyFileSync(from, to);
  console.log(`[copy-engine] ${file} -> public/engine/`);
}
