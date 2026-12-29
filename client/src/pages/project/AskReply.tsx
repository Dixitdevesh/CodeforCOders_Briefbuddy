import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { EmptyState, ErrorNote, Notice, SectionLabel, Spinner, StateBadge } from '../../components/ui';
import { describeEffect } from '../../lib/describe';
import type { PanelProps } from './types';

/* ------------------------------ ASK ------------------------------ */

export function AskPanel({ project, api }: PanelProps) {
  const [answer, setAnswer] = useState('');
  const pending = project.questions.find((q) => q.status === 'pending');
  const openFindings = project.findings.filter((f) => f.status === 'open');
  const askedTopics = new Set(project.questions.map((q) => q.topic));
  const uncovered = openFindings.filter((f) => !askedTopics.has(f.topic));
  const answered = project.questions.filter((q) => q.status === 'answered' || q.status === 'skipped');
  const busyQuestion = api.busy === 'question';
  const busyAnswer = api.busy === 'answer';

  if (!project.extractionDone) {
    return (
      <div className="space-y-6">
        <div>
          <SectionLabel index="04">Ask</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">One useful question at a time</h2>
        </div>
        <EmptyState title="Questions come after extraction">
          <button type="button" className="btn btn-primary mt-4" onClick={() => api.setView('input')}>
            Go to Input
          </button>
        </EmptyState>
      </div>
    );
  }

  const submit = async () => {
    if (!pending || !answer.trim()) return;
    const ok = await api.submitAnswer(pending, answer.trim());
    if (ok) setAnswer('');
  };

  return (
    <div className="space-y-6">
      <div>
        <SectionLabel index="04">Ask</SectionLabel>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">One useful question at a time</h2>
        <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
          Questions come from real gaps in the message. Each answer updates only the linked items and saves a new version
          snapshot. BriefReady never repeats a question it already asked.
        </p>
      </div>

      {api.notice && <Notice tone={api.notice.tone}>{api.notice.text}</Notice>}

      <AnimatePresence mode="wait">
        {pending ? (
          <motion.section
            key={pending.id}
            className="panel-raised p-5 sm:p-6"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip state-unresolved">? QUESTION</span>
              <span className="chip">{pending.topic}</span>
              <span className="chip">{pending.origin === 'demo' ? 'DEMO' : 'AI'}</span>
            </div>
            <h3 className="mt-4 font-display text-2xl font-bold leading-tight text-ivory sm:text-[28px]">{pending.text}</h3>
            <p className="mt-2 text-sm text-ivory-dim">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-turq">Why this is asked · </span>
              {pending.why}
            </p>

            {pending.requirementIds.length > 0 && (
              <div className="mt-4 border-l-2 border-blue/60 pl-3">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">Linked requirements</p>
                <ul className="mt-1 space-y-1 text-sm text-ivory-dim">
                  {pending.requirementIds.map((rid) => {
                    const r = project.requirements.find((x) => x.id === rid);
                    return r ? (
                      <li key={rid}>
                        <span className="font-mono text-[11px] text-turq">{r.id.toUpperCase()}</span> — {r.text}
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
            )}

            <label className="mt-5 block">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-ivory-dim">Client answer</span>
              <textarea
                className="field mt-2 min-h-[110px]"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type what the client said. Be literal: a vague answer stays UNRESOLVED."
                maxLength={4000}
                disabled={busyAnswer}
              />
            </label>
            <p className="mt-1.5 text-xs text-muted">
              A concrete answer confirms the linked items. A vague answer keeps them UNRESOLVED and records the reply.
            </p>

            {api.error && <div className="mt-3"><ErrorNote message={api.error} /></div>}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-primary" onClick={submit} disabled={busyAnswer || answer.trim().length === 0}>
                {busyAnswer ? <Spinner label="Updating brief" /> : 'Save answer'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => api.skipQuestion(pending)} disabled={busyAnswer}>
                Skip for now
              </button>
            </div>
          </motion.section>
        ) : (
          <motion.section
            key="no-pending"
            className="space-y-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {openFindings.length === 0 ? (
              <Notice tone="good">
                No open issues remain. Every gap has been closed. Continue to Reply to see the changes, then Review.
              </Notice>
            ) : uncovered.length === 0 ? (
              <Notice tone="info">
                Every open topic already has a question. Answer or skip the pending one, then continue.
              </Notice>
            ) : (
              <div className="panel border-dashed p-5">
                <p className="font-display text-lg font-medium text-ivory">
                  {uncovered.length} open topic{uncovered.length === 1 ? '' : 's'} still need{uncovered.length === 1 ? 's' : ''} a question
                </p>
                <p className="mt-1 text-sm text-muted">
                  {uncovered.map((f) => f.topic).join(' · ')}
                </p>
                <button type="button" className="btn btn-primary mt-4" onClick={() => void api.askNext()} disabled={busyQuestion}>
                  {busyQuestion ? <Spinner label="Preparing question" /> : 'Generate next question'}
                </button>
              </div>
            )}
            {api.error && <ErrorNote message={api.error} />}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => api.setView('check')}>
                Back to Check
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => api.setView('reply')}>
                See replies <span aria-hidden="true">→</span>
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {answered.length > 0 && (
        <div>
          <h3 className="mono-label">Asked so far · {answered.length}</h3>
          <div className="mt-3 space-y-2">
            {answered.map((q) => {
              const a = project.answers.find((x) => x.id === q.answerId);
              return (
                <details key={q.id} className="panel p-4">
                  <summary className="cursor-pointer list-none text-sm text-ivory marker:hidden">
                    <span className="mr-2 font-mono text-[11px] text-turq">{q.topic}</span>
                    {q.text}
                    <span className="ml-2">
                      {q.status === 'answered' && a ? (
                        <span className={`chip ${a.effect === 'confirms' ? 'state-confirmed' : 'state-unresolved'}`}>
                          {a.effect === 'confirms' ? '✓ ANSWERED · CONFIRMED' : '? ANSWERED · STILL UNRESOLVED'}
                        </span>
                      ) : (
                        <span className="chip">SKIPPED · UNRESOLVED</span>
                      )}
                    </span>
                  </summary>
                  {a ? (
                    <div className="mt-3 space-y-2 border-t border-line-soft pt-3 text-sm">
                      <p className="text-ivory">“{a.text}”</p>
                      <p className="text-ivory-dim">{a.summary}</p>
                      {a.effects.length > 0 && (
                        <ul className="space-y-1 font-mono text-[11px] text-muted">
                          {a.effects.map((e, i) => (
                            <li key={i}>→ {describeEffect(e, project.requirements, project.findings)}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : (
                    <p className="mt-3 border-t border-line-soft pt-3 text-xs text-muted">
                      Skipped by the reviewer. The item stays UNRESOLVED in the brief.
                    </p>
                  )}
                </details>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ REPLY ------------------------------ */

export function ReplyPanel({ project, api }: PanelProps) {
  const answers = [...project.answers].sort((a, b) => (a.answeredAt < b.answeredAt ? -1 : 1));
  const skipped = project.questions.filter((q) => q.status === 'skipped');

  if (answers.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <SectionLabel index="05">Reply</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">What the client said, and what it changed</h2>
        </div>
        <EmptyState title="No client answers yet">
          Answers appear here in context, with the exact requirements each one changed.
          <div className="mt-4 flex justify-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => api.setView('ask')}>
              Go to Ask
            </button>
          </div>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionLabel index="05">Reply</SectionLabel>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">What the client said, and what it changed</h2>
          <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
            Each answer is kept with its effect on the brief. Every step also saved a version snapshot you can inspect in
            History.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={api.openHistory}>
          Open history
        </button>
      </div>

      <ol className="relative space-y-4 border-l border-blue/40 pl-5 sm:pl-6">
        {answers.map((a, i) => (
          <motion.li
            key={a.id}
            className="relative"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.04, duration: 0.3 }}
          >
            <span className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full bg-blue sm:-left-[31px]" aria-hidden="true" />
            <article className="panel p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-turq">ANSWER {String(i + 1).padStart(2, '0')}</span>
                <span className="chip">{a.topic}</span>
                <span className={`chip ${a.effect === 'confirms' ? 'state-confirmed' : a.effect === 'proposes' ? 'state-proposed' : 'state-unresolved'}`}>
                  {a.effect === 'confirms' ? '✓ CONFIRMS' : a.effect === 'proposes' ? '◇ PROPOSES' : '? STILL UNRESOLVED'}
                </span>
                <span className="chip">{a.mode === 'demo' ? 'DEMO' : 'AI'}</span>
                <span className="ml-auto font-mono text-[10.5px] text-muted">{new Date(a.answeredAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>
              </div>

              <p className="mt-3 text-sm text-ivory-dim">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">Question · </span>
                {a.questionText}
              </p>
              <blockquote className="mt-3 border-l-2 border-lime bg-ink px-3 py-2 font-display text-lg leading-snug text-ivory">
                “{a.text}”
              </blockquote>

              {a.summary && <p className="mt-3 text-sm text-ivory-dim">{a.summary}</p>}

              <div className="mt-4 border-t border-line-soft pt-3">
                <p className="mono-label">Effect on the brief</p>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {a.effects.map((e, idx) => {
                    const text = describeEffect(e, project.requirements, project.findings);
                    return (
                      <li key={idx} className="flex flex-wrap items-center gap-2 text-ivory-dim">
                        <StateBadge state={e.state} />
                        <span>{text}</span>
                      </li>
                    );
                  })}
                </ul>
                {a.issues.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {a.issues.map((m, idx) => (
                      <p key={idx} className="text-xs text-lime">
                        Validation note: {m}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </article>
          </motion.li>
        ))}
      </ol>

      {skipped.length > 0 && (
        <Notice tone="warn">
          {skipped.length} question{skipped.length === 1 ? '' : 's'} skipped. Skipped topics stay UNRESOLVED:{' '}
          {skipped.map((q) => q.topic).join(', ')}.
        </Notice>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4">
        <button type="button" className="btn btn-ghost" onClick={() => api.setView('ask')}>
          Back to Ask
        </button>
        <button type="button" className="btn btn-primary" onClick={() => api.setView('review')}>
          Review the brief <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
