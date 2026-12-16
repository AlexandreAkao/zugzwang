// Pilot calibration of k in chance(cp) = 1 / (1 + exp(-k*cp)) by (speed, rating band).
// Filters follow section 7.2 of the classificacao-por-rating spec.
//   node calibrate.mjs <file.pgn | -> [outJson]
//   (`-` reads stdin, e.g. `zstd -dc x.pgn.zst | node calibrate.mjs -`)
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const K0 = 0.00368208;
const [input = '-', outJson = '/tmp/piloto/results.json'] = process.argv.slice(2);
const SEED = 20261216;

// ---------- parsing ----------
const stats = {
  games: 0, withEval: 0, eloBad: 0, eloGap: 0, termExcluded: 0, noResult: 0,
  correspondence: 0, edge179or479: 0, kept: 0, mateSkipped: 0, clamped: 0,
};
const games = []; // { speed, avg, timeForfeit, y, cps: Int16Array, plies: Uint16Array }

const speedOf = (tc) => {
  const m = /^(\d+)\+(\d+)$/.exec(tc ?? '');
  if (!m) return null;
  const est = Number(m[1]) + 40 * Number(m[2]);
  if (est === 179 || est === 479) stats.edge179or479++;
  return est < 179 ? 'bullet' : est < 479 ? 'blitz' : 'rapid';
};
const MOVE_RE = /(\d+)(\.{1,3})\s+[^\s{]+\s*\{([^}]*)\}/g;
const EVAL_RE = /\[%eval ([^\]\s]+)\]/;

function finishGame(h, movetext) {
  if (!h.Event) return;
  stats.games++;
  if (!movetext.includes('[%eval')) return;
  stats.withEval++;
  const we = Number(h.WhiteElo), be = Number(h.BlackElo);
  if (!/^\d+$/.test(h.WhiteElo ?? '') || !/^\d+$/.test(h.BlackElo ?? '')) { stats.eloBad++; return; }
  if (Math.abs(we - be) > 150) { stats.eloGap++; return; }
  if (h.Termination === 'Abandoned' || h.Termination === 'Rules infraction') { stats.termExcluded++; return; }
  const y = h.Result === '1-0' ? 1 : h.Result === '0-1' ? 0 : h.Result === '1/2-1/2' ? 0.5 : null;
  if (y === null) { stats.noResult++; return; }
  const speed = speedOf(h.TimeControl);
  if (!speed) { stats.correspondence++; return; }
  const cps = [], plies = [];
  for (const m of movetext.matchAll(MOVE_RE)) {
    const ply = 2 * Number(m[1]) - (m[2] === '.' ? 1 : 0);
    if (ply < 10) continue;
    const e = EVAL_RE.exec(m[3]);
    if (!e) continue;
    if (e[1].startsWith('#')) { stats.mateSkipped++; continue; }
    let cp = Math.round(parseFloat(e[1]) * 100);
    if (!Number.isFinite(cp)) continue;
    if (cp > 1000 || cp < -1000) { stats.clamped++; cp = Math.max(-1000, Math.min(1000, cp)); }
    cps.push(cp); plies.push(ply);
  }
  if (!cps.length) return;
  stats.kept++;
  games.push({
    speed, avg: (we + be) / 2, timeForfeit: h.Termination === 'Time forfeit', y,
    cps: Int16Array.from(cps), plies: Uint16Array.from(plies),
  });
}

const rl = createInterface({ input: input === '-' ? process.stdin : createReadStream(input), crlfDelay: Infinity });
let h = {}, mt = '';
for await (const line of rl) {
  if (line.startsWith('[')) {
    if (mt) { finishGame(h, mt); h = {}; mt = ''; }
    const m = /^\[(\w+) "(.*)"\]$/.exec(line);
    if (m) h[m[1]] = m[2];
  } else if (line.trim()) {
    mt += line + ' ';
  }
}
// The tail is truncated (partial zstd frame): only keep the last game if its movetext ends with a result.
if (mt && /(1-0|0-1|1\/2-1\/2|\*)\s*$/.test(mt)) finishGame(h, mt);

// ---------- fitting ----------
const N = 2001; // cp in [-1000, 1000]
function histOf(gs, { minPly = 10 } = {}) {
  const n = new Float64Array(N), s = new Float64Array(N);
  let pos = 0;
  for (const g of gs) {
    for (let i = 0; i < g.cps.length; i++) {
      if (g.plies[i] < minPly) continue;
      const j = g.cps[i] + 1000;
      n[j]++; s[j] += g.y; pos++;
    }
  }
  return { n, s, pos };
}
// Maximise sum_cp [ s*log p + (n-s)*log(1-p) ], p = sigmoid(k*cp).
// The log-likelihood is concave in k, so its derivative is decreasing: bisect on it.
function fitK({ n, s }) {
  const grad = (k) => {
    let g = 0;
    for (let j = 0; j < N; j++) {
      if (!n[j]) continue;
      const cp = j - 1000;
      g += (s[j] - n[j] / (1 + Math.exp(-k * cp))) * cp;
    }
    return g;
  };
  let lo = 0, hi = 0.05;
  if (grad(lo) <= 0) return 0;
  if (grad(hi) >= 0) return hi;
  for (let it = 0; it < 50; it++) {
    const mid = (lo + hi) / 2;
    if (grad(mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
let rngState = SEED >>> 0;
const rand = () => { // mulberry32
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function bootstrap(gs, B, opts) {
  const ks = [];
  for (let b = 0; b < B; b++) {
    const sample = new Array(gs.length);
    for (let i = 0; i < gs.length; i++) sample[i] = gs[(rand() * gs.length) | 0];
    ks.push(fitK(histOf(sample, opts)));
  }
  ks.sort((a, b) => a - b);
  const q = (x) => ks[Math.min(ks.length - 1, Math.floor(x * ks.length))];
  return { lo: q(0.025), hi: q(0.975), B };
}
function fit(gs, opts = {}, B = 0) {
  const hist = histOf(gs, opts);
  const k = fitK(hist);
  const out = { games: gs.length, positions: hist.pos, k, ratio: k / K0 };
  if (B && gs.length >= 30) {
    const bs = bootstrap(gs, B, opts);
    Object.assign(out, { kLo: bs.lo, kHi: bs.hi, ratioLo: bs.lo / K0, ratioHi: bs.hi / K0, B });
  }
  return out;
}

// ---------- report ----------
const fmt = (x, d = 3) => (x === undefined ? '' : x.toFixed(d));
const table = {};
for (const speed of ['bullet', 'blitz', 'rapid']) {
  const bySpeed = games.filter((g) => g.speed === speed);
  const bands = new Map();
  for (const g of bySpeed) {
    const b = Math.floor(g.avg / 100) * 100;
    if (!bands.has(b)) bands.set(b, []);
    bands.get(b).push(g);
  }
  table[speed] = [...bands.keys()].sort((a, b) => a - b).map((b) => ({ band: b, ...fit(bands.get(b), {}, 200) }));
}

const blitz = games.filter((g) => g.speed === 'blitz');
const target = blitz.filter((g) => g.avg >= 1150 && g.avg < 1300);
const high = blitz.filter((g) => g.avg >= 2200);
const focus = {
  'blitz 1150-1300 base (ply>=10, B=1000)': fit(target, {}, 1000),
  'blitz 1150-1300 sem time forfeit': fit(target.filter((g) => !g.timeForfeit), {}, 1000),
  'blitz 1150-1300 ply>=20': fit(target, { minPly: 20 }, 1000),
  'blitz >=2200': fit(high, {}, 1000),
  'blitz >=2200 sem time forfeit': fit(high.filter((g) => !g.timeForfeit), {}, 1000),
  'blitz 1150-1300 % time forfeit': { share: target.filter((g) => g.timeForfeit).length / target.length },
};

console.log('stats', stats);
for (const [speed, rows] of Object.entries(table)) {
  console.log(`\n== ${speed} ==  band  games  positions  k  k/k0  [boot95 k/k0, B=200]`);
  for (const r of rows) {
    console.log(`${String(r.band).padStart(5)} ${String(r.games).padStart(6)} ${String(r.positions).padStart(8)}  ${r.k.toExponential(4)}  ${fmt(r.ratio)}  [${fmt(r.ratioLo)}, ${fmt(r.ratioHi)}]`);
  }
}
console.log('\n== focus ==');
for (const [label, r] of Object.entries(focus)) {
  if ('share' in r) { console.log(label, fmt(r.share)); continue; }
  console.log(`${label.padEnd(44)} games=${r.games} pos=${r.positions} k=${r.k.toExponential(4)} k/k0=${fmt(r.ratio)} [${fmt(r.ratioLo)}, ${fmt(r.ratioHi)}] k=[${r.kLo?.toExponential(4)}, ${r.kHi?.toExponential(4)}]`);
}
writeFileSync(outJson, JSON.stringify({ input, stats, table, focus, K0 }, null, 2));
console.log('\nwrote', outJson);
