/**
 * Phase 9.1 — back up and restore. A backup is a plain JSON file with every
 * saved value and a checksum. Reading one never trusts it: size and format
 * are checked first, then every value goes through its sanitiser, and keys
 * this version does not know are ignored. The checksum only tells the player
 * that a file was changed; it is not a security measure.
 */
import { hashString } from '../engine/rng';
import { CASES } from '../mysteries/cases';
import { isObj, str } from './clean';
import { dayNumber, levelFor, todayString } from './progress';
import type { SliceKey, Slices } from './slices';
import { SLICE_KEYS, cleanSlices } from './slices';
import type { AppMeta } from './stores';
import { APP_VERSION } from './version';

export const BACKUP_FORMAT = 'mindvault-backup';
/** Raise only if an old backup can no longer be read by the sanitisers alone. */
export const BACKUP_SCHEMA = 1;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const REMINDER_DAYS = 30;

/** JSON with object keys in alphabetical order, so equal data always gives equal text. */
export function canonicalJson(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map((v) => canonicalJson(v === undefined ? null : v)).join(',')}]`;
  if (typeof x === 'object' && x !== null) {
    const o = x as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(x) ?? 'null';
}

const checksumOf = (body: Record<string, unknown>) => hashString(canonicalJson(body)).toString(16).padStart(8, '0');

export function makeBackup(data: Slices, now: Date = new Date()): string {
  const body = { format: BACKUP_FORMAT, schema: BACKUP_SCHEMA, app: APP_VERSION, exportedAt: now.toISOString(), data };
  return `${JSON.stringify({ ...body, checksum: checksumOf(JSON.parse(JSON.stringify(body)) as Record<string, unknown>) }, null, 1)}\n`;
}

export const backupFileName = (now: Date = new Date()) => `mindvault-backup-${todayString(now)}.json`;

export interface ProgressSummary {
  level: number;
  xp: number;
  solved: number;
  casesSolved: number;
  caseCount: number;
  dailyStreak: number;
}

export function summarize(d: Pick<Slices, 'profile' | 'cases'>): ProgressSummary {
  const { profile } = d;
  return {
    level: levelFor(profile.xp).level,
    xp: profile.xp,
    solved: profile.totalSolved,
    casesSolved: CASES.filter((c) => d.cases[c.id]?.solved).length,
    caseCount: CASES.length,
    dailyStreak: profile.daily.streak,
  };
}

export type BackupResult =
  | { ok: false; error: string }
  | {
      ok: true;
      data: Slices;
      /** The local date it was exported, or null when the file does not say. */
      date: string | null;
      app: string;
      checksumOk: boolean;
      summary: ProgressSummary;
      /** Keys in the file that this version does not know (ignored). */
      ignored: string[];
      /** Known keys the file does not have (they start empty). */
      missing: SliceKey[];
    };

export function readBackup(text: string): BackupResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: TOO_BIG };
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'This file is damaged or is not a backup: it could not be read.' };
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT || !isObj(raw.data)) return { ok: false, error: 'This is not a MINDVAULT backup file.' };
  if (!Number.isInteger(raw.schema) || (raw.schema as number) < 0) return { ok: false, error: 'This backup does not say which format it uses, so it can’t be imported.' };
  if ((raw.schema as number) > BACKUP_SCHEMA) return { ok: false, error: 'This backup was made by a newer version of MINDVAULT. Update the game, then import it again.' };
  const { checksum, ...body } = raw;
  const data = raw.data;
  const keys = Object.keys(data);
  if (!keys.some((k) => (SLICE_KEYS as string[]).includes(k))) return { ok: false, error: 'This backup has no progress in it.' };
  const clean = cleanSlices(data);
  const at = typeof raw.exportedAt === 'string' ? new Date(raw.exportedAt) : null;
  const date = at && Number.isFinite(at.getTime()) ? todayString(at) : null;
  return {
    ok: true,
    data: clean,
    date,
    app: str(raw.app, 20, 'unknown'),
    checksumOk: typeof checksum === 'string' && checksum === checksumOf(body),
    summary: summarize(clean),
    ignored: keys.filter((k) => !(SLICE_KEYS as string[]).includes(k)).map((k) => k.slice(0, 40)),
    missing: SLICE_KEYS.filter((k) => !Object.hasOwn(data, k)),
  };
}

export const TOO_BIG = `This file is larger than ${MAX_BACKUP_BYTES / 1024 / 1024} MB, so it is not a MINDVAULT backup.`;

/** True when 30 days have passed since the player started, last backed up or last dismissed the reminder. */
export function backupDue(d: { settings: { backupReminder: boolean }; profile: Slices['profile']; meta: Pick<AppMeta, 'backupDay' | 'reminderDay'> }, now: Date = new Date()): boolean {
  if (!d.settings.backupReminder) return false;
  const played = d.profile.xp > 0 || d.profile.mysteriesSolved > 0 || Object.values(d.profile.categories).some((c) => c.attempts > 0);
  if (!played) return false;
  const since = Math.max(dayNumber(new Date(d.profile.createdAt)), d.meta.backupDay ?? 0, d.meta.reminderDay ?? 0);
  return dayNumber(now) - since >= REMINDER_DAYS;
}
