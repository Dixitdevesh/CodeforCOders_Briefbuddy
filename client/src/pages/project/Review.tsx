import { useState } from 'react';
import { motion } from 'framer-motion';
import { ErrorNote, Notice, SectionLabel, Spinner, StateBadge } from '../../components/ui';
import { computeReadiness, type ReadinessItem } from '../../lib/readiness';
import { briefToMarkdown, approvalLabel } from '../../lib/markdown';
import type { PanelProps } from './types';

function ReadinessRow({ item }: { item: ReadinessItem }) {
  const icon = item.status === 'ok' ? '✓' : item.status === 'warn' ? '!' : '✕';
  const tone =
    item.status === 'ok' ? 'text-turq border-turq/40' : item.status === 'warn' ? 'text-lime border-lime/50' : 'text-danger border-danger/60';
  const word = item.status === 'ok' ? 'OK' : item.status === 'warn' ? 'WARNING' : 'BLOCKER';
  return (
    <li className="flex items-start gap-3 bg-ink px-4 py-3">
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border font-mono text-[11px] ${tone}`} aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-ivory">
          {item.label}{' '}
          <span className={`ml-1 font-mono text-[10px] uppercase tracking-[0.1em] ${tone.split(' ')[0]}`}>{word}</span>
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.detail}</p>
      </div>
    </li>
  );
}

export function ReviewPanel({ project, api }: PanelProps) {
  const readiness = computeReadiness(project);
  const [name, setName] = useState(project.approval.decidedBy ?? '');
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [exportMsg, setExportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const busyStrategy = api.busy === 'strategy';
  const approved = project.approval.status === 'approved';

  const confirmed = project.requirements.filter((r) => r.state === 'CONFIRMED');
  const proposed = project.requirements.filter((r) => r.state === 'PROPOSED');
  const unresolved = project.requirements.filter((r) => r.state === 'UNRESOLVED');
  const openFindings = project.findings.filter((f) => f.status === 'open');
  const pendingQ = project.questions.filter((q) => q.status === 'pending');
  const s = project.strategy;

  const tryApprove = () => {
    setApproveError(null);
    const err = api.approveBrief(name, note);
    if (err) setApproveError(err);
    else {
      setChecked(false);
      setNote('');
    }
  };

  const download = () => {
    try {
      const md = briefToMarkdown(project);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (project.name || 'brief').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'brief';
      a.href = url;
      a.download = `briefready-${slug}-${approved ? 'approved' : 'draft'}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportMsg({
        ok: true,
        text: `Markdown downloaded: ${a.download}${approved ? '' : ' — the file is marked DRAFT — NOT APPROVED.'}`,
      });
    } catch (err) {
      setExportMsg({ ok: false, text: `Export failed: ${err instanceof Error ? err.message : 'unknown error'}` });
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(briefToMarkdown(project));
      setExportMsg({ ok: true, text: 'Markdown copied to the clipboard.' });
    } catch {
      setExportMsg({ ok: false, text: 'Could not copy to the clipboard. Use Download instead.' });
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <SectionLabel index="06">Review</SectionLabel>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">The brief, before it becomes a promise</h2>
        <p className="mt-2 max-w-3xl text-sm text-ivory-dim">
          Confirmed facts, proposed ideas and unresolved questions sit in separate sections. Read the evidence, edit what is
          wrong, then approve — or leave it as a draft.
        </p>
      </div>

      {api.notice && <Notice tone={api.notice.tone}>{api.notice.text}</Notice>}

      {/* Approval gate */}
      <section className={`panel p-5 sm:p-6 ${approved ? 'border-turq/50' : 'border-lime/40'}`} aria-label="Approval gate">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="mono-label">Human approval gate</p>
            <h3 className="mt-1 font-display text-2xl font-bold">{approved ? 'Approved by a person' : 'Draft — not approved'}</h3>
          </div>
          <span className={`chip ${approved ? 'state-confirmed' : 'state-unresolved'}`}>
            {approved ? '✓ APPROVED' : '? NOT APPROVED'}
          </span>
        </div>
        <p className="mt-2 text-sm text-ivory-dim">{approvalLabel(project)}</p>
        {approved && project.approval.note && <p className="mt-1 text-sm text-ivory-dim">Note: {project.approval.note}</p>}

        <ul className="mt-5 grid gap-px bg-line-soft lg:grid-cols-2">
          {readiness.items.map((item) => (
            <ReadinessRow key={item.key} item={item} />
          ))}
        </ul>

        {approved ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
            <p className="text-xs text-muted">
              This approval is recorded in the version history and in the Markdown export. Any later change resets it to
              “needs review”.
            </p>
            <button type="button" className="btn btn-ghost" onClick={api.revokeApproval}>
              Revoke approval
            </button>
          </div>
        ) : (
          <div className="mt-5 border-t border-line-soft pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Reviewer name (required)</span>
                <input className="field mt-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={100} />
              </label>
              <label className="block">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Approval note (optional)</span>
                <input className="field mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Budget still open; agreed to quote separately" maxLength={300} />
              </label>
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-ivory">
              <input type="checkbox" className="mt-1 accent-[#cff56a]" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              <span>
                I have reviewed the requirements, the source evidence and the open issues. I approve this brief as the project
                direction.
              </span>
            </label>
            {readiness.blockers.length > 0 && (
              <p className="mt-3 text-sm text-lime">
                Approval is blocked by: {readiness.blockers.map((b) => b.label).join(', ')}.
              </p>
            )}
            {readiness.warnings.length > 0 && readiness.blockers.length === 0 && (
              <p className="mt-3 text-xs text-muted">
                Warnings stay visible in the brief and in the export: {readiness.warnings.map((w) => w.label).join(', ')}.
              </p>
            )}
            {approveError && <div className="mt-3"><ErrorNote message={approveError} onDismiss={() => setApproveError(null)} /></div>}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn btn-primary"
                onClick={tryApprove}
                disabled={!readiness.canApprove || !name.trim() || !checked}
              >
                Approve brief
              </button>
              <span className="text-xs text-muted">Only this button can approve a brief. The AI cannot approve it.</span>
            </div>
          </div>
        )}
      </section>

      {/* Confirmed */}
      <section className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold">1 · Confirmed requirements</h3>
          <StateBadge state="CONFIRMED" />
        </div>
        <p className="mt-1 text-sm text-muted">Stated by the client in the original message or in an explicit answer.</p>
        {confirmed.length === 0 ? (
          <p className="mt-4 text-sm text-ivory-dim">No confirmed requirements yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {confirmed.map((r) => (
              <li key={r.id} className="border-l-2 border-turq/50 pl-3">
                <p className="text-sm text-ivory">
                  <span className="mr-2 font-mono text-[11px] text-turq">{r.id.toUpperCase()}</span>
                  {r.text}
                </p>
                {r.evidence && (
                  <p className="mt-1 text-xs italic text-ivory-dim">
                    Evidence ({r.evidenceSource === 'answer' ? 'client answer' : 'original message'}): “{r.evidence.quote}”
                  </p>
                )}
                {r.notes && <p className="mt-0.5 text-xs text-muted">Note: {r.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Proposed */}
      <section className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold">2 · Proposed strategy</h3>
          <StateBadge state="PROPOSED" />
        </div>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Suggestions for structure, features, technical options, phases, roadmap and checklist. Nothing here is agreed. You
          can remove what does not fit, edit requirements above, or regenerate.
        </p>

        {proposed.length > 0 && (
          <div className="mt-4">
            <p className="mono-label text-blue">Proposed requirements</p>
            <ul className="mt-2 space-y-1.5 text-sm text-ivory-dim">
              {proposed.map((r) => (
                <li key={r.id}>
                  <StateBadge state="PROPOSED" /> <span className="ml-1 font-mono text-[11px] text-turq">{r.id.toUpperCase()}</span> {r.text}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-blue" onClick={() => void api.generateStrategy()} disabled={busyStrategy}>
            {busyStrategy ? <Spinner label="Generating strategy" /> : s ? 'Regenerate strategy' : 'Generate strategy'}
          </button>
          {s && (
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">
              {s.origin === 'demo' ? 'RULE-BASED DEMO' : 'AI · GEMINI'} · {new Date(s.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
            </span>
          )}
        </div>
        {api.error && <div className="mt-3"><ErrorNote message={api.error} /></div>}

        {!s ? (
          <p className="mt-4 border border-dashed border-line p-4 text-sm text-ivory-dim">
            No strategy yet. {project.mode === 'demo' ? 'Demo mode uses fixed templates filled from your confirmed facts.' : 'The AI provider will propose one from the confirmed facts.'} Every item will be labelled PROPOSED.
          </p>
        ) : (
          <motion.div className="mt-6 space-y-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            {/* Structure */}
            <div>
              <p className="mono-label text-blue">Proposed structure · PROPOSED</p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {s.structure.map((item, i) => (
                  <li key={`${item.name}-${i}`} className="flex items-start justify-between gap-3 border border-line-soft bg-ink px-3 py-2">
                    <span className="text-sm">
                      <span className="font-medium text-ivory">{item.name}</span>
                      <span className="block text-xs text-muted">{item.purpose}</span>
                    </span>
                    <button
                      type="button"
                      className="font-mono text-[10px] uppercase tracking-widest text-muted underline hover:text-danger"
                      onClick={() => api.editStrategy((prev) => ({ ...prev, structure: prev.structure.filter((_, idx) => idx !== i) }))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {/* Features */}
            <div>
              <p className="mono-label text-blue">Proposed features · PROPOSED</p>
              <ul className="mt-2 space-y-2">
                {s.features.map((item, i) => (
                  <li key={`${item.name}-${i}`} className="flex items-start justify-between gap-3 border border-line-soft bg-ink px-3 py-2">
                    <span className="text-sm">
                      <span className="font-medium text-ivory">{item.name}</span>
                      <span className="block text-xs text-muted">{item.description}</span>
                    </span>
                    <button
                      type="button"
                      className="shrink-0 font-mono text-[10px] uppercase tracking-widest text-muted underline hover:text-danger"
                      onClick={() => api.editStrategy((prev) => ({ ...prev, features: prev.features.filter((_, idx) => idx !== i) }))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {/* Technical options */}
            <div>
              <p className="mono-label text-blue">Technical options · PROPOSED</p>
              <ul className="mt-2 grid gap-2 lg:grid-cols-3">
                {s.technicalOptions.map((item, i) => (
                  <li key={`${item.option}-${i}`} className="flex flex-col justify-between gap-2 border border-line-soft bg-ink p-3">
                    <div>
                      <p className="text-sm font-medium text-ivory">{item.option}</p>
                      <p className="mt-1 text-xs text-ivory-dim">{item.rationale}</p>
                      <p className="mt-1 text-xs text-muted">Tradeoffs: {item.tradeoffs}</p>
                    </div>
                    <button
                      type="button"
                      className="self-start font-mono text-[10px] uppercase tracking-widest text-muted underline hover:text-danger"
                      onClick={() => api.editStrategy((prev) => ({ ...prev, technicalOptions: prev.technicalOptions.filter((_, idx) => idx !== i) }))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {/* Phases */}
            <div>
              <p className="mono-label text-blue">Phases · PROPOSED</p>
              <ol className="mt-2 space-y-2">
                {s.phases.map((item, i) => (
                  <li key={`${item.name}-${i}`} className="border border-line-soft bg-ink p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-ivory">
                        {item.name} <span className="ml-1 font-mono text-[11px] text-turq">{item.duration}</span>
                      </p>
                      <button
                        type="button"
                        className="font-mono text-[10px] uppercase tracking-widest text-muted underline hover:text-danger"
                        onClick={() => api.editStrategy((prev) => ({ ...prev, phases: prev.phases.filter((_, idx) => idx !== i) }))}
                      >
                        Remove
                      </button>
                    </div>
                    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ivory-dim">
                      {item.deliverables.map((d, idx) => (
                        <li key={idx}>• {d}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </div>
            {/* Roadmap */}
            <div>
              <p className="mono-label text-blue">Roadmap · PROPOSED</p>
              <ol className="mt-2 space-y-2">
                {s.roadmap.map((item, i) => (
                  <li key={`${item.milestone}-${i}`} className="flex flex-wrap items-baseline gap-x-3 border-l-2 border-blue/60 bg-ink px-3 py-2">
                    <span className="font-mono text-[11px] text-turq">{item.timeframe}</span>
                    <span className="text-sm font-medium text-ivory">{item.milestone}</span>
                    <span className="text-xs text-muted">{item.outcome}</span>
                  </li>
                ))}
              </ol>
            </div>
            {/* Checklist */}
            <div>
              <p className="mono-label text-blue">Final checklist · PROPOSED</p>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {s.checklist.map((item, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 border border-line-soft bg-ink px-3 py-2 text-sm text-ivory-dim">
                    <span>
                      <span className="mr-2 font-mono text-muted" aria-hidden="true">☐</span>
                      {item.item}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 font-mono text-[10px] uppercase tracking-widest text-muted underline hover:text-danger"
                      onClick={() => api.editStrategy((prev) => ({ ...prev, checklist: prev.checklist.filter((_, idx) => idx !== i) }))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </section>

      {/* Unresolved */}
      <section className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold">3 · Unresolved information</h3>
          <StateBadge state="UNRESOLVED" />
        </div>
        <p className="mt-1 text-sm text-muted">Still open. These items stay visible in the brief and in the export.</p>

        <div className="mt-4 space-y-4">
          {unresolved.length > 0 && (
            <div>
              <p className="mono-label text-lime">Unresolved requirements</p>
              <ul className="mt-2 space-y-2">
                {unresolved.map((r) => (
                  <li key={r.id} className="border-l-2 border-lime/60 pl-3 text-sm">
                    <span className="mr-2 font-mono text-[11px] text-lime">{r.id.toUpperCase()}</span>
                    <span className="text-ivory">{r.text}</span>
                    {r.notes && <span className="block text-xs text-muted">Note: {r.notes}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {openFindings.length > 0 && (
            <div>
              <p className="mono-label text-lime">Open issues</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {openFindings.map((f) => (
                  <li key={f.id} className="text-ivory-dim">
                    <span className="chip mr-2">{f.kind.toUpperCase()}</span>
                    <span className="font-medium text-ivory">{f.topic}</span> — {f.description}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {pendingQ.length > 0 && (
            <div>
              <p className="mono-label text-lime">Questions waiting for an answer</p>
              <ul className="mt-2 space-y-1 text-sm text-ivory-dim">
                {pendingQ.map((q) => (
                  <li key={q.id}>• {q.text}</li>
                ))}
              </ul>
            </div>
          )}
          {project.rejected.length > 0 && (
            <div>
              <p className="mono-label text-lime">Rejected extraction items (excluded)</p>
              <ul className="mt-2 space-y-1 text-xs text-muted">
                {project.rejected.map((r, i) => (
                  <li key={i}>
                    “{r.quote}” — {r.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {unresolved.length === 0 && openFindings.length === 0 && pendingQ.length === 0 && project.rejected.length === 0 && (
            <p className="text-sm text-ivory-dim">Nothing is unresolved. Every item is confirmed or proposed.</p>
          )}
        </div>
      </section>

      {/* Export */}
      <section className="panel p-5 sm:p-6">
        <p className="mono-label">Handoff</p>
        <h3 className="mt-1 font-display text-2xl font-semibold">Export the brief as Markdown</h3>
        <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
          The file keeps confirmed, proposed and unresolved items separate. It includes evidence quotations with character
          offsets, questions and answers, the approval record, the version list and any DEMO disclosure.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={download}>
            Download Markdown
          </button>
          <button type="button" className="btn btn-ghost" onClick={copy}>
            Copy Markdown
          </button>
        </div>
        {!approved && (
          <p className="mt-3 text-xs text-lime">This brief is not approved. The export will say “DRAFT — NOT APPROVED” at the top.</p>
        )}
        {exportMsg && (
          <div
            role="status"
            className={`mt-3 border px-3 py-2 text-sm ${exportMsg.ok ? 'border-turq/40 bg-turq/5 text-ivory' : 'border-danger/50 bg-danger/10 text-[#ffb4ae]'}`}
          >
            {exportMsg.text}
          </div>
        )}
      </section>
    </div>
  );
}
