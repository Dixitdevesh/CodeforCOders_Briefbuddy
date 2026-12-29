import type { RawExtraction } from './schemas.js';
import type {
  Category,
  Effect,
  Finding,
  FindingKind,
  QuestionProposal,
  Requirement,
  Strategy,
} from './demo-types.js';
import type { RawStrategyInputShape } from './demo-types.js';

/**
 * Rule-based engine used ONLY in explicitly labelled demo mode.
 * It is deterministic: it reads the user's own text with keyword rules and
 * templates. It is not an AI model and it never invents client facts.
 */

export type Span = { text: string; start: number; end: number };

export function splitSentences(text: string): Span[] {
  const out: Span[] = [];
  const re = /[^.!?]+[.!?]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const lead = raw.indexOf(trimmed);
    const start = m.index + lead;
    out.push({ text: trimmed, start, end: start + trimmed.length });
  }
  return out;
}

const RULES: { category: Category; patterns: RegExp[] }[] = [
  {
    category: 'payment',
    patterns: [/\bpayment\b/i, /\bdeposit\b/i, /\binvoice\b/i, /\bpay\b/i, /\binstal?ments?\b/i],
  },
  {
    category: 'budget',
    patterns: [/\bbudget\b/i, /\bprice\b/i, /\bcost\b/i, /\bspend\b/i, /\bquote\b/i, /[£$€]\s?\d/],
  },
  {
    category: 'timeline',
    patterns: [
      /\bdeadline\b/i,
      /\blaunch\b/i,
      /\bgo[- ]live\b/i,
      /\blive\b/i,
      /\btbc\b/i,
      /\basap\b/i,
      /\burgent/i,
      /\bquick\b/i,
      /\bsoon\b/i,
      /\bweek\b/i,
      /\bmonth\b/i,
      /\bdate\b/i,
    ],
  },
  {
    category: 'deliverables',
    patterns: [/\bpages?\b/i, /\bwebsite\b/i, /\bweb site\b/i, /\bsite\b/i, /\bapp\b/i, /\blogo\b/i, /\blanding\b/i],
  },
  {
    category: 'process',
    patterns: [/\bstart\b/i, /\bkick[- ]?off\b/i, /\bmeeting\b/i, /\bcall\b/i, /\bfeedback\b/i, /\breview\b/i],
  },
  {
    category: 'scope',
    patterns: [/\bneed\b/i, /\bwant\b/i, /\binclude\b/i, /\bfeature/i, /\bbuild\b/i, /\bcreate\b/i, /\bredesign/i, /\bintegrat/i, /\bshop\b/i, /\bbooking\b/i, /\bstudio\b/i],
  },
];

const HEDGE_RE =
  /\b(probably|maybe|roughly|around|flexible|flexible-ish|tbc|tbd|later|sort of|kind of|not sure|unknown|we'?ll see|soon|quick|something like|approx\.?|approximately|-ish)\b|[?]\s*$|\w+-ish\b/i;
const ABOUT_US_RE = /\babout us\b/gi;

function classify(sentence: string): Category | null {
  for (const rule of RULES) {
    if (rule.patterns.some((p) => p.test(sentence))) return rule.category;
  }
  return null;
}

function isHedged(sentence: string): boolean {
  return HEDGE_RE.test(sentence.replace(ABOUT_US_RE, 'about_us'));
}

export function demoExtract(originalMessage: string): RawExtraction {
  const spans = splitSentences(originalMessage);
  const requirements: RawExtraction['requirements'] = [];

  for (const span of spans) {
    const category = classify(span.text);
    if (!category) continue;
    const hedged = isHedged(span.text);
    requirements.push({
      text: span.text,
      quote: span.text,
      category,
      confidence: hedged ? 'medium' : 'high',
      state: hedged ? 'UNRESOLVED' : 'CONFIRMED',
      notes: hedged ? 'The wording is uncertain. Do not treat this as confirmed.' : '',
    });
  }

  const has = (re: RegExp) => re.test(originalMessage);
  const findSpan = (re: RegExp) => spans.find((s) => re.test(s.text));
  const findings: RawExtraction['findings'] = [];

  const budgetSpan = findSpan(/\bbudget\b|\bprice\b|\bcost\b|\bspend\b|[£$€]\s?\d/i);
  if (!budgetSpan) {
    findings.push({
      kind: 'missing',
      topic: 'Budget',
      description: 'No budget or budget range is stated in the message.',
    });
  } else if (isHedged(budgetSpan.text) || !/\d/.test(budgetSpan.text)) {
    findings.push({
      kind: 'ambiguous',
      topic: 'Budget range',
      description: 'The budget wording is not a number or range. Scope cannot be planned against it.',
      quote: budgetSpan.text,
    });
  }

  const scheduleSpan = findSpan(/\bdeadline\b|\blaunch\b|\bgo[- ]live\b|\blive\b|\bdate\b|\btbc\b/i);
  const quickSpan = findSpan(/\bquick\b|\basap\b|\burgent\b|\bsoon\b/i);
  if (!scheduleSpan) {
    if (quickSpan) {
      findings.push({
        kind: 'vague',
        topic: 'Timeline expectation',
        description: 'The client asks for speed but gives no date. The word used is not defined.',
        quote: quickSpan.text,
      });
    } else {
      findings.push({ kind: 'missing', topic: 'Deadline', description: 'No deadline or launch date is stated.' });
    }
  } else if (/tbc|to be confirmed|unknown|pending|not sure|no date/i.test(scheduleSpan.text) || !/\d/.test(scheduleSpan.text)) {
    findings.push({
      kind: 'ambiguous',
      topic: 'Deadline',
      description: 'The launch timing is undated or marked TBC. Do not invent a date.',
      quote: scheduleSpan.text,
    });
  }
  if (quickSpan && scheduleSpan && /tbc|to be confirmed|unknown|pending/i.test(scheduleSpan.text)) {
    findings.push({
      kind: 'conflict',
      topic: 'Speed vs. deadline',
      description: 'The client expects a quick delivery but gives no fixed date. These two statements pull in different directions.',
      quote: quickSpan.text,
    });
  }
  if (quickSpan && !findings.some((f) => f.topic === 'Timeline expectation')) {
    findings.push({
      kind: 'vague',
      topic: 'Timeline expectation',
      description: 'The word used for speed is not defined. Confirm what it means in weeks or a date.',
      quote: quickSpan.text,
    });
  }

  const paymentSpan = findSpan(/\bpayment\b|\bpay\b|\bdeposit\b|\binvoice\b/i);
  if (!paymentSpan) {
    findings.push({ kind: 'missing', topic: 'Payment terms', description: 'No payment schedule is stated.' });
  } else if (/later|after|later on|once|when|tbd|tbc/i.test(paymentSpan.text) || !/\d/.test(paymentSpan.text)) {
    findings.push({
      kind: 'ambiguous',
      topic: 'Payment timing',
      description: 'Payment timing is left open. Deposit and milestone terms are not defined.',
      quote: paymentSpan.text,
    });
  }

  const pagesSpan = findSpan(/\bpages?\b/i);
  if (pagesSpan && (/\d+\s*(or\s*\d+\s*)?pages?/i.test(pagesSpan.text) || isHedged(pagesSpan.text))) {
    findings.push({
      kind: 'ambiguous',
      topic: 'Number of pages',
      description: 'The page count is a guess, not a fixed number. Scope is unclear.',
      quote: pagesSpan.text,
    });
  } else if (!findSpan(/\bpages?\b|\bwebsite\b|\bsite\b|\bapp\b/i)) {
    findings.push({ kind: 'missing', topic: 'Deliverables', description: 'No concrete deliverable is named.' });
  }

  if (!has(/\baudience\b|\bvisitors?\b|\bcustomers?\b|\bclients?\b|\busers?\b|\btarget\b|\bfor (our|my)\b/i)) {
    findings.push({
      kind: 'missing',
      topic: 'Target audience',
      description: 'The message does not say who the website is for or what a visitor should do.',
    });
  }

  return { requirements, findings };
}

/* ---------------- Questions ---------------- */

export type DemoQuestionContext = {
  originalMessage: string;
  requirements: { id: string; text: string; category: string; state: string }[];
  findings: { id: string; topic: string; kind: string; description: string }[];
  asked: { text: string; topic: string }[];
};

const TOPIC_PRIORITY = [
  'Speed vs. deadline',
  'Budget range',
  'Budget',
  'Number of pages',
  'Deadline',
  'Timeline expectation',
  'Payment timing',
  'Payment terms',
  'Deliverables',
  'Target audience',
];

type QuestionTemplate = { text: string; why: string; category: Category };

const TEMPLATES: Record<string, QuestionTemplate> = {
  'Budget range': {
    text: 'What budget range has the client set, and is it a fixed cap or a guide?',
    why: 'The budget wording is vague, so no one can plan scope or hours against it.',
    category: 'budget',
  },
  Budget: {
    text: 'What budget range does the client have in mind for this project?',
    why: 'No budget is stated in the message.',
    category: 'budget',
  },
  'Number of pages': {
    text: 'How many pages does the site need, and is that number fixed?',
    why: 'The page count is a rough guess in the message, so the scope is unclear.',
    category: 'deliverables',
  },
  Deadline: {
    text: 'What is the launch date, and is it fixed or a target?',
    why: 'The deadline is undated or marked TBC, so a schedule cannot be promised yet.',
    category: 'timeline',
  },
  'Timeline expectation': {
    text: 'What does the requested speed mean in practice: a date, or a number of weeks?',
    why: 'The word for speed is not defined, so delivery expectations cannot be checked.',
    category: 'timeline',
  },
  'Speed vs. deadline': {
    text: 'The client wants it quick but gives no date. Which delivery date should the plan use?',
    why: '"Quick" and the undated launch pull in different directions.',
    category: 'timeline',
  },
  'Payment timing': {
    text: 'When will payment happen: a deposit, milestones, or on delivery?',
    why: 'Payment is left open, so cash flow and commitment are unknown.',
    category: 'payment',
  },
  'Payment terms': {
    text: 'What payment schedule does the client expect?',
    why: 'No payment schedule is stated in the message.',
    category: 'payment',
  },
  Deliverables: {
    text: 'What exactly should be delivered at the end of the project?',
    why: 'The message names no concrete deliverable.',
    category: 'deliverables',
  },
  'Target audience': {
    text: 'Who is the website for, and what should a visitor do on it?',
    why: 'The message does not name the audience or a goal.',
    category: 'scope',
  },
};

const TOPIC_REQ_RE: Record<string, RegExp> = {
  'Budget range': /budget|price|cost/i,
  Budget: /budget|price|cost/i,
  'Number of pages': /pages?/i,
  Deadline: /deadline|launch|live|date|tbc/i,
  'Timeline expectation': /quick|soon|asap|urgent/i,
  'Speed vs. deadline': /deadline|launch|live|date|tbc/i,
  'Payment timing': /payment|pay|deposit|invoice/i,
  'Payment terms': /payment|pay|deposit|invoice/i,
  Deliverables: /website|site|pages?|app/i,
  'Target audience': /audience|visitors?|customers?/i,
};

export function demoNextQuestion(ctx: DemoQuestionContext): QuestionProposal | null {
  const covered = new Set(ctx.asked.map((a) => a.topic));
  const open = ctx.findings.filter((f) => !covered.has(f.topic));
  if (open.length === 0) return null;
  const ranked = [...open].sort((a, b) => {
    const ai = TOPIC_PRIORITY.indexOf(a.topic);
    const bi = TOPIC_PRIORITY.indexOf(b.topic);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
  const finding = ranked[0];
  const tpl = TEMPLATES[finding.topic] ?? {
    text: `Can the client clarify this point: ${finding.topic}?`,
    why: finding.description,
    category: 'other' as Category,
  };
  // Link only requirements that belong to the question's topic, so an answer
  // about one gap can never confirm an unrelated requirement.
  const topicRe = TOPIC_REQ_RE[finding.topic];
  const sameTopic = ctx.requirements.filter((r) => r.category === tpl.category && (!topicRe || topicRe.test(r.text)));
  const unresolvedSameTopic = sameTopic.filter((r) => r.state === 'UNRESOLVED');
  const linkedReqs = (unresolvedSameTopic.length > 0 ? unresolvedSameTopic : sameTopic)
    .slice(0, 2)
    .map((r) => r.id);
  return {
    text: tpl.text,
    topic: finding.topic,
    why: tpl.why,
    requirementIds: linkedReqs,
    findingIds: [finding.id],
  };
}

/* ---------------- Revision (answers) ---------------- */

export type DemoReviseInput = {
  question: { id: string; text: string; topic: string; requirementIds: string[]; findingIds: string[] };
  answer: string;
  requirements: { id: string; text: string; category: string; state: string }[];
  findings: { id: string; topic: string; kind: string; description: string }[];
};

const VAGUE_RE =
  /\b(not sure|unsure|no idea|dunno|tbd|tbc|to be confirmed|to be decided|later|somewhere|flexible|depends|maybe|we'?ll see|unknown|haven'?t decided|not decided|whatever)\b/i;

function concreteForTopic(topic: string, answer: string): boolean {
  if (VAGUE_RE.test(answer)) return false;
  const a = answer.trim();
  if (a.length < 2) return false;
  if (/budget/i.test(topic)) return /[£$€]\s?\d|\b\d[\d,.]*\s?(k|thousand|eur|usd|gbp)?\b/i.test(a);
  if (/deadline/i.test(topic))
    return /\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|end of|next week|this week/i.test(a);
  if (/pages/i.test(topic)) return /\d/.test(a);
  if (/payment/i.test(topic))
    return /deposit|milestone|on delivery|upfront|up front|in advance|upon|%|percent|days|week/i.test(a);
  return a.length >= 12 || /\d/.test(a);
}

const TOPIC_CATEGORY: Record<string, Category> = {
  'Budget range': 'budget',
  Budget: 'budget',
  'Number of pages': 'deliverables',
  Deadline: 'timeline',
  'Timeline expectation': 'timeline',
  'Speed vs. deadline': 'timeline',
  'Payment timing': 'payment',
  'Payment terms': 'payment',
  Deliverables: 'deliverables',
  'Target audience': 'scope',
};

export function demoRevise(input: DemoReviseInput): { effects: Effect[]; summary: string } {
  const { question, answer } = input;
  const topic = question.topic;
  const concrete = concreteForTopic(topic, answer);
  const category = TOPIC_CATEGORY[topic] ?? 'other';
  const linkedReq =
    question.requirementIds.find((id) => input.requirements.some((r) => r.id === id && r.category === category)) ??
    question.requirementIds.find((id) => input.requirements.some((r) => r.id === id));
  const linkedFinding = question.findingIds.find((id) => input.findings.some((f) => f.id === id));
  const effects: Effect[] = [];

  if (concrete) {
    if (linkedReq) {
      effects.push({
        type: 'update-requirement',
        requirementId: linkedReq,
        state: 'CONFIRMED',
        note: `Client confirmed the ${topic.toLowerCase()}: "${answer.trim()}"`,
        confidence: 'high',
      });
    }
    effects.push({
      type: 'add-requirement',
      text: `${topic}: ${answer.trim()}`,
      quote: answer.trim().slice(0, Math.min(answer.trim().length, 400)),
      category,
      confidence: 'high',
      state: 'CONFIRMED',
      note: 'Added from a client answer.',
    });
    if (linkedFinding) {
      effects.push({ type: 'resolve-finding', findingId: linkedFinding, state: 'CONFIRMED', note: 'Resolved by client answer.' });
    }
    return {
      effects,
      summary: `The client gave a concrete answer about ${topic.toLowerCase()}. The linked requirement is now CONFIRMED.`,
    };
  }

  effects.push({
    type: 'keep-unresolved',
    requirementId: linkedReq,
    findingId: linkedFinding,
    state: 'UNRESOLVED',
    note: `Client reply did not give a concrete answer: "${answer.trim().slice(0, 200)}"`,
  });
  return {
    effects,
    summary: `The answer about ${topic.toLowerCase()} is still not concrete. The requirement stays UNRESOLVED.`,
  };
}

/* ---------------- Strategy ---------------- */

type StrategyInput = {
  projectName: string;
  requirements: { text: string; category: string; state: string }[];
  findings: { topic: string; kind: string }[];
  answersCount: number;
};

export function demoStrategy(input: StrategyInput): RawStrategyInputShape {
  const allText = input.requirements.map((r) => r.text).join(' ');
  const confirmedText = input.requirements
    .filter((r) => r.state === 'CONFIRMED')
    .map((r) => r.text)
    .join(' ');
  const countMatch = `${confirmedText} ${allText}`.match(/\b(\d+)\s*(?:or\s*\d+\s*)?pages?/i);
  const pageTarget = Math.min(8, Math.max(4, countMatch ? parseInt(countMatch[1], 10) : 6));
  const isShop = /\bshop\b|e-?commerce|store|product/i.test(allText);
  const isBooking = /\bbook|appointment|reserv/i.test(allText);
  const productWord = /\bstudi|\bagency|\bconsult|\bfreelanc/i.test(allText) ? 'services' : 'offers';

  const core: { name: string; purpose: string }[] = [
    { name: 'Home', purpose: 'State who the studio serves and the main call to action.' },
    { name: isShop ? 'Shop' : isBooking ? 'Book a session' : 'Services', purpose: isShop ? 'List products with prices and a simple cart path.' : isBooking ? 'Show availability and take a booking request.' : `Explain the ${productWord} with proof and a clear next step.` },
    { name: 'About', purpose: 'Introduce the people behind the studio and build trust.' },
    { name: 'Work', purpose: 'Show selected work or case studies (content to be supplied).' },
    { name: 'Contact', purpose: 'Simple form with the right contact details and response promise.' },
    { name: 'FAQ', purpose: 'Answer common questions to reduce repetitive messages.' },
    { name: 'Journal', purpose: 'Optional articles for search visibility.' },
    { name: 'Privacy', purpose: 'Privacy policy and cookie notice.' },
  ];
  const structure = core.slice(0, pageTarget);

  const features = [
    { name: 'Responsive layout', description: 'Every page works on phone, tablet and desktop.' },
    { name: 'Contact form with spam protection', description: 'Sends enquiries to the client inbox.' },
    { name: 'Editable content', description: 'The client can edit text and images without a developer.' },
    { name: 'Basic SEO setup', description: 'Titles, descriptions, sitemap and share previews.' },
    { name: 'Privacy-friendly analytics', description: 'Measures visits without personal tracking.' },
  ];
  if (isBooking) features.push({ name: 'Booking request flow', description: 'Collects preferred dates and details for manual confirmation.' });
  if (isShop) features.push({ name: 'Product listings and cart', description: 'Small catalogue with checkout through a hosted payment provider.' });

  return {
    structure,
    features,
    technicalOptions: [
      {
        option: 'Static site with a headless content editor',
        rationale: 'Fast pages, low hosting cost, simple editing for a small brochure site.',
        tradeoffs: 'Custom booking or shop flows need an extra service.',
      },
      {
        option: 'WordPress with a light custom theme',
        rationale: 'Familiar editing for the client and many plugins for bookings and shops.',
        tradeoffs: 'Needs ongoing updates and hosting care.',
      },
      {
        option: 'Small web app framework (e.g. Next.js) with hosted CMS',
        rationale: 'Best if interactive features are likely to grow.',
        tradeoffs: 'Higher build and maintenance cost than the content needs today.',
      },
    ],
    phases: [
      { name: '01 Discovery and content', duration: '1 week (suggested)', deliverables: ['Agreed sitemap', 'Content checklist', 'Open questions closed'] },
      { name: '02 Design', duration: '1-2 weeks (suggested)', deliverables: ['Home page direction', 'Two key page layouts', 'Feedback round'] },
      { name: '03 Build', duration: '2-3 weeks (suggested)', deliverables: ['All pages built', 'Content entered', 'Contact form tested'] },
      { name: '04 Launch', duration: '2-3 days (suggested)', deliverables: ['Domain connected', 'Basic checks passed', 'Handover notes'] },
    ],
    roadmap: [
      { milestone: 'Kick-off and brief sign-off', timeframe: 'Week 1 (suggested)', outcome: 'Everyone agrees on scope, budget and dates.' },
      { milestone: 'Design sign-off', timeframe: 'Week 2-3 (suggested)', outcome: 'Layouts approved before build starts.' },
      { milestone: 'Build complete', timeframe: 'Week 4-5 (suggested)', outcome: 'Site ready for review on a staging link.' },
      { milestone: 'Launch', timeframe: 'Week 6 (suggested)', outcome: 'Site live; checklist complete.' },
    ],
    checklist: [
      { item: 'Close all open questions with the client in writing.' },
      { item: 'Confirm budget range and payment schedule.' },
      { item: 'Confirm delivery date.' },
      { item: 'Collect logo, photos and page text.' },
      { item: 'Agree the sitemap and feature list.' },
      { item: 'Agree who gives final approval.' },
      { item: 'Review and approve the final brief before work starts.' },
    ],
  };
}

export type { Finding, FindingKind, Requirement, Strategy };
