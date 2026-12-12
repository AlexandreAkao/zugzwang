import { describe, expect, it } from 'vitest';
import { detectPhases, isEndgamePosition, isMiddlegamePosition, phaseFeatures } from '../phase';
import { fensOf } from './testUtils';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('phase features', () => {
  it('counts majors/minors and own back-rank pieces', () => {
    expect(phaseFeatures(START)).toEqual({ majorsAndMinors: 14, whiteBackRank: 8, blackBackRank: 8 });
  });
});

describe('phase detection', () => {
  it('starts in the opening', () => {
    expect(detectPhases([START])).toEqual(['opening']);
    expect(isMiddlegamePosition(START, 0)).toBe(false);
  });

  it('enters the middlegame once a side has developed (sparse back rank)', () => {
    // Italian with both sides castled and developed
    const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O', 'Bg5', 'h6', 'Bh4', 'a6', 'Nbd2', 'Ba7', 'Qe2', 'Be6'];
    const phases = detectPhases(fensOf(sans));
    expect(phases[0]).toBe('opening');
    expect(phases[6]).toBe('opening');
    expect(phases[phases.length - 1]).toBe('middlegame');
    // monotonic
    const firstMiddle = phases.indexOf('middlegame');
    expect(phases.slice(firstMiddle).every((p) => p === 'middlegame')).toBe(true);
  });

  it('enters the middlegame at ply 24 at the latest', () => {
    expect(isMiddlegamePosition(START, 23)).toBe(false);
    expect(isMiddlegamePosition(START, 24)).toBe(true);
  });

  it('detects the endgame with ≤ 6 majors/minors', () => {
    const rookEnding = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40';
    expect(isEndgamePosition(rookEnding)).toBe(true);
    const fourMinorsTwoRooks = 'r3k2r/8/2n2b2/8/8/2N2B2/8/4K3 w - - 0 30';
    expect(isEndgamePosition(fourMinorsTwoRooks)).toBe(true);
    expect(isEndgamePosition(START)).toBe(false);
    expect(detectPhases([START, rookEnding, START])).toEqual(['opening', 'endgame', 'endgame']);
  });

  it('respects a custom start ply', () => {
    expect(detectPhases([START], 40)).toEqual(['middlegame']);
  });
});
