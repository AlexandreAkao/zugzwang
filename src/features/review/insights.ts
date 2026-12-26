import { getLocale, msg, type Locale } from '../../i18n/index.ts';
import type { StoredGame } from '../../lib/games';
import { chancesFor, entryFor } from './chances';
import { LABELS } from './labels';
import { INSIGHT_TEXT } from './messages';
import { familyName, openingFamilyKey } from './openings';
import {
  CHANCE_KINDS,
  MOVE_CLASSES,
  PHASES,
  SERIOUS_CLASSES,
  emptyClassCounts,
  type ChanceKind,
  type Color,
  type MistakeRecord,
  type Motif,
  type MoveClass,
  type Phase,
  type PieceKind,
  type ReviewIndexEntry,
} from './types';

/**
 * "Onde estou errando": aggregates the review index across games, counting only
 * the user's own moves in games against people (games without a known `playerColor`
 * and games against the bot are skipped).
 * "Erros graves" = Erro + Perdeu (miss) + Blunder.
 */

export interface PhaseStat {
  phase: Phase;
  moves: number;
  inaccuracies: number;
  mistakes: number;
  misses: number;
  blunders: number;
  /** Mistakes + misses + blunders per 100 moves in this phase. */
  seriousPer100: number | null;
}

/** Group key of games whose opening is unknown (`OpeningStat.key`). */
export const UNKNOWN_OPENING_KEY = '';

export interface OpeningStat {
  /** Locale-independent group key: opening family key (see `openingFamilyKey`). */
  key: string;
  /** Family name in the locale the insights were computed for. */
  name: string;
  games: number;
  avgAccuracy: number | null;
  inaccuracies: number;
  mistakes: number;
  misses: number;
  blunders: number;
  seriousPerGame: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface PieceStat {
  piece: PieceKind;
  inaccuracies: number;
  mistakes: number;
  misses: number;
  blunders: number;
}

export interface MotifStat {
  motif: Motif;
  count: number;
  games: number;
  /** missed_mate / allowed_mate: the most frequent mate distance (ties → shorter mate); null otherwise. */
  mateIn: number | null;
}

export interface TrendPoint {
  gameId: string;
  date: string;
  accuracy: number;
  opponent: string;
  result: 'win' | 'draw' | 'loss' | 'unknown';
}

export interface WorstPosition extends MistakeRecord {
  gameId: string;
  opponent: string;
  opening: string | null;
  playedAt: string | null;
}

/** The opponents' serious mistakes that gave the user an edge (see `chances.ts`). */
export interface ChanceStats {
  total: number;
  /** Answered without a serious mistake. */
  taken: number;
  missed: Record<ChanceKind, number>;
}

export interface Insights {
  games: number;
  gamesWithoutColor: number;
  /** Reviewed games against the bot with a known color, left out of every figure here. */
  gamesAgainstBot: number;
  moves: number;
  avgAccuracy: number | null;
  counts: Record<MoveClass, number>;
  blundersPerGame: number | null;
  mistakesPerGame: number | null;
  byPhase: PhaseStat[];
  byOpening: OpeningStat[];
  byPiece: PieceStat[];
  motifs: MotifStat[];
  trend: TrendPoint[];
  worst: WorstPosition[];
  chances: ChanceStats;
  /** Structured biggest weakness (locale-independent). */
  weakness: Weakness | null;
  /** `weakness` as a short phrase in the locale the insights were computed for. */
  topWeakness: string | null;
}

/** The message key that says why no reviewed game counts; for insights with zero `games`. */
export function emptyReason(ins: Pick<Insights, 'gamesWithoutColor' | 'gamesAgainstBot'>): 'none' | 'onlyBot' | 'noneCounted' {
  if (ins.gamesAgainstBot === 0) return 'none';
  return ins.gamesWithoutColor === 0 ? 'onlyBot' : 'noneCounted';
}

export interface Weakness {
  kind: 'blunder' | 'miss' | 'mistake' | 'inaccuracy';
  phase: Phase;
  /** Opening family key concentrating those errors, if any. */
  opening: string | null;
}

interface UserGame {
  game: StoredGame;
  entry: ReviewIndexEntry;
  color: Color;
  mistakes: MistakeRecord[];
}

function gameDate(g: StoredGame): string {
  return g.playedAt ?? g.importedAt;
}

export function resultFor(result: string, color: Color): TrendPoint['result'] {
  if (result === '1/2-1/2') return 'draw';
  if (result === '1-0') return color === 'white' ? 'win' : 'loss';
  if (result === '0-1') return color === 'black' ? 'win' : 'loss';
  return 'unknown';
}

function userGames(games: StoredGame[], index: Record<string, ReviewIndexEntry>) {
  const list: UserGame[] = [];
  let withoutColor = 0;
  let againstBot = 0;
  for (const game of games) {
    const entry = entryFor(index, game);
    if (!entry) continue;
    if (!game.playerColor) {
      withoutColor++;
      continue;
    }
    if (game.source === 'bot') {
      againstBot++;
      continue;
    }
    const color = game.playerColor;
    list.push({ game, entry, color, mistakes: entry.mistakes.filter((m) => m.color === color) });
  }
  return { list, withoutColor, againstBot };
}

function chanceStats(list: UserGame[]): ChanceStats {
  const all = list.flatMap(({ entry, color }) => chancesFor(entry, color));
  const missed = CHANCE_KINDS.map((kind) => [kind, all.filter((c) => c.kind === kind && !c.taken).length]);
  return {
    total: all.length,
    taken: all.filter((c) => c.taken).length,
    missed: Object.fromEntries(missed) as Record<ChanceKind, number>,
  };
}

const isSerious = (c: MoveClass) => SERIOUS_CLASSES.includes(c);

export function computeInsights(
  games: StoredGame[],
  index: Record<string, ReviewIndexEntry>,
  worstLimit = 12,
  locale: Locale = getLocale(),
): Insights {
  const { list, withoutColor, againstBot } = userGames(games, index);
  const counts = emptyClassCounts();
  let moves = 0;
  const accs: number[] = [];

  const phase: Record<Phase, PhaseStat> = Object.fromEntries(
    PHASES.map((p) => [p, { phase: p, moves: 0, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0, seriousPer100: null }]),
  ) as Record<Phase, PhaseStat>;
  const openings = new Map<string, OpeningStat & { accSum: number; accN: number }>();
  const pieces = new Map<PieceKind, PieceStat>();
  const motifs = new Map<Motif, { count: number; games: Set<string>; mates: Map<number, number> }>();
  const worst: WorstPosition[] = [];

  for (const ug of list) {
    const { game, entry, color } = ug;
    for (const c of MOVE_CLASSES) counts[c] += entry.counts[color]?.[c] ?? 0;
    const userMoves = PHASES.reduce((s, p) => s + (entry.phaseMoves[color]?.[p] ?? 0), 0);
    moves += userMoves;
    const acc = entry.accuracy[color];
    if (acc !== null && acc !== undefined) accs.push(acc);
    for (const p of PHASES) phase[p].moves += entry.phaseMoves[color]?.[p] ?? 0;

    const key = openingFamilyKey(game.opening) ?? UNKNOWN_OPENING_KEY;
    let o = openings.get(key);
    if (!o) {
      const name = key === UNKNOWN_OPENING_KEY ? msg(INSIGHT_TEXT, locale).unknownOpening : familyName(key, locale);
      o = { key, name, games: 0, avgAccuracy: null, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0, seriousPerGame: 0, wins: 0, draws: 0, losses: 0, accSum: 0, accN: 0 };
      openings.set(key, o);
    }
    o.games++;
    if (acc !== null && acc !== undefined) {
      o.accSum += acc;
      o.accN++;
    }
    const r = resultFor(game.result, color);
    if (r === 'win') o.wins++;
    else if (r === 'draw') o.draws++;
    else if (r === 'loss') o.losses++;

    for (const m of ug.mistakes) {
      const ph = phase[m.phase];
      let pc = pieces.get(m.piece);
      if (!pc) {
        pc = { piece: m.piece, inaccuracies: 0, mistakes: 0, misses: 0, blunders: 0 };
        pieces.set(m.piece, pc);
      }
      if (m.classification === 'inaccuracy') {
        ph.inaccuracies++;
        o.inaccuracies++;
        pc.inaccuracies++;
      } else if (m.classification === 'mistake') {
        ph.mistakes++;
        o.mistakes++;
        pc.mistakes++;
      } else if (m.classification === 'miss') {
        ph.misses++;
        o.misses++;
        pc.misses++;
      } else if (m.classification === 'blunder') {
        ph.blunders++;
        o.blunders++;
        pc.blunders++;
      }
      for (const motif of m.motifs) {
        let ms = motifs.get(motif);
        if (!ms) {
          ms = { count: 0, games: new Set(), mates: new Map() };
          motifs.set(motif, ms);
        }
        ms.count++;
        ms.games.add(game.id);
        const mate = motif === 'missed_mate' ? m.missedMate : motif === 'allowed_mate' ? m.allowedMate : null;
        if (mate !== null && mate !== 0) ms.mates.set(Math.abs(mate), (ms.mates.get(Math.abs(mate)) ?? 0) + 1);
      }
      if (isSerious(m.classification) || m.allowedMate !== null || m.missedMate !== null) {
        worst.push({
          ...m,
          gameId: game.id,
          opponent: color === 'white' ? game.black : game.white,
          opening: game.opening ?? null,
          playedAt: game.playedAt,
        });
      }
    }
  }

  for (const p of PHASES) {
    const s = phase[p];
    s.seriousPer100 = s.moves > 0 ? ((s.mistakes + s.misses + s.blunders) / s.moves) * 100 : null;
  }

  const byOpening: OpeningStat[] = [...openings.values()]
    .map(({ accSum, accN, ...o }) => ({
      ...o,
      avgAccuracy: accN > 0 ? accSum / accN : null,
      seriousPerGame: (o.mistakes + o.misses + o.blunders) / o.games,
    }))
    .sort((a, b) => b.mistakes + b.misses + b.blunders - (a.mistakes + a.misses + a.blunders) || b.games - a.games);

  const pieceScore = (p: PieceStat) => p.blunders * 3 + p.misses * 2.5 + p.mistakes * 2 + p.inaccuracies;
  const byPiece = [...pieces.values()].sort((a, b) => pieceScore(b) - pieceScore(a));

  const motifStats: MotifStat[] = [...motifs.entries()]
    .map(([motif, v]) => ({ motif, count: v.count, games: v.games.size, mateIn: mostFrequentMate(v.mates) }))
    .sort((a, b) => b.count - a.count);

  const trend: TrendPoint[] = list
    .filter((ug) => ug.entry.accuracy[ug.color] !== null && ug.entry.accuracy[ug.color] !== undefined)
    .map((ug) => ({
      gameId: ug.game.id,
      date: gameDate(ug.game),
      accuracy: ug.entry.accuracy[ug.color] as number,
      opponent: ug.color === 'white' ? ug.game.black : ug.game.white,
      result: resultFor(ug.game.result, ug.color),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  worst.sort((a, b) => b.winLoss - a.winLoss || (b.allowedMate !== null ? 1 : 0) - (a.allowedMate !== null ? 1 : 0));

  const n = list.length;
  const insights: Insights = {
    games: n,
    gamesWithoutColor: withoutColor,
    gamesAgainstBot: againstBot,
    moves,
    avgAccuracy: accs.length ? accs.reduce((s, x) => s + x, 0) / accs.length : null,
    counts,
    blundersPerGame: n ? counts.blunder / n : null,
    mistakesPerGame: n ? counts.mistake / n : null,
    byPhase: PHASES.map((p) => phase[p]),
    byOpening,
    byPiece,
    motifs: motifStats,
    trend,
    worst: worst.slice(0, worstLimit),
    chances: chanceStats(list),
    weakness: null,
    topWeakness: null,
  };
  insights.weakness = findWeakness(insights, list);
  insights.topWeakness = insights.weakness ? weaknessText(insights.weakness, locale) : null;
  return insights;
}

/** Most frequent key of a mate-distance tally (ties → shorter mate); null when empty. */
function mostFrequentMate(mates: Map<number, number>): number | null {
  let best: number | null = null;
  let bestN = 0;
  for (const [n, count] of mates) {
    if (count > bestN || (count === bestN && best !== null && n < best)) {
      best = n;
      bestN = count;
    }
  }
  return best;
}

/** "com a Defesa Siciliana" / "with the Sicilian Defense" (`name` already in `locale`). */
export function withOpening(name: string, locale: Locale = getLocale()): string {
  return msg(INSIGHT_TEXT, locale).withOpening(name);
}

/**
 * Short phrase for the user's biggest weakness, e.g.
 * "Blunders no meio-jogo com a Defesa Siciliana" /
 * "Blunders in the middlegame with the Sicilian Defense".
 */
export function weaknessText(w: Weakness, locale: Locale = getLocale()): string {
  const l = msg(LABELS, locale);
  const opening = w.opening ? ` ${withOpening(familyName(w.opening, locale), locale)}` : '';
  return `${l.classPlural[w.kind]} ${l.phaseIn[w.phase]}${opening}`;
}

function findWeakness(ins: Insights, list: UserGame[]): Weakness | null {
  if (ins.games === 0) return null;
  const kind: Weakness['kind'] | null =
    ins.counts.blunder > 0
      ? 'blunder'
      : ins.counts.miss > 0
        ? 'miss'
        : ins.counts.mistake > 0
          ? 'mistake'
          : ins.counts.inaccuracy > 0
            ? 'inaccuracy'
            : null;
  if (!kind) return null;

  // Phase with the most errors of that kind (ties → higher rate).
  const byPhase = PHASES.map((p) => {
    const n = list.reduce((s, ug) => s + ug.mistakes.filter((m) => m.phase === p && m.classification === kind).length, 0);
    const movesIn = ins.byPhase.find((x) => x.phase === p)?.moves ?? 0;
    return { p, n, rate: movesIn ? n / movesIn : 0 };
  }).sort((a, b) => b.n - a.n || b.rate - a.rate);
  const top = byPhase[0];
  if (!top || top.n === 0) return null;

  // Opening that concentrates those errors (≥ 2 and ≥ 40% of them).
  const perOpening = new Map<string, number>();
  for (const ug of list) {
    const n = ug.mistakes.filter((m) => m.phase === top.p && m.classification === kind).length;
    if (!n) continue;
    const key = openingFamilyKey(ug.game.opening);
    if (!key) continue;
    perOpening.set(key, (perOpening.get(key) ?? 0) + n);
  }
  const [bestOpening] = [...perOpening.entries()].sort((a, b) => b[1] - a[1]);
  const opening = bestOpening && bestOpening[1] >= 2 && bestOpening[1] / top.n >= 0.4 ? bestOpening[0] : null;
  return { kind, phase: top.p, opening };
}
