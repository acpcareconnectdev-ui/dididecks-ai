// Runs the twelve steps in order. Each step reads files from the run folder and writes
// files back, so a run can stop and resume, and a person can edit any file in between.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { claudeSystem, loadSteps, perplexitySystem, section, stepVersions } from './prompts.mjs';
import { parseJsonLoose } from './json.mjs';
import { SourceRegistry } from './sources.mjs';
import { renderSlidesMarkdown } from './render.mjs';
import { loadSkillCatalog, resolveSkillPlan, skillsForStep } from './skills.mjs';
import { applyMarketInputs } from './market.mjs';
import { applyRevision, averageScore, DEFAULT_ROUNDS, knownEvidenceIds, renderScorecard, weakSlides } from './grader.mjs';
import { renderFindings, runLookups, toolMenu, fetchJson as defaultFetchJson } from './tools/index.mjs';
import { checkpointAfter, founderDirection, parseCheckpoints, writeCheckpointPage } from './checkpoints.mjs';
import { lessonsForGrader } from './outcomes.mjs';
import { defaultMemoryDir, memoryForStep01, rememberRun } from './memory.mjs';
import { decideStage, IDEA_COMPETITOR_BRIEF, IDEA_RESEARCH_BRIEF } from './stage.mjs';

export const STEP_ORDER = ['01', '02', '03', '04', '04b', '05', '06', '07', '08', '09', '10', '11', '12'];
/** Steps that run inside another step's loop rather than in order (12b inside 12). */
export const LOOP_STEPS = ['12b'];
const INTAKE_FILE = '00-intake.json';

export function slugify(text) {
  return String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * @param {object} options
 * @param {string} options.runDir
 * @param {object} [options.intake] company, website, sources, audience, notes, stage. Required on a first run.
 * @param {{claude: object, perplexity: object}} options.engines
 * @param {string[]} [options.only] run only these steps
 * @param {string} [options.from] start at this step
 * @param {boolean} [options.force] redo steps whose outputs already exist
 * @param {boolean} [options.pauseForSources] same as checkpoints: ['sources']
 * @param {string|string[]} [options.checkpoints] founder checkpoints to stop at: facts, sources, story (or all)
 * @param {string} [options.memoryDir] company memory folder (default runs/_memory/<company-slug>)
 * @param {number} [options.graderRounds] rewrite rounds in step 12 (overrides the intake; default 2)
 * @param {(line: string) => void} [options.say]
 */
export async function runPipeline({ runDir, intake, engines, only, from, force = false, pauseForSources = false, checkpoints, graderRounds, memoryDir, say = console.log }) {
  mkdirSync(runDir, { recursive: true });
  const steps = loadSteps();
  const intakePath = join(runDir, INTAKE_FILE);
  if (intake) {
    const full = { ...intake, memory_dir: memoryDir ?? intake.memory_dir ?? defaultMemoryDir(runDir, slugify(intake.company)), run_slug: intake.run_slug || basename(runDir), created: new Date().toISOString(), prompt_versions: stepVersions(steps) };
    if (!existsSync(intakePath) || force) writeFileSync(intakePath, JSON.stringify(full, null, 2) + '\n');
  }
  if (!existsSync(intakePath)) throw new Error(`No ${INTAKE_FILE} in ${runDir}. Start a run with --company, --website and --source.`);
  const savedIntake = JSON.parse(readFileSync(intakePath, 'utf8'));
  if (graderRounds !== undefined) savedIntake.grader_rounds = graderRounds;
  const ctx = new RunContext({ runDir, intake: savedIntake, steps, engines, say });
  if (checkpoints !== undefined || pauseForSources) {
    savedIntake.checkpoints = parseCheckpoints([].concat(checkpoints ?? []).join(','), { pauseForSources });
    writeFileSync(intakePath, JSON.stringify(savedIntake, null, 2) + '\n');
  }
  const enabled = savedIntake.checkpoints ?? [];

  let order = STEP_ORDER;
  if (from) order = order.slice(Math.max(0, order.indexOf(from)));
  if (only?.length) order = order.filter((s) => only.includes(s));

  for (const id of order) {
    const step = steps[id];
    const outputs = [].concat(step.writes);
    const done = !force && outputs.every((f) => existsSync(join(runDir, f)));
    if (done) say(`  ${id} ${step.title}: already done, skipping`);
    else await runStep(id);

    const checkpoint = checkpointAfter(id, enabled, runDir);
    if (checkpoint) {
      const page = writeCheckpointPage(ctx, checkpoint);
      say(`\nPaused at the ${checkpoint} checkpoint. Read ${join(runDir, page)}, then create ${checkpoint.toUpperCase()}-APPROVED in the run folder and run the same command again.`);
      return { paused: true, checkpoint, runDir };
    }
  }
  return { paused: false, runDir };

  async function runStep(id) {
    const step = steps[id];
    if (id === '01') rmSync(join(runDir, '00-stage.json'), { force: true }); // redo the stage with the new facts
    say(`▶ ${id} ${step.title} (${step.engine})`);
    const started = Date.now();
    const written = await STEP_RUNNERS[id](ctx, step);
    if (id === '01') ctx.stagePlan();
    ctx.log({ step: id, name: step.name, version: step.version, engine: step.engine, seconds: Math.round((Date.now() - started) / 1000), outputs: written });
    say(`  ✓ wrote ${written.join(', ')}`);
    if (id === '12') ctx.remember();
  }
}

class RunContext {
  constructor({ runDir, intake, steps, engines, say }) {
    Object.assign(this, { runDir, intake, steps, engines, say });
    this.vars = { COMPANY: intake.company, WEBSITE: intake.website, RUN_SLUG: intake.run_slug, AUDIENCE: intake.audience };
  }

  path(name) {
    return join(this.runDir, name);
  }

  read(name) {
    return readFileSync(this.path(name), 'utf8');
  }

  readJson(name) {
    return JSON.parse(this.read(name));
  }

  write(name, content) {
    writeFileSync(this.path(name), typeof content === 'string' ? content.trimEnd() + '\n' : JSON.stringify(content, null, 2) + '\n');
    return name;
  }

  log(entry) {
    const logPath = this.path('run-log.json');
    const log = existsSync(logPath) ? JSON.parse(readFileSync(logPath, 'utf8')) : [];
    log.push({ ...entry, at: new Date().toISOString() });
    writeFileSync(logPath, JSON.stringify(log, null, 2) + '\n');
  }

  /** The step's `reads` files as labelled text blocks for Claude. Missing optional files are skipped. */
  /**
   * The skills chosen for this company. Before step 01 it is guessed from the intake;
   * once the company facts exist it is decided from them and saved to 00-skill-plan.json.
   */
  skillPlan() {
    const planPath = this.path('00-skill-plan.json');
    if (existsSync(planPath)) return JSON.parse(readFileSync(planPath, 'utf8'));
    this.catalog ??= loadSkillCatalog();
    const factsPath = this.path('01-company-facts.md');
    if (existsSync(factsPath)) {
      const plan = { ...resolveSkillPlan(readFileSync(factsPath, 'utf8')), based_on: '01-company-facts.md' };
      writeFileSync(planPath, JSON.stringify(plan, null, 2) + '\n');
      this.say(`  skills: ${plan.sector} company → ${plan.selected.join(', ')}`);
      return plan;
    }
    return resolveSkillPlan(`${this.intake.notes ?? ''}`);
  }

  /**
   * The run's path: `idea` for idea and pre-launch companies, `traction` otherwise.
   * Decided once the company facts exist and saved to 00-stage.json, so a person can
   * read it, and change it, before the later steps run.
   */
  stagePlan() {
    const planPath = this.path('00-stage.json');
    if (existsSync(planPath)) return JSON.parse(readFileSync(planPath, 'utf8'));
    const factsPath = this.path('01-company-facts.md');
    if (!existsSync(factsPath)) return decideStage(this.intake);
    const plan = { ...decideStage(this.intake, readFileSync(factsPath, 'utf8')), based_on: '01-company-facts.md' };
    writeFileSync(planPath, JSON.stringify(plan, null, 2) + '\n');
    this.say(`  stage: ${plan.stage}, public footprint ${plan.footprint} → ${plan.path} path (${plan.decided_by})`);
    return plan;
  }

  isIdeaPath() {
    return this.stagePlan().path === 'idea';
  }

  /** Saves what this run learned to the company memory: open questions and the grade. */
  remember() {
    const dir = this.intake.memory_dir;
    if (!dir) return;
    const deck = this.readJson('12-slides-graded.json');
    const card = this.readJson('12-scorecard.json');
    const best = card.rounds.reduce((m, r) => Math.max(m, r.average), 0);
    const questions = [...(deck.questions_for_founder ?? []), ...(card.final.questions_for_founder ?? [])];
    const { open } = rememberRun(dir, {
      company: this.intake.company,
      run: this.intake.run_slug,
      date: new Date().toISOString().slice(0, 10),
      stage: card.stage?.stage ?? null,
      grade: Number(best.toFixed(2)),
      questions,
    });
    this.say(`  memory: ${open} open questions for the founder in ${join(dir, 'questions-for-founder.md')}`);
  }

  skillsFor(step) {
    this.catalog ??= loadSkillCatalog();
    return skillsForStep(step, this.skillPlan(), this.catalog);
  }

  readsAsBlocks(step) {
    const blocks = [];
    for (const name of [].concat(step.reads)) {
      if (name === 'source-files') {
        blocks.push(...sourceBlocks(this.intake.sources ?? []));
        continue;
      }
      const file = name === 'intake' ? INTAKE_FILE : name;
      if (!existsSync(this.path(file))) continue;
      blocks.push({ type: 'text', text: `<file name="${file}">\n${this.read(file)}\n</file>` });
    }
    return blocks;
  }

  async claude(step, extraText) {
    const content = this.readsAsBlocks(step);
    if (extraText) content.push({ type: 'text', text: extraText });
    content.push({ type: 'text', text: `Do step ${step.step} (${step.title}) now. Return only the output it asks for.` });
    const direction = founderDirection(this.runDir, step.step);
    if (direction) content.splice(content.length - 1, 0, { type: 'text', text: direction });
    const extraShared = step.step !== '01' && this.isIdeaPath() ? ['idea-stage'] : [];
    const system = claudeSystem(step, { ...this.vars, STAGE: this.stagePlan().stage, TOOL_MENU: toolMenu() }, this.skillsFor(step), extraShared);
    const { text } = await this.engines.claude.complete({ system, content });
    return text;
  }

  async claudeJson(step, extraText) {
    const text = await this.claude(step, extraText);
    try {
      return parseJsonLoose(text);
    } catch {
      this.say('  (output was not valid JSON, asking once more)');
      return parseJsonLoose(await this.claude(step, `${extraText ?? ''}\nYour previous answer was not valid JSON. Return one JSON object only.`));
    }
  }
}

/** Founder material: PDFs go to Claude as documents; text files are inlined. */
function sourceBlocks(paths) {
  return paths.map((p) => {
    if (extname(p).toLowerCase() === '.pdf') {
      return {
        type: 'document',
        source: { type: 'base64', media_type: 'application/pdf', data: readFileSync(p).toString('base64') },
        title: basename(p),
      };
    }
    return { type: 'text', text: `<file name="${basename(p)}">\n${readFileSync(p, 'utf8')}\n</file>` };
  });
}

/** Research questions go to the public web, so the company's name must not be in them. */
export function scrubQuestion(question, company) {
  if (!company) return question;
  const escaped = company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return question.replace(new RegExp(escaped, 'gi'), 'the company');
}

const STEP_RUNNERS = {
  async '01'(ctx, step) {
    const memory = memoryForStep01(ctx.intake.memory_dir);
    if (memory) ctx.say('    reading the company memory from earlier runs');
    return [ctx.write(step.writes, await ctx.claude(step, memory ?? undefined))];
  },

  async '02'(ctx, step) {
    const { sector, research_priority: priority } = ctx.skillPlan();
    const brief = [`Research priorities for a ${sector} company, most important first: ${priority.join(', ')}. Use them to choose and order the questions where the facts make them relevant.`];
    if (ctx.isIdeaPath()) brief.push('', IDEA_RESEARCH_BRIEF);
    const plan = await ctx.claudeJson(step, brief.join('\n'));
    if (!Array.isArray(plan.questions) || plan.questions.length === 0) throw new Error('Step 02 returned no research questions.');
    plan.questions = plan.questions.map((q) => ({ ...q, question: scrubQuestion(q.question, ctx.intake.company) }));
    return [ctx.write(step.writes, plan)];
  },

  async '03'(ctx, step) {
    const plan = ctx.readJson('02-research-plan.json');
    const system = perplexitySystem(step, ctx.vars);
    const registry = new SourceRegistry('R');
    const out = [`# Public research: ${ctx.intake.company}`, '', 'Each finding cites its source ID. Sources, with URLs and dates, are in 03-sources.json.', ''];
    for (const q of plan.questions) {
      ctx.say(`    ${q.id}: ${q.question}`);
      const user = [`Research question (${q.purpose}): ${q.question}`, plan.geography ? `Geography: ${plan.geography}` : '', plan.company_category ? `Category: ${plan.company_category}` : '']
        .filter(Boolean)
        .join('\n');
      const { text, sources } = await ctx.engines.perplexity.complete({ system, user, model: step.model });
      out.push(`## ${q.id} (${q.purpose}): ${q.question}`, '', registry.relabel(text, sources, { question: q.id }), '');
    }
    return [ctx.write('03-research.md', out.join('\n')), ctx.write('03-sources.json', registry.list)];
  },

  async '04'(ctx, step) {
    const facts = ctx.read('01-company-facts.md');
    const described = section(facts, 'What the company is') || facts.slice(0, 3000);
    // On the idea path the company isn't on the web, and its name would only find namesakes.
    const user = ctx.isIdeaPath()
      ? [IDEA_COMPETITOR_BRIEF, '', 'What the company plans to do:', scrubQuestion(described, ctx.intake.company)].join('\n')
      : [`Company: ${ctx.intake.company}`, `Website: ${ctx.intake.website}`, '', 'What the company is:', described].join('\n');
    const { text, sources } = await ctx.engines.perplexity.complete({ system: perplexitySystem(step, ctx.vars), user, model: step.model });
    const registry = new SourceRegistry('C');
    const body = registry.relabel(text, sources);
    return [
      ctx.write('04-competitors.md', `# Competitors and substitutes: ${ctx.intake.company}\n\nSources, with URLs and dates, are in 04-sources.json.\n\n${body}`),
      ctx.write('04-sources.json', registry.list),
    ];
  },

  // Data tools: Claude picks official-statistics lookups, the runner calls the APIs.
  async '04b'(ctx, step) {
    const plan = await ctx.claudeJson(step);
    const lookups = Array.isArray(plan.lookups) ? plan.lookups.slice(0, 6) : [];
    const fetchJson = ctx.engines.fetchJson ?? defaultFetchJson;
    const result = await runLookups(lookups, { fetchJson, env: ctx.engines.env ?? process.env, say: ctx.say });
    const data = { lookups, not_covered: plan.not_covered ?? null, ...result };
    return [ctx.write('04b-data.md', renderFindings(result)), ctx.write('04b-data.json', data)];
  },

  async '05'(ctx, step) {
    const { markdown, data } = applyMarketInputs(await ctx.claude(step));
    return [ctx.write('05-market-size.md', markdown), ctx.write('05-market-size.json', data)];
  },

  async '06'(ctx, step) {
    return [ctx.write(step.writes, await ctx.claude(step))];
  },

  async '07'(ctx, step) {
    const outline = await ctx.claudeJson(step);
    if (!Array.isArray(outline.slides) || outline.slides.length === 0) throw new Error('Step 07 returned no slides.');
    return [ctx.write(step.writes, outline)];
  },

  async '08'(ctx, step) {
    return [ctx.write(step.writes, await ctx.claude(step))];
  },

  async '09'(ctx, step) {
    const review = await ctx.claudeJson(step);
    review.findings ??= [];
    review.recheck_on_web ??= [];
    return [ctx.write(step.writes, review)];
  },

  async '10'(ctx, step) {
    const { recheck_on_web: claims = [] } = ctx.readJson('09-claim-review.json');
    if (claims.length === 0) return [ctx.write(step.writes, { verifications: [], note: 'Step 09 listed no claims to re-check.' })];
    const user = [`Company: ${ctx.intake.company} (${ctx.intake.website})`, '', 'Claims to verify:', ...claims.map((c, i) => `${i + 1}. ${c.claim}`)].join('\n');
    const { text, sources } = await ctx.engines.perplexity.complete({ system: perplexitySystem(step, ctx.vars), user, model: step.model });
    let result;
    try {
      result = parseJsonLoose(text);
    } catch {
      result = { verifications: [], unparsed: text };
    }
    result.verifications = (result.verifications ?? []).map((v) => ({ ...v, slot: claims[v.claim_index - 1]?.slot ?? null }));
    result.sources = sources;
    return [ctx.write(step.writes, result)];
  },

  async '11'(ctx, step) {
    const deck = await ctx.claudeJson(step);
    if (!Array.isArray(deck.slides) || deck.slides.length === 0) throw new Error('Step 11 returned no slides.');
    deck.source ??= ctx.intake.run_slug;
    deck.company ??= ctx.intake.company;
    deck.slide_count ??= deck.slides.length;
    deck.captured_count ??= deck.slides.length;
    deck.missing_slots ??= [];
    return [ctx.write('11-slides.json', deck), ctx.write('11-deck-content-final.md', renderSlidesMarkdown(deck))];
  },

  // The grader loop. Grade every slide; rewrite the weak ones from evidence already in the
  // run (12b); grade again. Stops when nothing is weak, the score stops improving, or the
  // round limit (intake.grader_rounds, default 2 rewrites) is reached. Keeps the best deck.
  async '12'(ctx, step) {
    const reviseStep = ctx.steps['12b'];
    const maxRevisions = Number(ctx.intake.grader_rounds ?? DEFAULT_ROUNDS);
    const knownIds = knownEvidenceIds(ctx.runDir);
    let deck = ctx.readJson('11-slides.json');
    ctx.write('12-slides-graded.json', deck);
    const rounds = [];
    let best = null;
    const lessons = lessonsForGrader(ctx.runDir) ?? undefined;
    for (let round = 1; ; round++) {
      const grade = await ctx.claudeJson(step, lessons);
      const weak = weakSlides(grade).map((s) => s.slot);
      const average = averageScore(grade);
      const entry = { round, average, weak };
      rounds.push(entry);
      ctx.say(`    round ${round}: average ${average.toFixed(2)}, weak ${weak.join(', ') || 'none'}`);
      const improved = !best || average > best.average;
      if (improved) best = { deck, grade, average };
      if (weak.length === 0) entry.stopped = 'no weak slides left';
      else if (!improved) entry.stopped = 'the last rewrite did not raise the score, so the previous version is kept';
      else if (round > maxRevisions) entry.stopped = `reached the limit of ${maxRevisions} rewrite rounds`;
      if (entry.stopped) break;

      ctx.write('12-round-grade.json', grade);
      const revision = await ctx.claudeJson(reviseStep);
      const result = applyRevision(deck, revision, { sentBack: weak, knownIds });
      entry.accepted = result.accepted;
      entry.rejected = result.rejected;
      for (const r of result.rejected) ctx.say(`    kept slide ${r.slot}: ${r.reason}`);
      if (result.accepted.length === 0) {
        entry.stopped = 'no rewrite could be accepted';
        break;
      }
      deck = result.deck;
      ctx.write('12-slides-graded.json', deck);
    }
    const stage = ctx.stagePlan();
    return [
      ctx.write('12-slides-graded.json', best.deck),
      ctx.write('12-deck-content-graded.md', renderSlidesMarkdown(best.deck)),
      ctx.write('12-scorecard.json', { stage, final: best.grade, rounds }),
      ctx.write('12-scorecard.md', renderScorecard({ company: ctx.intake.company, grade: best.grade, rounds, stage })),
    ];
  },
};
