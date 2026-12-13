import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BackupRestoreError,
  appKeys,
  backupFileName,
  createBackup,
  gamesPgnFileName,
  importBackup,
  parseBackup,
  restoreBackup,
  serializeBackup,
  summarizeBackup,
  type BackupStorage,
} from './backup.ts';
import { listGames, saveGame } from './games.ts';
import { loadJSON, saveJSON } from './storage.ts';

const NOW = new Date('2026-12-12T15:30:00.000Z');

/** Every key/value in localStorage, including other apps' keys. */
function snapshotStorage(): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!;
    out[key] = localStorage.getItem(key);
  }
  return out;
}

function seed() {
  saveGame({ pgn: '1. e4 e5 *', white: 'Você', black: 'Stockfish nível 3', result: '*', playerColor: 'white', source: 'bot', playedAt: null });
  saveJSON('tactics:stats', { rating: 1620, played: 12 });
  saveJSON('settings:locale', 'en');
  localStorage.setItem('other-app:token', 'keep-me');
  localStorage.setItem('theme', 'dark');
}

describe('createBackup / serializeBackup', () => {
  beforeEach(() => localStorage.clear());

  it('exports every zugzwang:* key with its raw value, versioned', () => {
    seed();
    const backup = createBackup(localStorage, NOW);
    expect(backup.app).toBe('zugzwang');
    expect(backup.version).toBe(1);
    expect(backup.exportedAt).toBe('2026-12-12T15:30:00.000Z');
    expect(Object.keys(backup.data).sort()).toEqual(['zugzwang:games', 'zugzwang:settings:locale', 'zugzwang:tactics:stats']);
    expect(backup.data['zugzwang:tactics:stats']).toBe(localStorage.getItem('zugzwang:tactics:stats'));
    expect(JSON.parse(serializeBackup(backup))).toEqual(backup);
  });

  it('names the files after the local date', () => {
    const d = new Date(2026, 0, 5, 23, 59);
    expect(backupFileName(d)).toBe('zugzwang-backup-2026-01-05.json');
    expect(gamesPgnFileName(d)).toBe('zugzwang-games-2026-01-05.pgn');
  });
});

describe('export → import round trip', () => {
  beforeEach(() => localStorage.clear());

  it('restores exactly the exported data and leaves other keys untouched', async () => {
    seed();
    const file = serializeBackup(createBackup(localStorage, NOW));
    const before = createBackup(localStorage, NOW).data;

    // The data changes after the export: new keys, edited and deleted values, other apps' keys.
    saveGame({ pgn: '1. d4 d5 *', white: 'A', black: 'B', result: '*', playerColor: null, source: 'pgn', playedAt: null });
    saveJSON('tactics:stats', { rating: 900, played: 99 });
    saveJSON('openings:progress', { x: 1 });
    localStorage.removeItem('zugzwang:settings:locale');
    localStorage.setItem('theme', 'light');

    const confirm = vi.fn(() => true);
    const outcome = await importBackup(file, confirm, localStorage);
    expect(outcome).toEqual({ status: 'imported', summary: { keys: 3, games: 1, exportedAt: '2026-12-12T15:30:00.000Z' } });
    expect(confirm).toHaveBeenCalledWith({ keys: 3, games: 1, exportedAt: '2026-12-12T15:30:00.000Z' });

    expect(createBackup(localStorage, NOW).data).toEqual(before);
    expect(appKeys(localStorage)).not.toContain('zugzwang:openings:progress');
    expect(listGames()).toHaveLength(1);
    expect(loadJSON('tactics:stats', null)).toEqual({ rating: 1620, played: 12 });
    // Keys outside zugzwang:* are not touched.
    expect(localStorage.getItem('other-app:token')).toBe('keep-me');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('asks before overwriting and changes nothing when the user cancels', async () => {
    seed();
    const file = serializeBackup(createBackup(localStorage, NOW));
    saveJSON('tactics:stats', { rating: 900 });
    const snapshot = snapshotStorage();
    expect(Object.keys(snapshot)).toHaveLength(5);
    await expect(importBackup(file, () => false, localStorage)).resolves.toEqual({ status: 'cancelled' });
    expect(snapshotStorage()).toEqual(snapshot);
  });

  it('accepts an asynchronous confirm', async () => {
    seed();
    const file = serializeBackup(createBackup(localStorage, NOW));
    await expect(importBackup(file, async () => false, localStorage)).resolves.toEqual({ status: 'cancelled' });
  });

  it('never writes keys outside zugzwang:* found in the file', async () => {
    const file = JSON.stringify({
      app: 'zugzwang',
      version: 1,
      exportedAt: NOW.toISOString(),
      data: { 'zugzwang:games': '[]', 'other-app:token': 'evil', theme: 'evil' },
    });
    localStorage.setItem('theme', 'dark');
    expect((await importBackup(file, () => true, localStorage)).status).toBe('imported');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(localStorage.getItem('other-app:token')).toBeNull();
    expect(localStorage.getItem('zugzwang:games')).toBe('[]');
  });
});

describe('parseBackup rejects invalid files', () => {
  beforeEach(() => localStorage.clear());

  const reject = (text: string) => {
    const parsed = parseBackup(text);
    return parsed.ok ? null : parsed.error;
  };

  it('rejects text that is not JSON', () => {
    expect(reject('not json')).toBe('invalid_json');
    expect(reject('')).toBe('invalid_json');
    expect(reject('[Event "Casual"]\n1. e4 *')).toBe('invalid_json');
  });

  it('rejects JSON from another app', () => {
    expect(reject('{"app":"lichess","version":1,"data":{}}')).toBe('not_zugzwang');
    expect(reject('{"version":1,"data":{}}')).toBe('not_zugzwang');
    expect(reject('[1,2,3]')).toBe('not_zugzwang');
    expect(reject('null')).toBe('not_zugzwang');
    expect(reject('"zugzwang"')).toBe('not_zugzwang');
  });

  it('rejects newer versions and malformed data', () => {
    expect(reject('{"app":"zugzwang","version":2,"data":{}}')).toBe('unsupported_version');
    expect(reject('{"app":"zugzwang","data":{}}')).toBe('invalid_data');
    expect(reject('{"app":"zugzwang","version":"1","data":{}}')).toBe('invalid_data');
    expect(reject('{"app":"zugzwang","version":1}')).toBe('invalid_data');
    expect(reject('{"app":"zugzwang","version":1,"data":[]}')).toBe('invalid_data');
    expect(reject('{"app":"zugzwang","version":1,"data":{"zugzwang:games":[]}}')).toBe('invalid_data');
  });

  it('writes nothing when the file is rejected', async () => {
    seed();
    const snapshot = snapshotStorage();
    expect(Object.keys(snapshot)).toHaveLength(5);
    const confirm = vi.fn(() => true);
    await expect(importBackup('{"app":"other"}', confirm, localStorage)).resolves.toEqual({ status: 'error', error: 'not_zugzwang' });
    await expect(importBackup('{oops', confirm, localStorage)).resolves.toEqual({ status: 'error', error: 'invalid_json' });
    expect(confirm).not.toHaveBeenCalled();
    expect(snapshotStorage()).toEqual(snapshot);
  });

  it('accepts a BOM and a missing export date', () => {
    const parsed = parseBackup('﻿{"app":"zugzwang","version":1,"data":{"zugzwang:games":"[1,2]"}}');
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(summarizeBackup(parsed.backup)).toEqual({ keys: 1, games: 2, exportedAt: '' });
  });
});

describe('restoreBackup', () => {
  it('puts the previous data back when the browser refuses a write', async () => {
    const map = new Map<string, string>([
      ['zugzwang:games', '["old"]'],
      ['other', 'x'],
    ]);
    const storage: BackupStorage = {
      get length() {
        return map.size;
      },
      key: (i) => [...map.keys()][i] ?? null,
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        if (v.length > 20) throw new DOMException('full', 'QuotaExceededError');
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    };
    const backup = { app: 'zugzwang', version: 1, exportedAt: '', data: { 'zugzwang:a': '1', 'zugzwang:big': 'x'.repeat(50) } } as const;
    expect(() => restoreBackup({ ...backup, data: { ...backup.data } }, storage)).toThrow(BackupRestoreError);
    expect(Object.fromEntries(map)).toEqual({ 'zugzwang:games': '["old"]', other: 'x' });
    await expect(importBackup(serializeBackup({ ...backup, data: { ...backup.data } }), () => true, storage)).resolves.toEqual({ status: 'error', error: 'storage' });
  });
});
