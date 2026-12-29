import { useMemo } from 'react';
import type { Finding, Requirement } from '../lib/types';

type Props = {
  originalMessage: string;
  requirements: Requirement[];
  findings: Finding[];
  active: { kind: 'requirement' | 'finding'; id: string } | null;
  onSelectRequirement?: (id: string) => void;
};

type Span = { start: number; end: number; requirementIds: string[]; findingIds: string[] };

/**
 * Shows the original client message exactly as pasted, with evidence anchors marked.
 * Anchors are only drawn when they still match the original text exactly.
 */
export function EvidencePanel({ originalMessage, requirements, findings, active, onSelectRequirement }: Props) {
  const { segments, activeAnchor } = useMemo(() => {
    const reqSpans = requirements
      .filter((r) => r.evidenceSource === 'message' && r.evidence && originalMessage.slice(r.evidence.start, r.evidence.end) === r.evidence.quote)
      .map((r) => ({ start: r.evidence!.start, end: r.evidence!.end, id: r.id }));
    const findSpans = findings
      .filter((f) => f.evidence && originalMessage.slice(f.evidence.start, f.evidence.end) === f.evidence.quote)
      .map((f) => ({ start: f.evidence!.start, end: f.evidence!.end, id: f.id }));

    let activeAnchor: { start: number; end: number } | null = null;
    if (active?.kind === 'requirement') {
      const r = requirements.find((x) => x.id === active.id);
      if (r?.evidence && originalMessage.slice(r.evidence.start, r.evidence.end) === r.evidence.quote) activeAnchor = r.evidence;
    } else if (active?.kind === 'finding') {
      const f = findings.find((x) => x.id === active.id);
      if (f?.evidence && originalMessage.slice(f.evidence.start, f.evidence.end) === f.evidence.quote) activeAnchor = f.evidence;
    }

    const bounds = new Set<number>([0, originalMessage.length]);
    for (const s of [...reqSpans, ...findSpans]) {
      bounds.add(Math.max(0, Math.min(originalMessage.length, s.start)));
      bounds.add(Math.max(0, Math.min(originalMessage.length, s.end)));
    }
    const sorted = [...bounds].sort((a, b) => a - b);
    const segments: Span[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const start = sorted[i];
      const end = sorted[i + 1];
      if (end <= start) continue;
      segments.push({
        start,
        end,
        requirementIds: reqSpans.filter((s) => s.start <= start && s.end >= end).map((s) => s.id),
        findingIds: findSpans.filter((s) => s.start <= start && s.end >= end).map((s) => s.id),
      });
    }
    return { segments, activeAnchor };
  }, [originalMessage, requirements, findings, active]);

  return (
    <div>
      <p className="whitespace-pre-wrap break-words font-display text-[16px] leading-[1.7] text-ivory sm:text-[17px]">
        {segments.map((seg, i) => {
          const text = originalMessage.slice(seg.start, seg.end);
          const inActive = activeAnchor ? activeAnchor.start <= seg.start && activeAnchor.end >= seg.end : false;
          const hasReq = seg.requirementIds.length > 0;
          const hasFinding = seg.findingIds.length > 0;
          if (!hasReq && !hasFinding) return <span key={i}>{text}</span>;
          const cls = inActive
            ? 'bg-lime text-ink rounded-[1px] px-0.5 -mx-0.5'
            : hasReq
              ? 'bg-blue/25 text-ivory underline decoration-blue decoration-2 underline-offset-4 cursor-pointer'
              : 'bg-lime/10 text-ivory underline decoration-lime/60 decoration-dotted decoration-2 underline-offset-4 cursor-pointer';
          const title = inActive
            ? 'Active evidence'
            : hasReq
              ? `Evidence for ${seg.requirementIds.join(', ')} — click to open`
              : `Issue evidence (${seg.findingIds.join(', ')})`;
          return (
            <mark
              key={i}
              className={cls}
              title={title}
              onClick={() => hasReq && onSelectRequirement?.(seg.requirementIds[0])}
            >
              {text}
            </mark>
          );
        })}
      </p>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-2.5 w-4 bg-lime" aria-hidden="true" /> Active evidence
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-2.5 w-4 border-b-2 border-blue bg-blue/25" aria-hidden="true" /> Requirement evidence
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-2.5 w-4 border-b-2 border-dotted border-lime/70 bg-lime/10" aria-hidden="true" /> Issue evidence
        </span>
      </div>
    </div>
  );
}
