import { GoogleGenAI } from '@google/genai';
import type { QuestionProposal } from './schemas.js';

export class AiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function modelName(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  // Older deployments may still carry the retired model in their environment.
  // Keep that stale value from taking the live AI path down.
  return configured && configured !== 'gemini-2.5-flash' ? configured : 'gemini-3.5-flash-lite';
}

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (!isAiConfigured()) {
    throw new AiError('AI_NOT_CONFIGURED', 'No AI provider is configured. Set GEMINI_API_KEY in the server .env file.');
  }
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
  return client;
}

function stripFences(text: string): string {
  const t = text.trim();
  const fence = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fence ? fence[1] : t;
}

const RESPONSIBLE_RULES = `You are the analysis engine inside BriefReady, a tool that turns vague client messages into clear project briefs.
Hard rules you must follow:
- Never invent facts about the client. Only state what the message says or clearly implies.
- Every requirement and every quotation must be copied EXACTLY, character for character, from the source text given to you.
- Never paraphrase a quotation. Never merge two sentences into one quotation.
- Never guess missing budgets, dates or deliverables. Missing information goes into findings with kind "missing" and no quote.
- Never mark anything as confirmed unless the client text explicitly states it.
- Return only valid JSON in the exact shape requested. No markdown, no commentary outside JSON.`;

export async function generateJson(systemExtra: string, userPrompt: string): Promise<unknown> {
  const ai = getClient();
  let response: { text?: string };
  try {
    response = await Promise.race([
      ai.models.generateContent({
        model: modelName(),
        contents: userPrompt,
        config: {
          systemInstruction: `${RESPONSIBLE_RULES}\n\n${systemExtra}`,
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new AiError('AI_TIMEOUT', 'The AI provider took too long to respond.')), 45_000),
      ),
    ]);
  } catch (err) {
    if (err instanceof AiError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new AiError('AI_FAILED', `The AI provider request failed: ${message.slice(0, 200)}`);
  }
  const text = response.text;
  if (!text || !text.trim()) {
    throw new AiError('AI_EMPTY', 'The AI provider returned an empty response.');
  }
  try {
    return JSON.parse(stripFences(text));
  } catch {
    throw new AiError('AI_INVALID_JSON', 'The AI provider returned text that is not valid JSON.');
  }
}

export const EXTRACTION_SYSTEM = `Task: extract requirements and findings from a client message.
Return JSON: {
  "requirements": [{ "text": string, "quote": string, "category": one of scope|deliverables|budget|timeline|payment|content|technical|design|process|other, "confidence": high|medium|low, "state": CONFIRMED|UNRESOLVED, "notes": string }],
  "findings": [{ "kind": missing|ambiguous|conflict|vague, "topic": short label, "description": one sentence, "quote": exact quotation from the message or omit }]
}
Guidelines:
- One requirement per distinct statement. "text" is a short clear statement. "quote" is the exact substring of the message that supports it.
- Use state CONFIRMED only for clear, explicit statements. Use UNRESOLVED for hedged, vague or uncertain statements (e.g. "quick", "probably", "TBC", "later", "flexible-ish").
- Findings cover missing information, ambiguous wording, vague expectations and conflicts. Do not invent facts to fill gaps.`;

export function buildExtractionPrompt(originalMessage: string): string {
  return `CLIENT MESSAGE (verbatim, between markers):\n<<<\n${originalMessage}\n>>>\n\nExtract requirements and findings as JSON.`;
}

export const QUESTION_SYSTEM = `Task: choose the ONE next clarification question to ask the client.
Return JSON: { "question": { "text": string, "topic": string, "why": string, "requirementIds": string[], "findingIds": string[] } } or { "question": null } when nothing needs asking.
Guidelines:
- Ask only about open findings. Never repeat a topic or question that was already asked.
- One focused question. No multi-part lists. Short and plain English.
- Link the ids of the requirements and findings the question addresses.
- Return null if every finding is already covered.`;

export const REVISION_SYSTEM = `Task: apply a client's answer to the project requirements and findings.
Return JSON: { "summary": string, "effects": [{ "type": "update-requirement"|"add-requirement"|"resolve-finding"|"keep-unresolved", "requirementId": string, "findingId": string, "text": string, "quote": string, "category": string, "confidence": "high"|"medium"|"low", "state": "CONFIRMED"|"UNRESOLVED", "note": string }] }
Guidelines:
- Only use requirementId and findingId values that exist in the input.
- Use state CONFIRMED only when the answer gives an explicit, concrete value for the question. If the answer is vague, use "keep-unresolved" with state UNRESOLVED.
- For "add-requirement", "quote" MUST be an exact substring of the client answer, and "text" states the confirmed fact.
- "resolve-finding" may only reference finding ids linked to the asked question, and needs state CONFIRMED.`;

export function buildRevisionPrompt(payload: unknown): string {
  return `PROJECT STATE AND NEW ANSWER (JSON):\n${JSON.stringify(payload)}\n\nReturn the revision JSON.`;
}

export const QUESTION_PROMPT = (payload: unknown) =>
  `PROJECT STATE (JSON):\n${JSON.stringify(payload)}\n\nReturn the next question JSON.`;

export const STRATEGY_SYSTEM = `Task: propose a project strategy for the brief.
Return JSON: {
  "structure": [{ "name": string, "purpose": string }],
  "features": [{ "name": string, "description": string }],
  "technicalOptions": [{ "option": string, "rationale": string, "tradeoffs": string }],
  "phases": [{ "name": string, "duration": string, "deliverables": string[] }],
  "roadmap": [{ "milestone": string, "timeframe": string, "outcome": string }],
  "checklist": [{ "item": string }]
}
Guidelines:
- Everything you output is a PROPOSAL. Do not claim it is confirmed.
- Base the structure and features on the confirmed requirements only. Keep it small and realistic for a small studio project.
- Durations and timeframes are suggestions, written with "suggested". Never state dates as facts.
- Provide 2 or 3 technical options with honest tradeoffs.
- The checklist must include closing unresolved findings and human approval of the brief.`;

export function buildStrategyPrompt(payload: unknown): string {
  return `BRIEF STATE (JSON):\n${JSON.stringify(payload)}\n\nReturn the strategy JSON.`;
}

export type RawQuestion = QuestionProposal;
