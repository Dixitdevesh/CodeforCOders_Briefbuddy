import { z } from 'zod';

export const CATEGORIES = [
  'scope',
  'deliverables',
  'budget',
  'timeline',
  'payment',
  'content',
  'technical',
  'design',
  'process',
  'other',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CategorySchema = z.enum(CATEGORIES);
export const ConfidenceSchema = z.enum(['high', 'medium', 'low']);
export const InfoStateSchema = z.enum(['CONFIRMED', 'PROPOSED', 'UNRESOLVED']);

/** Raw model output for one extracted requirement. `state` is coerced by rules. */
export const rawRequirementSchema = z.object({
  text: z.string().min(1),
  quote: z.string().min(1),
  category: z.string().optional(),
  confidence: z.string().optional(),
  state: z.string().optional(),
  notes: z.string().optional(),
});

export const rawFindingSchema = z.object({
  kind: z.string().optional(),
  topic: z.string().min(1),
  description: z.string().min(1),
  quote: z.string().optional(),
});

export const rawExtractionSchema = z.object({
  requirements: z.array(rawRequirementSchema),
  findings: z.array(rawFindingSchema).optional().default([]),
});

export type RawExtraction = z.infer<typeof rawExtractionSchema>;

export type EvidenceAnchor = { quote: string; start: number; end: number };

export type Requirement = {
  id: string;
  text: string;
  category: Category;
  confidence: 'high' | 'medium' | 'low';
  state: 'CONFIRMED' | 'UNRESOLVED';
  status: 'open' | 'approved' | 'rejected';
  evidence: EvidenceAnchor;
  notes: string;
};

export type FindingKind = 'missing' | 'ambiguous' | 'conflict' | 'vague';

export type Finding = {
  id: string;
  kind: FindingKind;
  topic: string;
  description: string;
  evidence: EvidenceAnchor | null;
};

export type ValidationIssue = {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  detail?: string;
};

export type RejectedItem = {
  kind: 'requirement' | 'finding-evidence';
  text: string;
  quote: string;
  reason: string;
};

/* ---------- Questions / revision / strategy ---------- */

export type QuestionProposal = {
  text: string;
  topic: string;
  why: string;
  requirementIds: string[];
  findingIds: string[];
};

export const questionProposalSchema = z.object({
  question: z
    .object({
      text: z.string().min(1),
      topic: z.string().min(1),
      why: z.string().min(1),
      requirementIds: z.array(z.string()).optional().default([]),
      findingIds: z.array(z.string()).optional().default([]),
    })
    .nullable(),
});

export type Effect = {
  type: 'update-requirement' | 'add-requirement' | 'resolve-finding' | 'keep-unresolved';
  requirementId?: string;
  findingId?: string;
  text?: string;
  category?: Category;
  confidence?: 'high' | 'medium' | 'low';
  state: 'CONFIRMED' | 'UNRESOLVED';
  note?: string;
  /** For add-requirement: exact quotation from the client answer. */
  quote?: string;
};

export const rawEffectsSchema = z.object({
  effects: z
    .array(
      z.object({
        type: z.string(),
        requirementId: z.string().optional(),
        findingId: z.string().optional(),
        text: z.string().optional(),
        category: z.string().optional(),
        confidence: z.string().optional(),
        state: z.string().optional(),
        note: z.string().optional(),
        quote: z.string().optional(),
      }),
    )
    .default([]),
  summary: z.string().optional().default(''),
});

export type Strategy = {
  structure: { name: string; purpose: string; state: 'PROPOSED' }[];
  features: { name: string; description: string; state: 'PROPOSED' }[];
  technicalOptions: { option: string; rationale: string; tradeoffs: string; state: 'PROPOSED' }[];
  phases: { name: string; duration: string; deliverables: string[]; state: 'PROPOSED' }[];
  roadmap: { milestone: string; timeframe: string; outcome: string; state: 'PROPOSED' }[];
  checklist: { item: string; state: 'PROPOSED' }[];
  origin: 'ai' | 'demo';
  generatedAt: string;
};

export const rawStrategySchema = z.object({
  structure: z.array(z.object({ name: z.string().min(1), purpose: z.string().default('') })).default([]),
  features: z.array(z.object({ name: z.string().min(1), description: z.string().default('') })).default([]),
  technicalOptions: z
    .array(
      z.object({
        option: z.string().min(1),
        rationale: z.string().default(''),
        tradeoffs: z.string().default(''),
      }),
    )
    .default([]),
  phases: z
    .array(
      z.object({
        name: z.string().min(1),
        duration: z.string().default(''),
        deliverables: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  roadmap: z
    .array(
      z.object({
        milestone: z.string().min(1),
        timeframe: z.string().default(''),
        outcome: z.string().default(''),
      }),
    )
    .default([]),
  checklist: z.array(z.object({ item: z.string().min(1) })).default([]),
});
