// Founder checkpoints: the few moments where a founder's judgment matters more than the
// pipeline's. At each one the run stops, writes a short page for the founder to read
// (<NAME>-TO-APPROVE.md), and waits. The founder may write direction in <NAME>-NOTES.md
// (every later Claude step reads it) or edit the step's output file directly, then approve
// by creating <NAME>-APPROVED. Everything else runs on its own.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CHECKPOINTS = {
  facts: {
    after: '01',
    title: 'Facts and stage',
    why: 'Everything later is built on these facts and on the stage (idea path or traction path). A wrong fact here ends up on a slide.',
    edit: '01-company-facts.md and 00-stage.json',
    render: (ctx) => [ctx.read('01-company-facts.md'), '', '## Stage decided', '', '```json', JSON.stringify(ctx.stagePlan(), null, 2), '```'],
  },
  sources: {
    after: '04',
    title: 'Sources',
    why: 'Weak sources make weak slides. Strike any you would not show an investor.',
    edit: '03-sources.json and 04-sources.json (delete entries)',
    render: (ctx) => {
      const lines = [];
      for (const file of ['03-sources.json', '04-sources.json']) {
        if (!existsSync(ctx.path(file))) continue;
        lines.push(`## ${file}`, '', ...ctx.readJson(file).map((s) => `- ${s.id} ${s.title ?? '(no title)'} ${s.date ?? ''} ${s.url}`), '');
      }
      return lines;
    },
  },
  story: {
    after: '07',
    title: 'Story and ask',
    why: 'The story order, the thesis and the ask are the founder\'s call. The copy, checks and grading that follow are not.',
    edit: '07-outline.json',
    render: (ctx) => {
      const outline = ctx.readJson('07-outline.json');
      return [
        `**Thesis:** ${outline.thesis ?? ''}`,
        '',
        '| Slot | Role | Key message | Evidence | Status |',
        '|---|---|---|---|---|',
        ...(outline.slides ?? []).map((s) => `| ${s.slot} | ${s.role} | ${String(s.key_message ?? '').replace(/\|/g, '/')} | ${(s.evidence ?? []).join(', ')} | ${s.status ?? ''} |`),
        '',
        '## Questions for the founder',
        ...((outline.questions_for_founder ?? []).length ? outline.questions_for_founder.map((q) => `- ${q}`) : ['- None']),
      ];
    },
  },
};

export const CHECKPOINT_NAMES = Object.keys(CHECKPOINTS);
const upper = (name) => name.toUpperCase();
export const approvedFile = (name) => `${upper(name)}-APPROVED`;
export const notesFile = (name) => `${upper(name)}-NOTES.md`;
export const pageFile = (name) => `${upper(name)}-TO-APPROVE.md`;

export function parseCheckpoints(value, { pauseForSources = false } = {}) {
  const names = String(value ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (names.includes('all')) return [...CHECKPOINT_NAMES];
  const unknown = names.filter((n) => !CHECKPOINTS[n]);
  if (unknown.length) throw new Error(`Unknown checkpoint: ${unknown.join(', ')}. Use ${CHECKPOINT_NAMES.join(', ')} or all.`);
  if (pauseForSources && !names.includes('sources')) names.push('sources');
  return names;
}

/** The checkpoint that stops the run after this step, or null. */
export function checkpointAfter(stepId, enabled, runDir) {
  const name = enabled.find((n) => CHECKPOINTS[n].after === stepId);
  if (!name || existsSync(join(runDir, approvedFile(name)))) return null;
  return name;
}

export function writeCheckpointPage(ctx, name) {
  const cp = CHECKPOINTS[name];
  const page = [
    `# Checkpoint: ${cp.title} (${ctx.intake.company})`,
    '',
    cp.why,
    '',
    'To continue:',
    `1. Read below. To change something, edit ${cp.edit}, or write direction in ${notesFile(name)} (every later step reads it).`,
    `2. Create an empty file named ${approvedFile(name)} in this folder.`,
    '3. Run the same command again (or approve_checkpoint from an agent).',
    '',
    '***',
    '',
    ...cp.render(ctx),
  ];
  return ctx.write(pageFile(name), page.join('\n'));
}

/** Founder direction written at earlier checkpoints, for every Claude step after them. */
export function founderDirection(runDir, stepId) {
  const order = (id) => parseInt(id, 10) + (/[a-z]$/.test(id) ? 0.5 : 0);
  const notes = [];
  for (const [name, cp] of Object.entries(CHECKPOINTS)) {
    const path = join(runDir, notesFile(name));
    if (order(stepId) <= order(cp.after) || !existsSync(path)) continue;
    const text = readFileSync(path, 'utf8').trim();
    if (text) notes.push(`## At the ${cp.title.toLowerCase()} checkpoint\n${text}`);
  }
  if (!notes.length) return null;
  return ['<founder-direction>', 'The founder reviewed the run and wrote this. Follow it where the evidence allows; it never replaces evidence.', '', ...notes, '</founder-direction>'].join('\n');
}
