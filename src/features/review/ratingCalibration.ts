import { lichessSpeed, type Speed } from './ratingCurve.ts';

/**
 * Library of the rating-curve calibration (scripts/build-rating-curve.mjs):
 * game and position filters, the fits and the bootstrap. Pure (no fs, no
 * network), so Vitest tests it and Node imports it directly (type stripping):
 * value imports use explicit `.ts` extensions and never come from classify.ts
 * or types.ts; only erasable syntax.
 */

export interface CalibrationGame {
  speed: Speed;
  /** Pair average of WhiteElo and BlackElo. */
  rating: number;
  /** White's result. */
  result: 0 | 0.5 | 1;
  /** `YYYY-MM` of the dump the game came from; set by the script. */
  month?: string;
  /** Positions that passed the filters. */
  positions: { ply: number; cp: number }[];
  /** SAN of every half-move; only with `parseLichessGame(…, { engineCheck: true })`. */
  sans?: string[];
}

export interface Bin {
  /** (rating - 1500) / 1000. */
  x: number;
  cp: number;
  /** Positions. */
  n: number;
  /** Sum of White's results. */
  s: number;
}

export interface ParseOptions {
  /**
   * Engine-check sample: the game must have NO `[%eval]` (every other filter
   * applies), `positions` carry `cp: 0` as a placeholder, and `sans` is filled.
   */
  engineCheck?: boolean;
}

const CP_LIMIT = 1000;
const MIN_PLY = 10;
const CLOCK_SHARE = 0.25;
const MAX_ELO_GAP = 150;
const MOVE_NUMBER = /^\d+\.+/;
const RESULT_TOKENS = new Set(['1-0', '0-1', '1/2-1/2', '*']);

function clockSeconds(text: string): number | null {
  const match = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(text);
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}

/** Game + position filters of §7.2; null when the game is rejected. */
export function parseLichessGame(
  headers: Readonly<Record<string, string>>,
  movetext: string,
  options: ParseOptions = {},
): CalibrationGame | null {
  const engineCheck = options.engineCheck === true;
  const hasEval = movetext.includes('[%eval');
  if (engineCheck ? hasEval : !hasEval) return null;
  if (!movetext.includes('[%clk')) return null;

  const whiteText = headers.WhiteElo;
  const blackText = headers.BlackElo;
  if (whiteText === undefined || blackText === undefined || !/^\d+$/.test(whiteText) || !/^\d+$/.test(blackText)) return null;
  const white = Number(whiteText);
  const black = Number(blackText);
  if (Math.abs(white - black) > MAX_ELO_GAP) return null;
  if (headers.Termination === 'Abandoned' || headers.Termination === 'Rules infraction') return null;

  const result = headers.Result === '1-0' ? 1 : headers.Result === '0-1' ? 0 : headers.Result === '1/2-1/2' ? 0.5 : null;
  if (result === null) return null;

  const timeControl = headers.TimeControl;
  const baseMatch = timeControl === undefined ? null : /^(\d+)\+\d+$/.exec(timeControl.trim());
  if (!baseMatch) return null;
  const speed = lichessSpeed(timeControl);
  if (speed === 'correspondence') return null;
  const base = Number(baseMatch[1]);
  const limit = CLOCK_SHARE * base;

  const positions: { ply: number; cp: number }[] = [];
  const sans: string[] = [];
  let ply = 0;
  let whiteClock = base;
  let blackClock = base;
  for (const [token] of movetext.matchAll(/\{[^}]*\}|[^\s{]+/g)) {
    if (token.startsWith('{')) {
      if (ply === 0) continue;
      const clk = /\[%clk ([^\]\s]+)\]/.exec(token);
      const seconds = clk ? clockSeconds(clk[1]) : null;
      if (seconds !== null) {
        if (ply % 2 === 1) whiteClock = seconds;
        else blackClock = seconds;
      }
      if (ply < MIN_PLY || whiteClock < limit || blackClock < limit) continue;
      if (engineCheck) {
        positions.push({ ply, cp: 0 });
        continue;
      }
      const ev = /\[%eval ([^\]\s]+)\]/.exec(token);
      if (!ev || ev[1].startsWith('#')) continue;
      const cp = Math.round(parseFloat(ev[1]) * 100);
      if (!Number.isFinite(cp)) continue;
      positions.push({ ply, cp: Math.max(-CP_LIMIT, Math.min(CP_LIMIT, cp)) });
      continue;
    }
    if (RESULT_TOKENS.has(token) || token.startsWith('$')) continue;
    const san = token.replace(MOVE_NUMBER, '');
    if (san === '') continue;
    ply++;
    sans.push(san);
  }
  if (positions.length === 0) return null;
  const game: CalibrationGame = { speed, rating: (white + black) / 2, result, positions };
  if (engineCheck) game.sans = sans;
  return game;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Maximum-likelihood k of `p = sigmoid(k * cp)`; the log-likelihood is concave in k, so bisect its derivative. */
export function fitK(bins: readonly Pick<Bin, 'cp' | 'n' | 's'>[]): number {
  const gradient = (k: number) => {
    let g = 0;
    for (const bin of bins) g += (bin.s - bin.n * sigmoid(k * bin.cp)) * bin.cp;
    return g;
  };
  let lo = 0;
  let hi = 0.05;
  if (gradient(lo) <= 0) return 0;
  if (gradient(hi) >= 0) return hi;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (gradient(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Solves A·v = g (small, symmetric, positive definite) by Gaussian elimination; null when singular. */
function solve(matrix: number[][], vector: number[]): number[] | null {
  const m = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < m; col++) {
    let pivot = col;
    for (let r = col + 1; r < m; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    if (Math.abs(a[pivot][col]) < 1e-300) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let r = col + 1; r < m; r++) {
      const f = a[r][col] / a[col][col];
      for (let c = col; c <= m; c++) a[r][c] -= f * a[col][c];
    }
  }
  const out = new Array<number>(m).fill(0);
  for (let r = m - 1; r >= 0; r--) {
    let sum = a[r][m];
    for (let c = r + 1; c < m; c++) sum -= a[r][c] * out[c];
    out[r] = sum / a[r][r];
  }
  return out;
}

/**
 * Fits `ln k = a + b·x + c·x²` (`c = 0` when `quadratic` is false) by maximum
 * likelihood with the fractional target `s / n`: Fisher scoring with a
 * backtracking line search on the cross-entropy log-likelihood.
 */
export function fitSmooth(bins: readonly Bin[], quadratic: boolean): { a: number; b: number; c: number } {
  const m = quadratic ? 3 : 2;
  const logLikelihood = (theta: number[]) => {
    let ll = 0;
    for (const bin of bins) {
      const eta = theta[0] + theta[1] * bin.x + (quadratic ? theta[2] * bin.x * bin.x : 0);
      const z = Math.exp(eta) * bin.cp;
      // log(sigmoid(z)) = -log1p(exp(-z)), written to stay finite for large |z|.
      const logP = -Math.log1p(Math.exp(-Math.abs(z))) + Math.min(z, 0);
      const logQ = logP - z;
      ll += bin.s * logP + (bin.n - bin.s) * logQ;
    }
    return ll;
  };

  const all = bins.map((bin) => ({ cp: bin.cp, n: bin.n, s: bin.s }));
  const k0 = fitK(all);
  let theta = [Math.log(k0 > 0 ? k0 : 1e-3), 0, 0].slice(0, m);
  let ll = logLikelihood(theta);
  for (let iter = 0; iter < 200; iter++) {
    const grad = new Array<number>(m).fill(0);
    const info = Array.from({ length: m }, () => new Array<number>(m).fill(0));
    for (const bin of bins) {
      const phi = quadratic ? [1, bin.x, bin.x * bin.x] : [1, bin.x];
      const eta = theta[0] + theta[1] * bin.x + (quadratic ? theta[2] * bin.x * bin.x : 0);
      const z = Math.exp(eta) * bin.cp;
      const p = sigmoid(z);
      const g = (bin.s - bin.n * p) * z;
      const w = bin.n * p * (1 - p) * z * z;
      for (let i = 0; i < m; i++) {
        grad[i] += g * phi[i];
        for (let j = 0; j < m; j++) info[i][j] += w * phi[i] * phi[j];
      }
    }
    for (let i = 0; i < m; i++) info[i][i] += 1e-9 * (1 + info[i][i]);
    const step = solve(info, grad);
    if (!step) break;
    let scale = 1;
    let improved = false;
    for (let tries = 0; tries < 40; tries++) {
      const candidate = theta.map((v, i) => v + scale * step[i]);
      const candidateLl = logLikelihood(candidate);
      if (candidateLl >= ll) {
        const move = Math.max(...step.map((v) => Math.abs(scale * v)));
        theta = candidate;
        ll = candidateLl;
        improved = move > 1e-12;
        break;
      }
      scale /= 2;
    }
    if (!improved) break;
  }
  return { a: theta[0], b: theta[1], c: quadratic ? theta[2] : 0 };
}

/** True when `ln k` is strictly increasing over [rmin, rmax] (its derivative is linear in x: check both ends). */
export function increasingOn(fit: { b: number; c: number }, rmin: number, rmax: number): boolean {
  const slope = (rating: number) => fit.b + 2 * fit.c * ((rating - 1500) / 1000);
  return slope(rmin) > 0 && slope(rmax) > 0;
}

/**
 * The 100-point bands holding at least `minGames` games: the longest run of
 * consecutive bands, from the start of its first band to the last rating of
 * its last one. Null when no band qualifies.
 */
export function validRange(games: readonly CalibrationGame[], minGames: number): { rmin: number; rmax: number } | null {
  const counts = new Map<number, number>();
  for (const game of games) {
    const band = Math.floor(game.rating / 100) * 100;
    counts.set(band, (counts.get(band) ?? 0) + 1);
  }
  const good = [...counts].filter(([, n]) => n >= minGames).map(([band]) => band).sort((p, q) => p - q);
  let best: { rmin: number; rmax: number } | null = null;
  let runStart = 0;
  for (let i = 0; i < good.length; i++) {
    if (i > 0 && good[i] !== good[i - 1] + 100) runStart = i;
    const length = i - runStart + 1;
    if (best === null || length > (best.rmax - best.rmin + 1) / 100) best = { rmin: good[runStart], rmax: good[i] + 99 };
  }
  return best;
}

/** Histogram of the games' positions by centipawn, as bins for `fitK`. */
function cpBins(games: readonly CalibrationGame[]): { cp: number; n: number; s: number }[] {
  const n = new Float64Array(2 * CP_LIMIT + 1);
  const s = new Float64Array(2 * CP_LIMIT + 1);
  for (const game of games) {
    for (const position of game.positions) {
      n[position.cp + CP_LIMIT]++;
      s[position.cp + CP_LIMIT] += game.result;
    }
  }
  const bins: { cp: number; n: number; s: number }[] = [];
  for (let j = 0; j < n.length; j++) if (n[j] > 0) bins.push({ cp: j - CP_LIMIT, n: n[j], s: s[j] });
  return bins;
}

/** Bins of (rating band of 100, cp) for the smooth fit; `x` is the position-weighted mean rating of the bin. */
export function binGames(games: readonly CalibrationGame[]): Bin[] {
  const map = new Map<number, { cp: number; n: number; s: number; sumX: number }>();
  for (const game of games) {
    const band = Math.floor(game.rating / 100);
    for (const position of game.positions) {
      const key = band * 4001 + position.cp + CP_LIMIT;
      let bin = map.get(key);
      if (!bin) {
        bin = { cp: position.cp, n: 0, s: 0, sumX: 0 };
        map.set(key, bin);
      }
      bin.n++;
      bin.s += game.result;
      bin.sumX += (game.rating - 1500) / 1000;
    }
  }
  return [...map.values()].map((bin) => ({ x: bin.sumX / bin.n, cp: bin.cp, n: bin.n, s: bin.s }));
}

/** k fitted on the games' positions. */
export function fitGames(games: readonly CalibrationGame[]): number {
  return fitK(cpBins(games));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 95% interval of k, resampling whole games (B resamples, percentiles 2.5 and 97.5). */
export function bootstrapK(games: readonly CalibrationGame[], B: number, seed: number): { lo: number; hi: number } {
  const random = mulberry32(seed);
  const ks: number[] = [];
  const sample = new Array<CalibrationGame>(games.length);
  for (let b = 0; b < B; b++) {
    for (let i = 0; i < games.length; i++) sample[i] = games[Math.floor(random() * games.length)];
    ks.push(fitK(cpBins(sample)));
  }
  ks.sort((p, q) => p - q);
  const at = (q: number) => ks[Math.min(ks.length - 1, Math.floor(q * ks.length))];
  return { lo: at(0.025), hi: at(0.975) };
}
