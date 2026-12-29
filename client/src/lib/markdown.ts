import type { Project, Requirement } from './types';

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

function quoteBlock(text: string): string {
  return text
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
}

function evidenceLine(r: Requirement): string {
  if (!r.evidence) return '  - Evidence: none (entered by the reviewer; no source quotation).';
  const where = r.evidenceSource === 'answer' ? 'client answer' : 'original message';
  return `  - Evidence (${where}, chars ${r.evidence.start}–${r.evidence.end}): "${r.evidence.quote}"`;
}

export function approvalLabel(p: Project): string {
  const a = p.approval;
  if (a.status === 'approved') return `APPROVED by ${a.decidedBy ?? 'reviewer'} on ${fmtDate(a.decidedAt)}`;
  if (a.status === 'rejected') return `REJECTED by ${a.decidedBy ?? 'reviewer'} on ${fmtDate(a.decidedAt)}`;
  return 'DRAFT — NOT APPROVED. Do not use this brief as an agreed scope until a person approves it.';
}

/**
 * Build a Markdown export of the brief.
 * Keeps confirmed, proposed and unresolved information separate, keeps evidence quotations,
 * questions and answers, approval status and the demo-mode disclosure.
 */
export function briefToMarkdown(p: Project): string {
  const lines: string[] = [];
  const confirmed = p.requirements.filter((r) => r.state === 'CONFIRMED');
  const proposedReqs = p.requirements.filter((r) => r.state === 'PROPOSED');
  const unresolvedReqs = p.requirements.filter((r) => r.state === 'UNRESOLVED');
  const openFindings = p.findings.filter((f) => f.status === 'open');
  const resolvedFindings = p.findings.filter((f) => f.status === 'resolved');
  const pendingQuestions = p.questions.filter((q) => q.status === 'pending');
  const answers = [...p.answers].sort((a, b) => (a.answeredAt < b.answeredAt ? -1 : 1));

  lines.push(`# BriefReady brief — ${p.name || 'Untitled project'}`);
  lines.push('');
  lines.push(`- Client: ${p.clientName || 'not given'}`);
  lines.push(`- Created: ${fmtDate(p.createdAt)} · Exported: ${fmtDate(new Date().toISOString())}`);
  lines.push(`- Output source: ${p.mode === 'ai' ? 'AI provider (Gemini), validated by rule checks' : 'Rule-based demo mode (no AI model used)'}`);
  lines.push(`- Approval status: ${approvalLabel(p)}`);
  lines.push('');
  if (p.mode === 'demo') {
    lines.push('> DEMO MODE: This project used the rule-based demo engine, not an AI model.');
    lines.push('> Output comes from keyword rules and templates applied to the text below.');
    lines.push('');
  }
  lines.push('## 1. Original client request (preserved exactly)');
  lines.push('');
  lines.push('```text');
  lines.push(p.originalMessage);
  lines.push('```');
  lines.push('');

  lines.push('## 2. Confirmed information (CONFIRMED)');
  lines.push('');
  if (confirmed.length === 0) lines.push('_No confirmed requirements yet._');
  for (const r of confirmed) {
    lines.push(`### [${r.id} · CONFIRMED] ${r.text}`);
    lines.push(`- Category: ${r.category} · Confidence: ${r.confidence} · Origin: ${r.origin}`);
    lines.push(evidenceLine(r));
    if (r.notes) lines.push(`- Notes: ${r.notes}`);
    lines.push('');
  }
  lines.push('');

  lines.push('## 3. Proposed information (PROPOSED — AI or template suggestions, not agreed)');
  lines.push('');
  lines.push('All strategy items below are PROPOSED until a person agrees and records them as confirmed.');
  lines.push('');
  if (proposedReqs.length > 0) {
    lines.push('### Proposed requirements');
    for (const r of proposedReqs) {
      lines.push(`- [${r.id} · PROPOSED] ${r.text}`);
      lines.push(evidenceLine(r));
      if (r.notes) lines.push(`  - Notes: ${r.notes}`);
    }
    lines.push('');
  }
  if (p.strategy) {
    lines.push(`### Proposed structure (PROPOSED · source: ${p.strategy.origin === 'demo' ? 'rule-based demo' : 'AI'})`);
    for (const s of p.strategy.structure) lines.push(`- [PROPOSED] **${s.name}** — ${s.purpose}`);
    lines.push('');
    lines.push('### Proposed features (PROPOSED)');
    for (const f of p.strategy.features) lines.push(`- [PROPOSED] **${f.name}** — ${f.description}`);
    lines.push('');
    lines.push('### Technical options (PROPOSED)');
    for (const t of p.strategy.technicalOptions) {
      lines.push(`- [PROPOSED] **${t.option}**`);
      lines.push(`  - Why: ${t.rationale}`);
      lines.push(`  - Tradeoffs: ${t.tradeoffs}`);
    }
    lines.push('');
    lines.push('### Phases (PROPOSED)');
    for (const ph of p.strategy.phases) {
      lines.push(`- [PROPOSED] **${ph.name}** — ${ph.duration}`);
      for (const d of ph.deliverables) lines.push(`  - Deliverable: ${d}`);
    }
    lines.push('');
    lines.push('### Roadmap (PROPOSED)');
    for (const r of p.strategy.roadmap) lines.push(`- [PROPOSED] **${r.timeframe}**: ${r.milestone} — ${r.outcome}`);
    lines.push('');
    lines.push('### Final checklist (PROPOSED)');
    for (const c of p.strategy.checklist) lines.push(`- [ ] [PROPOSED] ${c.item}`);
    lines.push('');
  } else {
    lines.push('_No strategy has been generated yet._');
    lines.push('');
  }

  lines.push('## 4. Unresolved information (UNRESOLVED)');
  lines.push('');
  if (unresolvedReqs.length > 0) {
    lines.push('### Unresolved requirements');
    for (const r of unresolvedReqs) {
      lines.push(`- [${r.id} · UNRESOLVED] ${r.text}`);
      lines.push(evidenceLine(r));
      if (r.notes) lines.push(`  - Notes: ${r.notes}`);
    }
    lines.push('');
  }
  lines.push('### Open issues: missing, ambiguous, vague or conflicting');
  if (openFindings.length === 0) lines.push('_No open issues._');
  for (const f of openFindings) {
    lines.push(`- **[${f.kind.toUpperCase()} · ${f.topic}]** ${f.description}`);
    if (f.evidence) lines.push(`  - Source (chars ${f.evidence.start}–${f.evidence.end}): "${f.evidence.quote}"`);
  }
  lines.push('');
  if (resolvedFindings.length > 0) {
    lines.push('### Issues resolved by client answers');
    for (const f of resolvedFindings) lines.push(`- [RESOLVED] **${f.topic}** — ${f.resolutionNote ?? ''}`);
    lines.push('');
  }
  if (pendingQuestions.length > 0) {
    lines.push('### Open questions (still unanswered)');
    for (const q of pendingQuestions) lines.push(`- [UNRESOLVED] ${q.text} _(topic: ${q.topic})_`);
    lines.push('');
  }
  if (p.rejected.length > 0) {
    lines.push('### Rejected extraction items (invalid evidence)');
    for (const rj of p.rejected) lines.push(`- Rejected ${rj.kind}: "${rj.quote}" — ${rj.reason}`);
    lines.push('');
  }

  lines.push('## 5. Client questions and answers');
  lines.push('');
  if (answers.length === 0) lines.push('_No answered questions yet._');
  for (const a of answers) {
    const q = p.questions.find((x) => x.id === a.questionId) ?? p.questions.find((x) => x.text === a.questionText);
    lines.push(`### Q (${a.topic}): ${a.questionText}`);
    if (q) lines.push(`- Asked because: ${q.why}`);
    lines.push(`- Answer (${fmtDate(a.answeredAt)}): ${a.text}`);
    lines.push(`- Effect on the brief: ${a.effect.toUpperCase()}${a.summary ? ` — ${a.summary}` : ''}`);
    for (const e of a.effects) {
      const target = e.requirementId ? `requirement ${e.requirementId}` : e.findingId ? `issue ${e.findingId}` : 'brief';
      lines.push(`  - ${e.type} → ${target} (${e.state})${e.note ? `: ${e.note}` : ''}`);
    }
    lines.push('');
  }
  const skipped = p.questions.filter((q) => q.status === 'skipped');
  if (skipped.length > 0) {
    lines.push('### Skipped questions');
    for (const q of skipped) lines.push(`- [UNRESOLVED] ${q.text} _(topic: ${q.topic})_`);
    lines.push('');
  }

  lines.push('## 6. Approval record');
  lines.push('');
  lines.push(`- Status: ${p.approval.status.toUpperCase()}`);
  lines.push(`- Decided by: ${p.approval.decidedBy ?? '—'}`);
  lines.push(`- Decided at: ${fmtDate(p.approval.decidedAt)}`);
  if (p.approval.note) lines.push(`- Note: ${p.approval.note}`);
  lines.push('');
  lines.push('## 7. Version history');
  lines.push('');
  for (const v of p.versions) lines.push(`- v${v.number} — ${fmtDate(v.at)} — ${v.label}`);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('Generated by BriefReady. The AI can draft. A person must approve.');
  lines.push('BriefReady is a working product name; a brand conflict check is still pending.');
  lines.push('');
  return lines.join('\n');
}

export { quoteBlock };
