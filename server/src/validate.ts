import {
  CATEGORIES,
  rawEffectsSchema,
  rawExtractionSchema,
  rawStrategySchema,
  type Category,
  type Effect,
  type EvidenceAnchor,
  type Finding,
  type FindingKind,
  type RejectedItem,
  type Requirement,
  type ValidationIssue,
} from './schemas.js';

const CATEGORY_SET = new Set<string>(CATEGORIES);
const FINDING_KINDS = new Set<FindingKind>(['missing', 'ambiguous', 'conflict', 'vague']);

/** Find an exact quotation in the source text. Returns null when it does not match. */
export function findAnchor(source: string, quote: string): EvidenceAnchor | null {
  if (!quote || quote.trim().length === 0) return null;
  const start = source.indexOf(quote);
  if (start === -1) return null;
  return { quote, start, end: start + quote.length };
}

export function normalizeCategory(value: unknown): Category {
  return typeof value === 'string' && CATEGORY_SET.has(value) ? (value as Category) : 'other';
}

export function normalizeConfidence(value: unknown): 'high' | 'medium' | 'low' {
  return value === 'high' || value === 'low' || value === 'medium' ? value : 'medium';
}

export function normalizeKind(value: unknown): FindingKind {
  return typeof value === 'string' && FINDING_KINDS.has(value as FindingKind)
    ? (value as FindingKind)
    : 'ambiguous';
}

export type ExtractionResult = {
  requirements: Requirement[];
  findings: Finding[];
  rejected: RejectedItem[];
  issues: ValidationIssue[];
  valid: boolean;
};

/**
 * Validate model output for the EXTRACT stage.
 * Rules enforced here (the model cannot override them):
 *  - Every requirement must have an exact quotation from the original message.
 *    Invalid anchors are rejected; they are never repaired or invented.
 *  - Extraction can only produce CONFIRMED or UNRESOLVED. Anything else becomes UNRESOLVED.
 *  - Finding quotations that do not match are dropped and reported.
 */
export function validateExtraction(raw: unknown, originalMessage: string): ExtractionResult {
  const parsed = rawExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      requirements: [],
      findings: [],
      rejected: [],
      issues: [
        {
          code: 'SCHEMA_INVALID',
          severity: 'error',
          message: 'The extraction output did not match the required structure and was rejected.',
          detail: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        },
      ],
      valid: false,
    };
  }

  const requirements: Requirement[] = [];
  const rejected: RejectedItem[] = [];
  const issues: ValidationIssue[] = [];

  parsed.data.requirements.forEach((r, index) => {
    const anchor = findAnchor(originalMessage, r.quote);
    if (!anchor) {
      rejected.push({
        kind: 'requirement',
        text: r.text,
        quote: r.quote,
        reason: 'The quotation does not appear in the original message.',
      });
      issues.push({
        code: 'EVIDENCE_MISMATCH',
        severity: 'error',
        message: `Requirement ${index + 1} was rejected: its quotation is not in the original message.`,
        detail: r.quote.slice(0, 120),
      });
      return;
    }
    const rawState = String(r.state ?? '').toUpperCase();
    if (rawState !== 'CONFIRMED' && rawState !== 'UNRESOLVED') {
      issues.push({
        code: 'STATE_COERCED',
        severity: 'warning',
        message: `Requirement "${r.text.slice(0, 60)}" had state "${r.state ?? 'none'}"; it was set to UNRESOLVED.`,
      });
    }
    // Extraction cannot mark anything PROPOSED, and only explicit wording can be CONFIRMED.
    const state: Requirement['state'] =
      rawState === 'CONFIRMED' && normalizeConfidence(r.confidence) !== 'low' ? 'CONFIRMED' : 'UNRESOLVED';
    requirements.push({
      id: `r${index + 1}`,
      text: r.text.trim(),
      category: normalizeCategory(r.category),
      confidence: normalizeConfidence(r.confidence),
      state,
      status: 'open',
      evidence: anchor,
      notes: (r.notes ?? '').trim(),
    });
  });

  const findings: Finding[] = [];
  parsed.data.findings.forEach((f, index) => {
    let evidence: EvidenceAnchor | null = null;
    if (f.quote && f.quote.trim().length > 0) {
      evidence = findAnchor(originalMessage, f.quote);
      if (!evidence) {
        rejected.push({
          kind: 'finding-evidence',
          text: f.description,
          quote: f.quote,
          reason: 'The finding quotation does not appear in the original message and was dropped.',
        });
        issues.push({
          code: 'FINDING_EVIDENCE_MISMATCH',
          severity: 'warning',
          message: `Evidence for "${f.topic}" was dropped: the quotation is not in the original message.`,
          detail: f.quote.slice(0, 120),
        });
      }
    }
    findings.push({
      id: `f${index + 1}`,
      kind: normalizeKind(f.kind),
      topic: f.topic.trim(),
      description: f.description.trim(),
      evidence,
    });
  });

  const valid = rejected.length === 0 && !issues.some((i) => i.severity === 'error');
  return { requirements, findings, rejected, issues, valid };
}

/* ---------- Revision (client answer -> effects) ---------- */

export type RevisionContext = {
  questionId: string;
  answer: string;
  requirementIds: string[];
  findingIds: string[];
  requirements: Pick<Requirement, 'id'>[];
};

export type RevisionResult = {
  effects: Effect[];
  summary: string;
  issues: ValidationIssue[];
};

/**
 * Validate the effects produced after a client answer.
 * Rules:
 *  - Only ids that exist in the project are accepted.
 *  - A new requirement must quote the client answer exactly.
 *  - A requirement can only become CONFIRMED through an explicit "confirm" effect
 *    that relates to the question that was asked; anything else is UNRESOLVED.
 */
export function validateRevision(
  raw: unknown,
  context: { answer: string; question: { id: string; requirementIds: string[]; findingIds: string[] } },
  existing: { requirementIds: string[]; findingIds: string[] },
): RevisionResult {
  const parsed = rawEffectsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      effects: [],
      summary: '',
      issues: [
        {
          code: 'SCHEMA_INVALID',
          severity: 'error',
          message: 'The revision output did not match the required structure and was rejected.',
        },
      ],
    };
  }
  const effects: Effect[] = [];
  const issues: ValidationIssue[] = [];
  const reqSet = new Set(existing.requirementIds);
  const findSet = new Set(existing.findingIds);

  for (const e of parsed.data.effects) {
    const state = String(e.state ?? '').toUpperCase() === 'CONFIRMED' ? 'CONFIRMED' : 'UNRESOLVED';
    const type = e.type;
    if (type === 'update-requirement') {
      if (!e.requirementId || !reqSet.has(e.requirementId)) {
        issues.push({
          code: 'UNKNOWN_REQUIREMENT',
          severity: 'warning',
          message: 'An update named a requirement that does not exist and was ignored.',
        });
        continue;
      }
      const linked = context.question.requirementIds.includes(e.requirementId);
      if (state === 'CONFIRMED' && !linked) {
        issues.push({
          code: 'UNLINKED_CONFIRM',
          severity: 'warning',
          message: 'A requirement was not linked to this question, so it stays UNRESOLVED.',
        });
      }
      effects.push({
        type,
        requirementId: e.requirementId,
        text: e.text?.trim() || undefined,
        state: state === 'CONFIRMED' && linked ? 'CONFIRMED' : 'UNRESOLVED',
        note: e.note?.trim() || undefined,
        confidence: normalizeConfidence(e.confidence),
      });
    } else if (type === 'add-requirement') {
      if (!e.text || !e.quote) {
        issues.push({
          code: 'MISSING_EVIDENCE',
          severity: 'error',
          message: 'A new requirement was rejected: it has no quotation from the client answer.',
        });
        continue;
      }
      if (!findAnchor(context.answer, e.quote)) {
        issues.push({
          code: 'EVIDENCE_MISMATCH',
          severity: 'error',
          message: 'A new requirement was rejected: its quotation does not appear in the client answer.',
        });
        continue;
      }
      effects.push({
        type,
        text: e.text.trim(),
        quote: e.quote,
        category: normalizeCategory(e.category),
        confidence: normalizeConfidence(e.confidence),
        state,
        note: e.note?.trim() || undefined,
      });
    } else if (type === 'resolve-finding') {
      if (!e.findingId || !findSet.has(e.findingId)) {
        issues.push({
          code: 'UNKNOWN_FINDING',
          severity: 'warning',
          message: 'A resolution named an issue that does not exist and was ignored.',
        });
        continue;
      }
      const linked = context.question.findingIds.includes(e.findingId);
      if (!linked) {
        issues.push({
          code: 'UNLINKED_RESOLUTION',
          severity: 'warning',
          message: 'An issue was not linked to this question, so it stays open.',
        });
        continue;
      }
      // Only an explicit confirmation can resolve an issue.
      if (state === 'CONFIRMED') {
        effects.push({ type, findingId: e.findingId, state: 'CONFIRMED', note: e.note?.trim() || undefined });
      } else {
        issues.push({
          code: 'UNRESOLVED_NOT_RESOLVED',
          severity: 'warning',
          message: 'An issue was kept open because the answer did not confirm it.',
        });
      }
    } else if (type === 'keep-unresolved') {
      effects.push({
        type,
        requirementId: e.requirementId && reqSet.has(e.requirementId) ? e.requirementId : undefined,
        findingId: e.findingId && findSet.has(e.findingId) ? e.findingId : undefined,
        state: 'UNRESOLVED',
        note: e.note?.trim() || undefined,
      });
    } else {
      issues.push({
        code: 'UNKNOWN_EFFECT',
        severity: 'warning',
        message: `Unknown effect type "${type}" was ignored.`,
      });
    }
  }

  if (effects.length === 0) {
    effects.push({ type: 'keep-unresolved', state: 'UNRESOLVED', note: 'No change could be derived from this answer.' });
  }
  return { effects, summary: parsed.data.summary.trim(), issues };
}

/* ---------- Strategy ---------- */

export type StrategyResult = {
  strategy: import('./schemas.js').Strategy | null;
  issues: ValidationIssue[];
};

/**
 * Validate strategy output and force every item to state PROPOSED.
 * The model cannot promote any proposal to CONFIRMED.
 */
export function validateStrategy(raw: unknown, origin: 'ai' | 'demo'): StrategyResult {
  const parsed = rawStrategySchema.safeParse(raw);
  if (!parsed.success) {
    return {
      strategy: null,
      issues: [
        {
          code: 'SCHEMA_INVALID',
          severity: 'error',
          message: 'The strategy output did not match the required structure and was rejected.',
        },
      ],
    };
  }
  const d = parsed.data;
  const issues: ValidationIssue[] = [];
  const empty =
    d.structure.length +
      d.features.length +
      d.technicalOptions.length +
      d.phases.length +
      d.roadmap.length +
      d.checklist.length ===
    0;
  if (empty) {
    issues.push({ code: 'EMPTY_STRATEGY', severity: 'error', message: 'The strategy output was empty and was rejected.' });
    return { strategy: null, issues };
  }
  if (/confirmed/i.test(JSON.stringify(raw))) {
    issues.push({
      code: 'PROPOSALS_FORCED',
      severity: 'warning',
      message: 'Some strategy items claimed to be confirmed. They were forced to PROPOSED.',
    });
  }
  return {
    strategy: {
      structure: d.structure.map((s) => ({ ...s, state: 'PROPOSED' as const })),
      features: d.features.map((f) => ({ ...f, state: 'PROPOSED' as const })),
      technicalOptions: d.technicalOptions.map((t) => ({ ...t, state: 'PROPOSED' as const })),
      phases: d.phases.map((p) => ({ ...p, state: 'PROPOSED' as const })),
      roadmap: d.roadmap.map((r) => ({ ...r, state: 'PROPOSED' as const })),
      checklist: d.checklist.map((c) => ({ ...c, state: 'PROPOSED' as const })),
      origin,
      generatedAt: new Date().toISOString(),
    },
    issues,
  };
}
