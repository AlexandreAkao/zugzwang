import { beforeEach, describe, expect, it } from 'vitest';
import { createBackup, importBackup, serializeBackup } from '../../../lib/backup.ts';
import { DATA_VERSION, DATA_VERSION_KEY, runMigrations } from '../../../migrations.ts';
import { OPENINGS, getOpening } from '../data/index.ts';
import { currentLineId, currentOpeningId, LEGACY_OPENING_IDS, migrateOpeningsStorage, migrateProgress } from '../legacy.ts';
import { getLines } from '../model/lines.ts';
import type { LineProgress } from '../model/srs.ts';
import { loadProgress, loadSelection } from '../progressStore.ts';

const P = (box: number, due: string): LineProgress => ({ box, due, lastReviewed: '2026-12-01', reps: box + 1, lapses: 1 });

const OLD_ITALIAN = 'italiana:e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+';
const NEW_ITALIAN = 'italian:e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+';

function setRaw(key: string, value: unknown) {
  localStorage.setItem(`zugzwang:${key}`, JSON.stringify(value));
}
function getRaw(key: string): unknown {
  const raw = localStorage.getItem(`zugzwang:${key}`);
  return raw === null ? null : JSON.parse(raw);
}

/** Saved data as an older version left it (Portuguese course slugs). */
function seedOldData() {
  setRaw('openings:progress', {
    [OLD_ITALIAN]: P(3, '2026-12-20'),
    'londres:d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3': P(0, '2026-12-12'),
    'caro-kann:e4 c6 d4 d5 e5 Bf5': P(5, '2027-01-10'),
  });
  setRaw('openings:selection:italiana', { mode: 'custom', lineIds: [OLD_ITALIAN] });
  setRaw('openings:selection:caro-kann', { mode: 'variation', key: 'e4 c6 d4 d5 e5' });
  setRaw('openings:selection:espanhola', { mode: 'random' });
  setRaw('tactics:stats', { rating: 1600 });
  localStorage.setItem('other-app', 'untouched');
}

beforeEach(() => localStorage.clear());

describe('course slug map', () => {
  it('maps every old slug to an existing course and leaves current ids alone', () => {
    for (const next of Object.values(LEGACY_OPENING_IDS)) expect(getOpening(next)).toBeDefined();
    for (const o of OPENINGS) expect(currentOpeningId(o.id)).toBe(o.id);
    expect(currentOpeningId('italiana')).toBe('italian');
    expect(currentLineId(OLD_ITALIAN)).toBe(NEW_ITALIAN);
    expect(currentLineId('caro-kann:e4 c6')).toBe('caro-kann:e4 c6');
    expect(currentLineId('no-colon')).toBe('no-colon');
  });

  it('turns old line ids into the ids of the same lines today', () => {
    const oldSlug = new Map(Object.entries(LEGACY_OPENING_IDS).map(([from, to]) => [to, from]));
    for (const o of OPENINGS) {
      for (const line of getLines(o)) {
        const old = `${oldSlug.get(o.id) ?? o.id}:${line.sans.join(' ')}`;
        expect(currentLineId(old)).toBe(line.id);
      }
    }
  });
});

describe('migrateProgress', () => {
  it('keeps an entry already saved under the new id', () => {
    const { progress, changed } = migrateProgress({ [OLD_ITALIAN]: P(1, '2026-12-13'), [NEW_ITALIAN]: P(4, '2027-01-01') });
    expect(changed).toBe(true);
    expect(progress).toEqual({ [NEW_ITALIAN]: P(4, '2027-01-01') });
  });
});

describe('migrateOpeningsStorage', () => {
  it('renames old slugs in the progress and the selections without losing the Leitner schedule', () => {
    seedOldData();
    expect(migrateOpeningsStorage(localStorage)).toBe(true);

    expect(loadProgress()).toEqual({
      [NEW_ITALIAN]: P(3, '2026-12-20'),
      'london:d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3': P(0, '2026-12-12'),
      'caro-kann:e4 c6 d4 d5 e5 Bf5': P(5, '2027-01-10'),
    });
    expect(loadSelection('italian')).toEqual({ mode: 'custom', lineIds: [NEW_ITALIAN] });
    expect(loadSelection('ruy-lopez')).toEqual({ mode: 'random' });
    expect(loadSelection('caro-kann')).toEqual({ mode: 'variation', key: 'e4 c6 d4 d5 e5' });
    expect(getRaw('openings:selection:italiana')).toBeNull();
    expect(getRaw('openings:selection:espanhola')).toBeNull();
    // Everything else is untouched.
    expect(getRaw('tactics:stats')).toEqual({ rating: 1600 });
    expect(localStorage.getItem('other-app')).toBe('untouched');
  });

  it('is idempotent', () => {
    seedOldData();
    migrateOpeningsStorage(localStorage);
    const once = createBackup(localStorage).data;
    expect(migrateOpeningsStorage(localStorage)).toBe(false);
    expect(createBackup(localStorage).data).toEqual(once);
  });

  it('keeps a selection already saved under the new id', () => {
    setRaw('openings:selection:italiana', { mode: 'random' });
    setRaw('openings:selection:italian', { mode: 'variation', key: 'e4 e5 Nf3 Nc6 Bc4 Nf6' });
    migrateOpeningsStorage(localStorage);
    expect(loadSelection('italian')).toEqual({ mode: 'variation', key: 'e4 e5 Nf3 Nc6 Bc4 Nf6' });
    expect(getRaw('openings:selection:italiana')).toBeNull();
  });

  it('does nothing without saved openings data', () => {
    expect(migrateOpeningsStorage(localStorage)).toBe(false);
    expect(localStorage.length).toBe(0);
  });
});

describe('runMigrations', () => {
  it('runs each step once and records the data version', () => {
    seedOldData();
    expect(runMigrations(localStorage)).toEqual([1, 2, 3]);
    expect(getRaw(DATA_VERSION_KEY)).toBe(DATA_VERSION);
    expect(loadSelection('italian')).not.toBeNull();
    // Already applied: nothing runs, even if old-looking data shows up again.
    setRaw('openings:selection:italiana', { mode: 'random' });
    expect(runMigrations(localStorage)).toEqual([]);
    expect(getRaw('openings:selection:italiana')).toEqual({ mode: 'random' });
  });

  it('upgrades an old backup after it is imported (the reload runs the migration)', async () => {
    seedOldData();
    const oldBackup = serializeBackup(createBackup(localStorage));
    // A browser that already runs the new version, with its own data.
    localStorage.clear();
    setRaw(DATA_VERSION_KEY, DATA_VERSION);
    setRaw('openings:progress', { 'sicilian:e4 c5': P(1, '2026-12-14') });

    expect((await importBackup(oldBackup, () => true, localStorage)).status).toBe('imported');
    // The old file has no data version, so the migration runs again on reload.
    expect(getRaw(DATA_VERSION_KEY)).toBeNull();
    expect(runMigrations(localStorage)).toEqual([1, 2, 3]);
    expect(loadProgress()[NEW_ITALIAN]).toEqual(P(3, '2026-12-20'));
    expect(loadProgress()['sicilian:e4 c5']).toBeUndefined();
    expect(loadSelection('italian')).toEqual({ mode: 'custom', lineIds: [NEW_ITALIAN] });
  });

  it('never throws without storage', () => {
    expect(runMigrations(null)).toEqual([]);
  });
});
