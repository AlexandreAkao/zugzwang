import { Chess, DEFAULT_POSITION } from 'chess.js';
import type { Color, PieceKind } from './types';
import { openingFromMoves, openingFromTags } from './openings';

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

/** Parse a single PGN game; throws an Error with a pt-BR message when invalid. */
export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess();
  try {
    chess.loadPgn(normalise(pgn));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const bad = /Invalid move in PGN: (.+)/.exec(msg);
    throw new Error(bad ? `Lance inválido no PGN: ${bad[1]}` : 'PGN inválido ou mal formatado');
  }
  const headers = { ...parseHeaders(pgn), ...stripNulls(chess.getHeaders()) };
  const verbose = chess.history({ verbose: true });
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
    };
  });
  return { headers, startFen, fens, plies, startMoveNumber };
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
        errors.push(`Partida ${i + 1}: nenhum lance encontrado`);
        return;
      }
      games.push(candidateFromParsed(chunk, g));
    } catch (e) {
      errors.push(`Partida ${i + 1}: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
  return { games, errors };
}

export function candidateFromParsed(pgn: string, g: ParsedGame): ImportCandidate {
  const h = g.headers;
  const result = ['1-0', '0-1', '1/2-1/2', '*'].includes(h.Result ?? '') ? h.Result : '*';
  return {
    pgn: pgn.trim(),
    white: h.White && h.White !== '?' ? h.White : 'Brancas',
    black: h.Black && h.Black !== '?' ? h.Black : 'Pretas',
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

/** Convert a UCI line to SAN from `fen`; stops at the first illegal move. */
export function uciLineToSan(fen: string, uci: string[], max = 12): string[] {
  const out: string[] = [];
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return out;
  }
  for (const m of uci.slice(0, max)) {
    try {
      const mv = chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m.length > 4 ? m[4] : undefined });
      out.push(mv.san);
    } catch {
      break;
    }
  }
  return out;
}

/** Prefix SAN moves with move numbers ("12. Nf3 Nc6 13. d4" / "12... Nc6 13. d4"). */
export function formatSanLine(fen: string, sans: string[]): string {
  const parts = fen.split(' ');
  let moveNo = Number(parts[5]) || 1;
  let white = parts[1] !== 'b';
  const out: string[] = [];
  sans.forEach((san, i) => {
    if (white) out.push(`${moveNo}. ${san}`);
    else out.push(i === 0 ? `${moveNo}... ${san}` : san);
    if (!white) moveNo++;
    white = !white;
  });
  return out.join(' ');
}
