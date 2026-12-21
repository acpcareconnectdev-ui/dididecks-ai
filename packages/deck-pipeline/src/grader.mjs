// The grader loop: step 12 grades every slide, step 12b rewrites the weak ones from evidence
// already in the run, and step 12 grades again, until no slide is weak, nothing improves, or
// the round limit is reached. The code, not the model, checks that a rewritten slide cites
// only evidence the run has, so the loop can make a slide clearer but never invent proof.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_ROUNDS = 2;
export const WEAK_BELOW = 2;

const ID_PATTERN = /\b[FRCDS]\d+\b/g;

/** Every evidence ID the run's files define: F facts, R/C sources, S official statistics, D market size. */
export function knownEvidenceIds(runDir) {
  const ids = new Set();
  const grab = (file) => {
    const path = join(runDir, file);
    if (!existsSync(path)) return;
    for (const id of readFileSync(path, 'utf8').match(ID_PATTERN) ?? []) ids.add(id);
  };
  for (const file of ['01-company-facts.md', '03-sources.json', '04-sources.json', '04b-data.json', '05-market-size.md', '05-market-size.json']) grab(file);
  return ids;
}

/** IDs a slide cites, in its citations and inline in its text. */
export function citedIds(slide) {
  const ids = new Set((slide.citations ?? []).map((c) => c.id).filter(Boolean));
  for (const id of JSON.stringify(slide.blocks ?? []).match(ID_PATTERN) ?? []) ids.add(id);
  return [...ids];
}

/** Slides the grader marked weak and fixable from the run's evidence. */
export function weakSlides(grade) {
  return (grade.slides ?? []).filter((s) => (s.weak ?? s.score < WEAK_BELOW) && s.fixable !== false);
}

export function averageScore(grade) {
  const scores = (grade.slides ?? []).map((s) => Number(s.score)).filter((n) => Number.isFinite(n));
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
}

/**
 * Puts accepted rewrites into the deck. A rewrite is rejected when its slot isn't one the
 * grader sent back, or when it cites an ID the run doesn't have.
 * @returns {{deck: object, accepted: string[], rejected: {slot: string, reason: string}[]}}
 */
export function applyRevision(deck, revision, { sentBack, knownIds }) {
  const accepted = [];
  const rejected = [];
  const slides = deck.slides.map((s) => ({ ...s }));
  for (const rewrite of revision.slides ?? []) {
    const index = slides.findIndex((s) => s.slot === rewrite.slot);
    if (index < 0 || !sentBack.includes(rewrite.slot)) {
      rejected.push({ slot: rewrite.slot, reason: 'not a slide the grader sent back' });
      continue;
    }
    const unknown = citedIds(rewrite).filter((id) => !knownIds.has(id));
    if (unknown.length) {
      rejected.push({ slot: rewrite.slot, reason: `cites evidence the run doesn't have: ${unknown.join(', ')}` });
      continue;
    }
    slides[index] = { ...slides[index], ...rewrite };
    accepted.push(rewrite.slot);
  }
  const questions = [...new Set([...(deck.questions_for_founder ?? []), ...(revision.questions_for_founder ?? [])])];
  const changes = [
    ...(deck.changes ?? []),
    ...(revision.changes ?? []).filter((c) => accepted.includes(c.slot)).map((c) => ({ slot: c.slot, from: 'grader: weak', to: c.what, why: c.why })),
  ];
  return { deck: { ...deck, slides, questions_for_founder: questions, changes }, accepted, rejected };
}

/** The scorecard a person reads: the last grade plus the history of the loop. */
export function renderScorecard({ company, grade, rounds, stage }) {
  const out = [
    `# Scorecard: ${company}`,
    '',
    `Advisory only. This does not block publication. Rubric: ${grade.rubric ?? stage?.path ?? 'traction'}${stage ? ` (stage: ${stage.stage})` : ''}.`,
    '',
    grade.overall ?? '',
    '',
    '## Scores',
    '| # | Question | Slide | Score (0-3) | Why |',
    '|---|---|---|---|---|',
    ...(grade.questions ?? []).map((q) => `| ${q.n} | ${q.question} | ${q.slot ?? '-'} | ${q.score} | ${String(q.why ?? '').replace(/\|/g, '/')} |`),
    '',
    '## Slides',
    '| Slide | Score | Weak | Problems |',
    '|---|---|---|---|',
    ...(grade.slides ?? []).map((s) => `| ${s.slot} | ${s.score} | ${s.weak ? 'yes' : 'no'} | ${(s.problems ?? []).join('; ').replace(/\|/g, '/')} |`),
    '',
    '## Distinctions kept or blurred',
    ...((grade.distinctions_blurred ?? []).length ? grade.distinctions_blurred.map((d) => `- ${d.slot}: ${d.distinction}. ${d.detail ?? ''}`.trim()) : ['- None blurred']),
    '',
    '## Top three improvements',
    ...(grade.top_improvements ?? []).slice(0, 3).map((t, i) => `${i + 1}. ${t}`),
    '',
    '## Questions for the founder',
    ...((grade.questions_for_founder ?? []).length ? grade.questions_for_founder.map((q) => `- ${q}`) : ['- None']),
    '',
    '## Grader loop',
    '| Round | Average score | Weak slides | Rewritten | Rejected |',
    '|---|---|---|---|---|',
    ...rounds.map((r) => `| ${r.round} | ${r.average.toFixed(2)} | ${r.weak.join(', ') || '-'} | ${r.accepted?.join(', ') || '-'} | ${r.rejected?.map((x) => `${x.slot} (${x.reason})`).join('; ') || '-'} |`),
    '',
    `Stopped because: ${rounds.at(-1)?.stopped ?? 'finished'}.`,
  ];
  return out.join('\n');
}
