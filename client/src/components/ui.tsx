import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { FindingKind, InfoState } from '../lib/types';

const STATE_META: Record<InfoState, { label: string; symbol: string; className: string; hint: string }> = {
  CONFIRMED: {
    label: 'CONFIRMED',
    symbol: '✓',
    className: 'state-confirmed',
    hint: 'Supported by the original message or an explicit client answer.',
  },
  PROPOSED: {
    label: 'PROPOSED',
    symbol: '◇',
    className: 'state-proposed',
    hint: 'A suggestion from AI or a template. Not agreed until a person approves it.',
  },
  UNRESOLVED: {
    label: 'UNRESOLVED',
    symbol: '?',
    className: 'state-unresolved',
    hint: 'Still needs a human answer or decision.',
  },
};

export function StateBadge({ state, title }: { state: InfoState; title?: string }) {
  const m = STATE_META[state];
  return (
    <span className={`chip ${m.className}`} title={title ?? m.hint}>
      <span aria-hidden="true">{m.symbol}</span>
      {m.label}
    </span>
  );
}

export const stateHint = (s: InfoState) => STATE_META[s].hint;

const KIND_LABEL: Record<FindingKind, string> = {
  missing: 'MISSING',
  ambiguous: 'AMBIGUOUS',
  conflict: 'CONFLICT',
  vague: 'VAGUE',
};

export function KindBadge({ kind }: { kind: FindingKind }) {
  const tone =
    kind === 'conflict'
      ? 'text-danger border-danger/50 bg-danger/10'
      : kind === 'missing'
        ? 'text-ivory-dim border-line'
        : 'text-lime border-lime/40 bg-lime/5';
  return (
    <span className={`chip ${tone}`}>
      <span aria-hidden="true">{kind === 'conflict' ? '!' : kind === 'missing' ? '□' : '~'}</span>
      {KIND_LABEL[kind]}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-turq" role="status">
      <span className="inline-block h-3 w-3 animate-spin rounded-full border border-turq border-t-transparent" aria-hidden="true" />
      {label ?? 'Working'}
    </span>
  );
}

export function ErrorNote({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div role="alert" className="flex items-start justify-between gap-3 border border-danger/50 bg-danger/10 px-3 py-2 text-sm text-[#ffb4ae]">
      <span className="break-words">{message}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="font-mono text-[11px] uppercase tracking-widest text-[#ffb4ae] underline" aria-label="Dismiss error">
          Dismiss
        </button>
      )}
    </div>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'good' }) {
  const cls =
    tone === 'warn'
      ? 'border-lime/40 bg-lime/5 text-ivory'
      : tone === 'good'
        ? 'border-turq/40 bg-turq/5 text-ivory'
        : 'border-blue/40 bg-blue/5 text-ivory-dim';
  return <div className={`border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancel}
        >
          <motion.div
            ref={ref}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="panel-raised w-full max-w-md p-5 outline-none"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-semibold text-ivory">{title}</h2>
            {children && <div className="mt-2 text-sm text-ivory-dim">{children}</div>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
                Cancel
              </button>
              <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
                {busy ? 'Working…' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="panel border-dashed p-6 text-center">
      <p className="font-display text-base font-medium text-ivory">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function SectionLabel({ index, children }: { index?: string; children: ReactNode }) {
  return (
    <p className="mono-label flex items-center gap-2">
      {index && <span className="whitespace-nowrap text-muted">{index}</span>}
      <span className="inline-block h-px w-6 bg-turq/60" aria-hidden="true" />
      {children}
    </p>
  );
}
