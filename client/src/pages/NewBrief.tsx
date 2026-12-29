import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useStore } from '../store/ProjectsContext';
import { ErrorNote, Notice, SectionLabel } from '../components/ui';

const SAMPLE_MESSAGE = `Hi! We need a website for our new studio. It should be quick. Probably 5 or 6 pages? Budget is flexible-ish. We need it live before the launch, date TBC. We can sort payment later. Can you start this week?`;

export function NewBrief() {
  const { createProject, status, statusError, db } = useStore();
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [mode, setMode] = useState<'ai' | 'demo'>('demo');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const modeTouched = useRef(false);

  useEffect(() => {
    if (modeTouched.current) return;
    if (status) setMode(status.aiConfigured ? (db.settings.allowDemo ? 'demo' : 'ai') : 'demo');
  }, [status, db.settings.allowDemo]);

  const aiReady = Boolean(status?.aiConfigured);

  const submit = () => {
    setError(null);
    if (message.trim().length < 12) {
      setError('Paste the client message first. It needs at least one sentence.');
      return;
    }
    if (message.length > 20000) {
      setError('The message is too long. The limit is 20,000 characters.');
      return;
    }
    setBusy(true);
    const res = createProject({ name, clientName, originalMessage: message, mode });
    setBusy(false);
    if (!res.project) {
      setError(res.error ?? 'The project could not be saved.');
      return;
    }
    navigate(`/project/${res.project.id}?run=1`);
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6">
      <div className="border-b border-line-soft pb-6">
        <SectionLabel>Stage 01 · Input</SectionLabel>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">Start with the real message</h1>
        <p className="mt-2 max-w-2xl text-sm text-ivory-dim">
          Paste the client request exactly as you got it. Keep the typos, the hedges and the question marks — they are the
          evidence BriefReady works from.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <form
          className="space-y-5 lg:col-span-7"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {statusError && (
            <ErrorNote message={`${statusError} You can still save the message; analysis needs the server.`} />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mono-label text-ivory-dim">Project name (optional)</span>
              <input
                className="field mt-2"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Studio website"
                maxLength={120}
              />
            </label>
            <label className="block">
              <span className="mono-label text-ivory-dim">Client name (optional)</span>
              <input
                className="field mt-2"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="New studio"
                maxLength={120}
              />
            </label>
          </div>

          <label className="block">
            <div className="flex items-center justify-between gap-3">
              <span className="mono-label text-ivory-dim">Original client message</span>
              <span className="font-mono text-[10.5px] text-muted">{message.length} chars · kept verbatim</span>
            </div>
            <textarea
              className="field mt-2 min-h-[220px] resize-y font-display text-[16px] leading-relaxed"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Paste the client's message here…"
              maxLength={20000}
              aria-describedby="message-hint"
            />
            <p id="message-hint" className="mt-2 text-xs text-muted">
              BriefReady never rewrites this text. Every requirement will be checked against it word for word.
            </p>
            <button
              type="button"
              className="link-blue mt-1 font-mono text-[11px] uppercase tracking-widest"
              onClick={() => {
                setMessage(SAMPLE_MESSAGE);
                if (!name) setName('Studio website (sample)');
              }}
            >
              Fill with the sample message
            </button>
          </label>

          <fieldset className="panel p-4">
            <legend className="mono-label px-1 text-ivory-dim">Analysis engine</legend>
            <div className="mt-2 space-y-3">
              <label className={`flex cursor-pointer items-start gap-3 ${!aiReady ? 'opacity-60' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  className="mt-1 accent-[#cff56a]"
                  checked={mode === 'ai'}
                  disabled={!aiReady}
                  onChange={() => {
                    modeTouched.current = true;
                    setMode('ai');
                  }}
                />
                <span>
                  <span className="block text-sm font-medium text-ivory">AI extraction · Gemini</span>
                  <span className="block text-xs text-muted">
                    {aiReady
                      ? 'Your message goes to the AI provider. Structured output is checked by rule validators before it enters the brief.'
                      : 'Not available: no GEMINI_API_KEY is set on the server. See Settings for the setup guide.'}
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="mode"
                  className="mt-1 accent-[#cff56a]"
                  checked={mode === 'demo'}
                  onChange={() => {
                    modeTouched.current = true;
                    setMode('demo');
                  }}
                />
                <span>
                  <span className="block text-sm font-medium text-ivory">
                    Rule-based demo mode <span className="chip state-unresolved ml-1">DEMO</span>
                  </span>
                  <span className="block text-xs text-muted">
                    No AI model. Deterministic keyword rules and templates read your text. Every output is labelled DEMO and
                    stays visibly marked in the brief and the export.
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          {error && <ErrorNote message={error} onDismiss={() => setError(null)} />}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-primary px-6 py-3 text-[13px]" disabled={busy}>
              {busy ? 'Saving…' : 'Save and extract requirements'} <span aria-hidden="true">→</span>
            </button>
            <Link to="/workspace" className="btn btn-ghost">
              Cancel
            </Link>
          </div>
        </form>

        <motion.aside
          className="space-y-4 lg:col-span-5"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <div className="panel-raised p-5">
            <SectionLabel>What happens next</SectionLabel>
            <ol className="mt-3 space-y-3 text-sm text-ivory-dim">
              {[
                ['Extract', 'Requirements are pulled out, each with an exact quotation and character offsets. A quote that does not match is rejected.'],
                ['Check', 'Missing facts, vague wording and conflicts are listed. No budget or date is ever guessed.'],
                ['Ask', 'One adaptive question at a time. Each answer updates the linked items and saves a new version.'],
                ['Review', 'You get an editable brief, a proposed strategy and a readiness checklist. Only a person can approve it.'],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="font-mono text-[11px] text-turq">0{i + 2}</span>
                  <span>
                    <span className="block font-medium text-ivory">{t}</span>
                    {d}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          {!aiReady && !statusError && (
            <Notice tone="warn">
              AI is not configured yet. Demo mode works now. To use real AI extraction, add <code className="font-mono">GEMINI_API_KEY</code> to{' '}
              <code className="font-mono">.env</code>. <Link to="/settings" className="link-blue">Setup guide</Link>
            </Notice>
          )}
          <p className="text-xs leading-relaxed text-muted">
            BriefReady is a working name and a Round 1 product. The user groups it is designed for are working hypotheses, not
            verified interview findings.
          </p>
        </motion.aside>
      </div>
    </div>
  );
}
