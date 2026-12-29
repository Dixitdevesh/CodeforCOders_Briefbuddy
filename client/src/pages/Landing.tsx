import { Link } from 'react-router-dom';
import { motion, useScroll, useSpring } from 'framer-motion';
import { SectionLabel } from '../components/ui';

const SAMPLE = `Hi! We need a website for our new studio. It should be quick. Probably 5 or 6 pages? Budget is flexible-ish. We need it live before the launch, date TBC. We can sort payment later. Can you start this week?`;

// Content is always visible (opacity is never gated on scroll), so it stays readable
// even if the viewport observer does not fire. Scroll only adds a short rise.
const fade = {
  initial: { y: 16 },
  whileInView: { y: 0 },
  viewport: { once: true, amount: 0.15 },
  transition: { duration: 0.45 },
};

const STAGES = [
  { n: '01', name: 'Input', text: 'Paste the client message. It is kept exactly as written.' },
  { n: '02', name: 'Extract', text: 'Each requirement is linked to the exact words that support it.' },
  { n: '03', name: 'Check', text: 'Missing facts, vague words and conflicts are made visible.' },
  { n: '04', name: 'Ask', text: 'One useful question at a time. No repeats.' },
  { n: '05', name: 'Reply', text: 'Answers update the brief. The history of changes stays.' },
  { n: '06', name: 'Review', text: 'Strategy, roadmap and checklist — marked PROPOSED until a person approves.' },
];

const FEATURES = [
  {
    n: 'A',
    title: 'Smart Requirement Intelligence',
    lead: 'Every requirement carries its own receipt.',
    body: 'BriefReady extracts requirements and links each one to the exact quotation in the original message. If a quotation does not match, it is rejected. Nothing is repaired with invented words.',
    points: ['Exact character offsets', 'Confidence and category', 'Edit and re-check at any time'],
  },
  {
    n: 'B',
    title: 'Adaptive Client Question Engine',
    lead: 'One question. Then the next one.',
    body: 'Questions are generated from real gaps in the message, not from a fixed script. Each answer updates only the linked items and leaves the rest of the brief intact.',
    points: ['No duplicate questions', 'Linked to the gap it solves', 'Every answer saved with its effect'],
  },
  {
    n: 'C',
    title: 'AI Project Strategy Generator',
    lead: 'A plan you can argue with.',
    body: 'Structure, features, technical options, phases, roadmap and checklist are proposed from the confirmed facts. Every item stays marked PROPOSED until a person decides.',
    points: ['Structure and features', 'Options with honest tradeoffs', 'Roadmap and final checklist'],
  },
];

const STATES = [
  {
    state: 'CONFIRMED',
    symbol: '✓',
    cls: 'state-confirmed',
    text: 'Supported directly by the original message or an explicit client answer. Example: “We need a website for our new studio.”',
  },
  {
    state: 'PROPOSED',
    symbol: '◇',
    cls: 'state-proposed',
    text: 'A suggestion from AI or a template: features, options, timelines. Never silently promoted to confirmed.',
  },
  {
    state: 'UNRESOLVED',
    symbol: '?',
    cls: 'state-unresolved',
    text: 'Still needs a human answer or decision. Example: “Budget is flexible-ish.” BriefReady flags it and does not invent a number.',
  },
];

function AnnotatedSample() {
  return (
    <div className="relative">
      <div className="absolute -left-3 top-8 hidden h-[calc(100%-4rem)] w-px bg-blue sm:block" aria-hidden="true" />
      <div className="panel-raised relative p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <span className="mono-label">Incoming client message</span>
          <span className="font-mono text-[10px] text-muted">verbatim · offsets tracked</span>
        </div>
        <p className="mt-4 whitespace-pre-wrap font-display text-[16px] leading-[1.8] text-ivory">
          Hi!{' '}
          <span className="border-b-2 border-blue bg-blue/20 px-0.5">We need a website for our new studio.</span> It should be{' '}
          <span className="bg-lime/15 px-0.5 text-lime underline decoration-lime/60 decoration-dotted decoration-2 underline-offset-4">quick</span>.{' '}
          <span className="bg-lime/15 px-0.5 text-lime underline decoration-lime/60 decoration-dotted decoration-2 underline-offset-4">Probably 5 or 6 pages?</span>{' '}
          <span className="bg-lime/15 px-0.5 text-lime underline decoration-lime/60 decoration-dotted decoration-2 underline-offset-4">Budget is flexible-ish.</span>{' '}
          <span className="border-b-2 border-blue bg-blue/20 px-0.5">We need it live before the launch, date TBC.</span>{' '}
          <span className="bg-lime/15 px-0.5 text-lime underline decoration-lime/60 decoration-dotted decoration-2 underline-offset-4">We can sort payment later.</span>{' '}
          <span className="border-b-2 border-blue bg-blue/20 px-0.5">Can you start this week?</span>
        </p>
      </div>
      <motion.div
        className="panel relative ml-4 mt-3 w-[calc(100%-1rem)] p-4 sm:ml-10"
        initial={{ y: 10 }}
        whileInView={{ y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 0.15, duration: 0.5 }}
      >
        <span className="absolute -top-2 left-6 h-4 w-px bg-blue" aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip state-confirmed">✓ CONFIRMED</span>
          <span className="font-mono text-[11px] text-ivory-dim">R1 · deliverables</span>
        </div>
        <p className="mt-2 text-sm text-ivory">“We need a website for our new studio.”</p>
        <p className="mt-1 font-mono text-[10.5px] text-muted">evidence · chars 4–42 · matches source</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
          <span className="chip state-unresolved">? UNRESOLVED</span>
          <span className="font-mono text-[11px] text-ivory-dim">Budget range</span>
          <span className="text-xs text-muted">— flagged, not guessed</span>
        </div>
      </motion.div>
    </div>
  );
}

export function Landing() {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.2 });

  return (
    <div>
      <motion.div
        className="fixed left-0 right-0 top-0 z-50 h-px origin-left bg-lime"
        style={{ scaleX: progress }}
        aria-hidden="true"
      />
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line-soft">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          aria-hidden="true"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
            backgroundSize: '72px 72px',
            maskImage: 'radial-gradient(ellipse at 70% 20%, black, transparent 75%)',
          }}
        />
        <div className="ambient-orb pointer-events-none absolute -right-40 -top-44 hidden opacity-80 lg:block" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1400px] gap-10 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:pb-24 lg:pt-20">
          <motion.div className="lg:col-span-7" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <SectionLabel index="Round 1">Project direction, before the first paid hour</SectionLabel>
            <h1 className="mt-5 font-display text-[42px] font-bold leading-[0.98] tracking-[-0.03em] text-ivory sm:text-6xl lg:text-[82px]">
              A short message
              <br />
              hides a whole
              <br />
              <span className="text-transparent" style={{ WebkitTextStroke: '1.5px #cff56a' }}>
                project.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-ivory-dim sm:text-lg">
              BriefReady turns vague client requests into clear project direction: structured requirements, linked evidence,
              visible ambiguity, useful questions and an editable brief. <span className="text-ivory">The AI can draft. A person must approve.</span>
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/new" className="btn btn-primary px-6 py-3 text-[13px]">
                Start a brief <span aria-hidden="true">→</span>
              </Link>
              <Link to="/workspace" className="btn btn-ghost px-6 py-3 text-[13px]">
                Open workspace
              </Link>
            </div>
            <p className="mt-4 font-mono text-[11px] text-muted">No account needed. Drafts stay in this browser.</p>
            <div className="mt-10 grid max-w-xl grid-cols-3 border-y border-line-soft py-3">
              {[
                ['01', 'source message'],
                ['02', 'evidence anchors'],
                ['03', 'human approval'],
              ].map(([n, label]) => (
                <div key={label} className="border-r border-line-soft px-3 first:pl-0 last:border-0">
                  <p className="font-mono text-[10px] text-turq">{n}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.12em] text-ivory-dim">{label}</p>
                </div>
              ))}
            </div>
          </motion.div>
          <motion.div
            className="lg:col-span-5 lg:pl-4 lg:pt-10"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
          >
            <AnnotatedSample />
          </motion.div>
        </div>
      </section>

      {/* Workflow */}
      <section className="border-b border-line-soft px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-[1400px]">
          <SectionLabel>One route through the fog</SectionLabel>
          <h2 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Input → Extract → Check → Ask → Reply → Review
          </h2>
          <div className="mt-10 grid gap-px bg-line-soft sm:grid-cols-2 lg:grid-cols-6">
            {STAGES.map((s, i) => (
              <motion.div
                key={s.n}
                className="group relative bg-ink p-5 transition-colors hover:bg-ink-2"
                {...fade}
                transition={{ duration: 0.45, delay: i * 0.05 }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-turq">{s.n}</span>
                  {i < STAGES.length - 1 && <span className="hidden h-px flex-1 bg-blue/50 lg:mx-3 lg:block" aria-hidden="true" />}
                </div>
                <h3 className="mt-3 font-display text-xl font-semibold">{s.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ivory-dim">{s.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Three features */}
      <section className="border-b border-line-soft px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-[1400px]">
          <SectionLabel>Three engines, one brief</SectionLabel>
          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <motion.article
                key={f.n}
                className={`surface-lift relative flex flex-col border-t-2 border-blue/60 bg-ink-2 p-6 sm:p-7 ${i === 1 ? 'lg:mt-8' : ''} ${i === 2 ? 'lg:mt-16' : ''}`}
                {...fade}
                transition={{ duration: 0.5, delay: i * 0.08 }}
              >
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-turq">Feature {f.n}</span>
                <h3 className="mt-3 font-display text-2xl font-bold leading-tight sm:text-[28px]">{f.title}</h3>
                <p className="mt-3 font-display text-lg text-lime">{f.lead}</p>
                <p className="mt-3 text-sm leading-relaxed text-ivory-dim">{f.body}</p>
                <ul className="mt-5 space-y-1.5 border-t border-line-soft pt-4 font-mono text-[11.5px] uppercase tracking-wide text-ivory-dim">
                  {f.points.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <span className="inline-block h-px w-3 bg-blue" aria-hidden="true" />
                      {p}
                    </li>
                  ))}
                </ul>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* States */}
      <section className="border-b border-line-soft px-4 py-16 sm:px-6">
        <div className="mx-auto grid max-w-[1400px] gap-10 lg:grid-cols-12">
          <motion.div className="lg:col-span-4" {...fade}>
            <SectionLabel>Honest by structure</SectionLabel>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">Three states. Never one grey blur.</h2>
            <p className="mt-4 max-w-md text-ivory-dim">
              Every item in a BriefReady brief carries a state label and a symbol — not only a colour. You can always see what
              the client said, what the machine suggested and what still needs a person.
            </p>
          </motion.div>
          <div className="grid gap-4 lg:col-span-8">
            {STATES.map((s, i) => (
              <motion.div
                key={s.state}
                className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:gap-6"
                {...fade}
                transition={{ duration: 0.45, delay: i * 0.07 }}
              >
                <span className={`chip w-fit shrink-0 ${s.cls}`}>
                  <span aria-hidden="true">{s.symbol}</span> {s.state}
                </span>
                <p className="text-sm leading-relaxed text-ivory-dim">{s.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Honesty */}
      <section className="border-b border-line-soft px-4 py-16 sm:px-6">
        <div className="mx-auto grid max-w-[1400px] gap-8 lg:grid-cols-12">
          <motion.div className="lg:col-span-5" {...fade}>
            <SectionLabel>What it refuses to do</SectionLabel>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">The AI drafts. It does not decide.</h2>
          </motion.div>
          <motion.ul className="grid gap-px bg-line-soft sm:grid-cols-2 lg:col-span-7" {...fade}>
            {[
              'No invented budgets, deadlines or page counts.',
              'No quotation that is not in the original message.',
              'No automatic approval of a brief.',
              'No fake user research or customer interviews.',
              'No “confirmed” label on an AI suggestion.',
              'No silent fallback when the AI provider is down.',
            ].map((t) => (
              <li key={t} className="flex items-start gap-3 bg-ink p-4 text-sm text-ivory-dim">
                <span className="mt-0.5 font-mono text-xs text-lime" aria-hidden="true">
                  ✕
                </span>
                {t}
              </li>
            ))}
          </motion.ul>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-20 sm:px-6">
        <motion.div className="mx-auto max-w-[1400px] border border-line bg-ink-2 p-8 sm:p-14" {...fade}>
          <p className="mono-label">Ready when the message is</p>
          <h2 className="mt-3 max-w-3xl font-display text-4xl font-bold leading-[1.02] tracking-tight sm:text-6xl">
            Paste the message.
            <br />
            <span className="text-lime">See what it leaves out.</span>
          </h2>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/new" className="btn btn-primary px-6 py-3 text-[13px]">
              Start a brief <span aria-hidden="true">→</span>
            </Link>
            <Link to="/settings" className="btn btn-ghost px-6 py-3 text-[13px]">
              AI setup guide
            </Link>
          </div>
          <p className="mt-6 max-w-2xl text-xs leading-relaxed text-muted">
            Round 1 product. The user groups behind BriefReady are working hypotheses, not verified interview findings. No
            security audit has been done. Demo mode is rule-based and labelled as such.
          </p>
        </motion.div>
      </section>
    </div>
  );
}
