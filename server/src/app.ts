import './env.js';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { validateExtraction, validateRevision, validateStrategy } from './validate.js';
import { demoExtract, demoNextQuestion, demoRevise, demoStrategy } from './demo.js';
import {
  AiError,
  EXTRACTION_SYSTEM,
  QUESTION_PROMPT,
  QUESTION_SYSTEM,
  REVISION_SYSTEM,
  STRATEGY_SYSTEM,
  buildExtractionPrompt,
  buildRevisionPrompt,
  buildStrategyPrompt,
  generateJson,
  isAiConfigured,
  modelName,
} from './gemini.js';
import { questionProposalSchema, type QuestionProposal } from './schemas.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const ModeSchema = z.enum(['ai', 'demo']).default('ai');

const ExtractBody = z.object({
  originalMessage: z.string().min(1).max(20000),
  mode: ModeSchema,
});

const RequirementLite = z.object({
  id: z.string(),
  text: z.string(),
  category: z.string().default('other'),
  state: z.string().default('UNRESOLVED'),
  confidence: z.string().optional(),
  notes: z.string().optional(),
});

const FindingLite = z.object({
  id: z.string(),
  topic: z.string(),
  kind: z.string(),
  description: z.string(),
});

const QuestionBody = z.object({
  originalMessage: z.string().max(20000).default(''),
  requirements: z.array(RequirementLite).default([]),
  findings: z.array(FindingLite).default([]),
  asked: z.array(z.object({ text: z.string(), topic: z.string() })).default([]),
  mode: ModeSchema,
});

const ReviseBody = z.object({
  question: z.object({
    id: z.string(),
    text: z.string(),
    topic: z.string(),
    requirementIds: z.array(z.string()).default([]),
    findingIds: z.array(z.string()).default([]),
  }),
  answer: z.string().min(1).max(4000),
  requirements: z.array(RequirementLite).default([]),
  findings: z.array(FindingLite).default([]),
  mode: ModeSchema,
});

const StrategyBody = z.object({
  projectName: z.string().max(200).default('Untitled project'),
  originalMessage: z.string().max(20000).default(''),
  requirements: z.array(RequirementLite).default([]),
  findings: z.array(FindingLite).default([]),
  answers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
  mode: ModeSchema,
});

function normQ(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sendAiError(res: Response, err: unknown) {
  if (err instanceof AiError) {
    const status = err.code === 'AI_NOT_CONFIGURED' ? 503 : err.code === 'AI_TIMEOUT' ? 504 : 502;
    res.status(status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'The server failed while processing the request. Your input was not changed.' },
  });
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: true }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/status', (_req, res) => {
    res.json({ aiConfigured: isAiConfigured(), provider: 'gemini', model: modelName() });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  /* ---------- EXTRACT ---------- */
  app.post('/api/extract', async (req, res) => {
    const parsed = ExtractBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'A client message is required.' } });
      return;
    }
    const { originalMessage, mode } = parsed.data;

    if (mode === 'demo') {
      const raw = demoExtract(originalMessage);
      const result = validateExtraction(raw, originalMessage);
      res.json({ mode: 'demo', ...result, error: null });
      return;
    }
    try {
      const raw = await generateJson(EXTRACTION_SYSTEM, buildExtractionPrompt(originalMessage));
      const result = validateExtraction(raw, originalMessage);
      res.json({ mode: 'ai', ...result, error: null });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  /* ---------- QUESTION ---------- */
  app.post('/api/question', async (req, res) => {
    const parsed = QuestionBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'The question request is not valid.' } });
      return;
    }
    const { originalMessage, requirements, findings, asked, mode } = parsed.data;
    const askedTopics = new Set(asked.map((a) => a.topic));
    const askedTexts = new Set(asked.map((a) => normQ(a.text)));
    const openFindings = findings.filter((f) => !askedTopics.has(f.topic));

    if (openFindings.length === 0) {
      res.json({ mode, question: null, note: 'No open issues remain to ask about.' });
      return;
    }

    const accept = (proposal: QuestionProposal | null): { question: QuestionProposal | null; note?: string } => {
      if (!proposal) return { question: null, note: 'Nothing further needs to be asked.' };
      if (askedTexts.has(normQ(proposal.text)) || askedTopics.has(proposal.topic)) {
        return { question: null, note: 'A similar question was already asked, so no duplicate was added.' };
      }
      const reqIds = proposal.requirementIds.filter((id) => requirements.some((r) => r.id === id));
      const findingIds = proposal.findingIds.filter((id) => openFindings.some((f) => f.id === id));
      if (findingIds.length === 0 && openFindings.length > 0) {
        // Link to the highest priority open finding so resolution rules still apply.
        findingIds.push(openFindings[0].id);
      }
      return {
        question: {
          text: proposal.text,
          topic: proposal.topic || openFindings[0].topic,
          why: proposal.why,
          requirementIds: reqIds,
          findingIds,
        },
      };
    };

    if (mode === 'demo') {
      const proposal = demoNextQuestion({
        originalMessage,
        requirements,
        findings: openFindings,
        asked,
      });
      const out = accept(proposal);
      res.json({ mode: 'demo', ...out });
      return;
    }

    try {
      const payload = {
        originalMessage,
        openFindings,
        requirements: requirements.filter((r) => r.state === 'UNRESOLVED').concat(requirements.filter((r) => r.state !== 'UNRESOLVED')),
        alreadyAsked: asked,
      };
      const raw = await generateJson(QUESTION_SYSTEM, QUESTION_PROMPT(payload));
      const shape = questionProposalSchema.safeParse(raw);
      if (!shape.success) {
        res.status(502).json({
          error: {
            code: 'AI_INVALID_SHAPE',
            message: 'The AI provider returned an unexpected structure. No question was added.',
          },
        });
        return;
      }
      const out = accept(shape.data.question);
      res.json({ mode: 'ai', ...out });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  /* ---------- REVISE (client answer) ---------- */
  app.post('/api/revise', async (req, res) => {
    const parsed = ReviseBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'The answer request is not valid.' } });
      return;
    }
    const { question, answer, requirements, findings, mode } = parsed.data;
    const existing = {
      requirementIds: requirements.map((r) => r.id),
      findingIds: findings.map((f) => f.id),
    };
    const linkedOpen = findings.filter((f) => question.findingIds.includes(f.id));

    if (mode === 'demo') {
      const raw = demoRevise({ question, answer, requirements, findings });
      const result = validateRevision(raw, { answer, question }, existing);
      res.json({ mode: 'demo', ...result });
      return;
    }

    try {
      const payload = {
        question,
        answer,
        linkedFindings: linkedOpen,
        linkedRequirements: requirements.filter((r) => question.requirementIds.includes(r.id)),
        otherRequirements: requirements.filter((r) => !question.requirementIds.includes(r.id)),
      };
      const raw = await generateJson(REVISION_SYSTEM, buildRevisionPrompt(payload));
      const result = validateRevision(raw, { answer, question }, existing);
      res.json({ mode: 'ai', ...result });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  /* ---------- STRATEGY ---------- */
  app.post('/api/strategy', async (req, res) => {
    const parsed = StrategyBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'The strategy request is not valid.' } });
      return;
    }
    const { projectName, originalMessage, requirements, findings, answers, mode } = parsed.data;

    if (mode === 'demo') {
      const raw = demoStrategy({
        projectName,
        requirements,
        findings,
        answersCount: answers.length,
      });
      const result = validateStrategy(raw, 'demo');
      res.json({ mode: 'demo', ...result });
      return;
    }

    try {
      const payload = {
        projectName,
        originalMessage,
        confirmedRequirements: requirements.filter((r) => r.state === 'CONFIRMED'),
        unresolvedRequirements: requirements.filter((r) => r.state !== 'CONFIRMED'),
        openFindings: findings,
        clientAnswers: answers,
      };
      const raw = await generateJson(STRATEGY_SYSTEM, buildStrategyPrompt(payload));
      const result = validateStrategy(raw, 'ai');
      res.json({ mode: 'ai', ...result });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  /* ---------- Static client (production build) ---------- */
  const clientDist = path.resolve(here, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Unknown API route.' } });
  });

  // JSON parse errors and any unexpected errors.
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: { code: 'BAD_JSON', message: 'The request body is not valid JSON.' } });
      return;
    }
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Unexpected server error.' } });
  });

  return app;
}

// Vercel's Express service loader discovers this module directly and expects
// the default export to be the request handler.
const app = createApp();
export default app;
