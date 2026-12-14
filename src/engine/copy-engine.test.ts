/// <reference types="node" />
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it.each(['package', 'js', 'wasm'])('fails the build with a clear error for a missing Stockfish %s', (missing) => {
  const root = mkdtempSync(join(tmpdir(), 'copy-engine-'));
  try {
    mkdirSync(join(root, 'scripts'));
    const script = join(root, 'scripts', 'copy-engine.mjs');
    copyFileSync('scripts/copy-engine.mjs', script);
    if (missing !== 'package') {
      const bin = join(root, 'node_modules', 'stockfish', 'bin');
      mkdirSync(bin, { recursive: true });
      const present = missing === 'js' ? 'wasm' : 'js';
      writeFileSync(join(bin, `stockfish-19-lite-single.${present}`), '');
    }
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('[copy-engine]');
    expect(result.stderr).toContain('node_modules/stockfish');
    if (missing !== 'package') expect(result.stderr).toContain(`stockfish-19-lite-single.${missing}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
