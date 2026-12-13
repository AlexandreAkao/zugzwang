import { describe, expect, it } from 'vitest';
import { setLocale } from '../../../i18n/index.ts';
import { formatDue, lineStatus, normalizeSearch, boxLabel, ecoMatches, shortDate, sideLabel, statusLabel } from '../model/format.ts';
import { OPENINGS } from '../data/index.ts';
import { computePositions, playBoardMove, sanSquares } from '../model/position.ts';
import { STANDARD_START_FEN } from '../model/lines.ts';

describe('format helpers', () => {
  const today = '2026-12-12';

  it('describes review dates in pt-BR', () => {
    expect(formatDue('2026-12-10', today)).toBe('hoje');
    expect(formatDue(today, today)).toBe('hoje');
    expect(formatDue('2026-12-13', today)).toBe('amanhã');
    expect(formatDue('2026-12-19', today)).toBe('em 7 dias (19/12)');
    expect(formatDue('2027-06-01', today)).toBe('01/06');
  });

  it('describes review dates and labels in English', () => {
    expect(formatDue('2026-12-10', today, 'en')).toBe('today');
    expect(formatDue('2026-12-13', today, 'en')).toBe('tomorrow');
    expect(formatDue('2026-12-19', today, 'en')).toBe('in 7 days (Dec 19)');
    expect(formatDue('2027-06-01', today, 'en')).toBe('Jun 1');
    expect(shortDate('2027-01-01', 'en')).toBe('Jan 1');
    expect(shortDate('2027-01-01', 'pt-BR')).toBe('01/01');
    expect(boxLabel(0, 'en')).toBe('Learning');
    expect(boxLabel(3, 'en')).toBe('Level 3');
    expect(sideLabel('white', 'en')).toBe('White');
    expect(sideLabel('black')).toBe('Pretas');
    expect(statusLabel('revisar', 'en')).toBe('Due today');
    expect(statusLabel('em-dia')).toBe('Em dia');
  });

  it('follows the current locale when none is given', () => {
    setLocale('en');
    expect(formatDue('2026-12-13', today)).toBe('tomorrow');
    expect(statusLabel('nova')).toBe('New');
    setLocale('pt-BR');
    expect(statusLabel('nova')).toBe('Nova');
  });

  it('derives line status', () => {
    expect(lineStatus(undefined, today)).toBe('nova');
    expect(lineStatus({ box: 0, due: today, lastReviewed: today, reps: 1, lapses: 1 }, today)).toBe('aprendendo');
    expect(lineStatus({ box: 2, due: '2026-12-11', lastReviewed: today, reps: 2, lapses: 0 }, today)).toBe('revisar');
    expect(lineStatus({ box: 2, due: '2026-12-15', lastReviewed: today, reps: 2, lapses: 0 }, today)).toBe('em-dia');
    expect(boxLabel(0)).toBe('Aprendendo');
    expect(boxLabel(3)).toBe('Nível 3');
  });

  it('matches ECO codes inside ranges and lists', () => {
    expect(ecoMatches('B10–B19', 'b12')).toBe(true);
    expect(ecoMatches('B10–B19', 'B20')).toBe(false);
    expect(ecoMatches('D02 / A46 / A48', 'a46')).toBe(true);
    expect(ecoMatches('D02 / A46 / A48', 'A47')).toBe(false);
    expect(ecoMatches('B00–C99', 'C42')).toBe(true);
    expect(ecoMatches('C50–C59', 'najdorf')).toBe(false);
    expect(OPENINGS.filter((o) => ecoMatches(o.eco, 'B12')).map((o) => o.id)).toEqual(['repertorio-e4', 'caro-kann']);
    expect(OPENINGS.filter((o) => ecoMatches(o.eco, 'B90')).map((o) => o.id)).toEqual(['repertorio-e4', 'siciliana']);
    // The London plays 2.Bf4 early (D00, A45) and transposes into the Nf3 London codes.
    for (const code of ['D00', 'A45', 'D02', 'A46', 'A48']) {
      expect(OPENINGS.filter((o) => ecoMatches(o.eco, code)).map((o) => o.id), code).toEqual(['londres']);
    }
  });

  it('normalizes accents for search', () => {
    expect(normalizeSearch('Índia do Rei — Sämisch')).toBe('india do rei — samisch');
  });
});

describe('position helpers', () => {
  it('computes positions and last moves, stopping at illegal moves', () => {
    const ps = computePositions(STANDARD_START_FEN, ['e4', 'e5', 'Ke3', 'Nf3']);
    expect(ps).toHaveLength(3);
    expect(ps[1].lastMove).toEqual({ from: 'e2', to: 'e4' });
    expect(ps[2].san).toBe('e5');
  });

  it('maps SAN to squares and board moves to SAN', () => {
    expect(sanSquares(STANDARD_START_FEN, 'Nf3')).toEqual({ from: 'g1', to: 'f3' });
    expect(sanSquares(STANDARD_START_FEN, 'Nf6')).toBeNull();
    expect(playBoardMove(STANDARD_START_FEN, { from: 'e2', to: 'e4' })?.san).toBe('e4');
    expect(playBoardMove(STANDARD_START_FEN, { from: 'e2', to: 'e5' })).toBeNull();
  });
});
