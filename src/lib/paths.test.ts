import { describe, expect, it } from 'vitest';
import { paths } from './paths.ts';

describe('paths', () => {
  it('builds the English URLs', () => {
    expect(paths.openings()).toBe('/openings');
    expect(paths.openingsReview()).toBe('/openings/review');
    expect(paths.opening('italian')).toBe('/openings/italian');
    expect(paths.openingStudy('italian')).toBe('/openings/italian/study');
    expect(paths.openingTrain('caro-kann')).toBe('/openings/caro-kann/train');
    expect(paths.tactics()).toBe('/tactics');
    expect(paths.tactics('fork')).toBe('/tactics?theme=fork');
    expect(paths.play()).toBe('/play');
    expect(paths.analysis()).toBe('/analysis');
    expect(paths.review()).toBe('/review');
    expect(paths.reviewImport()).toBe('/review/import');
    expect(paths.reviewGame('abc')).toBe('/review/game/abc');
    expect(paths.reviewGame('abc', 0)).toBe('/review/game/abc?ply=0');
    expect(paths.reviewMistakes()).toBe('/review/mistakes');
    expect(paths.reviewTrain()).toBe('/review/train');
    expect(paths.reviewTrain({ motif: 'allowed_mate', phase: 'endgame' })).toBe('/review/train?motif=allowed_mate&phase=endgame');
  });

  it('encodes query values and drops empty ones', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const url = paths.analysis({ fen, pgn: null });
    expect(url.startsWith('/analysis?fen=')).toBe(true);
    expect(new URLSearchParams(url.split('?')[1]).get('fen')).toBe(fen);
    const train = paths.openingTrain('italian', { line: 'italian:e4 e5', variation: '' });
    expect(new URLSearchParams(train.split('?')[1]).get('line')).toBe('italian:e4 e5');
    expect(train).not.toContain('variation');
    expect(paths.openingStudy('italian', null)).toBe('/openings/italian/study');
  });
});
