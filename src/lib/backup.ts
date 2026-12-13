import { STORAGE_PREFIX } from './storage.ts';

/**
 * Backup of everything the app keeps in localStorage (every `zugzwang:*` key),
 * as a versioned JSON file:
 *
 *     { "app": "zugzwang", "version": 1, "exportedAt": "<ISO date>", "data": { "zugzwang:games": "<raw value>", … } }
 *
 * Values are the raw stored strings, so a restore writes back exactly what was
 * exported. Restoring replaces every `zugzwang:*` key and leaves other keys alone.
 */

export const BACKUP_APP = 'zugzwang';
export const BACKUP_VERSION = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  /** Full storage key (with the `zugzwang:` prefix) → raw stored value. */
  data: Record<string, string>;
}

/** Why a file was rejected. */
export type BackupError = 'invalid_json' | 'not_zugzwang' | 'unsupported_version' | 'invalid_data';

export type ParsedBackup = { ok: true; backup: Backup } | { ok: false; error: BackupError };

export interface BackupSummary {
  /** Number of stored keys in the backup. */
  keys: number;
  /** Number of saved games in the backup. */
  games: number;
  exportedAt: string;
}

/** The parts of `Storage` the backup uses (injectable for tests). */
export type BackupStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): BackupStorage {
  if (typeof localStorage === 'undefined') throw new Error('localStorage is not available');
  return localStorage;
}

const isOwnKey = (key: string) => key.startsWith(STORAGE_PREFIX);

/** Every `zugzwang:*` key currently in `storage`, sorted. */
export function appKeys(storage: BackupStorage = defaultStorage()): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key !== null && isOwnKey(key)) keys.push(key);
  }
  return keys.sort();
}

/** Snapshot of every `zugzwang:*` key. */
export function createBackup(storage: BackupStorage = defaultStorage(), now: Date = new Date()): Backup {
  const data: Record<string, string> = {};
  for (const key of appKeys(storage)) {
    const value = storage.getItem(key);
    if (value !== null) data[key] = value;
  }
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export function serializeBackup(backup: Backup): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

/** "zugzwang-backup-2026-12-12.json" (local date). */
export function backupFileName(now: Date = new Date()): string {
  return `zugzwang-backup-${localDay(now)}.json`;
}

/** "zugzwang-games-2026-12-12.pgn" (local date), for the PGN export of every saved game. */
export function gamesPgnFileName(now: Date = new Date()): string {
  return `zugzwang-games-${localDay(now)}.pgn`;
}

/** YYYY-MM-DD in local time. */
export function localDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Validates a backup file. Rejects unreadable JSON, files from another app,
 * newer format versions and malformed data. Keys outside `zugzwang:*` are
 * dropped, so a restore can never touch other keys.
 */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  if (!isPlainObject(raw) || raw.app !== BACKUP_APP) return { ok: false, error: 'not_zugzwang' };
  const { version, data, exportedAt } = raw;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { ok: false, error: 'invalid_data' };
  if (version > BACKUP_VERSION) return { ok: false, error: 'unsupported_version' };
  if (!isPlainObject(data)) return { ok: false, error: 'invalid_data' };
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string') return { ok: false, error: 'invalid_data' };
    if (isOwnKey(key)) clean[key] = value;
  }
  return {
    ok: true,
    backup: { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: typeof exportedAt === 'string' ? exportedAt : '', data: clean },
  };
}

/** What the user is about to restore (shown in the confirmation). */
export function summarizeBackup(backup: Backup): BackupSummary {
  let games = 0;
  const rawGames = backup.data[`${STORAGE_PREFIX}games`];
  if (rawGames !== undefined) {
    try {
      const list: unknown = JSON.parse(rawGames);
      if (Array.isArray(list)) games = list.length;
    } catch {
      /* unreadable game list: count none */
    }
  }
  return { keys: Object.keys(backup.data).length, games, exportedAt: backup.exportedAt };
}

/** Thrown by `restoreBackup` when the browser refuses to store the data (the previous data is put back). */
export class BackupRestoreError extends Error {
  constructor(cause: unknown) {
    super('Could not write the backup to storage', { cause });
    this.name = 'BackupRestoreError';
  }
}

function replaceAppKeys(storage: BackupStorage, data: Record<string, string>): void {
  for (const key of appKeys(storage)) storage.removeItem(key);
  for (const [key, value] of Object.entries(data)) if (isOwnKey(key)) storage.setItem(key, value);
}

/**
 * Replaces every `zugzwang:*` key with the backup's data; other keys are left
 * alone. If the browser refuses a write (quota), the previous data is restored
 * and a `BackupRestoreError` is thrown.
 */
export function restoreBackup(backup: Backup, storage: BackupStorage = defaultStorage()): { removed: number; written: number } {
  const previous = createBackup(storage).data;
  try {
    replaceAppKeys(storage, backup.data);
  } catch (err) {
    try {
      replaceAppKeys(storage, previous);
    } catch {
      /* best effort */
    }
    throw new BackupRestoreError(err);
  }
  const written = Object.keys(backup.data).length;
  return { removed: Object.keys(previous).length, written };
}

export type ImportOutcome =
  | { status: 'imported'; summary: BackupSummary }
  | { status: 'cancelled' }
  | { status: 'error'; error: BackupError | 'storage' };

/**
 * Full import flow: validate `text`, ask `confirm` (with a summary of the
 * backup) before overwriting anything, then restore. `confirm` may answer
 * asynchronously (e.g. from a dialog) and is awaited. Nothing is written when
 * the file is rejected or the user cancels.
 */
export async function importBackup(
  text: string,
  confirm: (summary: BackupSummary) => boolean | Promise<boolean>,
  storage: BackupStorage = defaultStorage(),
): Promise<ImportOutcome> {
  const parsed = parseBackup(text);
  if (!parsed.ok) return { status: 'error', error: parsed.error };
  const summary = summarizeBackup(parsed.backup);
  if (!(await confirm(summary))) return { status: 'cancelled' };
  try {
    restoreBackup(parsed.backup, storage);
  } catch {
    return { status: 'error', error: 'storage' };
  }
  return { status: 'imported', summary };
}
