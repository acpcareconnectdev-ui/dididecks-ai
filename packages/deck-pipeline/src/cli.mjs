#!/usr/bin/env node
// deck-pipeline: run DidiDecks' twelve-step investor pipeline from the command line.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { runPipeline, slugify, STEP_ORDER } from './run.mjs';
import { createClaude } from './engines/claude.mjs';
import { createPerplexity } from './engines/perplexity.mjs';
import { createMockClaude, createMockPerplexity, mockFetchJson, MOCK_ENV } from './engines/mock.mjs';
import { exportRun } from './export.mjs';
import { importTranscripts, LOCAL_DIR } from './capture.mjs';
import { learn, recordOutcome, RESULTS } from './outcomes.mjs';

const HELP = `deck-pipeline: research a company and write a VC-grade investor deck

Usage:
  deck-pipeline run --company "Name" --website https://... --source deck.pdf [options]
  deck-pipeline run --run runs/<slug> [options]          (resume an existing run)
  deck-pipeline export --run runs/<slug> --client-site client-sites/<name> [--slug <source-slug>]
                                                         (hand the result to /remake-deck)
  deck-pipeline harvest [--match <text>]                 (import past prompts from Claude Code transcripts)
  deck-pipeline outcome --run runs/<slug> --result <result> [--investor <who>] [--reason <text>]
                                                         (record what an investor did with the deck)
  deck-pipeline learn [--runs runs]                      (rebuild runs/_learning/LESSONS.md from all outcomes)

Options:
  --company <name>        Company display name (first run)
  --website <url>         Company website, used to tell it apart from similar names
  --source <path>         Founder material: a PDF, a DidiDecks extraction (.md/.json) or notes.
                          Repeat for several files.
  --audience <who>        angel | seed-vc | series-a-vc | ic   (default: seed-vc)
  --stage <stage>         idea | pre-launch | early-revenue | scaling. Optional: step 01 decides
                          from the material. idea and pre-launch take the idea path (research
                          the problem, market and comparables, not the company). --website is
                          optional on that path.
  --notes <text>          Anything else the pipeline should know
  --run <dir>             Run folder (default: runs/<company-slug>-investor)
  --only <steps>          Run only these steps, e.g. --only 03,04
  --from <step>           Start at this step, e.g. --from 05
  --force                 Redo steps even if their output files exist
  --memory <dir>          Company memory folder (default runs/_memory/<company-slug>). Point it
                          at a private client-site folder to keep it with the client.
  --grader-rounds <n>     How many times step 12 may send weak slides back to be rewritten
                          (default 2; 0 grades without rewriting)
  --checkpoints <list>    Stop for the founder at: facts (after 01), sources (after 04),
                          story (after 07), or all. Each stop writes <NAME>-TO-APPROVE.md;
                          the founder may write <NAME>-NOTES.md, then creates <NAME>-APPROVED.
  --pause-for-sources     Same as --checkpoints sources
  --mock                  Use offline stand-ins instead of Claude and Perplexity (no keys, no cost)
  -h, --help              Show this help

Keys (environment variables, never files in the repo):
  ANTHROPIC_API_KEY       or sign in once with \`ant auth login\`
  PERPLEXITY_API_KEY      for steps 03, 04 and 10
  CENSUS_API_KEY          optional, free: lets step 04b count US businesses by industry
  DECK_PIPELINE_CLAUDE_MODEL   default claude-opus-5-5
  DECK_PIPELINE_CLAUDE_EFFORT  default high

Steps: ${STEP_ORDER.join(' ')}. Outputs are written to the run folder, one file per step.
A finished step is skipped next time, so you can edit any output and re-run from a later step.`;

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      company: { type: 'string' },
      website: { type: 'string' },
      source: { type: 'string', multiple: true },
      audience: { type: 'string', default: 'seed-vc' },
      stage: { type: 'string' },
      'grader-rounds': { type: 'string' },
      memory: { type: 'string' },
      notes: { type: 'string' },
      run: { type: 'string' },
      only: { type: 'string' },
      from: { type: 'string' },
      force: { type: 'boolean', default: false },
      'pause-for-sources': { type: 'boolean', default: false },
      checkpoints: { type: 'string' },
      mock: { type: 'boolean', default: false },
      'client-site': { type: 'string' },
      slug: { type: 'string' },
      match: { type: 'string', default: 'dididecks' },
      result: { type: 'string' },
      investor: { type: 'string' },
      reason: { type: 'string' },
      runs: { type: 'string', default: 'runs' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  const command = positionals[0];
  if (!values.help && command === 'export') return exportCommand(values);
  if (!values.help && command === 'harvest') {
    const { added, sessions, note } = importTranscripts({ match: values.match });
    console.log(note ?? `Imported ${added} prompts from ${sessions} sessions into ${LOCAL_DIR} (local only, gitignored).`);
    console.log('Next, in Claude Code: /promote-prompts');
    return 0;
  }
  if (!values.help && command === 'outcome') {
    if (!values.run || !values.result) {
      console.error(`outcome needs --run and --result (${Object.keys(RESULTS).join(', ')}).`);
      return 1;
    }
    const runDir = resolve(values.run);
    const entry = recordOutcome(runDir, { result: values.result, investor: values.investor ?? null, reason: values.reason ?? null });
    const { path } = learn(dirname(runDir));
    console.log(`Recorded: ${entry.company}, ${entry.result}${entry.reason ? ` ("${entry.reason}")` : ''}. Lessons: ${path}`);
    return 0;
  }
  if (!values.help && command === 'learn') {
    const { outcomes, path } = learn(resolve(values.runs));
    console.log(outcomes ? `Rebuilt ${path} from ${outcomes} outcomes.` : 'No outcomes recorded yet. Use: deck-pipeline outcome --run runs/<slug> --result meeting');
    console.log('To turn lessons into prompt changes, run /promote-prompts in Claude Code.');
    return 0;
  }
  if (values.help || command !== 'run') {
    console.log(HELP);
    return values.help ? 0 : 1;
  }

  const runDir = resolve(values.run ?? join('runs', `${slugify(values.company ?? 'deck')}-investor`));
  const starting = !existsSync(join(runDir, '00-intake.json'));
  let intake;
  if (starting || values.company) {
    const ideaStage = ['idea', 'pre-launch'].includes(values.stage);
    const missing = ['company', ...(ideaStage ? [] : ['website']), 'source'].filter((k) => !values[k]);
    if (missing.length) {
      console.error(`Missing --${missing.join(', --')}. A new run needs a company, its website and at least one source file (no website needed with --stage idea).`);
      return 1;
    }
    const sources = values.source.map((p) => resolve(p));
    const absent = sources.filter((p) => !existsSync(p));
    if (absent.length) {
      console.error(`Source file not found: ${absent.join(', ')}`);
      return 1;
    }
    intake = { company: values.company, website: values.website ?? null, sources, audience: values.audience, stage: values.stage ?? null, notes: values.notes ?? '', run_slug: runDir.split(/[\\/]/).pop() };
  }

  const engines = values.mock
    ? { claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV }
    : { claude: createClaude(), perplexity: createPerplexity() };

  console.log(`DidiDecks investor pipeline → ${runDir}${values.mock ? ' (mock engines)' : ''}`);
  const result = await runPipeline({
    runDir,
    intake,
    engines,
    only: values.only?.split(',').map((s) => s.trim().padStart(2, '0')),
    from: values.from?.padStart(2, '0'),
    force: values.force,
    pauseForSources: values['pause-for-sources'],
    checkpoints: values.checkpoints,
    memoryDir: values.memory ? resolve(values.memory) : undefined,
    graderRounds: values['grader-rounds'] === undefined ? undefined : Number(values['grader-rounds']),
  });
  if (!result.paused) {
    console.log(`\nDone. Read ${join(runDir, '12-deck-content-graded.md')} and ${join(runDir, '12-scorecard.md')}.`);
    console.log(`Founder questions to answer before the next run: the company memory folder (see "memory:" above).`);
    console.log(`Design it: deck-pipeline export --run ${runDir} --client-site client-sites/<name>`);
  }
  return 0;
}

function exportCommand(values) {
  if (!values.run || !values['client-site']) {
    console.error('export needs --run <run folder> and --client-site <client-sites/name>.');
    return 1;
  }
  const clientSite = resolve(values['client-site']);
  const { sourceSlug, written } = exportRun({ runDir: resolve(values.run), clientSite, slug: values.slug });
  console.log(`Copied into ${clientSite}:`);
  for (const path of written) console.log(`  ${path}`);
  console.log(`\nClient-site repos must be private: this content is committed there.`);
  console.log(`Next, in Claude Code at the repo root:`);
  console.log(`  /remake-deck "<Company>" ${values['client-site']} ${resolve(values.run, existsSync(resolve(values.run, '12-slides-graded.json')) ? '12-slides-graded.json' : '11-slides.json')} SOURCE_SLUG=${sourceSlug}`);
  console.log(`The remake plan sees the audited content and goes straight to design.`);
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error) => {
    console.error(`\n✗ ${error.message}`);
    if (process.argv[2] === 'run') console.error('Finished steps are kept. Fix the problem and run the same command again to continue.');
    process.exit(1);
  },
);
