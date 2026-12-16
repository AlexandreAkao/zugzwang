#!/usr/bin/env node
/**
 * Calibrates the per-rating slope `k` of the win% curve and writes the table
 * the review uses to judge moves by rating (src/features/review/ratingCurveData.ts).
 *
 * Source: the lichess standard rated dumps (CC0, https://database.lichess.org),
 * the first N bytes of each monthly `.pgn.zst`. Games with `[%eval]` and
 * `[%clk]`, ratings within 150 of each other, not abandoned, positions from the
 * 10th half-move on with both clocks at 25% of the base time or more, evals in
 * centipawns clamped to ±1000, target = White's result. Per speed (bullet,
 * blitz, rapid) it fits `ln k = a + b·x + c·x²`, `x = (rating - 1500) / 1000`,
 * by maximum likelihood on the bins, over the 100-point bands that hold at
 * least 1,000 games (a straight line if the parabola is not increasing there).
 * Method and parameters: §7.2 of docs/superpowers/specs/2026-12-16-classificacao-por-rating-design.md.
 * The method lives in src/features/review/ratingCalibration.ts (tested by Vitest).
 *
 * Usage:
 *   node scripts/build-rating-curve.mjs                                  # last 4 months, 300 MB each
 *   node scripts/build-rating-curve.mjs --months 2026-08,2026-09 --bytes 100000000
 *   node scripts/build-rating-curve.mjs --files a.pgn,b.pgn.zst          # local files instead of the download
 *   node scripts/build-rating-curve.mjs --out /tmp/curve.ts --seed 20261216
 *   node scripts/build-rating-curve.mjs --engine-check 300 --engine-depth 12
 *
 * Needs `curl` and `zstd` on the PATH. Downloads are cached in
 * `<tmpdir>/zugzwang-rating-curve/` (never in the repository), together with
 * `calibration-log.txt`, a copy of what the script prints: per-band fits with
 * a bootstrap interval, k per month, a reliability table per speed, and the
 * pipeline check (bands ≥ 2200 must land within 20% of the objective K0).
 * `--engine-check n` also evaluates n games without `[%eval]` with the app's
 * Stockfish and compares its k with the one from lichess' evals.
 *
 * Regenerating the table needs CLASSIFIER_VERSION and CLASSIFIER_VERSION_NO_BOOK
 * (analyze.ts) bumped by 2, or the index entries already at the current version
 * are not redone.
 *
 * Node ≥ 22.18 is needed to import the TypeScript files directly.
 */
import { spawn, execFile } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Chess } from 'chess.js';
import {
  binGames,
  bootstrapK,
  fitGames,
  fitSmooth,
  increasingOn,
  parseLichessGame,
  validRange,
} from '../src/features/review/ratingCalibration.ts';
import { K0, kForRating } from '../src/features/review/ratingCurve.ts';
import { createNodeEngine } from './lib/node-stockfish.mjs';

const execFileAsync = promisify(execFile);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(tmpdir(), 'zugzwang-rating-curve');
const SPEEDS = ['bullet', 'blitz', 'rapid'];
const MIN_GAMES = 1000;
const BOOTSTRAP = 200;
const CHECK_BAND = { min: 1100, max: 1400 };
const HEADER =
  'Gerado por scripts/build-rating-curve.mjs — não editar à mão. Regerar exige subir CLASSIFIER_VERSION e CLASSIFIER_VERSION_NO_BOOK em 2 (analyze.ts).';

// ---------- arguments ----------
function parseArgs(argv) {
  const args = {
    months: null,
    bytes: 300_000_000,
    files: null,
    out: join(ROOT, 'src/features/review/ratingCurveData.ts'),
    seed: 20261216,
    engineCheck: 0,
    engineDepth: 12,
  };
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`falta o valor de ${flag}`);
    if (flag === '--months') args.months = value.split(',');
    else if (flag === '--bytes') args.bytes = Number(value);
    else if (flag === '--files') args.files = value.split(',');
    else if (flag === '--out') args.out = resolve(value);
    else if (flag === '--seed') args.seed = Number(value);
    else if (flag === '--engine-check') args.engineCheck = Number(value);
    else if (flag === '--engine-depth') args.engineDepth = Number(value);
    else throw new Error(`argumento desconhecido: ${flag}`);
  }
  for (const key of ['bytes', 'seed', 'engineCheck', 'engineDepth']) {
    if (!Number.isFinite(args[key])) throw new Error(`valor inválido em --${key}`);
  }
  return args;
}

/** The four calendar months before the current one, oldest first. */
function defaultMonths() {
  const now = new Date();
  const months = [];
  for (let back = 4; back >= 1; back--) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    months.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

// ---------- log ----------
const logLines = [];
function log(text = '') {
  logLines.push(text);
  console.log(text);
}

// ---------- input ----------
async function download(month, bytes) {
  const file = join(CACHE, `lichess_db_standard_rated_${month}-${bytes}.pgn.zst`);
  if (existsSync(file)) {
    log(`cache: ${file}`);
    return file;
  }
  const url = `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`;
  log(`baixando ${bytes} bytes de ${url}`);
  const partial = `${file}.part`;
  try {
    // --max-filesize is a hard cap: a server that ignores the Range header and starts sending the whole
    // dump (tens of GB) is cut off (curl exit 63, or 56 over HTTP/2) when it announces a size above it; the size check below
    // covers a server that does not announce one.
    await execFileAsync('curl', ['-sfr', `0-${bytes - 1}`, '--max-filesize', String(bytes), '-o', partial, url]);
  } catch (error) {
    // -f turns a 404 into exit 22 (some servers answer a range on a missing file with 56).
    await rm(partial, { force: true });
    if (error.code === 63) {
      throw new Error(`o servidor ignorou o intervalo pedido e o arquivo de ${month} passa de ${bytes} bytes: baixa interrompida`, { cause: error });
    }
    throw new Error(`não foi possível baixar o mês ${month} (curl saiu com ${error.code}; o mês pode não existir no lichess, ou o servidor ignorou o intervalo e passou do limite de ${bytes} bytes: curl pode relatar isso como 56 em HTTP/2): passe --months`, { cause: error });
  }
  const got = statSync(partial).size;
  if (got > bytes) {
    await rm(partial, { force: true });
    throw new Error(`o servidor devolveu ${got} bytes de ${month}, mais que os ${bytes} pedidos (intervalo ignorado)`);
  }
  await rename(partial, file);
  return file;
}

/** Plain-text lines of a `.pgn` or `.pgn.zst`; a truncated zstd tail is not an error. */
function openLines(file) {
  if (file.endsWith('.zst')) {
    const child = spawn('zstd', ['-dc', file], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 2000) stderr += chunk;
    });
    // A spawn error (no zstd on the PATH) or a failing exit must reach `readGames` and so `main().catch`.
    const done = new Promise((resolveDone, rejectDone) => {
      child.on('error', (error) => rejectDone(new Error(`não foi possível rodar zstd (está no PATH?): ${error.message}`)));
      child.on('close', (code, signal) => {
        // A truncated download ends in "Read error (39): premature end" (exit 1): expected, the tail game is dropped.
        if (code === 0 || /premature end|unexpected end of file/i.test(stderr)) resolveDone();
        else rejectDone(new Error(`zstd falhou em ${file} (${code === null ? `sinal ${signal}` : `saída ${code}`}): ${stderr.trim() || 'sem mensagem'}`));
      });
    });
    done.catch(() => {}); // observed by the caller through `lines.done`; avoids an unhandled rejection meanwhile
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.done = done;
    return lines;
  }
  return createInterface({ input: createReadStream(file), crlfDelay: Infinity });
}

/** Calls `onGame(headers, movetext)` for every complete game of the file. */
async function readGames(file, onGame) {
  let headers = {};
  let movetext = '';
  const lines = openLines(file);
  for await (const line of lines) {
    if (line.startsWith('[')) {
      if (movetext) {
        onGame(headers, movetext);
        headers = {};
        movetext = '';
      }
      const match = /^\[(\w+) "(.*)"\]$/.exec(line);
      if (match) headers[match[1]] = match[2];
    } else if (line.trim()) {
      movetext += `${line} `;
    }
  }
  await lines.done; // rejects when zstd could not run or failed for a reason other than a truncated tail
  // A truncated download ends mid-game: only a movetext that ends with a result counts.
  if (movetext && /(1-0|0-1|1\/2-1\/2|\*)\s*$/.test(movetext)) onGame(headers, movetext);
}

// ---------- statistics ----------
const fmtK = (k) => (k === null || k === undefined ? '-' : (k * 1000).toFixed(3));
const pct = (x) => `${(100 * x).toFixed(1)}%`;
const sigmoid = (z) => 1 / (1 + Math.exp(-z));

function fitSpeed(games) {
  const range = validRange(games, MIN_GAMES);
  if (!range) return { range: null, curve: null, linear: false };
  const inside = games.filter((game) => game.rating >= range.rmin && game.rating < range.rmax + 1);
  const bins = binGames(inside);
  let fit = fitSmooth(bins, true);
  let linear = false;
  if (!increasingOn(fit, range.rmin, range.rmax)) {
    fit = fitSmooth(bins, false);
    linear = true;
  }
  return { range, curve: { a: fit.a, b: fit.b, c: fit.c, rmin: range.rmin, rmax: range.rmax }, linear };
}

function buildData(bySpeed, source) {
  const curves = Object.fromEntries(SPEEDS.map((speed) => [speed, fitSpeed(bySpeed[speed])]));
  const { bullet } = curves;
  const own = bullet.range && bullet.range.rmin <= 1000 && bullet.range.rmax >= 2000;
  return {
    curves,
    data: {
      source,
      blitz: curves.blitz.curve,
      rapid: curves.rapid.curve,
      bullet: own ? bullet.curve : curves.blitz.curve === null ? null : 'blitz',
    },
  };
}

function reportBands(bySpeed, data, seed) {
  log('== 1. k por faixa de 100 (x1000; k0 x1000 = ' + fmtK(K0) + ') ==');
  for (const speed of SPEEDS) {
    const games = bySpeed[speed];
    const range = validRange(games, MIN_GAMES);
    log(`\n${speed}: ${games.length} partidas, faixa válida ${range ? `${range.rmin}-${range.rmax}` : 'nenhuma'}`);
    log('  faixa   partidas  posições   k faixa [IC 95%]            k modelo   k/k0');
    const bands = new Map();
    for (const game of games) {
      const band = Math.floor(game.rating / 100) * 100;
      if (!bands.has(band)) bands.set(band, []);
      bands.get(band).push(game);
    }
    for (const band of [...bands.keys()].sort((p, q) => p - q)) {
      const inBand = bands.get(band);
      if (inBand.length < 30) continue;
      const positions = inBand.reduce((sum, game) => sum + game.positions.length, 0);
      const k = fitGames(inBand);
      const { lo, hi } = bootstrapK(inBand, BOOTSTRAP, seed);
      const model = kForRating(band + 50, speed, data);
      log(
        `  ${band}  ${String(inBand.length).padStart(8)}  ${String(positions).padStart(8)}   ` +
          `${fmtK(k)} [${fmtK(lo)}, ${fmtK(hi)}]`.padEnd(28) +
          `${fmtK(model).padStart(8)}   ${(k / K0).toFixed(3)}`,
      );
    }
  }
}

function reportMonths(bySpeed, months) {
  log('\n== 2. k por mês, blitz 1200-1299 (x1000) ==');
  for (const month of months) {
    const games = bySpeed.blitz.filter((game) => game.month === month && game.rating >= 1200 && game.rating < 1300);
    log(`  ${month}  partidas ${String(games.length).padStart(7)}  k ${games.length >= 30 ? fmtK(fitGames(games)) : '-'}`);
  }
}

function reportReliability(bySpeed, data) {
  log('\n== 3. confiabilidade: chance observada contra prevista, por intervalo de 100 cp ==');
  for (const speed of SPEEDS) {
    const n = new Float64Array(20);
    const observed = new Float64Array(20);
    const predicted = new Float64Array(20);
    let modelled = false;
    for (const game of bySpeed[speed]) {
      const k = kForRating(game.rating, speed, data);
      if (k === null) continue;
      modelled = true;
      for (const { cp } of game.positions) {
        const j = Math.min(19, Math.floor((cp + 1000) / 100));
        n[j]++;
        observed[j] += game.result;
        predicted[j] += sigmoid(k * cp);
      }
    }
    log(`\n${speed}${modelled ? '' : ': sem curva, nada a prever'}`);
    if (!modelled) continue;
    log('  cp            posições  observada  prevista  diferença');
    for (let j = 0; j < 20; j++) {
      if (n[j] === 0) continue;
      const low = j * 100 - 1000;
      const label = `${low >= 0 ? '+' : ''}${low}..${low + 100 > 0 ? '+' : ''}${low + 100}`;
      const o = observed[j] / n[j];
      const p = predicted[j] / n[j];
      log(`  ${label.padEnd(13)} ${String(n[j]).padStart(8)}  ${pct(o).padStart(8)}  ${pct(p).padStart(8)}  ${((o - p) * 100).toFixed(1).padStart(8)} pp`);
    }
  }
}

function reportPipeline(bySpeed) {
  log(`\n== 4. conferência do pipeline: faixas >= 2200 dentro de k0 ±20% (k0 x1000 = ${fmtK(K0)}) ==`);
  let suspicious = false;
  for (const speed of ['blitz', 'rapid']) {
    const games = bySpeed[speed].filter((game) => game.rating >= 2200);
    if (games.length < 30) {
      log(`  ${speed}: ${games.length} partidas >= 2200, pouco para conferir`);
      suspicious = true;
      continue;
    }
    const k = fitGames(games);
    const ok = Math.abs(k / K0 - 1) <= 0.2;
    if (!ok) suspicious = true;
    log(`  ${speed}: ${games.length} partidas, k x1000 ${fmtK(k)}, k/k0 ${(k / K0).toFixed(3)}  ${ok ? 'OK' : 'SUSPEITO'}`);
  }
  log(suspicious ? '  resultado: SUSPEITO' : '  resultado: OK');
}

// ---------- engine check ----------
/** Positions (ply, FEN, history) that the filters kept, from the SAN list of an eval-less game. */
function enginePositions(game) {
  const chess = new Chess();
  const moves = [];
  const keep = new Set(game.positions.map((position) => position.ply));
  const out = [];
  for (let i = 0; i < game.sans.length; i++) {
    let move;
    try {
      move = chess.move(game.sans[i]);
    } catch {
      return out;
    }
    moves.push(move.from + move.to + (move.promotion ?? ''));
    if (keep.has(i + 1)) out.push({ fen: chess.fen(), moves: [...moves] });
  }
  return out;
}

async function runEngineCheck(sample, depth, lichessGames) {
  log(`\n== engine-check: ${sample.length} partidas de blitz ${CHECK_BAND.min}-${CHECK_BAND.max} sem [%eval], profundidade ${depth} ==`);
  const engine = await createNodeEngine(ROOT);
  const engineGames = [];
  try {
    let done = 0;
    for (const game of sample) {
      await engine.newGame();
      const positions = [];
      for (const { fen, moves } of enginePositions(game)) {
        const result = await engine.analyze(fen, { depth, multiPv: 1, history: { start: 'startpos', moves } });
        const score = result.lines[0]?.score;
        if (!score || score.type !== 'cp') continue;
        positions.push({ ply: moves.length, cp: Math.max(-1000, Math.min(1000, Math.round(score.value))) });
      }
      if (positions.length) engineGames.push({ ...game, positions, sans: undefined });
      done++;
      if (done % 10 === 0) process.stderr.write(`\rengine-check ${done}/${sample.length}`);
    }
    process.stderr.write('\n');
  } finally {
    engine.dispose();
  }
  const reference = lichessGames.filter((game) => game.rating >= CHECK_BAND.min && game.rating < CHECK_BAND.max);
  const positionsOf = (games) => games.reduce((sum, game) => sum + game.positions.length, 0);
  if (engineGames.length === 0 || reference.length === 0) {
    log('  amostra vazia: nada a comparar');
    return;
  }
  const kEngine = fitGames(engineGames);
  const kLichess = fitGames(reference);
  const diff = kEngine / kLichess - 1;
  log(`  motor:  ${engineGames.length} partidas, ${positionsOf(engineGames)} posições, k x1000 ${fmtK(kEngine)}`);
  log(`  lichess: ${reference.length} partidas, ${positionsOf(reference)} posições, k x1000 ${fmtK(kLichess)}`);
  log(`  diferença ${(100 * diff).toFixed(1)}%  ${Math.abs(diff) > 0.15 ? 'ACIMA DE 15%: ATENÇÃO' : 'dentro de 15%'}`);
}

// ---------- output ----------
function curveSource(curve) {
  if (curve === null) return 'null';
  if (curve === 'blitz') return "'blitz'";
  const { a, b, c, rmin, rmax } = curve;
  return `{ a: ${a}, b: ${b}, c: ${c}, rmin: ${rmin}, rmax: ${rmax} }`;
}

function renderOutput({ data, months, bytesRead, counts }) {
  const lines = [
    "import type { RatingCurveData } from './ratingCurve.ts';",
    '',
    '/**',
    ` * ${HEADER}`,
    ' *',
    ` * Meses: ${months.length ? months.join(', ') : 'arquivos locais'}`,
    ` * Bytes lidos: ${bytesRead}`,
    ...SPEEDS.map((speed) => ` * ${speed}: ${counts[speed].games} partidas, ${counts[speed].positions} posições`),
    ` * Data: ${new Date().toISOString().slice(0, 10)}`,
    ' */',
    'export const RATING_CURVE: RatingCurveData = {',
    `  source: ${JSON.stringify(data.source)},`,
    `  blitz: ${curveSource(data.blitz)},`,
    `  rapid: ${curveSource(data.rapid)},`,
    `  bullet: ${curveSource(data.bullet)},`,
    '};',
    '',
  ];
  return lines.join('\n');
}

// ---------- main ----------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  await mkdir(CACHE, { recursive: true });

  const sources = [];
  let months = [];
  if (args.files) {
    sources.push(...args.files.map((file) => ({ file: resolve(file), month: undefined })));
  } else {
    months = args.months ?? defaultMonths();
    for (const month of months) sources.push({ file: await download(month, args.bytes), month });
  }

  const games = [];
  const checkSample = [];
  let total = 0;
  let bytesRead = 0;
  for (const { file, month } of sources) {
    bytesRead += statSync(file).size;
    log(`lendo ${file}`);
    await readGames(file, (headers, movetext) => {
      total++;
      const game = parseLichessGame(headers, movetext);
      if (game) {
        if (month) game.month = month;
        games.push(game);
      } else if (checkSample.length < args.engineCheck && !movetext.includes('[%eval')) {
        const candidate = parseLichessGame(headers, movetext, { engineCheck: true });
        if (candidate && candidate.speed === 'blitz' && candidate.rating >= CHECK_BAND.min && candidate.rating < CHECK_BAND.max) {
          checkSample.push(candidate);
        }
      }
    });
  }
  log(`${total} partidas lidas, ${games.length} aproveitadas`);
  if (games.length === 0) throw new Error('nenhuma partida aproveitada: confira os arquivos ou passe --months');

  const bySpeed = Object.fromEntries(SPEEDS.map((speed) => [speed, games.filter((game) => game.speed === speed)]));
  const counts = Object.fromEntries(
    SPEEDS.map((speed) => [
      speed,
      { games: bySpeed[speed].length, positions: bySpeed[speed].reduce((sum, game) => sum + game.positions.length, 0) },
    ]),
  );
  const source = `lichess ${args.files ? args.files.length + ' files' : months.join(',')}, ${bytesRead} bytes`;
  const { curves, data } = buildData(bySpeed, source);

  log('');
  for (const speed of SPEEDS) {
    const { range, curve, linear } = curves[speed];
    log(
      `${speed}: ${range ? `faixa ${range.rmin}-${range.rmax}, ${linear ? 'reta' : 'parábola'}` : 'sem faixa válida'}` +
        (curve ? `, a=${curve.a.toFixed(4)} b=${curve.b.toFixed(4)} c=${curve.c.toFixed(4)}` : '') +
        (speed === 'bullet' && data.bullet === 'blitz' ? ' (usa a curva do blitz)' : ''),
    );
  }
  log('');

  // The reports never fail the run: a problem in one of them is logged and the next goes on.
  const sections = [
    () => reportBands(bySpeed, data, args.seed),
    () => reportMonths(bySpeed, months),
    () => reportReliability(bySpeed, data),
    () => reportPipeline(bySpeed),
  ];
  for (const section of sections) {
    try {
      section();
    } catch (error) {
      log(`  (seção falhou: ${error instanceof Error ? error.message : error})`);
    }
  }

  if (args.engineCheck > 0) {
    try {
      await runEngineCheck(checkSample, args.engineDepth, bySpeed.blitz);
    } catch (error) {
      log(`  (engine-check falhou: ${error instanceof Error ? error.message : error})`);
    }
  }

  // The log goes to disk first: a failure writing the table must not lose the calibration report.
  const logFile = join(CACHE, 'calibration-log.txt');
  log(`\nlog em ${logFile}`);
  await writeFile(logFile, `${logLines.join('\n')}\n`);
  await mkdir(dirname(args.out), { recursive: true });
  await writeFile(args.out, renderOutput({ data, months, bytesRead, counts }));
  console.log(`escrito ${args.out}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
