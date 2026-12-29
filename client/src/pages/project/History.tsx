import { useState } from 'react';
import { ConfirmDialog, SectionLabel, StateBadge } from '../../components/ui';
import type { BriefVersion } from '../../lib/types';
import type { PanelProps } from './types';

function fmt(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

const KIND_TONE: Record<BriefVersion['kind'], string> = {
  input: 'text-ivory-dim border-line',
  extract: 'text-turq border-turq/40',
  answer: 'text-lime border-lime/40',
  edit: 'text-ivory-dim border-line',
  strategy: 'text-blue border-blue/40',
  approval: 'text-turq border-turq/40',
  restore: 'text-amber border-amber/40',
};

export function HistoryPanel({ project, api }: PanelProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [toRestore, setToRestore] = useState<BriefVersion | null>(null);
  const versions = [...project.versions].sort((a, b) => b.number - a.number);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionLabel>History</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Every meaningful change, kept</h2>
          <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
            Extraction, each client answer, reviewer edits, strategy runs and approvals save a full snapshot. Restoring a
            version does not delete the newer ones: it adds a new version that records the restore.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => api.setView('review')}>
          Back to Review
        </button>
      </div>

      <ol className="space-y-3">
        {versions.map((v) => {
          const isOpen = openId === v.id;
          const snap = v.snapshot;
          return (
            <li key={v.id} className={`panel p-4 sm:p-5 ${v.number === project.versions.length ? 'border-turq/40' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-semibold text-ivory">v{v.number}</span>
                <span className={`chip ${KIND_TONE[v.kind]}`}>{v.kind.toUpperCase()}</span>
                <span className="text-sm text-ivory">{v.label}</span>
                {v.number === project.versions.length && <span className="chip state-confirmed">CURRENT</span>}
                <span className="ml-auto font-mono text-[10.5px] text-muted">{fmt(v.at)}</span>
              </div>
              {v.summary.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-ivory-dim">
                  {v.summary.map((line, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-[7px] inline-block h-px w-3 shrink-0 bg-blue" aria-hidden="true" />
                      {line}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line-soft pt-3">
                <button
                  type="button"
                  className="btn btn-ghost !min-h-[34px] !px-3 !py-1.5"
                  onClick={() => setOpenId(isOpen ? null : v.id)}
                  aria-expanded={isOpen}
                >
                  {isOpen ? 'Hide snapshot' : 'View snapshot'}
                </button>
                {v.number !== project.versions.length && (
                  <button type="button" className="btn btn-ghost !min-h-[34px] !px-3 !py-1.5" onClick={() => setToRestore(v)}>
                    Restore this version
                  </button>
                )}
              </div>

              {isOpen && (
                <div className="mt-4 border border-line-soft bg-ink p-4 text-sm">
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">
                    Snapshot · {snap.name || 'Untitled'} · approval: {(snap.approval.status ?? 'not-ready').toUpperCase()}
                  </p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mono-label">Requirements ({snap.requirements.length})</p>
                      {snap.requirements.length === 0 ? (
                        <p className="mt-1 text-xs text-muted">None.</p>
                      ) : (
                        <ul className="mt-1.5 space-y-1.5">
                          {snap.requirements.map((r) => (
                            <li key={r.id} className="text-xs text-ivory-dim">
                              <StateBadge state={r.state} /> <span className="ml-1 font-mono text-turq">{r.id.toUpperCase()}</span> {r.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="space-y-3">
                      <div>
                        <p className="mono-label">Issues</p>
                        <p className="mt-1 text-xs text-ivory-dim">
                          {snap.findings.filter((f) => f.status === 'open').length} open · {snap.findings.filter((f) => f.status === 'resolved').length} resolved
                        </p>
                      </div>
                      <div>
                        <p className="mono-label">Questions and answers</p>
                        <p className="mt-1 text-xs text-ivory-dim">
                          {snap.questions.length} questions · {snap.answers.length} answers
                        </p>
                      </div>
                      <div>
                        <p className="mono-label">Strategy</p>
                        <p className="mt-1 text-xs text-ivory-dim">
                          {snap.strategy ? `PROPOSED · ${snap.strategy.structure.length} pages · ${snap.strategy.features.length} features` : 'Not generated in this version'}
                        </p>
                      </div>
                      <div>
                        <p className="mono-label">Original message</p>
                        <p className="mt-1 line-clamp-3 text-xs italic text-muted">“{snap.originalMessage}”</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <ConfirmDialog
        open={toRestore !== null}
        title={`Restore version v${toRestore?.number ?? ''}?`}
        confirmLabel="Restore version"
        danger
        onCancel={() => setToRestore(null)}
        onConfirm={() => {
          if (toRestore) api.restoreVersion(toRestore.id);
          setToRestore(null);
          setOpenId(null);
          api.setView('review');
        }}
      >
        <p>
          Requirements, issues, questions, answers, strategy and approval will be set back to the state at{' '}
          {toRestore ? fmt(toRestore.at) : ''}. The current state stays in history, and the restore is recorded as a new
          version.
        </p>
      </ConfirmDialog>
    </div>
  );
}
