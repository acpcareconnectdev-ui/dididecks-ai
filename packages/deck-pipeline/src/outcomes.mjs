// The feedback loop. A deck's real grade is what investors did with it. Record each outcome
// (a meeting, a pass, no reply, a term sheet) against the run that made the deck; `learn`
// then compares the grader's scores on decks that got meetings with decks that didn't, and
// collects the reasons investors gave. The lessons go to the grader as advisory context and
// to /promote-prompts for a person to turn into prompt changes. Small numbers are shown as
// small numbers: nothing here changes a prompt on its own.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export const RESULTS = { meeting: 'positive', 'second-meeting': 'positive', 'term-sheet': 'positive', invested: 'positive', pass: 'negative', 'no-reply': 'negative' };
export const MIN_SIGNAL = 3;
export const learningDir = (runDir) => join(dirname(runDir), '_learning');
const LEDGER = 'outcomes.jsonl';
export const LESSONS = 'LESSONS.md';

export function recordOutcome(runDir, { result, investor = null, reason = null, date = new Date().toISOString().slice(0, 10) }) {
  if (!RESULTS[result]) throw new Error(`result must be one of ${Object.keys(RESULTS).join(', ')}`);
  const intakePath = join(runDir, '00-intake.json');
  if (!existsSync(intakePath)) throw new Error(`${runDir} is not a pipeline run`);
  const intake = JSON.parse(readFileSync(intakePath, 'utf8'));
  const card = existsSync(join(runDir, '12-scorecard.json')) ? JSON.parse(readFileSync(join(runDir, '12-scorecard.json'), 'utf8')) : null;
  const entry = {
    date,
    company: intake.company,
    run: basename(runDir),
    result,
    signal: RESULTS[result],
    investor,
    reason,
    stage: card?.stage?.stage ?? null,
    path: card?.stage?.path ?? null,
    rubric: card?.final?.rubric ?? card?.stage?.path ?? null,
    scores: (card?.final?.questions ?? []).map((q) => ({ n: q.n, question: q.question, score: Number(q.score) })),
    prompt_versions: intake.prompt_versions ?? {},
  };
  const dir = learningDir(runDir);
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, LEDGER), JSON.stringify(entry) + '\n');
  if (intake.memory_dir) {
    mkdirSync(intake.memory_dir, { recursive: true });
    appendFileSync(join(intake.memory_dir, 'outcomes.jsonl'), JSON.stringify(entry) + '\n');
  }
  return entry;
}

export function readOutcomes(dir) {
  const path = join(dir, LEDGER);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Per rubric question: average grader score on decks that got a positive vs a negative outcome. */
export function compareScores(outcomes) {
  const rows = new Map();
  for (const o of outcomes) {
    for (const q of o.scores ?? []) {
      const key = `${o.rubric ?? 'traction'}|${q.n}`;
      if (!rows.has(key)) rows.set(key, { rubric: o.rubric ?? 'traction', n: q.n, question: q.question, positive: [], negative: [] });
      rows.get(key)[o.signal].push(q.score);
    }
  }
  return [...rows.values()]
    .map((r) => {
      const pos = mean(r.positive);
      const neg = mean(r.negative);
      return { ...r, positive_avg: pos, negative_avg: neg, gap: pos !== null && neg !== null ? pos - neg : null, enough: r.positive.length >= MIN_SIGNAL && r.negative.length >= MIN_SIGNAL };
    })
    .sort((a, b) => (b.gap ?? -99) - (a.gap ?? -99));
}

export function renderLessons(outcomes) {
  const fmt = (x) => (x === null ? '-' : x.toFixed(2));
  const positive = outcomes.filter((o) => o.signal === 'positive').length;
  const rows = compareScores(outcomes);
  const strong = rows.filter((r) => r.enough && r.gap !== null && r.gap >= 0.75);
  const reasons = outcomes.filter((o) => o.reason).slice(-15);
  return [
    '# Lessons from deck outcomes',
    '',
    `${outcomes.length} outcomes recorded: ${positive} positive (meeting or better), ${outcomes.length - positive} negative (pass or no reply).`,
    `A question needs at least ${MIN_SIGNAL} decks on each side before it counts as a signal. Until then treat this as anecdote.`,
    '',
    '## Where decks that got meetings scored higher',
    '',
    '| Rubric | # | Question | Meeting decks | Pass decks | Gap | Enough data |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.rubric} | ${r.n} | ${r.question} | ${fmt(r.positive_avg)} (${r.positive.length}) | ${fmt(r.negative_avg)} (${r.negative.length}) | ${fmt(r.gap)} | ${r.enough ? 'yes' : 'no'} |`),
    '',
    '## Signals',
    '',
    ...(strong.length ? strong.map((r) => `- ${r.rubric} rubric, question ${r.n} (${r.question}): decks that got meetings scored ${r.gap.toFixed(2)} higher. Grade it strictly.`) : ['- None yet.']),
    '',
    '## What investors said',
    '',
    ...(reasons.length ? reasons.map((o) => `- ${o.date} ${o.result}${o.investor ? ` (${o.investor})` : ''}, ${o.path ?? 'unknown'} path: "${o.reason}"`) : ['- No reasons recorded yet.']),
    '',
  ].join('\n');
}

/** Rebuilds LESSONS.md from every outcome under the runs folder. */
export function learn(runsDir) {
  const dir = join(runsDir, '_learning');
  const outcomes = readOutcomes(dir);
  if (!outcomes.length) return { outcomes: 0, path: null };
  mkdirSync(dir, { recursive: true });
  const path = join(dir, LESSONS);
  writeFileSync(path, renderLessons(outcomes));
  return { outcomes: outcomes.length, path };
}

/** Advisory context for the grader, when lessons exist. */
export function lessonsForGrader(runDir) {
  const path = join(learningDir(runDir), LESSONS);
  if (!existsSync(path)) return null;
  return `<lessons-from-outcomes>\nWhat investors did with earlier decks. Advisory: use the signals to decide which gaps matter most. Never lower the evidence bar because of them.\n\n${readFileSync(path, 'utf8')}\n</lessons-from-outcomes>`;
}
