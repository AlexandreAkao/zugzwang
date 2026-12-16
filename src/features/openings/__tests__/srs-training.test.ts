import { describe, expect, it } from 'vitest';
import { getOpening } from '../data/index.ts';
import { getLines, getVariationTree, type VariationNode } from '../model/lines.ts';
import { addDays, isDue, isLearned, reviewLine, toISODate, MAX_BOX, type ProgressMap } from '../model/srs.ts';
import { dueLines, statsForOpening } from '../model/stats.ts';
import {
  applyOpponentMove,
  applyUserMove,
  initialTrainerState,
  mistakesOf,
  pickNextLine,
  priorityFactor,
  resolveSelection,
  revealHint,
  revealSolution,
} from '../model/training.ts';
import type { OpeningLine } from '../model/types.ts';

describe('dates', () => {
  it('formats local dates and adds days across month/year boundaries', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', 0)).toBe('2026-03-01');
  });
});

describe('Leitner scheduling', () => {
  const today = '2026-12-12';

  it('learns a line on a perfect first run (box 1, due tomorrow)', () => {
    const p = reviewLine(undefined, 0, today);
    expect(p).toEqual({ box: 1, due: '2026-12-13', lastReviewed: today, reps: 1, lapses: 0 });
    expect(isLearned(p)).toBe(true);
  });

  it('keeps an unlearned line in box 0, due again today, after mistakes', () => {
    const p = reviewLine(undefined, 2, today);
    expect(p.box).toBe(0);
    expect(p.due).toBe(today);
    expect(p.lapses).toBe(1);
    expect(isLearned(p)).toBe(false);
    expect(isDue(p, today)).toBe(true);
  });

  it('counts early practice without promoting the line or postponing its review', () => {
    let p = reviewLine(undefined, 0, today);
    p = reviewLine(p, 0, today);
    expect([p.box, p.due]).toEqual([1, '2026-12-13']);
    p = reviewLine(p, 0, p.due);
    p = reviewLine(p, 0, '2026-12-15');
    expect(p).toEqual({ box: 2, due: '2026-12-16', lastReviewed: '2026-12-15', reps: 4, lapses: 0 });
  });

  it('promotes due and overdue lines with growing intervals up to the last box', () => {
    let p = reviewLine(undefined, 0, today);
    p = reviewLine(p, 0, '2026-12-14');
    expect([p.box, p.due]).toEqual([2, '2026-12-17']);
    p = reviewLine(p, 0, p.due);
    expect([p.box, p.due]).toEqual([3, '2026-12-24']);
    p = reviewLine(p, 0, p.due);
    p = reviewLine(p, 0, p.due);
    p = reviewLine(p, 0, p.due);
    expect(p.box).toBe(MAX_BOX);
    expect(p.due).toBe('2027-03-08');
    expect(p.reps).toBe(6);
  });

  it('sends a learned line back to box 1 even after an early mistake', () => {
    let p = reviewLine(undefined, 0, today);
    p = reviewLine(p, 0, p.due);
    p = reviewLine(p, 1, '2026-12-14');
    expect([p.box, p.due, p.lapses]).toEqual([1, '2026-12-15', 1]);
    expect(isLearned(p)).toBe(true);
  });

  it('only counts trained lines as due', () => {
    expect(isDue(undefined, today)).toBe(false);
    expect(isDue({ box: 2, due: '2026-12-13', lastReviewed: today, reps: 2, lapses: 0 }, today)).toBe(false);
    expect(isDue({ box: 2, due: '2026-12-11', lastReviewed: today, reps: 2, lapses: 0 }, today)).toBe(true);
  });
});

describe('training selection', () => {
  const opening = getOpening('caro-kann')!;
  const lines = getLines(opening);
  const flat = (nodes = getVariationTree(opening)): VariationNode[] =>
    nodes.flatMap((n) => [n, ...flat(n.children)]);

  it('random mode uses every line', () => {
    expect(resolveSelection(opening, { mode: 'random' })).toEqual(lines);
  });

  it('variation mode restricts to the chosen named variation (e.g. Avanço)', () => {
    const avanco = flat().find((n) => n.name['pt-BR'].startsWith('Avanço'))!;
    expect(avanco.name.en).toBe('Advance (3.e5)');
    const chosen = resolveSelection(opening, { mode: 'variation', key: avanco.key });
    expect(chosen.length).toBe(2);
    for (const l of chosen) expect(l.sans.slice(0, 5)).toEqual(['e4', 'c6', 'd4', 'd5', 'e5']);
  });

  it('custom mode keeps exactly the checked lines', () => {
    const ids = [lines[0].id, lines[3].id];
    expect(resolveSelection(opening, { mode: 'custom', lineIds: ids }).map((l) => l.id)).toEqual(ids);
    expect(resolveSelection(opening, { mode: 'custom', lineIds: [] })).toEqual([]);
  });
});

describe('pickNextLine', () => {
  const mk = (id: string, weight: number): OpeningLine => ({ id, openingId: 'x', sans: [], names: [], name: { 'pt-BR': id, en: id }, weight });
  const a = mk('a', 0.7);
  const b = mk('b', 0.3);

  it('picks by popularity weight', () => {
    expect(pickNextLine([a, b], { rng: () => 0.5 })?.id).toBe('a');
    expect(pickNextLine([a, b], { rng: () => 0.75 })?.id).toBe('b');
    expect(pickNextLine([], {})).toBeUndefined();
  });

  it('avoids repeating the previous line when possible', () => {
    expect(pickNextLine([a, b], { rng: () => 0, previousId: 'a' })?.id).toBe('b');
    expect(pickNextLine([a], { rng: () => 0, previousId: 'a' })?.id).toBe('a');
  });

  it('boosts due and new lines over scheduled ones', () => {
    const today = '2026-12-12';
    const progress: ProgressMap = {
      a: { box: 3, due: '2026-12-20', lastReviewed: today, reps: 3, lapses: 0 },
      b: { box: 1, due: '2026-12-11', lastReviewed: today, reps: 1, lapses: 0 },
    };
    expect(priorityFactor(progress, 'a', today)).toBe(1);
    expect(priorityFactor(progress, 'b', today)).toBe(3);
    expect(priorityFactor(progress, 'c', today)).toBe(2);
    // a: 0.7*1 = 0.7, b: 0.3*3 = 0.9 → r=0.5*1.6=0.8 lands on b
    expect(pickNextLine([a, b], { rng: () => 0.5, progress, today })?.id).toBe('b');
  });
});

describe('trainer state', () => {
  const l: OpeningLine = { id: 'x', openingId: 'x', sans: ['e4', 'c6', 'd4', 'd5'], names: [], name: { 'pt-BR': 'x', en: 'x' }, weight: 1 };

  it('advances on correct moves and finishes at the end of the line', () => {
    let s = initialTrainerState();
    let r = applyUserMove(s, l, 'e4');
    expect(r.correct).toBe(true);
    s = applyOpponentMove(r.state, l);
    r = applyUserMove(s, l, 'd4');
    s = applyOpponentMove(r.state, l);
    expect(s.done).toBe(true);
    expect(mistakesOf(s)).toBe(0);
  });

  it('rejects wrong moves without advancing and counts one mistake per ply', () => {
    let s = initialTrainerState();
    let r = applyUserMove(s, l, 'd4');
    expect(r.correct).toBe(false);
    expect(r.state).toEqual({ ...s, mistakePlies: [0] });
    r = applyUserMove(r.state, l, 'c4');
    expect(mistakesOf(r.state)).toBe(1);
    s = revealHint(r.state);
    expect(s.hintShown).toBe(true);
    expect(mistakesOf(s)).toBe(1);
    r = applyUserMove(s, l, 'e4');
    expect(r.state).toMatchObject({ ply: 1, mistakePlies: [0], hintShown: false, solutionShown: false, done: false });
    s = applyOpponentMove(r.state, l);
    s = revealHint(s);
    expect(mistakesOf(s)).toBe(2);
  });

  it('counts hint, solution and wrong moves once per ply', () => {
    let r = applyUserMove(initialTrainerState(), l, 'd4');
    let s = revealHint(r.state);
    s = revealSolution(s);
    expect(s.solutionShown).toBe(true);
    expect(s.hintShown).toBe(true);
    expect(mistakesOf(s)).toBe(1);

    r = applyUserMove(s, l, 'e4');
    expect(r.correct).toBe(true);
    expect(r.state).toMatchObject({ ply: 1, hintShown: false, solutionShown: false });
    expect(mistakesOf(r.state)).toBe(1);

    // A finished line takes no more help.
    s = applyOpponentMove(r.state, l);
    s = applyOpponentMove(applyUserMove(s, l, 'd4').state, l);
    expect(s.done).toBe(true);
    expect(revealHint(s)).toBe(s);
    expect(revealSolution(s)).toBe(s);
  });
});

describe('stats', () => {
  it('counts learned and due lines per opening and across openings', () => {
    const opening = getOpening('london')!;
    const [l1, l2, l3] = getLines(opening);
    const today = '2026-12-12';
    const progress: ProgressMap = {
      [l1.id]: { box: 2, due: '2026-12-15', lastReviewed: today, reps: 2, lapses: 0 },
      [l2.id]: { box: 1, due: '2026-12-10', lastReviewed: today, reps: 1, lapses: 0 },
      [l3.id]: { box: 0, due: '2026-12-12', lastReviewed: today, reps: 1, lapses: 1 },
    };
    expect(statsForOpening(opening, progress, today)).toEqual({ learned: 2, total: getLines(opening).length, due: 2 });
    expect(dueLines([opening], progress, today).map((l) => l.id)).toEqual([l2.id, l3.id]);
  });
});
