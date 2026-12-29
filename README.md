# BriefReady

**From vague requests to clear project direction.**

BriefReady turns a vague client message into a structured project brief: requirements linked to exact
source words, visible ambiguity and conflicts, adaptive clarification questions, an editable brief,
a proposed strategy, a roadmap and a checklist. **The AI can draft. A person must approve.**

Round 1 product. “BriefReady” is a working name; a brand conflict check is pending.

## Run locally

Requirements: Node.js 20+ (tested on Node 25) and npm.

```bash
npm install
cp .env.example .env      # optional: add GEMINI_API_KEY for AI mode
npm run dev               # server on http://127.0.0.1:8787 + client on http://127.0.0.1:5173
```

Open http://127.0.0.1:5173.

Other commands:

```bash
npm run typecheck         # client + server TypeScript checks
npm test                  # server tests (17) + client logic tests (5)
npm run build             # type-check and build the client into client/dist
npm start                 # serve the API and the built client from port 8787
```

## AI provider setup

AI mode uses Google Gemini (server-side only, key never reaches the browser).

1. Create a key at https://aistudio.google.com/apikey
2. Copy `.env.example` to `.env` in the project root.
3. Set `GEMINI_API_KEY=...` (optional: `GEMINI_MODEL`, default `gemini-3.5-flash-lite`).
4. Restart `npm run dev` and press “Check server again” on the Settings page.

Without a key, AI mode returns an honest `503 AI_NOT_CONFIGURED` error and nothing is faked.
A clearly labelled **rule-based demo mode** is available: it uses deterministic keyword rules and
templates on your own text (no AI model) and is marked `DEMO` in the UI, the version history and
the Markdown export.

## What is in the app

| Route | Purpose |
| --- | --- |
| `/` | Landing page: problem, workflow, three intelligence features, state system, honest limits |
| `/workspace` | Saved briefs, status, open questions/issues, recent activity, new brief, delete |
| `/new` | Focused input: paste the original message, optional metadata, choose engine |
| `/project/:id` | Workflow stages: 01 Input, 02 Extract, 03 Check, 04 Ask, 05 Reply, 06 Review, plus History |
| `/settings` | AI setup guide, preferences, storage info, delete all data |

Each project follows **INPUT → EXTRACT → CHECK → ASK → REPLY → REVIEW**:

- **Input** – message is stored verbatim; the source panel highlights exact evidence offsets.
- **Extract** – requirement cards with category, confidence, state, exact quotation; edit, add, delete.
- **Check** – missing / ambiguous / vague / conflict findings with source evidence; resolve by answer or reviewer note.
- **Ask** – one adaptive question at a time, no duplicates; concrete answers confirm, vague answers stay UNRESOLVED.
- **Reply** – answer timeline with the exact effect of each answer on the brief.
- **Review** – approval gate with readiness checklist, confirmed / proposed / unresolved sections, strategy workspace, Markdown export.
- **History** – every extraction, answer, edit, strategy run, approval and restore is a full snapshot; restore adds a new version.

## Architecture

```
server/   Express + TypeScript
  src/schemas.ts    Zod schemas and shared types
  src/validate.ts   rule-based validation (evidence anchors, state promotion, strategy forcing)
  src/demo.ts       deterministic rule-based demo engine (labelled DEMO)
  src/gemini.ts     Gemini structured-output adapter (server-side key only)
  src/app.ts        /api/status /api/extract /api/question /api/revise /api/strategy
  test/             node:test suites (validation + HTTP API)
client/   React 19 + Vite + Tailwind CSS v4 + Framer Motion
  src/lib/          types, api, storage, effects (pure), markdown export, readiness gate
  src/store/        ProjectsContext (localStorage persistence with honest commit results)
  src/pages/        Landing, Workspace, NewBrief, Project (+ stage panels), Settings
  src/components/   UI primitives, layout, evidence highlighter
  test/             node:test logic tests (approval gate, effects, Markdown export)
```

Storage: drafts, evidence, answers and version history live in browser `localStorage`
(`briefready.db.v1`). No database on the server. Even-numbered constraints such as evidence
integrity, state promotion and approval are enforced by rule code, not by the model.

## Data and responsible AI

- Three visible states on every item: `CONFIRMED` (with ✓), `PROPOSED` (with ◇), `UNRESOLVED` (with ?). State is never colour-only.
- Every quoted requirement is checked by exact substring match (`indexOf`). Mismatches are rejected and reported; quotations are never repaired or invented.
- Extraction cannot mark anything `PROPOSED`; low-confidence or hedged items become `UNRESOLVED`.
- An answer can confirm only requirements linked to the question that was asked; new requirements must quote the client answer exactly.
- All strategy items are forced to `PROPOSED`, even if the model claims otherwise.
- Approval can only be set by the reviewer button with a name and an explicit confirmation checkbox.
- Delete operations verify the stored result before reporting success.

## Honest status

See `PROJECT_PROGRESS.md` for the requirement checklist, executed tests and remaining limitations.
