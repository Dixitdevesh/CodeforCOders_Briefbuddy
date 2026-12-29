import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ConfirmDialog, ErrorNote, Notice, StateBadge } from '../components/ui';
import { EvidencePanel } from '../components/EvidencePanel';
import { snapshotOf, useStore } from '../store/ProjectsContext';
import { nowIso, uid } from '../lib/storage';
import { findAnchor } from '../lib/anchor';
import { applyEffects, deriveAnswerEffect } from '../lib/effects';
import { describeEffect } from '../lib/describe';
import { ApiError, runExtract, runQuestion, runRevise, runStrategy } from '../lib/api';
import type {
  BriefVersion,
  Category,
  ClientAnswer,
  Finding,
  InfoState,
  Project,
  ProjectSnapshot,
  Question,
  Requirement,
  Stage,
  Strategy,
} from '../lib/types';
import { CheckPanel, ExtractPanel, InputPanel } from './project/InputExtractCheck';
import { AskPanel, ReplyPanel } from './project/AskReply';
import { ReviewPanel } from './project/Review';
import { HistoryPanel } from './project/History';
import type { ActiveEvidence, AddRequirementInput, NoticeMessage, ProjectApi, RequirementPatch } from './project/types';

const STAGES: { id: Stage; n: string; label: string }[] = [
  { id: 'input', n: '01', label: 'Input' },
  { id: 'extract', n: '02', label: 'Extract' },
  { id: 'check', n: '03', label: 'Check' },
  { id: 'ask', n: '04', label: 'Ask' },
  { id: 'reply', n: '05', label: 'Reply' },
  { id: 'review', n: '06', label: 'Review' },
];

// Module-level guards survive React StrictMode remounts (refs may not),
// so auto-extraction and concurrent extraction runs cannot happen twice.
const autoStarted = new Set<string>();
const extractionInFlight = new Set<string>();

function commitChange(
  prev: Project,
  patch: Partial<Project>,
  kind: BriefVersion['kind'],
  label: string,
  summary: string[],
  activity?: string,
): Project {
  const now = nowIso();
  const next: Project = { ...prev, ...patch, updatedAt: now };
  const snapshot: ProjectSnapshot = snapshotOf(next);
  next.versions = [
    ...prev.versions,
    { id: uid('v'), number: prev.versions.length + 1, at: now, kind, label, summary, snapshot },
  ];
  if (activity) next.activity = [...prev.activity, { id: uid('a'), at: now, message: activity }];
  return next;
}

function nextReqId(reqs: Requirement[]): string {
  let max = 0;
  for (const r of reqs) {
    const m = /^r(\d+)$/.exec(r.id);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `r${max + 1}`;
}

function resetApprovalIfNeeded(prev: Project): Project['approval'] {
  return prev.approval.status === 'approved'
    ? { status: 'pending', note: 'Changed after approval: needs a new review.' }
    : prev.approval;
}

function friendlyError(e: unknown): string {
  if (e instanceof ApiError) {
    const aiCodes = ['AI_NOT_CONFIGURED', 'AI_FAILED', 'AI_TIMEOUT', 'AI_INVALID_JSON', 'AI_EMPTY', 'AI_INVALID_SHAPE'];
    if (aiCodes.includes(e.code)) {
      const hint =
        e.code === 'AI_NOT_CONFIGURED'
          ? 'Add GEMINI_API_KEY (see Settings), or switch this project to rule-based demo mode.'
          : 'You can try again, or switch this project to rule-based demo mode.';
      return `${e.message} Your input and saved data were not changed. ${hint}`;
    }
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong.';
}

export function ProjectPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { db, updateProject, removeProject, storageError } = useStore();
  const project = db.projects.find((p) => p.id === id) ?? null;

  const [view, setViewState] = useState<Stage>(project?.stage ?? 'input');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeMessage>(null);
  const [active, setActive] = useState<ActiveEvidence>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const busyRef = useRef(false);

  // Reset local UI when switching between projects.
  useEffect(() => {
    busyRef.current = false;
    setBusy(null);
    setError(null);
    setNotice(null);
    setActive(null);
    setDeleteError(null);
    const p = db.projects.find((x) => x.id === id);
    setViewState(p?.stage ?? 'input');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const begin = (key: string) => {
    busyRef.current = true;
    setBusy(key);
    setError(null);
    setNotice(null);
  };
  const end = () => {
    busyRef.current = false;
    setBusy(null);
  };

  const setView = (v: Stage) => {
    setViewState(v);
    if (project) updateProject(project.id, (prev) => ({ ...prev, stage: v }));
  };

  /* ---------------- actions ---------------- */

  const runExtraction = async () => {
    if (!project || busyRef.current) return;
    const pid = project.id;
    if (extractionInFlight.has(pid)) return;
    const mode = project.mode;
    const originalMessage = project.originalMessage;
    extractionInFlight.add(pid);
    begin('extract');
    try {
      const res = await runExtract({ originalMessage, mode });
      const now = nowIso();
      const requirements: Requirement[] = res.requirements.map((r) => ({
        id: r.id,
        text: r.text,
        category: r.category,
        confidence: r.confidence,
        state: r.state,
        status: 'open',
        evidence: r.evidence,
        evidenceSource: 'message',
        notes: r.notes,
        origin: res.mode,
        updatedAt: now,
      }));
      const findings: Finding[] = res.findings.map((f) => ({
        id: f.id,
        kind: f.kind,
        topic: f.topic,
        description: f.description,
        evidence: f.evidence,
        status: 'open',
        origin: res.mode,
      }));
      const summary = [
        `Engine: ${res.mode === 'demo' ? 'rule-based demo (no AI model)' : 'AI (Gemini), output validated by rules'}.`,
        `${requirements.length} requirements extracted, ${findings.length} issues found.`,
        res.rejected.length > 0
          ? `${res.rejected.length} item(s) rejected by evidence validation.`
          : 'All evidence anchors match the original message.',
      ];
      const saved = updateProject(pid, (prev) =>
        commitChange(
          prev,
          {
            extractionDone: true,
            requirements,
            findings,
            rejected: res.rejected,
            issues: res.issues.map((i) => i.message),
            questions: [],
            answers: [],
            strategy: null,
            approval: { status: 'pending' },
            stage: 'extract',
          },
          'extract',
          `Extraction (${res.mode === 'demo' ? 'rule-based demo' : 'AI'})`,
          summary,
          `Extraction ran in ${res.mode === 'demo' ? 'rule-based demo' : 'AI'} mode: ${requirements.length} requirements, ${findings.length} issues.`,
        ),
      );
      if (!saved.ok) {
        setError(saved.error ?? 'The extraction result could not be saved.');
        return;
      }
      setViewState('extract');
      setNotice(
        res.rejected.length > 0
          ? {
              tone: 'warn',
              text: `${res.rejected.length} item(s) were rejected because their quotation did not match the original message. Nothing was repaired or invented.`,
            }
          : {
              tone: 'good',
              text: `Extraction complete: ${requirements.length} requirements and ${findings.length} issues. Every kept requirement matches the original message exactly.`,
            },
      );
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      extractionInFlight.delete(pid);
      end();
    }
  };

  // Auto-run extraction after creating a brief (?run=1). Runs at most once per project.
  useEffect(() => {
    if (!project) return;
    if (searchParams.get('run') !== '1') return;
    if (project.extractionDone || autoStarted.has(project.id)) return;
    autoStarted.add(project.id);
    setSearchParams({}, { replace: true });
    void runExtraction();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, searchParams]);

  const setMode = (m: 'ai' | 'demo') => {
    if (!project) return;
    updateProject(project.id, (prev) => ({ ...prev, mode: m, updatedAt: nowIso() }));
  };

  const askNext = async () => {
    if (!project || busyRef.current) return;
    begin('question');
    try {
      const res = await runQuestion({
        originalMessage: project.originalMessage,
        requirements: project.requirements.map((r) => ({ id: r.id, text: r.text, category: r.category, state: r.state })),
        findings: project.findings
          .filter((f) => f.status === 'open')
          .map((f) => ({ id: f.id, topic: f.topic, kind: f.kind, description: f.description })),
        asked: project.questions.map((q) => ({ text: q.text, topic: q.topic })),
        mode: project.mode,
      });
      if (!res.question) {
        setNotice({ tone: 'info', text: res.note ?? 'Nothing to ask right now.' });
        return;
      }
      const q: Question = {
        id: uid('q'),
        text: res.question.text,
        topic: res.question.topic,
        why: res.question.why,
        requirementIds: res.question.requirementIds,
        findingIds: res.question.findingIds,
        status: 'pending',
        createdAt: nowIso(),
        origin: res.mode,
      };
      const saved = updateProject(project.id, (prev) => ({
        ...prev,
        questions: [...prev.questions, q],
        updatedAt: nowIso(),
        activity: [...prev.activity, { id: uid('a'), at: nowIso(), message: `Question prepared: ${q.topic}.` }],
      }));
      if (!saved.ok) setError(saved.error ?? 'The question could not be saved.');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      end();
    }
  };

  const submitAnswer = async (q: Question, text: string): Promise<boolean> => {
    if (!project || busyRef.current) return false;
    begin('answer');
    try {
      const res = await runRevise({
        question: { id: q.id, text: q.text, topic: q.topic, requirementIds: q.requirementIds, findingIds: q.findingIds },
        answer: text,
        requirements: project.requirements.map((r) => ({ id: r.id, text: r.text, category: r.category, state: r.state })),
        findings: project.findings.map((f) => ({ id: f.id, topic: f.topic, kind: f.kind, description: f.description })),
        mode: project.mode,
      });
      const now = nowIso();
      const answerId = uid('ans');
      const effect = deriveAnswerEffect(res.effects);
      const applied = applyEffects(
        { requirements: project.requirements, findings: project.findings },
        text,
        res.effects,
        answerId,
        now,
        res.mode,
      );
      const record: ClientAnswer = {
        id: answerId,
        questionId: q.id,
        questionText: q.text,
        topic: q.topic,
        text,
        answeredAt: now,
        effect,
        summary: res.summary,
        effects: res.effects,
        issues: res.issues.map((i) => i.message),
        mode: res.mode,
      };
      const summary = [
        `Q: ${q.text}`,
        `A: ${text}`,
        ...res.effects.map((e) => describeEffect(e, applied.requirements, applied.findings)),
        ...res.issues.map((i) => `Validation: ${i.message}`),
      ];
      const saved = updateProject(project.id, (prev) =>
        commitChange(
          prev,
          {
            requirements: applied.requirements,
            findings: applied.findings,
            questions: prev.questions.map((x) => (x.id === q.id ? { ...x, status: 'answered' as const, answerId } : x)),
            answers: [...prev.answers, record],
            approval: resetApprovalIfNeeded(prev),
          },
          'answer',
          `Answered: ${q.topic}`,
          summary,
          `Client answer recorded for “${q.topic}” → ${effect === 'confirms' ? 'CONFIRMED' : 'still UNRESOLVED'}.`,
        ),
      );
      if (!saved.ok) {
        setError(saved.error ?? 'The answer could not be saved.');
        return false;
      }
      setNotice({
        tone: effect === 'confirms' ? 'good' : 'warn',
        text: `${res.summary || 'Answer saved.'}${res.issues.length ? ` Validation: ${res.issues.map((i) => i.message).join(' ')}` : ''}`,
      });
      return true;
    } catch (e) {
      setError(friendlyError(e));
      return false;
    } finally {
      end();
    }
  };

  const skipQuestion = (q: Question) => {
    if (!project) return;
    updateProject(project.id, (prev) => ({
      ...prev,
      questions: prev.questions.map((x) => (x.id === q.id ? { ...x, status: 'skipped' as const } : x)),
      updatedAt: nowIso(),
      activity: [...prev.activity, { id: uid('a'), at: nowIso(), message: `Question skipped: ${q.topic}. It stays UNRESOLVED.` }],
    }));
    setNotice({ tone: 'warn', text: `Question skipped. “${q.topic}” stays UNRESOLVED in the brief.` });
  };

  const generateStrategy = async () => {
    if (!project || busyRef.current) return;
    begin('strategy');
    try {
      const res = await runStrategy({
        projectName: project.name,
        originalMessage: project.originalMessage,
        requirements: project.requirements.map((r) => ({ id: r.id, text: r.text, category: r.category, state: r.state })),
        findings: project.findings.map((f) => ({ id: f.id, topic: f.topic, kind: f.kind, description: f.description })),
        answers: project.answers.map((a) => ({ question: a.questionText, answer: a.text })),
        mode: project.mode,
      });
      if (!res.strategy) {
        setError(res.issues.map((i) => i.message).join(' ') || 'The strategy output was empty and was rejected.');
        return;
      }
      const st = res.strategy;
      const saved = updateProject(project.id, (prev) =>
        commitChange(
          prev,
          { strategy: st, approval: resetApprovalIfNeeded(prev) },
          'strategy',
          `Strategy proposed (${res.mode === 'demo' ? 'rule-based demo' : 'AI'})`,
          [
            `Proposed structure: ${st.structure.map((s) => s.name).join(', ') || 'none'}.`,
            `${st.features.length} features, ${st.technicalOptions.length} technical options, ${st.phases.length} phases, ${st.roadmap.length} roadmap steps, ${st.checklist.length} checklist items.`,
            'Every item is marked PROPOSED.',
          ],
          'Project strategy generated. All items are PROPOSED.',
        ),
      );
      if (!saved.ok) {
        setError(saved.error ?? 'The strategy could not be saved.');
        return;
      }
      setNotice({ tone: 'info', text: 'Strategy generated. Every item is marked PROPOSED until a person agrees to it.' });
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      end();
    }
  };

  const editRequirement = (rid: string, patch: RequirementPatch) => {
    if (!project) return;
    updateProject(project.id, (prev) => {
      const before = prev.requirements.find((r) => r.id === rid);
      if (!before) return prev;
      const after: Requirement = {
        ...before,
        ...patch,
        notes: patch.notes !== undefined ? patch.notes : before.notes,
        origin: 'user',
        updatedAt: nowIso(),
      };
      const changes: string[] = [];
      if (patch.text !== undefined && patch.text !== before.text) changes.push(`Text: “${before.text}” → “${patch.text}”`);
      if (patch.state !== undefined && patch.state !== before.state) changes.push(`State: ${before.state} → ${patch.state}`);
      if (patch.category !== undefined && patch.category !== before.category) changes.push(`Category: ${before.category} → ${patch.category}`);
      if (patch.notes !== undefined && patch.notes !== before.notes) changes.push('Reviewer note changed.');
      if (changes.length === 0) return prev;
      return commitChange(
        prev,
        {
          requirements: prev.requirements.map((r) => (r.id === rid ? after : r)),
          approval: resetApprovalIfNeeded(prev),
        },
        'edit',
        `Edited requirement ${rid.toUpperCase()}`,
        changes,
        `Requirement ${rid.toUpperCase()} edited by the reviewer.`,
      );
    });
    setNotice({ tone: 'info', text: 'Requirement updated. Its source quotation is unchanged.' });
  };

  const addRequirement = (input: AddRequirementInput): string | null => {
    if (!project) return 'No project is open.';
    const text = input.text.trim();
    if (!text) return 'Enter the requirement text.';
    const quote = input.quote.trim();
    let anchor: { quote: string; start: number; end: number } | null = null;
    if (quote) {
      anchor = findAnchor(project.originalMessage, quote);
      if (!anchor) {
        return 'That quotation does not appear in the original message exactly. Nothing was added.';
      }
    }
    const res = updateProject(project.id, (prev) => {
      const rid = nextReqId(prev.requirements);
      const req: Requirement = {
        id: rid,
        text,
        category: input.category as Category,
        confidence: anchor ? 'high' : 'medium',
        state: anchor ? 'CONFIRMED' : 'UNRESOLVED',
        status: 'open',
        evidence: anchor,
        evidenceSource: anchor ? 'message' : 'user',
        notes: input.notes.trim() || (anchor ? '' : 'Added by the reviewer without a source quotation.'),
        origin: 'user',
        updatedAt: nowIso(),
      };
      return commitChange(
        prev,
        { requirements: [...prev.requirements, req], approval: resetApprovalIfNeeded(prev) },
        'edit',
        `Added requirement ${rid.toUpperCase()}`,
        [
          `Text: ${text}`,
          `Evidence: ${anchor ? `“${anchor.quote}” (chars ${anchor.start}–${anchor.end})` : 'none (no quotation)'}`,
          `State: ${req.state}`,
        ],
        `Requirement ${rid.toUpperCase()} added by the reviewer.`,
      );
    });
    if (!res.ok) return res.error ?? 'The requirement could not be saved.';
    setNotice({ tone: 'info', text: 'Requirement added by the reviewer.' });
    return null;
  };

  const removeRequirement = (rid: string) => {
    if (!project) return;
    updateProject(project.id, (prev) => {
      const target = prev.requirements.find((r) => r.id === rid);
      if (!target) return prev;
      return commitChange(
        prev,
        {
          requirements: prev.requirements.filter((r) => r.id !== rid),
          questions: prev.questions.map((q) => ({ ...q, requirementIds: q.requirementIds.filter((x) => x !== rid) })),
          approval: resetApprovalIfNeeded(prev),
        },
        'edit',
        `Deleted requirement ${rid.toUpperCase()}`,
        [`Removed: “${target.text}”`, 'Links to questions were removed.'],
        `Requirement ${rid.toUpperCase()} deleted by the reviewer.`,
      );
    });
    if (active?.kind === 'requirement' && active.id === rid) setActive(null);
    setNotice({ tone: 'info', text: 'Requirement deleted. The previous state is kept in History.' });
  };

  const resolveFinding = (fid: string, note: string) => {
    if (!project) return;
    updateProject(project.id, (prev) => {
      const target = prev.findings.find((f) => f.id === fid);
      if (!target) return prev;
      return commitChange(
        prev,
        {
          findings: prev.findings.map((f) => (f.id === fid ? { ...f, status: 'resolved' as const, resolutionNote: note } : f)),
          approval: resetApprovalIfNeeded(prev),
        },
        'edit',
        `Resolved issue: ${target.topic}`,
        [`Marked resolved by the reviewer. Note: ${note}`],
        `Issue “${target.topic}” marked resolved by the reviewer.`,
      );
    });
    setNotice({ tone: 'info', text: 'Issue marked resolved with your note. It stays in the brief as a reviewer decision.' });
  };

  const approveBrief = (reviewerName: string, note: string): string | null => {
    if (!project) return 'No project is open.';
    if (!reviewerName.trim()) return 'Enter the name of the reviewer.';
    if (project.requirements.length === 0) return 'Cannot approve: no requirements exist yet.';
    if (!project.strategy) return 'Cannot approve: generate a strategy proposal first.';
    if (project.findings.some((f) => f.status === 'open' && f.kind === 'conflict')) {
      return 'Cannot approve: resolve the open conflicts first.';
    }
    const decidedAt = nowIso();
    const res = updateProject(project.id, (prev) =>
      commitChange(
        prev,
        {
          approval: { status: 'approved', decidedBy: reviewerName.trim(), decidedAt, note: note.trim() || undefined },
        },
        'approval',
        `Approved by ${reviewerName.trim()}`,
        [`Human approval recorded. ${note.trim() ? `Note: ${note.trim()}` : 'No note.'}`],
        `Brief approved by ${reviewerName.trim()}.`,
      ),
    );
    if (!res.ok) return res.error ?? 'The approval could not be saved.';
    setNotice({ tone: 'good', text: `Brief approved by ${reviewerName.trim()}. The approval is recorded in History and the export.` });
    return null;
  };

  const revokeApproval = () => {
    if (!project) return;
    updateProject(project.id, (prev) =>
      commitChange(
        prev,
        { approval: { status: 'pending', decidedBy: prev.approval.decidedBy, note: 'Approval revoked by the reviewer.' } },
        'approval',
        'Approval revoked',
        ['The brief is a draft again and needs a new review.'],
        'Approval revoked by the reviewer.',
      ),
    );
    setNotice({ tone: 'warn', text: 'Approval revoked. The brief is a draft until a person approves it again.' });
  };

  const editStrategy = (updater: (s: Strategy) => Strategy) => {
    if (!project) return;
    updateProject(project.id, (prev) => {
      if (!prev.strategy) return prev;
      const before = prev.strategy;
      const after = updater(before);
      const counts = (s: Strategy) =>
        `${s.structure.length}/${s.features.length}/${s.technicalOptions.length}/${s.phases.length}/${s.roadmap.length}/${s.checklist.length}`;
      if (counts(before) === counts(after)) return prev;
      return commitChange(
        prev,
        { strategy: after },
        'edit',
        'Strategy proposal edited',
        [
          `Item counts (pages/features/options/phases/roadmap/checklist): ${counts(before)} → ${counts(after)}.`,
          'All remaining items stay PROPOSED.',
        ],
        'Strategy proposal edited by the reviewer.',
      );
    });
  };

  const restoreVersion = (versionId: string) => {
    if (!project) return;
    updateProject(project.id, (prev) => {
      const v = prev.versions.find((x) => x.id === versionId);
      if (!v) return prev;
      const snap = v.snapshot;
      return commitChange(
        prev,
        {
          name: snap.name || prev.name,
          clientName: snap.clientName,
          originalMessage: snap.originalMessage,
          extractionDone: snap.extractionDone,
          requirements: snap.requirements,
          findings: snap.findings,
          questions: snap.questions,
          answers: snap.answers,
          strategy: snap.strategy,
          approval: snap.approval,
        },
        'restore',
        `Restored from v${v.number}`,
        [
          `Requirements: ${snap.requirements.length}, open issues: ${snap.findings.filter((f) => f.status === 'open').length}, answers: ${snap.answers.length}.`,
          `Strategy: ${snap.strategy ? 'present (PROPOSED)' : 'none'}. Approval: ${snap.approval.status.toUpperCase()}.`,
        ],
        `Version restored from v${v.number}.`,
      );
    });
  };

  const updateMeta = (patch: { name?: string; clientName?: string }) => {
    if (!project) return;
    updateProject(project.id, (prev) => ({ ...prev, ...patch, updatedAt: nowIso() }));
  };

  const openHistory = () => {
    setViewState('history');
  };

  /* ---------------- missing project ---------------- */

  if (!project) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
        <p className="mono-label">Project not found</p>
        <h1 className="mt-2 font-display text-3xl font-bold">This brief is not in this browser</h1>
        <p className="mt-3 text-sm text-ivory-dim">
          It may have been deleted, or it was saved in a different browser or profile. Briefs are stored only in this
          browser’s local storage.
        </p>
        <Link to="/workspace" className="btn btn-primary mt-6">
          Back to workspace
        </Link>
      </div>
    );
  }

  const api: ProjectApi = {
    busy,
    error,
    notice,
    active,
    setActive,
    setView,
    runExtraction,
    setMode,
    askNext,
    submitAnswer,
    skipQuestion,
    generateStrategy,
    editRequirement,
    addRequirement,
    removeRequirement,
    resolveFinding,
    approveBrief,
    revokeApproval,
    editStrategy,
    restoreVersion,
    updateMeta,
    openHistory,
  };

  const openFindings = project.findings.filter((f) => f.status === 'open').length;
  const pendingQ = project.questions.filter((q) => q.status === 'pending').length;
  const confirmedCount = project.requirements.filter((r) => r.state === 'CONFIRMED').length;
  const unresolvedCount = project.requirements.filter((r) => r.state === 'UNRESOLVED').length;
  const approved = project.approval.status === 'approved';

  const stageBadge = (stageId: Stage): string => {
    switch (stageId) {
      case 'input':
        return project.extractionDone ? 'saved' : 'message saved';
      case 'extract':
        return project.extractionDone ? `${project.requirements.length} reqs` : 'not run';
      case 'check':
        return project.extractionDone ? `${openFindings} open` : 'not run';
      case 'ask':
        return pendingQ > 0 ? `${pendingQ} pending` : project.questions.length > 0 ? `${project.questions.length} asked` : 'none yet';
      case 'reply':
        return `${project.answers.length} answers`;
      case 'review':
        return approved ? 'approved' : 'not approved';
      default:
        return '';
    }
  };

  const showSource = view === 'extract' || view === 'check' || view === 'ask';
  const showGlobalMessages = view !== 'ask' && view !== 'review';

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-5">
        <div className="min-w-0">
          <Link to="/workspace" className="font-mono text-[11px] uppercase tracking-widest text-muted hover:text-ivory">
            ← Workspace
          </Link>
          <h1 className="mt-2 break-words font-display text-3xl font-bold tracking-tight sm:text-4xl">{project.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`chip ${approved ? 'state-confirmed' : 'state-unresolved'}`}>
              {approved ? '✓ APPROVED' : '? DRAFT · NOT APPROVED'}
            </span>
            <span className={`chip ${project.mode === 'demo' ? 'text-lime border-lime/40' : 'text-turq border-turq/40'}`}>
              {project.mode === 'demo' ? 'DEMO · RULE-BASED' : 'AI · GEMINI'}
            </span>
            {project.clientName && <span className="chip">CLIENT · {project.clientName}</span>}
            {project.strategy && <StateBadge state="PROPOSED" title="A strategy has been proposed. It is not confirmed." />}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" onClick={openHistory}>
            History ({project.versions.length})
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
            Delete project
          </button>
        </div>
      </div>

      {project.mode === 'demo' && (
        <div className="mt-4">
          <Notice tone="warn">
            <strong>DEMO MODE · rule-based engine, no AI model.</strong> Requirements and proposals are derived from your text
            with keyword rules and fixed templates. Every output is labelled DEMO here and in the export.
          </Notice>
        </div>
      )}

      {storageError && (
        <div className="mt-4">
          <ErrorNote message={storageError} />
        </div>
      )}
      {deleteError && (
        <div className="mt-4">
          <ErrorNote message={deleteError} onDismiss={() => setDeleteError(null)} />
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-px border border-line-soft bg-line-soft sm:grid-cols-4">
        {[
          ['Confirmed', confirmedCount, 'text-turq'],
          ['Unresolved', unresolvedCount, 'text-lime'],
          ['Open issues', openFindings, openFindings > 0 ? 'text-amber' : 'text-turq'],
          ['Versions', project.versions.length, 'text-ivory'],
        ].map(([label, value, tone]) => (
          <div key={label} className="bg-ink-2 px-3 py-3 sm:px-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{label}</p>
            <p className={`mt-1 font-display text-2xl font-semibold ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Stage navigation */}
      <nav aria-label="Workflow stages" className="mt-6 overflow-x-auto pb-1">
        <ol className="flex min-w-max gap-px bg-line-soft">
          {STAGES.map((s) => {
            const isActive = view === s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setView(s.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex w-full min-w-[112px] flex-col items-start gap-0.5 px-3 py-2.5 text-left transition-colors ${
                    isActive ? 'bg-ink-3 shadow-[inset_0_-2px_0_0_#cff56a]' : 'bg-ink hover:bg-ink-2'
                  }`}
                >
                  <span className="font-mono text-[10px] text-turq">{s.n}</span>
                  <span className="font-display text-sm font-semibold text-ivory">{s.label}</span>
                  <span className="font-mono text-[10px] text-muted">{stageBadge(s.id)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {showGlobalMessages && error && (
        <div className="mt-4">
          <ErrorNote message={error} onDismiss={() => setError(null)} />
        </div>
      )}
      {showGlobalMessages && notice && (
        <div className="mt-4">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      {/* Stage content */}
      <div className={`mt-8 ${showSource ? 'grid gap-8 lg:grid-cols-12' : ''}`}>
        <div className={showSource ? 'min-w-0 lg:col-span-7 xl:col-span-8' : 'min-w-0'}>
          {view === 'input' && <InputPanel project={project} api={api} />}
          {view === 'extract' && <ExtractPanel project={project} api={api} />}
          {view === 'check' && <CheckPanel project={project} api={api} />}
          {view === 'ask' && <AskPanel project={project} api={api} />}
          {view === 'reply' && <ReplyPanel project={project} api={api} />}
          {view === 'review' && <ReviewPanel project={project} api={api} />}
          {view === 'history' && <HistoryPanel project={project} api={api} />}

          {showSource && (
            <details className="panel mt-6 p-4 lg:hidden">
              <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-widest text-turq">
                Original message and evidence
              </summary>
              <div className="mt-3">
                <EvidencePanel
                  originalMessage={project.originalMessage}
                  requirements={project.requirements}
                  findings={project.findings}
                  active={active}
                />
              </div>
            </details>
          )}
        </div>

        {showSource && (
          <aside className="hidden lg:col-span-5 lg:block xl:col-span-4">
            <div className="panel p-5 lg:sticky lg:top-24">
              <div className="flex items-center justify-between gap-2">
                <p className="mono-label">Source message</p>
                <span className="font-mono text-[10px] text-muted">{project.originalMessage.length} chars</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                Kept verbatim. Blue = requirement evidence. Dotted lime = issue evidence. Active evidence is solid lime.
              </p>
              <div className="mt-4">
                <EvidencePanel
                  originalMessage={project.originalMessage}
                  requirements={project.requirements}
                  findings={project.findings}
                  active={active}
                  onSelectRequirement={(reqId) => {
                    setActive({ kind: 'requirement', id: reqId });
                    setView('extract');
                  }}
                />
              </div>
              {active && (
                <button
                  type="button"
                  className="link-blue mt-4 font-mono text-[10.5px] uppercase tracking-widest"
                  onClick={() => setActive(null)}
                >
                  Clear highlight
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this project?"
        confirmLabel="Delete project"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          const name = project.name;
          const res = removeProject(project.id);
          setConfirmDelete(false);
          if (res.ok) navigate('/workspace');
          else setDeleteError(`${res.error ?? 'Delete failed.'} “${name}” is still saved.`);
        }}
      >
        <p>
          “{project.name}” and all of its requirements, evidence, answers, strategy proposals and {project.versions.length}{' '}
          version snapshots will be removed from this browser. This cannot be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}

export type { InfoState };
