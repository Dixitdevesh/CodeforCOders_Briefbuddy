import type { Category, Effect, InfoState, ServerStatus, Strategy } from './types';

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError('NETWORK', 'Cannot reach the BriefReady server. Check that it is running on port 8787.', 0);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      err?.code ?? 'REQUEST_FAILED',
      err?.message ?? `The server returned an error (${res.status}).`,
      res.status,
    );
  }
  return body as T;
}

function post<T>(path: string, payload: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export const getStatus = () => request<ServerStatus>('/api/status');

/* ---------- extract ---------- */

export type ExtractedRequirement = {
  id: string;
  text: string;
  category: Category;
  confidence: 'high' | 'medium' | 'low';
  state: 'CONFIRMED' | 'UNRESOLVED';
  status: 'open';
  evidence: { quote: string; start: number; end: number };
  notes: string;
};

export type ExtractedFinding = {
  id: string;
  kind: 'missing' | 'ambiguous' | 'conflict' | 'vague';
  topic: string;
  description: string;
  evidence: { quote: string; start: number; end: number } | null;
};

export type ExtractedRejected = { kind: string; text: string; quote: string; reason: string };

export type ExtractResponse = {
  mode: 'ai' | 'demo';
  valid: boolean;
  requirements: ExtractedRequirement[];
  findings: ExtractedFinding[];
  rejected: ExtractedRejected[];
  issues: { code: string; severity: string; message: string; detail?: string }[];
};

export type ExtractInput = { originalMessage: string; mode: 'ai' | 'demo' };

export const runExtract = (input: ExtractInput) => post<ExtractResponse>('/api/extract', input);

/* ---------- question ---------- */

export type QuestionProposal = {
  text: string;
  topic: string;
  why: string;
  requirementIds: string[];
  findingIds: string[];
};

export type QuestionResponse = {
  mode: 'ai' | 'demo';
  question: QuestionProposal | null;
  note?: string;
};

export type QuestionInput = {
  originalMessage: string;
  requirements: { id: string; text: string; category: string; state: string }[];
  findings: { id: string; topic: string; kind: string; description: string }[];
  asked: { text: string; topic: string }[];
  mode: 'ai' | 'demo';
};

export const runQuestion = (input: QuestionInput) => post<QuestionResponse>('/api/question', input);

/* ---------- revise ---------- */

export type ReviseResponse = {
  mode: 'ai' | 'demo';
  effects: Effect[];
  summary: string;
  issues: { code: string; severity: string; message: string; detail?: string }[];
};

export type ReviseInput = {
  question: { id: string; text: string; topic: string; requirementIds: string[]; findingIds: string[] };
  answer: string;
  requirements: { id: string; text: string; category: string; state: InfoState }[];
  findings: { id: string; topic: string; kind: string; description: string }[];
  mode: 'ai' | 'demo';
};

export const runRevise = (input: ReviseInput) => post<ReviseResponse>('/api/revise', input);

/* ---------- strategy ---------- */

export type StrategyResponse = {
  mode: 'ai' | 'demo';
  strategy: Strategy | null;
  issues: { code: string; severity: string; message: string; detail?: string }[];
};

export type StrategyInput = {
  projectName: string;
  originalMessage: string;
  requirements: { id: string; text: string; category: string; state: string }[];
  findings: { id: string; topic: string; kind: string; description: string }[];
  answers: { question: string; answer: string }[];
  mode: 'ai' | 'demo';
};

export const runStrategy = (input: StrategyInput) => post<StrategyResponse>('/api/strategy', input);
