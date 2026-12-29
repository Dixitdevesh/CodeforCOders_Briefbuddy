import { useState } from 'react';
import { motion } from 'framer-motion';
import { EvidencePanel } from '../../components/EvidencePanel';
import { ConfirmDialog, EmptyState, ErrorNote, KindBadge, Notice, SectionLabel, Spinner, StateBadge } from '../../components/ui';
import { CATEGORIES, type Category, type FindingKind, type Requirement } from '../../lib/types';
import { useStore } from '../../store/ProjectsContext';
import type { PanelProps } from './types';

/* ------------------------------ INPUT ------------------------------ */

export function InputPanel({ project, api }: PanelProps) {
  const { status } = useStore();
  const [name, setName] = useState(project.name);
  const [clientName, setClientName] = useState(project.clientName);
  const [confirmRerun, setConfirmRerun] = useState(false);
  const aiReady = Boolean(status?.aiConfigured);
  const busy = api.busy === 'extract';

  const start = () => {
    if (project.extractionDone && project.answers.length > 0) {
      setConfirmRerun(true);
      return;
    }
    void api.runExtraction();
  };

  const severityIssues = project.issues;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-7">
        <div>
          <SectionLabel index="01">Input</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">The message, exactly as received</h2>
          <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
            BriefReady keeps the original text unchanged. Requirements are checked against it word for word, so typos and
            hedges stay visible as evidence.
          </p>
        </div>

        <div className="panel p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3">
            <span className="mono-label">Original client message</span>
            <span className="font-mono text-[10.5px] text-muted">
              {project.originalMessage.length} chars · preserved verbatim · saved {new Date(project.createdAt).toLocaleDateString('en-GB')}
            </span>
          </div>
          <div className="mt-4">
            {project.extractionDone ? (
              <EvidencePanel
                originalMessage={project.originalMessage}
                requirements={project.requirements}
                findings={project.findings}
                active={api.active}
                onSelectRequirement={(reqId) => {
                  api.setActive({ kind: 'requirement', id: reqId });
                  api.setView('extract');
                }}
              />
            ) : (
              <p className="whitespace-pre-wrap break-words font-display text-[16px] leading-[1.7] text-ivory sm:text-[17px]">
                {project.originalMessage}
              </p>
            )}
          </div>
        </div>

        {severityIssues.length > 0 && (
          <Notice tone="warn">
            <p className="font-medium text-ivory">Validation notes from the last extraction</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm marker:text-lime">
              {severityIssues.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </Notice>
        )}
      </div>

      <div className="space-y-5 lg:col-span-5">
        <div className="panel-raised p-5">
          <SectionLabel>Project details</SectionLabel>
          <label className="mt-3 block">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Project name</span>
            <input
              className="field mt-1.5"
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                if (name.trim() && name.trim() !== project.name) api.updateMeta({ name: name.trim() });
              }}
            />
          </label>
          <label className="mt-3 block">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Client</span>
            <input
              className="field mt-1.5"
              value={clientName}
              maxLength={120}
              placeholder="Not given"
              onChange={(e) => setClientName(e.target.value)}
              onBlur={() => {
                if (clientName.trim() !== project.clientName) api.updateMeta({ clientName: clientName.trim() });
              }}
            />
          </label>
          <p className="mt-2 text-xs text-muted">Changes save when the field loses focus. Name changes do not affect evidence.</p>
        </div>

        <div className="panel p-5">
          <SectionLabel>Run analysis</SectionLabel>
          <fieldset className="mt-3 space-y-3">
            <legend className="sr-only">Analysis engine</legend>
            <label className={`flex items-start gap-3 ${!aiReady ? 'opacity-60' : 'cursor-pointer'}`}>
              <input
                type="radio"
                name="engine"
                className="mt-1 accent-[#cff56a]"
                checked={project.mode === 'ai'}
                disabled={!aiReady || busy}
                onChange={() => api.setMode('ai')}
              />
              <span>
                <span className="block text-sm text-ivory">AI · Gemini</span>
                <span className="block text-xs text-muted">
                  {aiReady ? 'Structured output, validated by rule checks.' : 'Not configured. Add GEMINI_API_KEY on the server.'}
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="radio"
                name="engine"
                className="mt-1 accent-[#cff56a]"
                checked={project.mode === 'demo'}
                disabled={busy}
                onChange={() => api.setMode('demo')}
              />
              <span>
                <span className="block text-sm text-ivory">Rule-based demo mode</span>
                <span className="block text-xs text-muted">No AI model. Keyword rules and templates. Labelled DEMO everywhere.</span>
              </span>
            </label>
          </fieldset>

          <div className="mt-4 border-t border-line-soft pt-4">
            <button type="button" className="btn btn-primary w-full" onClick={start} disabled={busy}>
              {busy ? <Spinner label="Extracting requirements" /> : project.extractionDone ? 'Run extraction again' : 'Extract requirements'}
            </button>
            {project.extractionDone && project.answers.length > 0 && (
              <p className="mt-2 text-xs text-muted">
                Running again resets requirements, questions, answers and the strategy. The current state stays in History.
              </p>
            )}
          </div>

          {project.extractionDone && (
            <dl className="mt-4 grid grid-cols-2 gap-px bg-line-soft">
              <div className="bg-ink px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">Requirements</dt>
                <dd className="font-display text-xl font-semibold">{project.requirements.length}</dd>
              </div>
              <div className="bg-ink px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">Open issues</dt>
                <dd className="font-display text-xl font-semibold">{project.findings.filter((f) => f.status === 'open').length}</dd>
              </div>
              <div className="bg-ink px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">Rejected items</dt>
                <dd className="font-display text-xl font-semibold">{project.rejected.length}</dd>
              </div>
              <div className="bg-ink px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">Engine</dt>
                <dd className="mt-1 font-mono text-xs text-ivory-dim">{project.mode === 'demo' ? 'RULE-BASED' : 'GEMINI'}</dd>
              </div>
            </dl>
          )}
          {project.extractionDone && (
            <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => api.setView('extract')}>
              Open extracted requirements <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmRerun}
        title="Run extraction again?"
        confirmLabel="Reset and extract"
        danger
        onCancel={() => setConfirmRerun(false)}
        onConfirm={() => {
          setConfirmRerun(false);
          void api.runExtraction();
        }}
      >
        <p>
          This replaces the current requirements, issues, questions, answers and strategy proposal. The current state is kept
          in History and can be restored. Approval will be reset.
        </p>
      </ConfirmDialog>
    </div>
  );
}

/* ------------------------------ EXTRACT ------------------------------ */

function evidenceFor(p: { originalMessage: string; answers?: { id: string; text: string }[] }, r: Requirement): { text: string; missing: boolean } {
  if (!r.evidence) return { text: 'No source quotation. Added by the reviewer without evidence.', missing: true };
  if (r.evidenceSource === 'answer') {
    return { text: `From a client answer: “${r.evidence.quote}”`, missing: false };
  }
  const matches = p.originalMessage.slice(r.evidence.start, r.evidence.end) === r.evidence.quote;
  if (!matches) return { text: 'Evidence no longer matches the source text. Re-check this requirement.', missing: true };
  return { text: `“${r.evidence.quote}” · chars ${r.evidence.start}–${r.evidence.end} · exact match with original message`, missing: false };
}

function RequirementCard({
  project,
  req,
  api,
  onDelete,
}: {
  project: PanelProps['project'];
  req: Requirement;
  api: PanelProps['api'];
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(req.text);
  const [category, setCategory] = useState<Category>(req.category);
  const [state, setState] = useState(req.state);
  const [notes, setNotes] = useState(req.notes);
  const evidence = evidenceFor(project, req);

  const save = () => {
    if (!text.trim()) return;
    api.editRequirement(req.id, { text: text.trim(), category, state, notes: notes.trim() });
    setEditing(false);
  };

  return (
    <motion.article layout className="panel p-4 sm:p-5" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] text-turq">{req.id.toUpperCase()}</span>
        <span className="chip">{req.category}</span>
        <StateBadge state={req.state} />
        <span className="chip" title="How certain the extraction is that this wording was stated">
          CONFIDENCE · {req.confidence.toUpperCase()}
        </span>
        <span className="chip">{req.origin === 'user' ? 'REVIEWER EDIT' : req.origin === 'demo' ? 'DEMO' : 'AI'}</span>
      </div>

      {editing ? (
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Requirement text</span>
            <textarea className="field mt-1.5 min-h-[80px]" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Category</span>
              <select className="field mt-1.5" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Information state</span>
              <select className="field mt-1.5" value={state} onChange={(e) => setState(e.target.value as Requirement['state'])}>
                <option value="CONFIRMED">CONFIRMED — stated by client</option>
                <option value="UNRESOLVED">UNRESOLVED — needs an answer</option>
                <option value="PROPOSED">PROPOSED — suggestion only</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Reviewer note</span>
            <input className="field mt-1.5" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note" />
          </label>
          <p className="text-xs text-muted">Editing the text does not change the source quotation. Evidence stays linked to the original words.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary !min-h-[36px]" onClick={save} disabled={!text.trim()}>
              Save change
            </button>
            <button
              type="button"
              className="btn btn-ghost !min-h-[36px]"
              onClick={() => {
                setText(req.text);
                setCategory(req.category);
                setState(req.state);
                setNotes(req.notes);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-3 font-display text-lg leading-snug text-ivory">{req.text}</p>
          <p className={`mt-2 text-sm leading-relaxed ${evidence.missing ? 'text-lime' : 'text-ivory-dim italic'}`}>{evidence.text}</p>
          {req.notes && <p className="mt-2 text-xs text-muted">Note: {req.notes}</p>}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line-soft pt-3">
            {req.evidence && req.evidenceSource === 'message' && (
              <button
                type="button"
                className="btn btn-ghost !min-h-[34px] !px-3 !py-1.5"
                onClick={() => api.setActive({ kind: 'requirement', id: req.id })}
              >
                Show evidence in message
              </button>
            )}
            <button type="button" className="btn btn-ghost !min-h-[34px] !px-3 !py-1.5" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button type="button" className="btn btn-danger !min-h-[34px] !px-3 !py-1.5" onClick={onDelete}>
              Delete
            </button>
          </div>
        </>
      )}
    </motion.article>
  );
}

export function ExtractPanel({ project, api }: PanelProps) {
  const [toDelete, setToDelete] = useState<Requirement | null>(null);
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState<Category>('scope');
  const [newQuote, setNewQuote] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const busy = api.busy === 'extract';

  if (!project.extractionDone) {
    return (
      <div className="space-y-6">
        <div>
          <SectionLabel index="02">Extract</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Requirements, with receipts</h2>
        </div>
        <EmptyState title="Nothing extracted yet">
          Run extraction on the original message first.
          <div className="mt-4">
            <button type="button" className="btn btn-primary" onClick={() => api.setView('input')}>
              Go to Input
            </button>
          </div>
        </EmptyState>
      </div>
    );
  }

  const submitNew = () => {
    if (!newText.trim()) {
      setAddError('Enter the requirement text.');
      return;
    }
    const err = api.addRequirement({ text: newText.trim(), category: newCategory, quote: newQuote.trim(), notes: newNotes.trim() });
    if (err) {
      setAddError(err);
      return;
    }
    setAddError(null);
    setNewText('');
    setNewQuote('');
    setNewNotes('');
    setAdding(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionLabel index="02">Extract</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Requirements, with receipts</h2>
          <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
            Each requirement is linked to the exact words that support it. A quotation that does not match the source is
            rejected, never repaired. Click “Show evidence in message” to see the source highlight.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => setAdding((v) => !v)}>
          {adding ? 'Close' : 'Add requirement'}
        </button>
      </div>

      {project.rejected.length > 0 && (
        <Notice tone="warn">
          <p className="font-medium text-ivory">
            {project.rejected.length} item{project.rejected.length === 1 ? '' : 's'} rejected by evidence validation
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {project.rejected.map((r, i) => (
              <li key={i}>
                <span className="font-mono text-[11px] uppercase text-lime">{r.kind}</span> — “{r.quote}” — {r.reason}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Rejected items never enter the brief. Run extraction again or add the requirement by hand with valid evidence.</p>
        </Notice>
      )}

      {adding && (
        <div className="panel-raised p-4 sm:p-5">
          <h3 className="font-display text-lg font-semibold">Add a requirement by hand</h3>
          <p className="mt-1 text-xs text-muted">
            If you give a quotation, it must appear in the original message exactly. Without a quotation the requirement is
            saved as UNRESOLVED and marked as having no evidence.
          </p>
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Requirement text</span>
              <textarea className="field mt-1.5 min-h-[70px]" value={newText} onChange={(e) => setNewText(e.target.value)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Category</span>
                <select className="field mt-1.5" value={newCategory} onChange={(e) => setNewCategory(e.target.value as Category)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Exact quotation (optional)</span>
                <input className="field mt-1.5" value={newQuote} onChange={(e) => setNewQuote(e.target.value)} placeholder="Copy from the original message" />
              </label>
            </div>
            <label className="block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">Reviewer note</span>
              <input className="field mt-1.5" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} />
            </label>
            {addError && <ErrorNote message={addError} onDismiss={() => setAddError(null)} />}
            <button type="button" className="btn btn-primary" onClick={submitNew}>
              Save requirement
            </button>
          </div>
        </div>
      )}

      {project.requirements.length === 0 ? (
        <EmptyState title="No requirements were extracted">
          {project.mode === 'demo'
            ? 'The rule-based demo engine found no statements it could classify. Add one by hand or reword the input.'
            : 'The model returned no requirements.'}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {project.requirements.map((r) => (
            <RequirementCard
              key={r.id}
              project={project}
              req={r}
              api={api}
              onDelete={() => setToDelete(r)}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
        {busy ? <Spinner label="Extracting" /> : <span className="font-mono text-[11px] uppercase tracking-widest text-muted">{project.requirements.length} requirements</span>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => api.setView('input')}>
            Back to Input
          </button>
          <button type="button" className="btn btn-primary" onClick={() => api.setView('check')}>
            Check for gaps <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this requirement?"
        confirmLabel="Delete requirement"
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) api.removeRequirement(toDelete.id);
          setToDelete(null);
        }}
      >
        <p>
          “{toDelete?.text}” will be removed from the brief. Its source evidence and links to questions will be removed too.
          A version snapshot is saved first, so you can restore it from History.
        </p>
      </ConfirmDialog>
    </div>
  );
}

/* ------------------------------ CHECK ------------------------------ */

const KIND_ORDER: FindingKind[] = ['conflict', 'ambiguous', 'vague', 'missing'];

function FindingCard({ project, api, id }: { project: PanelProps['project']; api: PanelProps['api']; id: string }) {
  const f = project.findings.find((x) => x.id === id)!;
  const [note, setNote] = useState('');
  const linked = project.questions.find((q) => q.findingIds.includes(f.id) && q.status === 'answered');

  return (
    <motion.article
      layout
      className={`panel p-4 sm:p-5 ${f.kind === 'conflict' && f.status === 'open' ? 'border-danger/50' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] text-turq">{f.id.toUpperCase()}</span>
        <StateBadge state={f.status === 'open' ? 'UNRESOLVED' : 'CONFIRMED'} />
        <KindBadge kind={f.kind} />
        <span className="font-display text-base font-semibold text-ivory">{f.topic}</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ivory-dim">{f.description}</p>
      {f.evidence && (
        <button
          type="button"
          className="mt-3 block w-full border-l-2 border-lime/60 bg-ink px-3 py-2 text-left text-sm italic text-ivory hover:bg-ink-3"
          onClick={() => api.setActive({ kind: 'finding', id: f.id })}
          title="Show this quotation in the original message"
        >
          “{f.evidence.quote}”
          <span className="mt-1 block font-mono text-[10px] not-italic text-muted">
            chars {f.evidence.start}–{f.evidence.end} · click to highlight in message
          </span>
        </button>
      )}
      {f.status === 'resolved' ? (
        <div className="mt-3 border-t border-line-soft pt-3 text-sm text-ivory">
          <span className="chip state-confirmed mr-2">✓ RESOLVED</span>
          {f.resolutionNote}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
          {linked ? (
            <button type="button" className="link-blue font-mono text-[11px] uppercase tracking-widest" onClick={() => api.setView('reply')}>
              A question about this was answered — see Reply
            </button>
          ) : (
            <>
              <input
                className="field !w-auto flex-1 !py-1.5 text-sm"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note to close this yourself (optional)"
                aria-label={`Resolution note for ${f.topic}`}
              />
              <button
                type="button"
                className="btn btn-ghost !min-h-[34px] !px-3 !py-1.5"
                onClick={() => {
                  api.resolveFinding(f.id, note.trim() || 'Marked resolved by the reviewer.');
                  setNote('');
                }}
              >
                Mark resolved
              </button>
            </>
          )}
        </div>
      )}
    </motion.article>
  );
}

export function CheckPanel({ project, api }: PanelProps) {
  if (!project.extractionDone) {
    return (
      <div className="space-y-6">
        <div>
          <SectionLabel index="03">Check</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Where the message is unclear</h2>
        </div>
        <EmptyState title="Nothing to check yet">
          Run extraction first.
          <div className="mt-4">
            <button type="button" className="btn btn-primary" onClick={() => api.setView('input')}>
              Go to Input
            </button>
          </div>
        </EmptyState>
      </div>
    );
  }

  const open = project.findings
    .filter((f) => f.status === 'open')
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  const resolved = project.findings.filter((f) => f.status === 'resolved');
  const unresolvedReqs = project.requirements.filter((r) => r.state === 'UNRESOLVED');

  return (
    <div className="space-y-6">
      <div>
        <SectionLabel index="03">Check</SectionLabel>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">Where the message is unclear</h2>
        <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
          Missing facts, ambiguous wording, vague expectations and conflicts. BriefReady lists them and does not guess. Close
          them with client answers, or record your own decision with a note.
        </p>
      </div>

      <div className="grid gap-px bg-line-soft sm:grid-cols-4">
        {[
          { k: 'Open issues', v: open.length },
          { k: 'Resolved', v: resolved.length },
          { k: 'Conflicts open', v: open.filter((f) => f.kind === 'conflict').length },
          { k: 'Unresolved reqs', v: unresolvedReqs.length },
        ].map((s) => (
          <div key={s.k} className="bg-ink px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">{s.k}</p>
            <p className="font-display text-2xl font-semibold">{s.v}</p>
          </div>
        ))}
      </div>

      {unresolvedReqs.length > 0 && (
        <Notice tone="warn">
          <p className="font-medium">Unresolved requirements</p>
          <p className="mt-1 text-sm">
            {unresolvedReqs.map((r) => `${r.id.toUpperCase()}: ${r.text}`).join(' · ')}
          </p>
        </Notice>
      )}

      <div>
        <h3 className="mono-label text-lime">Open issues · UNRESOLVED</h3>
        {open.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No open issues">Every issue is closed. Review the brief, or generate a strategy.</EmptyState>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {open.map((f) => (
              <FindingCard key={f.id} project={project} api={api} id={f.id} />
            ))}
          </div>
        )}
      </div>

      {resolved.length > 0 && (
        <div>
          <h3 className="mono-label">Resolved issues</h3>
          <div className="mt-3 space-y-3">
            {resolved.map((f) => (
              <FindingCard key={f.id} project={project} api={api} id={f.id} />
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4">
        <button type="button" className="btn btn-ghost" onClick={() => api.setView('extract')}>
          Back to Extract
        </button>
        <button type="button" className="btn btn-primary" onClick={() => api.setView('ask')}>
          Ask the client <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
