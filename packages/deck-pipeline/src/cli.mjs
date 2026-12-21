#!/usr/bin/env node
// deck-pipeline: run DidiDecks' twelve-step investor pipeline from the command line.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { runPipeline, slugify, STEP_ORDER } from './run.mjs';
import { createClaude } from './engines/claude.mjs';
import { createPerplexity } from './engines/perplexity.mjs';
import { createMockClaude, createMockPerplexity } from './engines/mock.mjs';

const HELP = `deck-pipeline: research a company and write a VC-grade investor deck

Usage:
  deck-pipeline run --company "Name" --website https://... --source deck.pdf [options]
  deck-pipeline run --run runs/<slug> [options]          (resume an existing run)

Options:
  --company <name>        Company display name (first run)
  --website <url>         Company website, used to tell it apart from similar names
  --source <path>         Founder material: a PDF, a DidiDecks extraction (.md/.json) or notes.
                          Repeat for several files.
  --audience <who>        angel | seed-vc | series-a-vc | ic   (default: seed-vc)
  --notes <text>          Anything else the pipeline should know
  --run <dir>             Run folder (default: runs/<company-slug>-investor)
  --only <steps>          Run only these steps, e.g. --only 03,04
  --from <step>           Start at this step, e.g. --from 05
  --force                 Redo steps even if their output files exist
  --pause-for-sources     Stop after step 04 so a person can approve the sources
  --mock                  Use offline stand-ins instead of Claude and Perplexity (no keys, no cost)
  -h, --help              Show this help

Keys (environment variables, never files in the repo):
  ANTHROPIC_API_KEY       or sign in once with \`ant auth login\`
  PERPLEXITY_API_KEY      for steps 03, 04 and 10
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
      notes: { type: 'string' },
      run: { type: 'string' },
      only: { type: 'string' },
      from: { type: 'string' },
      force: { type: 'boolean', default: false },
      'pause-for-sources': { type: 'boolean', default: false },
      mock: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  const command = positionals[0];
  if (values.help || command !== 'run') {
    console.log(HELP);
    return values.help ? 0 : 1;
  }

  const runDir = resolve(values.run ?? join('runs', `${slugify(values.company ?? 'deck')}-investor`));
  const starting = !existsSync(join(runDir, '00-intake.json'));
  let intake;
  if (starting || values.company) {
    const missing = ['company', 'website', 'source'].filter((k) => !values[k]);
    if (missing.length) {
      console.error(`Missing --${missing.join(', --')}. A new run needs a company, its website and at least one source file.`);
      return 1;
    }
    const sources = values.source.map((p) => resolve(p));
    const absent = sources.filter((p) => !existsSync(p));
    if (absent.length) {
      console.error(`Source file not found: ${absent.join(', ')}`);
      return 1;
    }
    intake = { company: values.company, website: values.website, sources, audience: values.audience, notes: values.notes ?? '', run_slug: runDir.split(/[\\/]/).pop() };
  }

  const engines = values.mock
    ? { claude: createMockClaude(), perplexity: createMockPerplexity() }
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
  });
  if (!result.paused) {
    console.log(`\nDone. Read ${join(runDir, '11-deck-content-final.md')} and ${join(runDir, '12-scorecard.md')}.`);
    console.log(`Design it: hand ${join(runDir, '11-slides.json')} to /remake-deck (see packages/deck-pipeline/README.md).`);
  }
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error) => {
    console.error(`\n✗ ${error.message}`);
    console.error('Finished steps are kept. Fix the problem and run the same command again to continue.');
    process.exit(1);
  },
);
