import { Chess } from 'chess.js';
import { gameOverReason, uciToMove } from '../../lib/chess.ts';
import { playerLabels } from '../../lib/games.ts';
import { getLocale, msg, type Locale } from '../../i18n/index.ts';
import { getLevel } from './levels.ts';
import { gameMessages } from './messages.ts';

export type PlayerColor = 'white' | 'black';
export type GameResult = '1-0' | '0-1' | '1/2-1/2';

/** An in-progress game against the bot (persisted so a refresh doesn't lose it). */
export interface BotGame {
  playerColor: PlayerColor;
  levelId: number;
  /** Moves in UCI notation from the initial position. */
  moves: string[];
  startedAt: string;
}

export interface GameOutcome {
  result: GameResult;
  reason: string;
}

export function replay(moves: string[]): Chess {
  const chess = new Chess();
  for (const uci of moves) chess.move(uciToMove(uci));
  return chess;
}

export function botName(levelId: number, locale: Locale = getLocale()): string {
  const level = getLevel(levelId);
  return msg(playerLabels, locale).bot(level.id);
}

export function playerNames(game: BotGame, locale: Locale = getLocale()): { white: string; black: string } {
  const bot = botName(game.levelId, locale);
  const you = msg(playerLabels, locale).you;
  return game.playerColor === 'white' ? { white: you, black: bot } : { white: bot, black: you };
}

/** Outcome of a finished position, or null if the game goes on. */
export function outcomeOf(chess: Chess, locale: Locale = getLocale()): GameOutcome | null {
  const reason = gameOverReason(chess, locale);
  if (!reason) return null;
  if (chess.isCheckmate()) return { result: chess.turn() === 'w' ? '0-1' : '1-0', reason };
  return { result: '1/2-1/2', reason };
}

export function resignOutcome(playerColor: PlayerColor, locale: Locale = getLocale()): GameOutcome {
  return { result: playerColor === 'white' ? '0-1' : '1-0', reason: msg(gameMessages, locale).resignation };
}

function pgnDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '????.??.??';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

export function buildPgn(game: BotGame, outcome: GameOutcome, locale: Locale = getLocale()): string {
  const chess = replay(game.moves);
  const names = playerNames(game, locale);
  chess.setHeader('Event', msg(gameMessages, locale).event);
  chess.setHeader('Site', 'Zugzwang');
  chess.setHeader('Date', pgnDate(game.startedAt));
  chess.setHeader('Round', '-');
  chess.setHeader('White', names.white);
  chess.setHeader('Black', names.black);
  chess.setHeader('Result', outcome.result);
  chess.setHeader('Termination', outcome.reason);
  return chess.pgn();
}

/** How the result reads for the user. */
export function verdict(result: GameResult, playerColor: PlayerColor): 'win' | 'loss' | 'draw' {
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (playerColor === 'white') ? 'win' : 'loss';
}

/** Plies to undo so it is the player's turn again, or 0 if a takeback is not possible. */
export function takebackPlies(game: BotGame): number {
  const playerToMove = (game.moves.length % 2 === 0) === (game.playerColor === 'white');
  const n = playerToMove ? 2 : 1;
  const minRemaining = game.playerColor === 'white' ? 0 : 1;
  return game.moves.length - n >= minRemaining ? n : 0;
}
