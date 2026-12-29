import { useState } from 'react';
import { ConfirmDialog, ErrorNote, Notice, SectionLabel, Spinner } from '../components/ui';
import { useStore } from '../store/ProjectsContext';

const KEY = 'briefready.db.v1';

function storageBytes(): number {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? new Blob([raw]).size : 0;
  } catch {
    return 0;
  }
}

export function Settings() {
  const { db, status, statusError, refreshStatus, resetAll, updateSettings, storageError } = useStore();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [checking, setChecking] = useState(false);

  const bytes = storageBytes();
  const count = db.projects.length;

  const doReset = () => {
    const before = db.projects.length;
    const res = resetAll();
    setConfirmOpen(false);
    if (res.ok) {
      setMessage({ ok: true, text: `All data was removed from this browser (${before} brief${before === 1 ? '' : 's'} deleted, verified).` });
    } else {
      setMessage({ ok: false, text: res.error ?? 'The delete operation failed.' });
    }
  };

  const checkAgain = async () => {
    setChecking(true);
    await refreshStatus();
    setChecking(false);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="border-b border-line-soft pb-6">
        <SectionLabel>Settings &amp; privacy</SectionLabel>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">How BriefReady is set up</h1>
      </div>

      <div className="mt-8 space-y-6">
        {storageError && <ErrorNote message={storageError} />}

        {/* AI provider */}
        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <SectionLabel>AI provider</SectionLabel>
              <h2 className="mt-2 font-display text-2xl font-semibold">Gemini structured extraction</h2>
            </div>
            <button type="button" className="btn btn-ghost !min-h-[36px]" onClick={checkAgain} disabled={checking}>
              {checking ? 'Checking…' : 'Check server again'}
            </button>
          </div>

          <div className="mt-4">
            {statusError ? (
              <ErrorNote message={statusError} />
            ) : !status ? (
              <Spinner label="Checking server" />
            ) : status.aiConfigured ? (
              <Notice tone="good">
                AI provider is configured. Model: <code className="font-mono">{status.model}</code>. The API key stays on the
                server and is never sent to the browser.
              </Notice>
            ) : (
              <Notice tone="warn">
                AI provider is <strong>not configured</strong>. AI mode will return a clear error (503) and will not fake a
                result. Rule-based demo mode works and is clearly labelled DEMO.
              </Notice>
            )}
          </div>

          <div className="mt-5 border-t border-line-soft pt-4">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-ivory-dim">Setup guide</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ivory-dim marker:font-mono marker:text-turq">
              <li>
                Create a Gemini API key in Google AI Studio:{' '}
                <a className="link-blue" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer noopener">
                  aistudio.google.com/apikey
                </a>
                .
              </li>
              <li>
                In the project root, copy <code className="font-mono text-ivory">.env.example</code> to{' '}
                <code className="font-mono text-ivory">.env</code>.
              </li>
              <li>
                Set <code className="font-mono text-ivory">GEMINI_API_KEY=your_key_here</code>. Optional: set{' '}
                <code className="font-mono text-ivory">GEMINI_MODEL</code> (default <code className="font-mono">gemini-3.5-flash-lite</code>).
              </li>
              <li>Restart the server (<code className="font-mono text-ivory">npm run dev</code>) and press “Check server again”.</li>
            </ol>
            <p className="mt-3 text-xs text-muted">
              The key is read only by the Express server. It is never included in the browser bundle or in saved drafts.
            </p>
          </div>
        </section>

        {/* Preferences */}
        <section className="panel p-5 sm:p-6">
          <SectionLabel>Preferences</SectionLabel>
          <label className="mt-3 flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 accent-[#cff56a]"
              checked={db.settings.allowDemo}
              onChange={(e) => {
                const res = updateSettings({ allowDemo: e.target.checked });
                if (!res.ok) setMessage({ ok: false, text: res.error ?? 'Setting could not be saved.' });
              }}
            />
            <span>
              <span className="block text-sm text-ivory">Use rule-based demo mode by default</span>
              <span className="block text-xs text-muted">
                New briefs start in DEMO mode even when Gemini is configured. You can still switch per brief.
              </span>
            </span>
          </label>
        </section>

        {/* Data */}
        <section className="panel p-5 sm:p-6">
          <SectionLabel>Your data</SectionLabel>
          <h2 className="mt-2 font-display text-2xl font-semibold">Stored in this browser only</h2>
          <dl className="mt-4 grid gap-px bg-line-soft sm:grid-cols-3">
            <div className="bg-ink px-4 py-3">
              <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">Saved briefs</dt>
              <dd className="font-display text-2xl font-semibold">{count}</dd>
            </div>
            <div className="bg-ink px-4 py-3">
              <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">Storage used</dt>
              <dd className="font-display text-2xl font-semibold">{(bytes / 1024).toFixed(1)} KB</dd>
            </div>
            <div className="bg-ink px-4 py-3">
              <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">Storage key</dt>
              <dd className="mt-1 font-mono text-xs text-ivory-dim">briefready.db.v1</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-ivory-dim">
            Drafts, evidence, answers and version history live in your browser’s local storage. When you run AI or demo
            analysis, the message text is sent to the local BriefReady server; in AI mode the server forwards it to Gemini for
            that request. Nothing is written to a database on the server.
          </p>
          <p className="mt-2 text-sm text-ivory-dim">
            Deleting removes the stored record from this browser. It does not recall text already sent to the AI provider.
          </p>

          {message && (
            <div
              role="status"
              className={`mt-4 border px-3 py-2 text-sm ${
                message.ok ? 'border-turq/40 bg-turq/5 text-ivory' : 'border-danger/50 bg-danger/10 text-[#ffb4ae]'
              }`}
            >
              {message.text}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
            <button type="button" className="btn btn-danger" onClick={() => setConfirmOpen(true)} disabled={count === 0}>
              Delete all drafts and settings
            </button>
            {count === 0 && <span className="text-xs text-muted">Nothing is stored right now.</span>}
          </div>
        </section>

        <section className="border border-line-soft p-5 text-xs leading-relaxed text-muted">
          <p>
            <strong className="text-ivory-dim">Round 1 status.</strong> The Round 1 architecture is proposed, not proven in
            production. User groups are working hypotheses. No customer interviews, security audit or load test has been done.
            “BriefReady” is a working name and a brand conflict check is pending. AI output can be wrong: every brief needs a
            human review and approval.
          </p>
        </section>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete all BriefReady data in this browser?"
        confirmLabel="Delete everything"
        danger
        onCancel={() => setConfirmOpen(false)}
        onConfirm={doReset}
      >
        <p>
          This removes {count} saved brief{count === 1 ? '' : 's'}, with all requirements, answers, strategy proposals and
          version history, plus your preference setting. This cannot be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}
