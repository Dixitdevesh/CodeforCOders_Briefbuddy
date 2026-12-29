import test from 'node:test';
import assert from 'node:assert/strict';
import { validateExtraction, validateRevision, validateStrategy } from '../src/validate.js';
import { demoExtract, demoNextQuestion, demoRevise, demoStrategy } from '../src/demo.js';

const SAMPLE = `Hi! We need a website for our new studio. It should be quick. Probably 5 or 6 pages? Budget is flexible-ish. We need it live before the launch, date TBC. We can sort payment later. Can you start this week?`;

test('Test A/B: demo extraction produces requirements with exact valid evidence', () => {
  const raw = demoExtract(SAMPLE);
  const result = validateExtraction(raw, SAMPLE);
  assert.ok(result.requirements.length >= 4, 'expected several requirements');
  assert.equal(result.valid, true);
  assert.equal(result.rejected.length, 0);
  for (const r of result.requirements) {
    assert.equal(SAMPLE.slice(r.evidence.start, r.evidence.end), r.evidence.quote);
    assert.ok(r.state === 'CONFIRMED' || r.state === 'UNRESOLVED');
  }
  const topics = result.findings.map((f) => f.topic);
  assert.ok(topics.includes('Budget range'));
  assert.ok(topics.includes('Deadline'));
  assert.ok(topics.includes('Number of pages'));
});

test('Test B: an invalid quotation is rejected, not repaired', () => {
  const raw = {
    requirements: [
      { text: 'Budget is 5000 GBP', quote: 'Budget is £5000', category: 'budget', confidence: 'high', state: 'CONFIRMED' },
      { text: 'A website is needed', quote: 'We need a website for our new studio.', category: 'deliverables', confidence: 'high', state: 'CONFIRMED' },
    ],
    findings: [],
  };
  const result = validateExtraction(raw, SAMPLE);
  assert.equal(result.valid, false);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.requirements.length, 1);
  assert.equal(result.requirements[0].evidence.quote, 'We need a website for our new studio.');
  assert.ok(result.issues.some((i) => i.code === 'EVIDENCE_MISMATCH'));
});

test('Test B2: extraction cannot promote PROPOSED or low-confidence items to CONFIRMED', () => {
  const raw = {
    requirements: [
      { text: 'Maybe 5 pages', quote: 'Probably 5 or 6 pages?', category: 'deliverables', confidence: 'low', state: 'CONFIRMED' },
      { text: 'Proposed thing', quote: 'It should be quick.', category: 'timeline', confidence: 'high', state: 'PROPOSED' },
    ],
    findings: [],
  };
  const result = validateExtraction(raw, SAMPLE);
  assert.equal(result.requirements[0].state, 'UNRESOLVED');
  assert.equal(result.requirements[1].state, 'UNRESOLVED');
});

test('Test C: ambiguity is flagged and nothing is invented', () => {
  const raw = demoExtract(SAMPLE);
  const result = validateExtraction(raw, SAMPLE);
  const budgetFinding = result.findings.find((f) => f.topic === 'Budget range');
  assert.ok(budgetFinding);
  assert.equal(budgetFinding!.kind, 'ambiguous');
  assert.equal(budgetFinding!.evidence?.quote, 'Budget is flexible-ish.');
  const deadline = result.findings.find((f) => f.topic === 'Deadline');
  assert.ok(deadline);
  const allText = result.requirements.map((r) => r.text).join(' ');
  assert.ok(!/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(allText));
  // No requirement claims a concrete budget that was never stated.
  assert.ok(!/£\s?\d|\$\s?\d|€\s?\d/.test(allText));
});

test('Test D: answering a question confirms linked requirement and leaves others intact', () => {
  const extracted = validateExtraction(demoExtract(SAMPLE), SAMPLE);
  const ctx = {
    originalMessage: SAMPLE,
    requirements: extracted.requirements,
    findings: extracted.findings,
    asked: [] as { text: string; topic: string }[],
  };
  const q = demoNextQuestion(ctx);
  assert.ok(q, 'expected a question');
  // Next call must not repeat the same topic.
  const q2 = demoNextQuestion({ ...ctx, asked: [{ text: q!.text, topic: q!.topic }] });
  assert.ok(!q2 || q2.topic !== q!.topic);

  const raw = demoRevise({ question: { id: 'q1', ...q! }, answer: 'The budget is £8,000 fixed.', requirements: extracted.requirements, findings: extracted.findings });
  const revised = validateRevision(
    raw,
    { answer: 'The budget is £8,000 fixed.', question: { id: 'q1', ...q! } },
    { requirementIds: extracted.requirements.map((r) => r.id), findingIds: extracted.findings.map((f) => f.id) },
  );
  assert.ok(revised.issues.length === 0, JSON.stringify(revised.issues));
  const added = revised.effects.find((e) => e.type === 'add-requirement');
  assert.ok(added);
  assert.equal(added!.state, 'CONFIRMED');
  assert.ok(added!.quote && 'The budget is £8,000 fixed.'.includes(added!.quote));
  // Unrelated findings are not resolved.
  const resolved = revised.effects.filter((e) => e.type === 'resolve-finding').map((e) => e.findingId);
  assert.ok(resolved.length === 1);
  assert.ok(resolved[0] === q!.findingIds[0]);
});

test('Test D2: a vague answer keeps the requirement unresolved', () => {
  const extracted = validateExtraction(demoExtract(SAMPLE), SAMPLE);
  const q = demoNextQuestion({ originalMessage: SAMPLE, requirements: extracted.requirements, findings: extracted.findings, asked: [] })!;
  const answer = 'Not sure yet, maybe later.';
  const raw = demoRevise({ question: { id: 'q1', ...q }, answer, requirements: extracted.requirements, findings: extracted.findings });
  const revised = validateRevision(
    raw,
    { answer, question: { id: 'q1', ...q } },
    { requirementIds: extracted.requirements.map((r) => r.id), findingIds: extracted.findings.map((f) => f.id) },
  );
  assert.ok(revised.effects.every((e) => e.state === 'UNRESOLVED'));
  assert.ok(revised.effects.some((e) => e.type === 'keep-unresolved'));
});

test('Demo question links only matching requirements, so an answer cannot confirm an unrelated item', () => {
  const extracted = validateExtraction(demoExtract(SAMPLE), SAMPLE);
  const budgetFindings = extracted.findings.filter((f) => f.topic === 'Budget range');
  const q = demoNextQuestion({ originalMessage: SAMPLE, requirements: extracted.requirements, findings: budgetFindings, asked: [] });
  assert.ok(q);
  assert.equal(q!.topic, 'Budget range');
  assert.deepEqual(q!.requirementIds, ['r4']);
  const answer = 'The budget is £8,000, fixed.';
  const raw = demoRevise({ question: { id: 'q', ...q! }, answer, requirements: extracted.requirements, findings: extracted.findings });
  const revised = validateRevision(
    raw,
    { answer, question: { id: 'q', ...q! } },
    { requirementIds: extracted.requirements.map((r) => r.id), findingIds: extracted.findings.map((f) => f.id) },
  );
  const updated = revised.effects.find((e) => e.type === 'update-requirement');
  assert.equal(updated?.requirementId, 'r4');
  assert.equal(updated?.state, 'CONFIRMED');
  // The speed and page-count requirements are not touched by a budget answer.
  assert.ok(!revised.effects.some((e) => e.requirementId === 'r2' || e.requirementId === 'r3'));
});

test('Test D3: revision rejects a fabricated quotation from an answer', () => {
  const raw = {
    effects: [{ type: 'add-requirement', text: 'Budget £10,000', quote: 'budget is ten thousand', state: 'CONFIRMED', category: 'budget' }],
    summary: 'x',
  };
  const revised = validateRevision(
    raw,
    { answer: 'We can talk about money next month.', question: { id: 'q1', requirementIds: [], findingIds: ['f1'] } },
    { requirementIds: ['r1'], findingIds: ['f1'] },
  );
  // The fabricated requirement is rejected; the validator falls back to "keep unresolved".
  assert.ok(revised.effects.every((e) => e.type !== 'add-requirement'));
  assert.ok(revised.effects.some((e) => e.type === 'keep-unresolved'));
  assert.ok(revised.issues.some((i) => i.code === 'EVIDENCE_MISMATCH'));
});

test('Test E: strategy items are always PROPOSED', () => {
  const extracted = validateExtraction(demoExtract(SAMPLE), SAMPLE);
  const raw = demoStrategy({ projectName: 'Studio site', requirements: extracted.requirements, findings: extracted.findings, answersCount: 0 }) as Record<string, unknown>;
  // Simulate a misbehaving model trying to claim confirmation.
  const tampered = JSON.parse(JSON.stringify(raw).replace(/"name"/g, '"state":"CONFIRMED","name"')) as unknown;
  const result = validateStrategy(tampered, 'ai');
  assert.ok(result.strategy);
  const s = result.strategy!;
  assert.ok(s.structure.length > 0 && s.features.length > 0 && s.phases.length > 0 && s.checklist.length > 0);
  for (const group of [s.structure, s.features, s.technicalOptions, s.phases, s.roadmap, s.checklist]) {
    for (const item of group) assert.equal(item.state, 'PROPOSED');
  }
  assert.ok(result.issues.some((i) => i.code === 'PROPOSALS_FORCED'));
});

test('Strategy validation rejects empty or malformed output', () => {
  assert.equal(validateStrategy({}, 'ai').strategy, null);
  assert.equal(validateStrategy({ structure: [] }, 'ai').strategy, null);
  const bad = validateStrategy({ structure: 'nope' }, 'ai');
  assert.equal(bad.strategy, null);
  assert.ok(bad.issues.some((i) => i.code === 'SCHEMA_INVALID'));
});
