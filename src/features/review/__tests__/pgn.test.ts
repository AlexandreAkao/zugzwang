import { describe, expect, it } from 'vitest';
import {
  detectPlayerColor,
  formatSanLine,
  parseGame,
  parseHeaders,
  parsePgnCollection,
  pgnDateToIso,
  splitPgn,
  uciLineToSan,
} from '../pgn';
import { displayOpening, openingFamily, openingFromChessComUrl, openingFromMoves, openingFromTags } from '../openings';
import { formatClock, replayClocks } from '../clocks';
import { SCHOLAR_PGN } from './testUtils';

const TWO_GAMES = `[Event "Rated Blitz game"]
[Site "https://lichess.org/abc"]
[White "Magnus"]
[Black "Hikaru"]
[Result "0-1"]
[UTCDate "2024.01.02"]
[UTCTime "10:20:30"]
[Opening "Sicilian Defense: Najdorf Variation"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 0-1

[Event "Casual"]
[White "hikaru"]
[Black "Someone"]
[Result "1-0"]

1. d4 d5 2. c4 e6 { QGD } 3. Nc3 Nf6 1-0
`;

describe('splitPgn', () => {
  it('splits games with tag sections', () => {
    const games = splitPgn(TWO_GAMES);
    expect(games).toHaveLength(2);
    expect(games[0]).toContain('Najdorf');
    expect(games[1]).toContain('[White "hikaru"]');
  });
  it('splits header-less games on termination markers + blank line', () => {
    const games = splitPgn('1. e4 e5 2. Nf3 1-0\n\n1. d4 d5 0-1\n\r\n1. c4 *');
    expect(games).toEqual(['1. e4 e5 2. Nf3 1-0', '1. d4 d5 0-1', '1. c4 *']);
  });
  it('keeps a single game with comments and CRLF intact', () => {
    expect(splitPgn(SCHOLAR_PGN.replace(/\n/g, '\r\n'))).toHaveLength(1);
    expect(splitPgn('   ')).toEqual([]);
  });
});

describe('parseGame', () => {
  it('returns plies, fens and headers', () => {
    const g = parseGame(SCHOLAR_PGN);
    expect(g.headers.White).toBe('Alice');
    expect(g.plies).toHaveLength(7);
    expect(g.fens).toHaveLength(8);
    expect(g.plies[0]).toMatchObject({ ply: 1, moveNumber: 1, color: 'white', san: 'e4', uci: 'e2e4', piece: 'p' });
    expect(g.plies[5]).toMatchObject({ ply: 6, moveNumber: 3, color: 'black', san: 'Nf6', piece: 'n' });
    expect(g.plies[6]).toMatchObject({ san: 'Qxf7#', captured: 'p' });
    expect(g.fens[7]).toBe(g.plies[6].fenAfter);
  });
  it('supports games from a FEN with black to move', () => {
    const g = parseGame('[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 30"]\n[SetUp "1"]\n\n30... Kd7 31. e4 *');
    expect(g.plies[0]).toMatchObject({ moveNumber: 30, color: 'black' });
    expect(g.plies[1]).toMatchObject({ moveNumber: 31, color: 'white' });
  });
  it('replays clock comments on the main line and leaves unrecorded times unknown', () => {
    const g = parseGame(`[TimeControl "180+2"]

1. e4 { [%clk 0:02:59.9] } (1. d4 { [%clk 0:01:00] }) e5
2. Nf3 { [%clk 0:02:55] } Nc6 { [%clk 0:00:00] } *`);
    expect(replayClocks(g)).toEqual([
      { white: 180, black: 180 },
      { white: 179.9, black: 180 },
      { white: 179.9, black: null },
      { white: 175, black: null },
      { white: 175, black: 0 },
    ]);
    expect(formatClock(0.1)).toBe('0:01');
    expect(formatClock(3607)).toBe('1:00:07');
    expect(replayClocks(parseGame('1. e4 e5 *'))).toBeNull();
  });
  it('throws a pt-BR error on illegal moves', () => {
    expect(() => parseGame('1. e4 e5 2. Ke3 *')).toThrow(/Lance inválido no PGN/);
  });
});

describe('parsePgnCollection', () => {
  it('parses valid games and reports invalid ones', () => {
    const r = parsePgnCollection(`${TWO_GAMES}\n\n[White "x"]\n[Black "y"]\n\n1. e4 e5 2. Qxe5 *`);
    expect(r.games).toHaveLength(2);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/^Partida 3:/);
    expect(r.games[0]).toMatchObject({
      white: 'Magnus',
      black: 'Hikaru',
      result: '0-1',
      opening: 'Sicilian Defense: Najdorf Variation',
      playedAt: '2024-01-02T10:20:30.000Z',
    });
    // no Opening tag → first-moves book
    expect(r.games[1].opening).toBe('Gambito da Dama Recusado');
  });
});

describe('player color detection', () => {
  it('matches usernames case-insensitively', () => {
    expect(detectPlayerColor('Magnus', 'Hikaru', ['hikaru'])).toBe('black');
    expect(detectPlayerColor('hikaru', 'Someone', ['HIKARU', 'other'])).toBe('white');
    expect(detectPlayerColor('A', 'B', ['c'])).toBeNull();
    expect(detectPlayerColor('same', 'same', ['same'])).toBeNull();
    expect(detectPlayerColor('A', 'B', [])).toBeNull();
  });
});

describe('headers, dates and SAN helpers', () => {
  it('parses escaped header values', () => {
    expect(parseHeaders('[Event "The \\"Big\\" one"]\n[Site "x"]')).toEqual({ Event: 'The "Big" one', Site: 'x' });
  });
  it('converts PGN dates', () => {
    expect(pgnDateToIso('2023.12.31')).toBe('2023-12-31T12:00:00.000Z');
    expect(pgnDateToIso('2023.??.??')).toBeNull();
    expect(pgnDateToIso(undefined)).toBeNull();
  });
  it('converts UCI lines to SAN and stops at illegal moves', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(uciLineToSan(start, ['e2e4', 'e7e5', 'g1f3'])).toEqual(['e4', 'e5', 'Nf3']);
    expect(uciLineToSan(start, ['e2e4', 'e2e4'])).toEqual(['e4']);
    expect(formatSanLine(start, ['e4', 'e5', 'Nf3'])).toBe('1. e4 e5 2. Nf3');
    const black = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    expect(formatSanLine(black, ['e5', 'Nf3'])).toBe('1... e5 2. Nf3');
  });
});

describe('opening names', () => {
  it('reads tags and Chess.com ECO URLs', () => {
    expect(openingFromTags({ Opening: 'French Defense: Advance Variation' })).toBe('French Defense: Advance Variation');
    expect(openingFromChessComUrl('https://www.chess.com/openings/Sicilian-Defense-Najdorf-Variation-6.Be3-e5')).toBe(
      'Sicilian Defense: Najdorf Variation',
    );
    expect(openingFromChessComUrl('https://www.chess.com/openings/Queens-Pawn-Opening-Accelerated-London-System-2...Nf6')).toBe(
      'Queens Pawn Opening: Accelerated London System',
    );
    expect(openingFromTags({ ECOUrl: 'https://www.chess.com/openings/Italian-Game' })).toBe('Italian Game');
  });
  it('drops castling fragments from Chess.com move suffixes', () => {
    const url = (slug: string) => `https://www.chess.com/openings/${slug}`;
    expect(openingFromChessComUrl(url('Four-Knights-Game-Glek-Variation-4...Bc5-5.Bg2-O-O-6.O-O'))).toBe(
      'Four Knights Game: Glek Variation',
    );
    expect(openingFromChessComUrl(url('Indian-Game-Knights-Variation-East-Indian-Defense-3.g3-g6-4.Bg2-Bg7-5.O-O-O-O'))).toBe(
      'Indian Game: Knights Variation East Indian Defense',
    );
    expect(openingFromChessComUrl(url('Kings-Indian-Attack-Yugoslav-Variation-6.O-O'))).toBe(
      'Kings Indian Attack: Yugoslav Variation',
    );
    expect(openingFromChessComUrl(url('Sicilian-Defense-Dragon-Variation-Yugoslav-Attack-9...O-O-O'))).toBe(
      'Sicilian Defense: Dragon Variation Yugoslav Attack',
    );
  });
  it('maps families to pt-BR', () => {
    expect(openingFamily('Sicilian Defense: Najdorf Variation')).toBe('Defesa Siciliana');
    expect(openingFamily("Queen's Gambit Declined: Exchange")).toBe('Gambito da Dama Recusado');
    expect(openingFamily('Queens Pawn Opening: Accelerated London System')).toBe('Jogo do Peão da Dama');
    expect(openingFamily('Italian Game: Two Knights Defense')).toBe('Abertura Italiana');
    expect(openingFamily('Defesa Siciliana')).toBe('Defesa Siciliana');
    expect(openingFamily('Weird Thing: Line')).toBe('Weird Thing');
    expect(displayOpening('Sicilian Defense: Najdorf Variation')).toBe('Defesa Siciliana: Najdorf Variation');
  });
  it('names games from first moves', () => {
    expect(openingFromMoves(['e4', 'c5', 'Nf3'])).toBe('Defesa Siciliana');
    expect(openingFromMoves(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'])).toBe('Abertura Espanhola');
    expect(openingFromMoves(['d4', 'd5', 'Bf4', 'Nf6', 'e3'])).toBe('Sistema Londres');
    expect(openingFromMoves(['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'])).toBe('Defesa Nimzo-Índia');
    expect(openingFromMoves(['g4'])).toBeNull();
  });
});
