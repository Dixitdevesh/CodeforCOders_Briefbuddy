import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEffects, deriveAnswerEffect } from '../src/lib/effects';
import { computeReadiness } from '../src/lib/readiness';
import { briefToMarkdown } from '../src/lib/markdown';
import { anchorIsValid } from '../src/lib/anchor';
import type { Effect, Finding, Project, Requirement, Strategy } from '../src/lib/types';

const ORIGINAL = `Hi! We need a website for our new studio. It should be quick. Probably 5 or 6 pages? Budget is flexible-ish. We need it live before the launch, date TBC. We can sort payment later. Can you start this week?`;

function req(id: string, text: string, quote: string, state: Requirement['state'] = 'CONFIRMED'): Requirement {
  const start = ORIGINAL.indexOf(quote);
  return {
    id,
    text,
    category: 'scope',
    confidence: 'high',
    state,
    status: 'open',
    evidence: { quote, start, end: start + quote.length },
    evidenceSource: 'message',
    notes: '',
    origin: 'demo',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function finding(id: string, topic: string, kind: Finding['kind']): Finding {
  return { id, kind, topic, description: `${topic} needs an answer.`, evidence: null, status: 'open', origin: 'demo' };
}

const STRATEGY: Strategy = {
  structure: [{ name: 'Home', purpose: 'Main page', state: 'PROPOSED' }],
  features: [{ name: 'Contact form', description: 'Send enquiries', state: 'PROPOSED' }],
  technicalOptions: [{ option: 'Static site', rationale: 'Fast', tradeoffs: 'Less dynamic', state: 'PROPOSED' }],
  phases: [{ name: '01 Discovery', duration: '1 week (suggested)', deliverables: ['Agreed sitemap'], state: 'PROPOSED' }],
  roadmap: [{ milestone: 'Kick-off', timeframe: 'Week 1 (suggested)', outcome: 'Scope agreed', state: 'PROPOSED' }],
  checklist: [{ item: 'Close all open questions', state: 'PROPOSED' }],
  origin: 'demo',
  generatedAt: '2026-01-01T00:00:00.000Z',
};

function baseProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p-test',
    name: 'Studio site',
    clientName: 'New studio',
    originalMessage: ORIGINAL,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    mode: 'demo',
    stage: 'review',
    extractionDone: true,
    requirements: [
      req('r1', 'A website is needed for a new studio', 'We need a website for our new studio.'),
      req('r2', 'The client wants it quick', 'It should be quick.', 'UNRESOLVED'),
    ],
    findings: [finding('f1', 'Budget range', 'ambiguous'), finding('f2', 'Pages', 'ambiguous'), finding('f3', 'Conflict', 'conflict')],
    questions: [
      {
        id: 'q1',
        text: 'What budget range has the client set?',
        topic: 'Budget range',
        why: 'The budget wording is vague.',
        requirementIds: ['r2'],
        findingIds: ['f1'],
        status: 'pending',
        createdAt: '2026-01-01T00:00:00.000Z',
        origin: 'demo',
      },
    ],
    answers: [],
    rejected: [],
    issues: [],
    strategy: STRATEGY,
    approval: { status: 'pending' },
    versions: [],
    activity: [],
    ...overrides,
  };
}

test('Test D: applying an answer confirms only the linked requirement and resolves only the linked finding', () => {
  const state = {
    requirements: baseProject().requirements,
    findings: baseProject().findings,
  };
  const answer = 'The budget is £8,000, fixed.';
  const effects: Effect[] = [
    { type: 'update-requirement', requirementId: 'r2', state: 'CONFIRMED', note: 'Client confirmed the budget.' },
    { type: 'add-requirement', text: 'Budget range: £8,000, fixed', quote: answer, category: 'budget', confidence: 'high', state: 'CONFIRMED' },
    { type: 'resolve-finding', findingId: 'f1', state: 'CONFIRMED' },
  ];
  const next = applyEffects(state, answer, effects, 'ans-1', '2026-01-02T00:00:00.000Z', 'demo');
  const r2 = next.requirements.find((r) => r.id === 'r2')!;
  assert.equal(r2.state, 'CONFIRMED');
  assert.ok(r2.notes.includes('Client confirmed'));
  const added = next.requirements.find((r) => r.id === 'r3')!;
  assert.equal(added.state, 'CONFIRMED');
  assert.equal(added.evidenceSource, 'answer');
  assert.ok(anchorIsValid(answer, added.evidence));
  // Unrelated requirement untouched
  const r1 = next.requirements.find((r) => r.id === 'r1')!;
  assert.equal(r1.state, 'CONFIRMED');
  assert.equal(r1.answerId, undefined);
  // Only f1 is resolved
  assert.equal(next.findings.find((f) => f.id === 'f1')!.status, 'resolved');
  assert.equal(next.findings.find((f) => f.id === 'f2')!.status, 'open');
  assert.equal(next.findings.find((f) => f.id === 'f3')!.status, 'open');
  // Input state was not mutated
  assert.equal(state.requirements[1].state, 'UNRESOLVED');
  assert.equal(deriveAnswerEffect(effects), 'confirms');
});

test('Test D2: a vague answer keeps the item unresolved and never confirms', () => {
  const state = { requirements: baseProject().requirements, findings: baseProject().findings };
  const answer = 'Not sure, maybe later.';
  const effects: Effect[] = [
    { type: 'keep-unresolved', requirementId: 'r2', findingId: 'f1', state: 'UNRESOLVED', note: 'Still vague.' },
    // Even if a misbehaving provider sent CONFIRMED on a keep-unresolved, nothing is confirmed:
    { type: 'resolve-finding', findingId: 'f1', state: 'UNRESOLVED' },
  ];
  const next = applyEffects(state, answer, effects, 'ans-2', '2026-01-02T00:00:00.000Z', 'demo');
  assert.equal(next.requirements.find((r) => r.id === 'r2')!.state, 'UNRESOLVED');
  assert.equal(next.findings.find((f) => f.id === 'f1')!.status, 'open');
  assert.equal(deriveAnswerEffect(effects), 'unresolved');
});

test('Test B (client side): a fabricated quotation is never added', () => {
  const state = { requirements: baseProject().requirements, findings: baseProject().findings };
  const answer = 'We can talk next month.';
  const effects: Effect[] = [
    { type: 'add-requirement', text: 'Budget £10,000', quote: 'budget is ten thousand', state: 'CONFIRMED', category: 'budget' },
  ];
  const next = applyEffects(state, answer, effects, 'ans-3', '2026-01-02T00:00:00.000Z', 'ai');
  assert.equal(next.requirements.length, state.requirements.length);
  assert.ok(!next.requirements.some((r) => r.text.includes('10,000')));
});

test('Test F: the approval gate blocks an incomplete brief and the AI copy cannot approve', () => {
  const draft = baseProject({ strategy: null });
  const readiness = computeReadiness(draft);
  assert.equal(readiness.canApprove, false);
  assert.ok(readiness.blockers.some((b) => b.key === 'strategy'));

  const withConflict = baseProject();
  const ready2 = computeReadiness(withConflict);
  assert.equal(ready2.canApprove, false);
  assert.ok(ready2.blockers.some((b) => b.key === 'conflicts'));

  const md = briefToMarkdown(draft);
  assert.match(md, /DRAFT — NOT APPROVED/);
  assert.doesNotMatch(md.slice(0, 600), /Approval status: APPROVED/);

  const open = baseProject({
    findings: [finding('f1', 'Budget range', 'ambiguous')],
    questions: [],
  });
  assert.equal(computeReadiness(open).canApprove, true);
  assert.equal(open.approval.status, 'pending');
  assert.match(briefToMarkdown(open), /Approval status: DRAFT — NOT APPROVED/);
});

test('Test H: Markdown export keeps states, evidence, Q&A, approval and demo disclosure', () => {
  const p = baseProject({
    questions: [
      {
        id: 'q1',
        text: 'What budget range has the client set?',
        topic: 'Budget range',
        why: 'The budget wording is vague.',
        requirementIds: ['r2'],
        findingIds: ['f1'],
        status: 'answered',
        answerId: 'ans-1',
        createdAt: '2026-01-01T00:00:00.000Z',
        origin: 'demo',
      },
      {
        id: 'q2',
        text: 'How many pages does the site need?',
        topic: 'Pages',
        why: 'The page count is a guess.',
        requirementIds: [],
        findingIds: ['f2'],
        status: 'pending',
        createdAt: '2026-01-01T00:00:00.000Z',
        origin: 'demo',
      },
    ],
    answers: [
      {
        id: 'ans-1',
        questionId: 'q1',
        questionText: 'What budget is set?',
        topic: 'Budget range',
        text: '£8,000 fixed.',
        answeredAt: '2026-01-02T10:00:00.000Z',
        effect: 'confirms',
        summary: 'The client confirmed the budget.',
        effects: [{ type: 'add-requirement', text: 'Budget range: £8,000 fixed.', quote: '£8,000 fixed.', state: 'CONFIRMED', category: 'budget' }],
        issues: [],
        mode: 'demo',
      },
    ],
    approval: { status: 'approved', decidedBy: 'Sam Reviewer', decidedAt: '2026-01-03T10:00:00.000Z', note: 'Approved with open page count.' },
  });
  const md = briefToMarkdown(p);
  assert.match(md, /## 1\. Original client request \(preserved exactly\)/);
  assert.match(md, /## 2\. Confirmed information \(CONFIRMED\)/);
  assert.match(md, /## 3\. Proposed information \(PROPOSED/);
  assert.match(md, /## 4\. Unresolved information \(UNRESOLVED\)/);
  assert.match(md, /## 5\. Client questions and answers/);
  assert.match(md, /## 6\. Approval record/);
  assert.match(md, /APPROVED by Sam Reviewer/);
  assert.match(md, /Evidence \(original message, chars \d+–\d+\): "We need a website for our new studio\."/);
  assert.match(md, /\[PROPOSED\]/);
  assert.match(md, /DEMO MODE: This project used the rule-based demo engine/);
  assert.match(md, /\[r2 · UNRESOLVED\]/);
  assert.match(md, /\[AMBIGUOUS · Pages\]/);
  assert.match(md, /### Q \(Budget range\): What budget is set\?/);
  assert.match(md, /£8,000 fixed\./);
  assert.match(md, /- Effect on the brief: CONFIRMS — The client confirmed the budget\./);
  assert.match(md, /add-requirement → brief \(CONFIRMED\)/);
  assert.match(md, /\[UNRESOLVED\] How many pages does the site need\?/); // pending question retained
  assert.match(md, /BriefReady is a working product name; a brand conflict check is still pending\./);
});
