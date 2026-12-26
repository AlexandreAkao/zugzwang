import { Chess, DEFAULT_POSITION } from 'chess.js';
import { msg } from '../../i18n/index.ts';
import { formatSanLine, pvToSan } from '../../lib/chess.ts';
import { ERRORS } from './messages';
import type { Color, PieceKind } from './types';
import { openingFromMoves, openingFromTags } from './openings';
import { readClockSeconds } from './clocks';

export interface ParsedPly {
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: PieceKind;
  captured?: PieceKind;
  promotion?: PieceKind;
  fenBefore: string;
  fenAfter: string;
  /** The mover's remaining time after this ply, when recorded in the PGN. */
  clockSeconds?: number;
}

export interface ParsedGame {
  headers: Record<string, string>;
  startFen: string;
  /** fens[0] = start position, fens[i] = position after ply i. */
  fens: string[];
  plies: ParsedPly[];
  /** Full move number of the first move (1 unless a FEN header says otherwise). */
  startMoveNumber: number;
}

/** Normalise line endings, strip BOM and trim. */
function normalise(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
}

const TAG_LINE = /^\s*\[\s*[A-Za-z0-9_]+\s+"/;
const RESULT_AT_END = /(?:^|\s)(1-0|0-1|1\/2-1\/2|\*)\s*$/;

/**
 * Split a text containing one or many PGN games into individual game strings.
 * Games start at a tag section following movetext; header-less games are split
 * on a game-termination marker followed by a blank line.
 */
export function splitPgn(text: string): string[] {
  const src = normalise(text);
  if (!src) return [];
  const lines = src.split('\n');
  const games: string[] = [];
  let current: string[] = [];
  let seenMoves = false;

  const flush = () => {
    const g = current.join('\n').trim();
    if (g) games.push(g);
    current = [];
    seenMoves = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isTag = TAG_LINE.test(line);
    if (isTag && seenMoves) flush();
    if (!isTag && line.trim() !== '') {
      // Header-less games: a termination marker followed by a blank line ends the game.
      seenMoves = true;
      current.push(line);
      const next = lines[i + 1];
      if (RESULT_AT_END.test(line) && (next === undefined || next.trim() === '')) {
        // Only split here if the following non-empty line is not a tag (tags trigger their own split).
        let j = i + 1;
        while (j < lines.length && lines[j].trim() === '') j++;
        if (j < lines.length && !TAG_LINE.test(lines[j])) flush();
      }
      continue;
    }
    current.push(line);
  }
  flush();
  return games;
}

/** Parse the tag pairs of a single PGN game. */
export function parseHeaders(pgn: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const re = /^\s*\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(pgn))) headers[m[1]] = m[2].replace(/\\(["\\])/g, '$1');
  return headers;
}

/** Parse a single PGN game; throws an Error with a message in the current locale when invalid. */
export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess();
  const source = normalise(pgn);
  try {
    chess.loadPgn(source);
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    const bad = /Invalid move in PGN: (.+)/.exec(raw);
    const t = msg(ERRORS);
    throw new Error(bad ? t.pgnInvalidMove(bad[1]) : t.pgnInvalid, { cause: e });
  }
  const headers = { ...parseHeaders(pgn), ...stripNulls(chess.getHeaders()) };
  const verbose = chess.history({ verbose: true });
  const clocks = new Map<string, number>();
  if (source.includes('%clk')) {
    for (const { fen, comment } of chess.getComments()) {
      const seconds = readClockSeconds(comment);
      if (seconds !== undefined) clocks.set(fen, seconds);
    }
  }
  const startFen = verbose.length > 0 ? verbose[0].before : headers.FEN || DEFAULT_POSITION;
  const startMoveNumber = Number(startFen.split(' ')[5]) || 1;
  const fens = [startFen];
  const plies: ParsedPly[] = verbose.map((mv, i) => {
    fens.push(mv.after);
    const color: Color = mv.color === 'w' ? 'white' : 'black';
    const firstIsBlack = startFen.split(' ')[1] === 'b';
    const moveNumber = startMoveNumber + Math.floor((i + (firstIsBlack ? 1 : 0)) / 2);
    return {
      ply: i + 1,
      moveNumber,
      color,
      san: mv.san,
      uci: mv.lan,
      from: mv.from,
      to: mv.to,
      piece: mv.piece as PieceKind,
      captured: mv.captured as PieceKind | undefined,
      promotion: mv.promotion as PieceKind | undefined,
      fenBefore: mv.before,
      fenAfter: mv.after,
      clockSeconds: clocks.get(mv.after),
    };
  });
  return { headers, startFen, fens, plies, startMoveNumber };
}

/** The move played right before `ply` (1-based); null for the first one or when the game can't be read. */
export function opponentMoveBefore(pgn: string, ply: number): ParsedPly | null {
  try {
    return parseGame(pgn).plies[ply - 2] ?? null;
  } catch {
    return null;
  }
}

function stripNulls(h: Record<string, string | null | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) if (typeof v === 'string') out[k] = v;
  return out;
}

/** Normalise a player name / username for comparisons. */
export function normaliseName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Detect which color `usernames` played: exact (case-insensitive) match on the
 * White/Black tags. Returns null when none or both match.
 */
export function detectPlayerColor(white: string, black: string, usernames: string[]): Color | null {
  const names = usernames.map(normaliseName).filter(Boolean);
  if (names.length === 0) return null;
  const w = names.includes(normaliseName(white));
  const b = names.includes(normaliseName(black));
  if (w && !b) return 'white';
  if (b && !w) return 'black';
  return null;
}

export interface ImportCandidate {
  pgn: string;
  white: string;
  black: string;
  result: string;
  playedAt: string | null;
  opening: string | null;
  plies: number;
}

/** PGN date tags ("2024.03.05", optional "UTCTime") to ISO, null when unknown. */
export function pgnDateToIso(date?: string, time?: string): string | null {
  if (!date) return null;
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(date.trim());
  if (!m) return null;
  const t = time && /^\d{2}:\d{2}(:\d{2})?$/.test(time.trim()) ? time.trim() : '12:00:00';
  const iso = `${m[1]}-${m[2]}-${m[3]}T${t.length === 5 ? `${t}:00` : t}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export interface PgnImportResult {
  games: ImportCandidate[];
  errors: string[];
}

/** Parse a pasted multi-game PGN into import candidates (invalid games become errors). */
export function parsePgnCollection(text: string): PgnImportResult {
  const chunks = splitPgn(text);
  const games: ImportCandidate[] = [];
  const errors: string[] = [];
  chunks.forEach((chunk, i) => {
    try {
      const g = parseGame(chunk);
      if (g.plies.length === 0) {
        errors.push(msg(ERRORS).gameError(i + 1, msg(ERRORS).noMoves));
        return;
      }
      games.push(candidateFromParsed(chunk, g));
    } catch (e) {
      errors.push(msg(ERRORS).gameError(i + 1, e instanceof Error ? e.message : String(e)));
    }
  });
  return { games, errors };
}

export function candidateFromParsed(pgn: string, g: ParsedGame): ImportCandidate {
  const h = g.headers;
  const result = ['1-0', '0-1', '1/2-1/2', '*'].includes(h.Result ?? '') ? h.Result : '*';
  return {
    pgn: pgn.trim(),
    white: h.White && h.White !== '?' ? h.White : msg(ERRORS).defaultWhite,
    black: h.Black && h.Black !== '?' ? h.Black : msg(ERRORS).defaultBlack,
    result,
    playedAt: pgnDateToIso(h.UTCDate ?? h.Date, h.UTCTime ?? h.StartTime),
    opening: openingFromTags(h) ?? openingFromMoves(g.plies.map((p) => p.san)),
    plies: g.plies.length,
  };
}

/** Best-effort opening name for a stored PGN (tags first, then first moves). */
export function openingOfPgn(pgn: string): string | null {
  try {
    const g = parseGame(pgn);
    return openingFromTags(g.headers) ?? openingFromMoves(g.plies.map((p) => p.san));
  } catch {
    return null;
  }
}

/** Convert a UCI line to SAN from `fen` (shared helper); stops at the first illegal move. */
export function uciLineToSan(fen: string, uci: string[], max = 12): string[] {
  return pvToSan(fen, uci, Math.min(max, uci.length));
}

export { formatSanLine };
