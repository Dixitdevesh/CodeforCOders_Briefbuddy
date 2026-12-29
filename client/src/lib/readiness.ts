import type { Project } from './types';
import { anchorIsValid } from './anchor';

export type ReadinessItem = {
  key: string;
  label: string;
  detail: string;
  status: 'ok' | 'warn' | 'blocker';
};

export type Readiness = {
  items: ReadinessItem[];
  blockers: ReadinessItem[];
  warnings: ReadinessItem[];
  canApprove: boolean;
  openQuestions: number;
  openIssues: number;
  openConflicts: number;
  confirmedCount: number;
  proposedCount: number;
  unresolvedCount: number;
};

/** The readiness gate. Only a person can approve; the AI can never set approval. */
export function computeReadiness(p: Project): Readiness {
  const items: ReadinessItem[] = [];
  const openFindings = p.findings.filter((f) => f.status === 'open');
  const openConflicts = openFindings.filter((f) => f.kind === 'conflict').length;
  const openQuestions = p.questions.filter((q) => q.status === 'pending').length;
  const badEvidence = p.requirements.some(
    (r) => r.evidenceSource === 'message' && r.evidence && !anchorIsValid(p.originalMessage, r.evidence),
  );
  const noEvidence = p.requirements.filter((r) => r.evidence === null).length;
  const confirmed = p.requirements.filter((r) => r.state === 'CONFIRMED').length;
  const proposed = p.requirements.filter((r) => r.state === 'PROPOSED').length;
  const unresolved = p.requirements.filter((r) => r.state === 'UNRESOLVED').length;

  items.push({
    key: 'source',
    label: 'Original message preserved',
    detail: p.originalMessage.trim().length > 0 ? `${p.originalMessage.length} characters kept verbatim.` : 'No original message was saved.',
    status: p.originalMessage.trim().length > 0 ? 'ok' : 'blocker',
  });

  items.push({
    key: 'requirements',
    label: 'Requirements extracted or added',
    detail:
      p.requirements.length > 0
        ? `${p.requirements.length} requirements (${confirmed} CONFIRMED, ${proposed} PROPOSED, ${unresolved} UNRESOLVED).`
        : 'No requirements exist yet. Run extraction or add one by hand.',
    status: p.requirements.length > 0 ? 'ok' : 'blocker',
  });

  items.push({
    key: 'evidence',
    label: 'Evidence anchors match the source',
    detail: badEvidence
      ? 'At least one requirement quotation no longer matches the original message. Fix it before approval.'
      : noEvidence > 0
        ? `${noEvidence} requirement(s) have no source quotation (entered by the reviewer).`
        : p.requirements.length > 0
          ? 'Every extracted quotation matches the original message exactly.'
          : 'Nothing to verify yet.',
    status: badEvidence ? 'blocker' : noEvidence > 0 ? 'warn' : 'ok',
  });

  items.push({
    key: 'conflicts',
    label: 'No open conflicts',
    detail: openConflicts > 0 ? `${openConflicts} conflict(s) are still open. Resolve them with the client first.` : 'No open conflicts.',
    status: openConflicts > 0 ? 'blocker' : 'ok',
  });

  items.push({
    key: 'questions',
    label: 'Open questions answered or skipped',
    detail:
      openQuestions > 0
        ? `${openQuestions} question(s) are still waiting for an answer. They stay UNRESOLVED in the brief.`
        : openFindings.length > 0
          ? `${openFindings.length} open issue(s) remain marked UNRESOLVED. That is allowed, but the reviewer must accept them.`
          : 'All issues are closed or resolved.',
    status: openQuestions > 0 || openFindings.length > 0 ? 'warn' : 'ok',
  });

  items.push({
    key: 'strategy',
    label: 'Strategy proposal generated',
    detail: p.strategy
      ? `Proposed structure, features, options, roadmap and checklist. Engine: ${p.strategy.origin === 'demo' ? 'rule-based demo' : 'AI'}. All items marked PROPOSED.`
      : 'No strategy has been generated yet. It is needed before approval.',
    status: p.strategy ? 'ok' : 'blocker',
  });

  items.push({
    key: 'rejected',
    label: 'Rejected extraction items recorded',
    detail:
      p.rejected.length > 0
        ? `${p.rejected.length} item(s) were rejected because their quotation did not match the source. They are excluded from the brief.`
        : 'No items were rejected by validation.',
    status: p.rejected.length > 0 ? 'warn' : 'ok',
  });

  items.push({
    key: 'approval',
    label: 'Human approval',
    detail:
      p.approval.status === 'approved'
        ? `Approved by ${p.approval.decidedBy ?? 'reviewer'}.`
        : 'Not approved yet. Only a person can approve this brief.',
    status: p.approval.status === 'approved' ? 'ok' : 'warn',
  });

  const blockers = items.filter((i) => i.status === 'blocker');
  const warnings = items.filter((i) => i.status === 'warn');
  return {
    items,
    blockers,
    warnings,
    canApprove: blockers.length === 0,
    openQuestions,
    openIssues: openFindings.length,
    openConflicts,
    confirmedCount: confirmed,
    proposedCount: proposed,
    unresolvedCount: unresolved,
  };
}
