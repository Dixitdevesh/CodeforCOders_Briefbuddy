import type { Category, Effect, Finding, FindingKind, QuestionProposal, Requirement, Strategy } from './schemas.js';

export type { Category, Effect, Finding, FindingKind, QuestionProposal, Requirement, Strategy };

export type RawStrategyInput = {
  projectName: string;
  originalMessage: string;
  requirements: { text: string; category: string; state: string }[];
  findings: { topic: string; kind: string }[];
  answersCount: number;
};

export type RawStrategyInputShape = {
  structure: { name: string; purpose: string }[];
  features: { name: string; description: string }[];
  technicalOptions: { option: string; rationale: string; tradeoffs: string }[];
  phases: { name: string; duration: string; deliverables: string[] }[];
  roadmap: { milestone: string; timeframe: string; outcome: string }[];
  checklist: { item: string }[];
};
