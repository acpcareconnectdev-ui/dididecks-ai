// Per-company memory. A run forgets everything when it ends; a company shouldn't. The memory
// folder keeps, for one company across runs:
//   questions-for-founder.md  every open question, with a blank "Answer:" line to fill in
//   corrections.md            anything a person wants every future run to know or avoid
//   runs.json                 each finished run: date, stage, grade, questions asked
// The next run reads the answers and corrections as founder material in step 01, so the
// second deck starts from what the first one learned. Memory holds private founder data:
// keep it in runs/ (gitignored) or in the client's private client-site, never in this repo.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const QUESTIONS = 'questions-for-founder.md';
const CORRECTIONS = 'corrections.md';
const RUNS = 'runs.json';

export function defaultMemoryDir(runDir, companySlug) {
  return join(dirname(runDir), '_memory', companySlug);
}

/** Parses questions-for-founder.md: `- Q: ...` lines, each followed by `  Answer: ...`. */
export function parseQuestions(text) {
  const items = [];
  for (const line of text.split('\n')) {
    const q = line.match(/^- Q:\s*(.+?)\s*$/);
    if (q) {
      items.push({ question: q[1], answer: '', asked: null });
      continue;
    }
    const a = line.match(/^\s+Answer:\s*(.*)$/);
    if (a && items.length) items.at(-1).answer = a[1].trim();
    const asked = line.match(/^\s+Asked:\s*(.*)$/);
    if (asked && items.length) items.at(-1).asked = asked[1].trim();
  }
  return items;
}

function renderQuestions(company, items) {
  return [
    `# Questions for the founder: ${company}`,
    '',
    'Write each answer after "Answer:" and keep the line indented. The next run reads the',
    'answers as founder material. Answered questions stay here as a record.',
    '',
    ...items.flatMap((i) => [`- Q: ${i.question}`, `  Asked: ${i.asked ?? ''}`, `  Answer: ${i.answer ?? ''}`]),
    '',
  ].join('\n');
}

function read(dir, name) {
  const path = join(dir, name);
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

/** What step 01 receives from memory, or null when there is nothing useful yet. */
export function memoryForStep01(dir) {
  if (!dir || !existsSync(dir)) return null;
  const answered = parseQuestions(read(dir, QUESTIONS)).filter((i) => i.answer);
  const corrections = read(dir, CORRECTIONS).replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*\n/, '').trim();
  const runs = existsSync(join(dir, RUNS)) ? JSON.parse(read(dir, RUNS)) : [];
  if (!answered.length && !corrections && !runs.length) return null;
  const out = ['<company-memory>', 'What earlier runs learned about this company. Founder answers are founder material: give them F IDs and cite them as "founder answer". Corrections override anything else they contradict.', ''];
  if (answered.length) out.push('## Founder answers to earlier questions', ...answered.map((i) => `- Q: ${i.question}\n  A: ${i.answer}${i.asked ? ` (asked ${i.asked})` : ''}`), '');
  if (corrections) out.push('## Corrections from the people running the deck', corrections, '');
  if (runs.length) {
    const last = runs.at(-1);
    out.push('## Earlier runs', ...runs.map((r) => `- ${r.date} ${r.run}: stage ${r.stage ?? "unknown"}, grade ${r.grade ?? 'n/a'}`), '', `The last run left ${last.open_questions ?? 0} questions open.`);
  }
  out.push('</company-memory>');
  return out.join('\n');
}

/** After a run: add its open questions (keeping earlier answers) and log the run. */
export function rememberRun(dir, { company, run, date, stage, grade, questions = [] }) {
  mkdirSync(dir, { recursive: true });
  const items = parseQuestions(read(dir, QUESTIONS));
  const seen = new Set(items.map((i) => normalise(i.question)));
  for (const q of questions) {
    if (seen.has(normalise(q))) continue;
    seen.add(normalise(q));
    items.push({ question: q, answer: '', asked: `${date} (${run})` });
  }
  writeFileSync(join(dir, QUESTIONS), renderQuestions(company, items));
  if (!existsSync(join(dir, CORRECTIONS))) {
    writeFileSync(join(dir, CORRECTIONS), `# Corrections: ${company}\n\n<!-- Write anything every future run should know or avoid, one line each, below this note.\nExample: - We are not a marketplace; we sell software to the venues. -->\n`);
  }
  const runs = existsSync(join(dir, RUNS)) ? JSON.parse(read(dir, RUNS)) : [];
  const open = items.filter((i) => !i.answer).length;
  runs.push({ run, date, stage, grade, questions_asked: questions.length, open_questions: open });
  writeFileSync(join(dir, RUNS), JSON.stringify(runs, null, 2) + '\n');
  return { open, total: items.length };
}

function normalise(q) {
  return q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
