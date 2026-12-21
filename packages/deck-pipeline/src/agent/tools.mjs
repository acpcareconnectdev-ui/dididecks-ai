// What an agent can do with the pipeline, as plain functions. The MCP server (server.mjs)
// exposes these to Claude, Claude Code or any MCP client, so a deck can be made from a chat
// or another agent with no UI. A run takes minutes, so `start` launches it in the background
// and the agent checks back with `status` and reads files with `read`.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { slugify, STEP_ORDER } from '../run.mjs';
import { loadSteps } from '../prompts.mjs';
import { defaultMemoryDir, parseQuestions } from '../memory.mjs';

const CLI = new URL('../cli.mjs', import.meta.url).pathname;
const PID_FILE = '.pipeline.pid';
const LOG_FILE = 'pipeline-output.log';

export const TOOL_DEFINITIONS = [
  {
    name: 'start_deck_run',
    description: 'Start the DidiDecks investor pipeline for a company in the background: research, market sizing, story, slide copy, fact check and the grader loop. Returns the run folder. Takes several minutes; check it with deck_run_status. Works for idea-stage companies with no website (stage "idea").',
    inputSchema: {
      type: 'object',
      properties: {
        company: { type: 'string', description: 'Company display name' },
        sources: { type: 'array', items: { type: 'string' }, description: 'Paths to the founder material: deck PDF, notes (.md) or a DidiDecks extraction' },
        website: { type: 'string', description: 'Company website, if it has one' },
        stage: { type: 'string', enum: ['idea', 'pre-launch', 'early-revenue', 'scaling'], description: 'Optional; step 01 decides if left out' },
        audience: { type: 'string', enum: ['angel', 'seed-vc', 'series-a-vc', 'ic'] },
        notes: { type: 'string' },
        run: { type: 'string', description: 'Run folder name under the runs folder (default <company>-investor)' },
        mock: { type: 'boolean', description: 'Use offline stand-ins (no keys, no cost) to try the flow' },
      },
      required: ['company', 'sources'],
    },
  },
  {
    name: 'deck_run_status',
    description: 'Where a run is: whether it is still working, which steps are done, the stage and path, the latest grade, and any error.',
    inputSchema: { type: 'object', properties: { run: { type: 'string' } }, required: ['run'] },
  },
  {
    name: 'read_deck_run_file',
    description: 'Read one output file of a run, for example 12-deck-content-graded.md (the deck), 12-scorecard.md, 06-investment-memo.md, 05-market-size.md or 00-stage.json. Call deck_run_status to see which files exist.',
    inputSchema: { type: 'object', properties: { run: { type: 'string' }, file: { type: 'string' } }, required: ['run', 'file'] },
  },
  {
    name: 'list_founder_questions',
    description: "A company's open and answered founder questions from its memory. Answering them before the next run closes the deck's gaps.",
    inputSchema: { type: 'object', properties: { company: { type: 'string' } }, required: ['company'] },
  },
  {
    name: 'answer_founder_questions',
    description: "Save the founder's answers in the company memory. The next run reads them as founder facts. Use the question text exactly as list_founder_questions returns it.",
    inputSchema: {
      type: 'object',
      properties: {
        company: { type: 'string' },
        answers: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, answer: { type: 'string' } }, required: ['question', 'answer'] } },
      },
      required: ['company', 'answers'],
    },
  },
];

export function createAgentTools({ runsDir = resolve('runs'), spawnRun = defaultSpawn } = {}) {
  const runDirOf = (run) => {
    const name = basename(String(run ?? ''));
    if (!name || name.startsWith('.') || name.startsWith('_')) throw new Error(`"${run}" is not a run name`);
    return join(runsDir, name);
  };
  const memoryOf = (company) => defaultMemoryDir(join(runsDir, 'x'), slugify(company));

  return {
    start_deck_run({ company, sources, website, stage, audience, notes, run, mock }) {
      if (!company) throw new Error('company is required');
      const files = [].concat(sources ?? []).map((p) => resolve(p));
      if (files.length === 0) throw new Error('at least one source file is required');
      const missing = files.filter((p) => !existsSync(p));
      if (missing.length) throw new Error(`source not found: ${missing.join(', ')}`);
      if (!website && !['idea', 'pre-launch'].includes(stage)) throw new Error('website is required unless stage is "idea" or "pre-launch"');
      const runDir = runDirOf(run ?? `${slugify(company)}-investor`);
      if (isRunning(runDir)) throw new Error(`${basename(runDir)} is already running`);
      mkdirSync(runDir, { recursive: true });
      const args = [CLI, 'run', '--company', company, '--run', runDir, ...files.flatMap((f) => ['--source', f])];
      if (website) args.push('--website', website);
      if (stage) args.push('--stage', stage);
      if (audience) args.push('--audience', audience);
      if (notes) args.push('--notes', notes);
      if (mock) args.push('--mock');
      const pid = spawnRun(args, join(runDir, LOG_FILE));
      writeFileSync(join(runDir, PID_FILE), String(pid));
      return { run: basename(runDir), folder: runDir, started: true, next: 'Call deck_run_status in a minute or two.' };
    },

    deck_run_status({ run }) {
      const runDir = runDirOf(run);
      if (!existsSync(runDir)) throw new Error(`no run named ${run}`);
      const steps = loadSteps();
      const log = readJson(join(runDir, 'run-log.json')) ?? [];
      const done = log.map((e) => e.step);
      const running = isRunning(runDir);
      const output = existsSync(join(runDir, LOG_FILE)) ? readFileSync(join(runDir, LOG_FILE), 'utf8') : '';
      const error = output.match(/✗ (.+)/)?.[1] ?? null;
      const card = readJson(join(runDir, '12-scorecard.json'));
      const next = STEP_ORDER.find((s) => !done.includes(s));
      const paused = existsSync(join(runDir, 'SOURCES-TO-APPROVE.md')) && !existsSync(join(runDir, 'SOURCES-APPROVED'));
      let state = 'stopped';
      if (running) state = 'running';
      else if (error) state = 'failed';
      else if (!next) state = 'finished';
      else if (paused) state = 'paused for source approval';
      return {
        run: basename(runDir),
        state,
        steps_done: done,
        next_step: next ? `${next} ${steps[next].title}` : null,
        stage: readJson(join(runDir, '00-stage.json')),
        grade: card ? { rounds: card.rounds.map((r) => ({ round: r.round, average: r.average, weak: r.weak })), overall: card.final.overall } : null,
        error,
        files: readdirSync(runDir).filter((f) => /^\d\d/.test(f)).sort(),
      };
    },

    read_deck_run_file({ run, file }) {
      const runDir = runDirOf(run);
      const name = basename(String(file ?? ''));
      if (!/^\d\d[a-z]?-[\w.-]+\.(md|json)$/.test(name)) throw new Error(`"${file}" is not a run output file`);
      const path = join(runDir, name);
      if (!existsSync(path)) throw new Error(`${name} does not exist yet in ${basename(runDir)}`);
      return readFileSync(path, 'utf8');
    },

    list_founder_questions({ company }) {
      const file = join(memoryOf(company), 'questions-for-founder.md');
      if (!existsSync(file)) return { company, questions: [], note: 'No runs have saved questions for this company yet.' };
      const items = parseQuestions(readFileSync(file, 'utf8'));
      return { company, open: items.filter((i) => !i.answer), answered: items.filter((i) => i.answer) };
    },

    answer_founder_questions({ company, answers }) {
      const file = join(memoryOf(company), 'questions-for-founder.md');
      if (!existsSync(file)) throw new Error('No saved questions for this company yet. Run the pipeline first.');
      let text = readFileSync(file, 'utf8');
      const saved = [];
      const unknown = [];
      for (const { question, answer } of [].concat(answers ?? [])) {
        const clean = String(answer ?? '').replace(/\s+/g, ' ').trim();
        const block = new RegExp(`(- Q: ${escape(question)}\\n  Asked: .*\\n  Answer: ).*`);
        if (!clean || !block.test(text)) {
          unknown.push(question);
          continue;
        }
        text = text.replace(block, (m, head) => head + clean);
        saved.push(question);
      }
      writeFileSync(file, text);
      return { saved: saved.length, not_found: unknown, next: 'Start a new run for this company; step 01 will read the answers.' };
    },
  };
}

function escape(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readJson(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

function isRunning(runDir) {
  const pidFile = join(runDir, PID_FILE);
  if (!existsSync(pidFile)) return false;
  try {
    process.kill(Number(readFileSync(pidFile, 'utf8')), 0);
    return true;
  } catch {
    return false;
  }
}

function defaultSpawn(args, logPath) {
  const out = openSync(logPath, 'a');
  const child = spawn(process.execPath, args, { detached: true, stdio: ['ignore', out, out], env: process.env });
  child.unref();
  return child.pid;
}
