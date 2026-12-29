# BriefReady — Project progress (Round 1)

## 0. Source of truth note (important)

- The workspace (`F:\CODEFORCODErs`) contained **only** a `.freebuff/` metadata folder when work started:
  no existing source code, no assets, no dependencies, no configuration and **no `BriefReady — Round 1 The Plan.pdf`**.
- I searched the workspace and its parent paths for the PDF. It was not found, so the PDF could not be read.
- The implementation therefore follows the written specification in the brief as the source of truth.
  Where the PDF may differ (visual references, diagrams, tables), those details are **unknown and unverified**.
- The brief stated that the PDF marks the Round 1 architecture as *proposed* and research as *limited*; this is
  reflected in the app copy (Settings, Landing, footer, export disclaimer).

## 1. Requirement-to-implementation checklist

| Requirement | Status | Where |
| --- | --- | --- |
| Workflow INPUT → EXTRACT → CHECK → ASK → REPLY → REVIEW | Implemented | `client/src/pages/Project.tsx` stage nav + panels |
| Original message preserved exactly | Implemented | stored verbatim; `EvidencePanel` renders it with offsets |
| Requirement: id, text, quote, offsets, category, confidence, state, notes | Implemented | `Requirement` type, `validateExtraction` |
| Evidence anchors must match source exactly; invalid anchors rejected (never repaired) | Implemented + tested | `server/src/validate.ts`, `client/src/lib/anchor.ts` |
| Missing info, ambiguity, conflicts, vague wording detection | Implemented | `demoExtract` rules + Gemini prompt; `validateExtraction` |
| No invented budgets/dates | Implemented + tested | demo rules + AI system prompt + tests |
| Adaptive questions, one at a time, no duplicates, linked to gaps | Implemented + tested | `/api/question`, `accept()` dedupe, `demoNextQuestion` |
| Answer updates only linked items, saves version, preserves history | Implemented + tested | `/api/revise`, `validateRevision`, `applyEffects`, `commitChange` |
| Three information states with labels + symbols (not colour only) | Implemented | `StateBadge` (text + ✓/◇/? + colour), `KindBadge` |
| PROPOSED strategy: structure, features, tech options, phases, roadmap, checklist | Implemented + tested | `/api/strategy`, `validateStrategy` forces `PROPOSED` |
| Editable brief (requirements edit/add/delete, strategy item removal, regenerate) | Implemented | Extract / Review panels |
| Human approval gate; AI cannot approve | Implemented + tested | `computeReadiness`, `approveBrief`, Review panel |
| Version history with snapshots and restore | Implemented, manually verified | `Project.versions`, History panel |
| Delete controls with verified result | Implemented, manually verified | project delete, delete-all in Settings |
| Markdown export with states, evidence, Q&A, approval, demo note | Implemented + tested (content); download click not inspected as a saved file | `client/src/lib/markdown.ts` |
| AI provider via Gemini structured output + Zod validation | Implemented; **not executed against a live key (no key available)** | `server/src/gemini.ts`, `validate.ts` |
| Honest failure when AI is unavailable | Implemented + tested | 503 `AI_NOT_CONFIGURED`, `friendlyError` in client |
| Clearly labelled rule-based demo mode (no fake AI) | Implemented | `server/src/demo.ts`, DEMO banners in UI/export |
| Landing, workspace, new brief, analysis, questions, brief editor, strategy, approval, history, settings | Implemented | `client/src/pages/*` |
| Original visual identity (charcoal/ivory/electric blue/turquoise/lime, editorial typography) | Implemented | tokens in `client/src/index.css`, Space Grotesk / Inter / IBM Plex Mono |
| Motion with reduced-motion respect | Implemented | Framer Motion + `MotionConfig reducedMotion="user"` + CSS media query |
| Responsive desktop / mobile, no horizontal overflow | Verified at 1440px and 390px; tablet not separately inspected | manual browser check |
| Local Storage for drafts + versions (as PDF proposes) | Implemented | `client/src/lib/storage.ts` |
| Security: key server-side only, no secrets in client bundle | Implemented | key read only in `server/src/gemini.ts` |
| Design reference repos (UI UX Pro Max Skill, Oil UI, UX UI Agent Skills, 3D Animator Lite) | **Not inspected** (not needed for the chosen stack; no code copied) | — |

## 2. Acceptance tests — executed results

Automated: `npm test` → **22 tests, all pass** (17 server + 5 client).
Manual: full workflow walked through in the Local browser against `http://127.0.0.1:5173`.

| Test | How checked | Result |
| --- | --- | --- |
| A — Basic extraction | `validate.test.ts` + `api.test.ts` (demo extraction on sample message) + browser | PASS — 7 requirements, 6 findings, every anchor matches `originalMessage.slice(start,end)` |
| B — Evidence integrity | `validate.test.ts` (fabricated quote rejected, not repaired), `logic.test.ts` (fabricated answer quote never added), browser invalid-quote validation in add-requirement | PASS |
| C — Ambiguity | `validate.test.ts` (budget/deadline flagged; no dates or amounts invented) | PASS |
| D — Adaptive questions | `validate.test.ts` (linked confirm, vague stays UNRESOLVED, fake quote rejected, topic-scoped links), `api.test.ts` (no duplicate topic), browser (Speed vs. deadline + Budget answers; only r5 / r4 confirmed, unrelated reqs untouched) | PASS (bug found and fixed: linked requirements were not topic-scoped; regression test added) |
| E — Proposed strategy | `validate.test.ts` (misbehaving model's CONFIRMED forced to PROPOSED), `api.test.ts`, browser review | PASS — every strategy item state = PROPOSED |
| F — Human approval gate | `logic.test.ts` (`computeReadiness`, DRAFT export marker), browser (blocked without strategy; approved only via name + checkbox; revoke available) | PASS (approval state was observed in storage and UI after clicking) |
| G — Persistence | Browser reload / navigate away and back; project, answers, versions and approval remained | PASS (localStorage `briefready.db.v1`) |
| H — Export | `logic.test.ts` asserts all section headings, states, evidence with offsets, demo disclosure, pending question, approval record; browser “Copy Markdown” returned success message | PASS for content + copy; Download click was not verified as a saved file on disk |
| I — AI failure | `api.test.ts` (no key → 503 `AI_NOT_CONFIGURED`, no requirements returned); Settings/New brief show disabled AI option with explanation | PASS (server path). UI error banner for a running AI project was not exercised because AI cannot be selected without a key |
| J — Responsive | Browser at 1440×900 and 390×844: landing, workspace, project (review/history), settings; `scrollWidth <= innerWidth` checked on landing and project | PASS for desktop + phone; tablet not separately inspected |

## 3. Additional bugs found and fixed during QA

1. Server bound to an unrelated `PORT` environment variable (62633) instead of 8787 → changed to `BRIEFREADY_PORT` (default 8787).
2. Auto-extraction after creating a brief ran twice under React StrictMode (duplicate version) → added module-level guards; verified only one extraction version is created.
3. Demo question linked unrelated requirements (`Budget range` question confirmed “It should be quick.”) → linked requirements are now topic-scoped and the revision prefers the matching category; regression test added.
4. Scroll-reveal sections on the landing page were invisible until intersection (bad for full-page capture/print) → content is no longer opacity-gated; motion only moves it.
5. On confirming a previously hedged requirement, the old “wording is uncertain” note stayed → removed automatically on confirmation.
6. Markdown Q&A section now reads from saved answers (source of truth) instead of only answered questions.

## 4. Remaining limitations / not verified

- **Gemini AI path was never executed against a live model** (no `GEMINI_API_KEY` was available). Prompts, JSON parsing and validation are in place; live model behaviour is untested.
- Model IDs and API behaviour of `@google/genai` were not verified against a live endpoint.
- The PDF was not present, so its diagrams, tables and visual references were not compared.
- Design reference repositories in section 16 were not inspected.
- No tablet viewport check, no screen-reader run, no keyboard-only full pass (focus styles, skip link, labels and modal Escape handling are implemented but not exhaustively tested).
- Markdown download was not verified as a file on disk (copy path verified).
- Delete-all in Settings was not clicked in the browser (individual project delete was verified, including the verified-removal check).
- Strategy items can be removed and regenerated; per-item text editing of strategy items is not implemented (requirement text is editable).
- No backend persistence or multi-user sync: drafts are per browser, as the Round 1 proposal states.
- No authentication, rate limiting or security audit. No load test. No user interviews — user groups are working hypotheses.
- “BriefReady” is a working name; a brand conflict check is pending.

## 5. Proposed but not implemented (deliberately out of Round 1 scope)

- Server-side accounts, database storage and sharing with clients.
- Vercel deployment (the app builds and can be served by Express, but nothing was deployed).
- True 3D visuals (not needed; motion is CSS/Framer-based).
- Live AI model verification, prompt evaluation harness.

## 6. How to continue

```bash
npm install
cp .env.example .env   # add GEMINI_API_KEY to test AI mode
npm run dev            # http://127.0.0.1:5173
npm test               # automated checks
```

Next steps: run the AI path with a real key and compare extraction quality on several messages; inspect
at tablet width and with a screen reader; compare against the PDF once it is available in the workspace.
