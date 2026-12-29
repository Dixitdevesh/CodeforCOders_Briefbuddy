import type { ClientAnswer, Effect, Finding, InfoState, Requirement } from './types';
import { findAnchor } from './anchor';

export type RevisionState = {
  requirements: Requirement[];
  findings: Finding[];
};

export function deriveAnswerEffect(effects: Effect[]): ClientAnswer['effect'] {
  if (effects.some((e) => e.state === 'CONFIRMED' && (e.type === 'update-requirement' || e.type === 'add-requirement' || e.type === 'resolve-finding'))) {
    return 'confirms';
  }
  if (effects.some((e) => e.state === 'PROPOSED')) return 'proposes';
  return 'unresolved';
}

function nextRequirementId(requirements: Requirement[]): string {
  let max = 0;
  for (const r of requirements) {
    const m = /^r(\d+)$/.exec(r.id);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `r${max + 1}`;
}

/**
 * Apply validated revision effects to requirements and findings.
 * Pure function: returns new arrays and never mutates the input.
 * Only effects with an explicit CONFIRMED state can confirm anything.
 */
export function applyEffects(
  state: RevisionState,
  answerText: string,
  effects: Effect[],
  answerId: string,
  now: string,
  origin: 'ai' | 'demo',
): RevisionState {
  let requirements = state.requirements.map((r) => ({ ...r }));
  const findings = state.findings.map((f) => ({ ...f }));

  for (const e of effects) {
    if (e.type === 'update-requirement' && e.requirementId) {
      const req = requirements.find((r) => r.id === e.requirementId);
      if (!req) continue;
      if (e.state === 'CONFIRMED') {
        req.state = 'CONFIRMED';
        req.confidence = 'high';
        // Drop the automatic "wording is uncertain" marker once the client has confirmed it.
        req.notes = req.notes.replace('The wording is uncertain. Do not treat this as confirmed.', '').trim();
      } else if (e.state === 'UNRESOLVED') {
        req.state = 'UNRESOLVED';
      }
      if (e.text) req.text = e.text;
      if (e.note) req.notes = [req.notes, e.note].filter(Boolean).join(' ');
      req.answerId = answerId;
      req.updatedAt = now;
    } else if (e.type === 'add-requirement') {
      if (!e.text || !e.quote) continue;
      const anchor = findAnchor(answerText, e.quote);
      if (!anchor) continue; // fabricated quotations never enter the brief
      if (requirements.some((r) => r.text === e.text && r.evidence?.quote === e.quote)) continue;
      let id = nextRequirementId(requirements);
      // Avoid an id clash with ids removed earlier.
      while (requirements.some((r) => r.id === id)) id = `${id}x`;
      const stateValue: InfoState = e.state === 'CONFIRMED' ? 'CONFIRMED' : 'UNRESOLVED';
      requirements = [
        ...requirements,
        {
          id,
          text: e.text,
          category: e.category ?? 'other',
          confidence: e.confidence ?? 'high',
          state: stateValue,
          status: 'open',
          evidence: anchor,
          evidenceSource: 'answer',
          notes: e.note ?? 'Added from a client answer.',
          origin,
          updatedAt: now,
          answerId,
        },
      ];
    } else if (e.type === 'resolve-finding' && e.findingId) {
      const f = findings.find((x) => x.id === e.findingId);
      if (f && e.state === 'CONFIRMED') {
        f.status = 'resolved';
        f.resolutionNote = e.note ?? 'Resolved by a client answer.';
        f.resolvedByAnswerId = answerId;
      }
    } else if (e.type === 'keep-unresolved') {
      if (e.requirementId) {
        const req = requirements.find((r) => r.id === e.requirementId);
        if (req) {
          req.state = 'UNRESOLVED';
          if (e.note) req.notes = [req.notes, e.note].filter(Boolean).join(' ');
          req.answerId = answerId;
          req.updatedAt = now;
        }
      }
      if (e.findingId) {
        const f = findings.find((x) => x.id === e.findingId);
        if (f) {
          f.resolutionNote = e.note ?? 'Still open: the client answer was not concrete.';
        }
      }
    }
  }

  return { requirements, findings };
}
