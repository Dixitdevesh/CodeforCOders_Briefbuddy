import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useStore } from '../store/ProjectsContext';
import { ConfirmDialog, ErrorNote, SectionLabel, StateBadge } from '../components/ui';
import type { Project } from '../lib/types';

function fmt(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

const STAGE_LABEL: Record<Project['stage'], string> = {
  input: 'Input',
  extract: 'Extract',
  check: 'Check',
  ask: 'Ask',
  reply: 'Reply',
  review: 'Review',
  history: 'History',
};

function projectStatus(p: Project): { label: string; cls: string } {
  if (p.approval.status === 'approved') return { label: 'APPROVED', cls: 'state-confirmed' };
  if (p.approval.status === 'rejected') return { label: 'REJECTED', cls: 'text-danger border-danger/50 bg-danger/10' };
  if (!p.extractionDone) return { label: 'DRAFT · NOT ANALYSED', cls: 'text-ivory-dim border-line' };
  return { label: 'DRAFT · NOT APPROVED', cls: 'state-unresolved' };
}

function ProjectCard({ project, onDelete }: { project: Project; onDelete: (p: Project) => void }) {
  const confirmed = project.requirements.filter((r) => r.state === 'CONFIRMED').length;
  const unresolvedReqs = project.requirements.filter((r) => r.state === 'UNRESOLVED').length;
  const openFindings = project.findings.filter((f) => f.status === 'open').length;
  const pendingQ = project.questions.filter((q) => q.status === 'pending').length;
  const st = projectStatus(project);

  return (
    <motion.article
      layout
      className="surface-lift panel flex flex-col gap-4 p-5"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-xl font-semibold text-ivory">{project.name}</h3>
          <p className="mt-0.5 truncate text-sm text-muted">
            {project.clientName ? `${project.clientName} · ` : ''}Updated {fmt(project.updatedAt)}
          </p>
        </div>
        <span className={`chip shrink-0 ${st.cls}`}>{st.label}</span>
      </div>

      <p className="line-clamp-2 text-sm leading-relaxed text-ivory-dim">“{project.originalMessage}”</p>

      <dl className="grid grid-cols-2 gap-px bg-line-soft sm:grid-cols-4">
        {[
          { k: 'Confirmed', v: confirmed },
          { k: 'Unresolved reqs', v: unresolvedReqs },
          { k: 'Open issues', v: openFindings },
          { k: 'Open questions', v: pendingQ },
        ].map((item) => (
          <div key={item.k} className="bg-ink px-3 py-2">
            <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">{item.k}</dt>
            <dd className="font-display text-lg font-semibold text-ivory">{item.v}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">{STAGE_LABEL[project.stage]}</span>
          {project.mode === 'demo' ? (
            <span className="chip text-lime border-lime/40">DEMO · RULE-BASED</span>
          ) : (
            <span className="chip text-turq border-turq/40">AI · GEMINI</span>
          )}
          {project.strategy && <StateBadge state="PROPOSED" title="Strategy generated and marked PROPOSED" />}
        </div>
        <div className="flex items-center gap-2">
          <Link to={`/project/${project.id}`} className="btn btn-ghost !min-h-[36px] !px-3 !py-1.5">
            Open
          </Link>
          <button type="button" className="btn btn-danger !min-h-[36px] !px-3 !py-1.5" onClick={() => onDelete(project)}>
            Delete
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export function Workspace() {
  const { db, removeProject, storageError } = useStore();
  const navigate = useNavigate();
  const [toDelete, setToDelete] = useState<Project | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletedMsg, setDeletedMsg] = useState<string | null>(null);

  const projects = [...db.projects].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const activity = projects
    .flatMap((p) => p.activity.map((a) => ({ ...a, projectId: p.id, projectName: p.name })))
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 8);

  const confirmDelete = () => {
    if (!toDelete) return;
    const res = removeProject(toDelete.id);
    if (res.ok) {
      setDeletedMsg(`Deleted “${toDelete.name}” from this browser.`);
      setDeleteError(null);
    } else {
      setDeleteError(res.error ?? 'Delete failed.');
      setDeletedMsg(null);
    }
    setToDelete(null);
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-6">
        <div>
          <SectionLabel>Workspace</SectionLabel>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">Your briefs</h1>
          <p className="mt-2 max-w-xl text-sm text-ivory-dim">
            Drafts, evidence and versions are stored in this browser only. Nothing here is shared with anyone.
          </p>
        </div>
        <Link to="/new" className="btn btn-primary">
          New brief <span aria-hidden="true">+</span>
        </Link>
      </div>

      <div className="mt-4 space-y-3">
        {storageError && <ErrorNote message={storageError} />}
        {deletedMsg && (
          <div role="status" className="border border-turq/40 bg-turq/5 px-3 py-2 text-sm text-ivory">
            {deletedMsg}
          </div>
        )}
        {deleteError && <ErrorNote message={deleteError} onDismiss={() => setDeleteError(null)} />}
      </div>

      {projects.length === 0 ? (
        <div className="panel mt-8 flex flex-col items-start gap-4 border-dashed p-8 sm:p-12">
          <p className="mono-label">Nothing here yet</p>
          <h2 className="max-w-xl font-display text-2xl font-semibold sm:text-3xl">
            Paste your first client message. BriefReady will show you what it hides.
          </h2>
          <p className="max-w-xl text-sm text-ivory-dim">
            You will get requirements linked to the exact source words, a list of gaps and conflicts, adaptive questions and an
            editable brief. A brief is only marked APPROVED when you approve it.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to="/new" className="btn btn-primary">
              Start a brief <span aria-hidden="true">→</span>
            </Link>
            <Link to="/settings" className="btn btn-ghost">
              Check AI setup
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="grid content-start gap-4 lg:col-span-8">
            <div className="grid grid-cols-2 gap-px border border-line-soft bg-line-soft sm:grid-cols-4">
              {[
                ['Briefs', projects.length],
                ['Unresolved', projects.reduce((n, p) => n + p.requirements.filter((r) => r.state === 'UNRESOLVED').length, 0)],
                ['Open issues', projects.reduce((n, p) => n + p.findings.filter((f) => f.status === 'open').length, 0)],
                ['Approved', projects.filter((p) => p.approval.status === 'approved').length],
              ].map(([label, value]) => (
                <div key={label} className="bg-ink-2 px-3 py-3 sm:px-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{label}</p>
                  <p className="mt-1 font-display text-2xl font-semibold text-ivory">{value}</p>
                </div>
              ))}
            </div>
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} onDelete={(proj) => { setDeleteError(null); setDeletedMsg(null); setToDelete(proj); }} />
            ))}
          </div>
          <aside className="lg:col-span-4">
            <div className="panel p-5 lg:sticky lg:top-24">
              <SectionLabel>Recent activity</SectionLabel>
              {activity.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No activity yet.</p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {activity.map((a) => (
                    <li key={a.id} className="border-l border-blue/50 pl-3">
                      <p className="text-sm text-ivory">{a.message}</p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                        {a.projectName} · {fmt(a.at)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this brief?"
        confirmLabel="Delete brief"
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      >
        <p>
          “{toDelete?.name}” and all of its requirements, answers, strategy and version history will be removed from this
          browser. This cannot be undone.
        </p>
      </ConfirmDialog>

      {toDelete === null && deletedMsg && (
        <button type="button" className="sr-only" onClick={() => navigate('/workspace')}>
          Stay in workspace
        </button>
      )}
    </div>
  );
}
