export type InfoState = 'CONFIRMED' | 'PROPOSED' | 'UNRESOLVED';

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

export type EvidenceAnchor = { quote: string; start: number; end: number };

export type Requirement = {
  id: string;
  text: string;
  category: Category;
  confidence: 'high' | 'medium' | 'low';
  state: InfoState;
  status: 'open' | 'approved' | 'rejected';
  evidence: EvidenceAnchor | null;
  evidenceSource: 'message' | 'answer' | 'user';
  notes: string;
  origin: 'ai' | 'demo' | 'user';
  updatedAt: string;
  answerId?: string;
};

export type FindingKind = 'missing' | 'ambiguous' | 'conflict' | 'vague';

export type Finding = {
  id: string;
  kind: FindingKind;
  topic: string;
  description: string;
  evidence: EvidenceAnchor | null;
  status: 'open' | 'resolved';
  resolutionNote?: string;
  origin: 'ai' | 'demo' | 'user';
  resolvedByAnswerId?: string;
};

export type Question = {
  id: string;
  text: string;
  topic: string;
  why: string;
  requirementIds: string[];
  findingIds: string[];
  status: 'pending' | 'answered' | 'skipped';
  answerId?: string;
  createdAt: string;
  origin: 'ai' | 'demo';
};

export type Effect = {
  type: 'update-requirement' | 'add-requirement' | 'resolve-finding' | 'keep-unresolved';
  requirementId?: string;
  findingId?: string;
  text?: string;
  quote?: string;
  category?: Category;
  confidence?: 'high' | 'medium' | 'low';
  state: InfoState;
  note?: string;
};

export type ClientAnswer = {
  id: string;
  questionId: string;
  questionText: string;
  topic: string;
  text: string;
  answeredAt: string;
  effect: 'confirms' | 'proposes' | 'unresolved';
  summary: string;
  effects: Effect[];
  issues: string[];
  mode: 'ai' | 'demo';
};

export type RejectedItem = { kind: string; text: string; quote: string; reason: string };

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

export type Approval = {
  status: 'not-ready' | 'pending' | 'approved' | 'rejected';
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
};

export type Stage = 'input' | 'extract' | 'check' | 'ask' | 'reply' | 'review' | 'history';

export type ProjectSnapshot = {
  name: string;
  clientName: string;
  originalMessage: string;
  extractionDone: boolean;
  requirements: Requirement[];
  findings: Finding[];
  questions: Question[];
  answers: ClientAnswer[];
  strategy: Strategy | null;
  approval: Approval;
};

export type BriefVersion = {
  id: string;
  number: number;
  at: string;
  kind: 'extract' | 'answer' | 'edit' | 'strategy' | 'approval' | 'restore' | 'input';
  label: string;
  summary: string[];
  snapshot: ProjectSnapshot;
};

export type Activity = { id: string; at: string; message: string };

export type Project = {
  id: string;
  name: string;
  clientName: string;
  originalMessage: string;
  createdAt: string;
  updatedAt: string;
  mode: 'ai' | 'demo';
  stage: Stage;
  extractionDone: boolean;
  requirements: Requirement[];
  findings: Finding[];
  questions: Question[];
  answers: ClientAnswer[];
  rejected: RejectedItem[];
  issues: string[];
  strategy: Strategy | null;
  approval: Approval;
  versions: BriefVersion[];
  activity: Activity[];
};

export type AppSettings = {
  allowDemo: boolean;
};

export type Db = {
  schemaVersion: 1;
  projects: Project[];
  settings: AppSettings;
};

export type ServerStatus = {
  aiConfigured: boolean;
  provider: string;
  model: string;
};
