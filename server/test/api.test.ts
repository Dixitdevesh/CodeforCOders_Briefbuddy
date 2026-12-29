import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

const SAMPLE = `Hi! We need a website for our new studio. It should be quick. Probably 5 or 6 pages? Budget is flexible-ish. We need it live before the launch, date TBC. We can sort payment later. Can you start this week?`;

async function withServer(fn: (base: string) => Promise<void>) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('status endpoint reports configuration state', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/status`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { aiConfigured: boolean; provider: string };
    assert.equal(body.provider, 'gemini');
    assert.equal(typeof body.aiConfigured, 'boolean');
  });
});

test('demo extraction over HTTP returns validated anchors (Test A)', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/extract`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ originalMessage: SAMPLE, mode: 'demo' }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { mode: string; valid: boolean; requirements: { evidence: { quote: string } }[]; findings: unknown[] };
    assert.equal(body.mode, 'demo');
    assert.equal(body.valid, true);
    assert.ok(body.requirements.length >= 4);
    assert.ok(body.findings.length >= 3);
  });
});

test('extraction rejects an empty message', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/extract`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ originalMessage: '', mode: 'demo' }),
    });
    assert.equal(res.status, 400);
  });
});

test('invalid JSON body gives a clear 400', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/extract`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad json',
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'BAD_JSON');
  });
});

test('demo question flow: one question at a time, no duplicates (Test D)', async () => {
  await withServer(async (base) => {
    const ex = (await (
      await fetch(`${base}/api/extract`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ originalMessage: SAMPLE, mode: 'demo' }),
      })
    ).json()) as { requirements: unknown[]; findings: { topic: string }[] };

    const qBody = { originalMessage: SAMPLE, requirements: ex.requirements, findings: ex.findings, asked: [], mode: 'demo' };
    const q1 = (await (
      await fetch(`${base}/api/question`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(qBody),
      })
    ).json()) as { question: { text: string; topic: string; findingIds: string[] } | null };
    assert.ok(q1.question);

    const q2 = (await (
      await fetch(`${base}/api/question`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...qBody, asked: [{ text: q1.question!.text, topic: q1.question!.topic }] }),
      })
    ).json()) as { question: { topic: string } | null };
    assert.ok(!q2.question || q2.question.topic !== q1.question!.topic);

    const rev = await fetch(`${base}/api/revise`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: { id: 'q1', ...q1.question },
        answer: 'The budget is £8,000, fixed.',
        requirements: ex.requirements,
        findings: ex.findings,
        mode: 'demo',
      }),
    });
    assert.equal(rev.status, 200);
    const revBody = (await rev.json()) as { effects: { type: string; state: string }[] };
    assert.ok(revBody.effects.some((e) => e.type === 'add-requirement' && e.state === 'CONFIRMED'));
  });
});

test('demo strategy is labelled PROPOSED (Test E)', async () => {
  await withServer(async (base) => {
    const ex = (await (
      await fetch(`${base}/api/extract`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ originalMessage: SAMPLE, mode: 'demo' }),
      })
    ).json()) as { requirements: unknown[]; findings: unknown[] };
    const res = await fetch(`${base}/api/strategy`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectName: 'Studio site', originalMessage: SAMPLE, requirements: ex.requirements, findings: ex.findings, answers: [], mode: 'demo' }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { strategy: { structure: { state: string }[]; checklist: { state: string }[] } };
    assert.ok(body.strategy.structure.length > 0);
    assert.ok(body.strategy.structure.every((s) => s.state === 'PROPOSED'));
    assert.ok(body.strategy.checklist.every((c) => c.state === 'PROPOSED'));
  });
});

test('AI mode without a key fails honestly with 503 and does not fake a result (Test I)', async () => {
  const saved = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/extract`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ originalMessage: SAMPLE, mode: 'ai' }),
      });
      assert.equal(res.status, 503);
      const body = (await res.json()) as { error: { code: string }; requirements?: unknown };
      assert.equal(body.error.code, 'AI_NOT_CONFIGURED');
      assert.equal(body.requirements, undefined);
    });
  } finally {
    if (saved !== undefined) process.env.GEMINI_API_KEY = saved;
  }
});
