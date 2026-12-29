import type { Category, Finding, InfoState, Project, Question, Stage, Strategy } from '../../lib/types';

export type ActiveEvidence = { kind: 'requirement' | 'finding'; id: string } | null;

export type NoticeMessage = { tone: 'info' | 'warn' | 'good'; text: string } | null;

export type RequirementPatch = { text?: string; category?: Category; state?: InfoState; notes?: string };

export type AddRequirementInput = { text: string; category: Category; quote: string; notes: string };

export type ProjectApi = {
  busy: string | null;
  error: string | null;
  notice: NoticeMessage;
  active: ActiveEvidence;
  setActive: (a: ActiveEvidence) => void;
  setView: (v: Stage) => void;
  runExtraction: () => Promise<void>;
  setMode: (m: 'ai' | 'demo') => void;
  askNext: () => Promise<void>;
  submitAnswer: (q: Question, text: string) => Promise<boolean>;
  skipQuestion: (q: Question) => void;
  generateStrategy: () => Promise<void>;
  editRequirement: (id: string, patch: RequirementPatch) => void;
  addRequirement: (input: AddRequirementInput) => string | null;
  removeRequirement: (id: string) => void;
  resolveFinding: (id: string, note: string) => void;
  approveBrief: (name: string, note: string) => string | null;
  revokeApproval: () => void;
  editStrategy: (updater: (s: Strategy) => Strategy) => void;
  restoreVersion: (versionId: string) => void;
  updateMeta: (patch: { name?: string; clientName?: string }) => void;
  openHistory: () => void;
};

export type PanelProps = { project: Project; api: ProjectApi };

export type { Finding };
