import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPENINGS } from '../data/index.ts';
import { getLines } from '../model/lines.ts';
import { loadProgress, loadSelection, recordLineResult, resetLines, saveSelection } from '../progressStore.ts';
import { getOpeningsSummary } from '../summary.ts';

const total = OPENINGS.reduce((n, o) => n + getLines(o).length, 0);

describe('getOpeningsSummary', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('starts empty with the total number of lines', () => {
    expect(getOpeningsSummary()).toEqual({ linesLearned: 0, linesTotal: total, dueForReview: 0, linesStarted: 0 });
    expect(total).toBeGreaterThanOrEqual(40);
  });

  it('reflects learned lines and the review queue as days pass', () => {
    const [a, b] = getLines(OPENINGS[0]);
    recordLineResult(a.id, 0); // learned, due tomorrow
    recordLineResult(b.id, 3); // not learned, due today
    expect(getOpeningsSummary()).toEqual({ linesLearned: 1, linesTotal: total, dueForReview: 1, linesStarted: 2 });

    vi.setSystemTime(new Date(2026, 11, 13, 9, 0, 0));
    expect(getOpeningsSummary().dueForReview).toBe(2);

    recordLineResult(a.id, 0); // box 2 → due in 3 days
    recordLineResult(b.id, 0); // box 1 → due tomorrow
    expect(getOpeningsSummary()).toEqual({ linesLearned: 2, linesTotal: total, dueForReview: 0, linesStarted: 2 });
  });

  it('ignores progress for lines that no longer exist and tolerates corrupt storage', () => {
    recordLineResult('ghost:e4 e5', 0);
    expect(getOpeningsSummary().linesLearned).toBe(0);
    expect(getOpeningsSummary().linesStarted).toBe(0);
    localStorage.setItem('zugzwang:openings:progress', '[1,2,3]');
    expect(loadProgress()).toEqual({});
    localStorage.setItem('zugzwang:openings:progress', '{oops');
    expect(getOpeningsSummary().linesLearned).toBe(0);
  });

  it('resets lines and persists the training selection', () => {
    const [a] = getLines(OPENINGS[1]);
    recordLineResult(a.id, 0);
    resetLines([a.id]);
    expect(loadProgress()[a.id]).toBeUndefined();
    expect(loadSelection('ruy-lopez')).toBeNull();
    saveSelection('ruy-lopez', { mode: 'variation', key: 'e4 e5 Nf3 Nc6 Bb5 a6' });
    expect(loadSelection('ruy-lopez')).toEqual({ mode: 'variation', key: 'e4 e5 Nf3 Nc6 Bb5 a6' });
  });
});
