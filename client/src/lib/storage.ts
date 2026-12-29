import type { Db, Project } from './types';

const KEY = 'briefready.db.v1';

export function emptyDb(): Db {
  return { schemaVersion: 1, projects: [], settings: { allowDemo: false } };
}

export function loadDb(): { db: Db; warning: string | null } {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { db: emptyDb(), warning: null };
    const parsed = JSON.parse(raw) as Partial<Db>;
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.projects)) {
      return { db: emptyDb(), warning: 'Saved data could not be read and was set aside. A fresh workspace was opened.' };
    }
    return {
      db: {
        schemaVersion: 1,
        projects: parsed.projects as Project[],
        settings: { allowDemo: Boolean(parsed.settings?.allowDemo) },
      },
      warning: null,
    };
  } catch {
    return { db: emptyDb(), warning: 'Saved data could not be read. A fresh workspace was opened.' };
  }
}

/** Returns a result so the UI can tell the truth about whether the write happened. */
export function saveDb(db: Db): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown storage error.';
    return { ok: false, error: `Could not save to browser storage: ${message}` };
  }
}

export function clearDb(): { ok: boolean; error?: string } {
  try {
    localStorage.removeItem(KEY);
    if (localStorage.getItem(KEY) !== null) {
      return { ok: false, error: 'The browser did not remove the saved data.' };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown storage error.';
    return { ok: false, error: `Could not delete browser storage: ${message}` };
  }
}

export function uid(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
