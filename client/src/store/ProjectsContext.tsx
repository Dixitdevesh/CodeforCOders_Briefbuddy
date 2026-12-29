import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Db, Project, ProjectSnapshot, ServerStatus } from '../lib/types';
import { clearDb, loadDb, nowIso, saveDb, uid } from '../lib/storage';
import { getStatus } from '../lib/api';

type CommitResult = { ok: boolean; error?: string };

type Store = {
  db: Db;
  storageError: string | null;
  loadWarning: string | null;
  status: ServerStatus | null;
  statusError: string | null;
  refreshStatus: () => Promise<void>;
  createProject: (input: { name: string; clientName: string; originalMessage: string; mode: 'ai' | 'demo' }) => { project?: Project; error?: string };
  updateProject: (id: string, updater: (p: Project) => Project) => CommitResult;
  removeProject: (id: string) => CommitResult;
  updateSettings: (patch: Partial<Db['settings']>) => CommitResult;
  resetAll: () => CommitResult;
};

const Ctx = createContext<Store | null>(null);

export function snapshotOf(p: Project): ProjectSnapshot {
  return {
    name: p.name,
    clientName: p.clientName,
    originalMessage: p.originalMessage,
    extractionDone: p.extractionDone,
    requirements: p.requirements,
    findings: p.findings,
    questions: p.questions,
    answers: p.answers,
    strategy: p.strategy,
    approval: p.approval,
  };
}

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const loaded = useMemo(() => loadDb(), []);
  const [db, setDb] = useState<Db>(loaded.db);
  const dbRef = useRef<Db>(loaded.db);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const commit = useCallback((next: Db): CommitResult => {
    const res = saveDb(next);
    if (!res.ok) {
      setStorageError(res.error ?? 'Saving failed.');
      return res;
    }
    dbRef.current = next;
    setDb(next);
    setStorageError(null);
    return res;
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const s = await getStatus();
      setStatus(s);
      setStatusError(null);
    } catch (err) {
      setStatus(null);
      setStatusError(err instanceof Error ? err.message : 'Cannot reach the server.');
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const createProject = useCallback(
    (input: { name: string; clientName: string; originalMessage: string; mode: 'ai' | 'demo' }) => {
      const now = nowIso();
      const id = uid('p');
      const project: Project = {
        id,
        name: input.name.trim() || 'Untitled project',
        clientName: input.clientName.trim(),
        originalMessage: input.originalMessage,
        createdAt: now,
        updatedAt: now,
        mode: input.mode,
        stage: 'input',
        extractionDone: false,
        requirements: [],
        findings: [],
        questions: [],
        answers: [],
        rejected: [],
        issues: [],
        strategy: null,
        approval: { status: 'pending' },
        versions: [
          {
            id: uid('v'),
            number: 1,
            at: now,
            kind: 'input',
            label: 'Original message saved',
            summary: ['Original client message preserved exactly as pasted.'],
            snapshot: {
              name: input.name.trim() || 'Untitled project',
              clientName: input.clientName.trim(),
              originalMessage: input.originalMessage,
              extractionDone: false,
              requirements: [],
              findings: [],
              questions: [],
              answers: [],
              strategy: null,
              approval: { status: 'pending' },
            },
          },
        ],
        activity: [{ id: uid('a'), at: now, message: 'Project created from a pasted client message.' }],
      };
      const next: Db = { ...dbRef.current, projects: [project, ...dbRef.current.projects] };
      const res = commit(next);
      if (!res.ok) return { error: res.error };
      return { project };
    },
    [commit],
  );

  const updateProject = useCallback(
    (id: string, updater: (p: Project) => Project): CommitResult => {
      const current = dbRef.current;
      if (!current.projects.some((p) => p.id === id)) return { ok: false, error: 'Project not found.' };
      const next: Db = { ...current, projects: current.projects.map((p) => (p.id === id ? updater(p) : p)) };
      return commit(next);
    },
    [commit],
  );

  const removeProject = useCallback(
    (id: string): CommitResult => {
      const current = dbRef.current;
      const next: Db = { ...current, projects: current.projects.filter((p) => p.id !== id) };
      const res = commit(next);
      if (!res.ok) return res;
      // Verify the write really removed the project from storage.
      const check = loadDb().db.projects.some((p) => p.id === id);
      if (check) return { ok: false, error: 'The project could not be verified as deleted.' };
      return { ok: true };
    },
    [commit],
  );

  const updateSettings = useCallback(
    (patch: Partial<Db['settings']>): CommitResult => {
      const next: Db = { ...dbRef.current, settings: { ...dbRef.current.settings, ...patch } };
      return commit(next);
    },
    [commit],
  );

  const resetAll = useCallback((): CommitResult => {
    const res = clearDb();
    if (!res.ok) return res;
    const fresh: Db = { schemaVersion: 1, projects: [], settings: dbRef.current.settings };
    // Re-save empty DB so settings persist, and confirm the projects are gone.
    const saved = saveDb(fresh);
    if (!saved.ok) return saved;
    dbRef.current = fresh;
    setDb(fresh);
    setStorageError(null);
    if (loadDb().db.projects.length !== 0) return { ok: false, error: 'Stored projects could not be verified as deleted.' };
    return { ok: true };
  }, []);

  const value: Store = {
    db,
    storageError,
    loadWarning: loaded.warning,
    status,
    statusError,
    refreshStatus,
    createProject,
    updateProject,
    removeProject,
    updateSettings,
    resetAll,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStore must be used inside ProjectsProvider');
  return ctx;
}
