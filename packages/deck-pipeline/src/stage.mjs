// Decides which path a run takes. Most companies this pipeline sees are tiny, pre-launch or
// only an idea, so a web search about the company itself finds nothing. Those runs take the
// idea path: research the problem, market, competitors and comparable companies instead,
// take company facts only from the founder, and turn missing traction into questions.

export const STAGES = ['idea', 'pre-launch', 'early-revenue', 'scaling'];
export const IDEA_STAGES = new Set(['idea', 'pre-launch']);
export const FOOTPRINTS = ['none', 'thin', 'some'];

/** Reads the "## Stage" section step 01 writes: `stage: idea` and `public footprint: none`. */
export function parseStageSection(facts) {
  const block = facts.match(/^## Stage\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] ?? '';
  const stage = block.match(/stage:\s*([a-z-]+)/i)?.[1]?.toLowerCase();
  const footprint = block.match(/public footprint:\s*([a-z]+)/i)?.[1]?.toLowerCase();
  return {
    stage: STAGES.includes(stage) ? stage : null,
    footprint: FOOTPRINTS.includes(footprint) ? footprint : null,
  };
}

/** Counts company facts marked `[actual]` that show customers or money coming in. */
export function tractionFactCount(facts) {
  return facts
    .split('\n')
    .filter((line) => /^\s*-\s*F\d+\s*\[actual\]/i.test(line))
    .filter((line) => /(revenue|customer|client|paying|users?|subscri|order|sales|arr|mrr|£|\$|€)/i.test(line)).length;
}

/**
 * @param {object} intake  may carry `stage` set by the person running the pipeline
 * @param {string} [facts] 01-company-facts.md, once it exists
 * @returns {{stage: string, footprint: string, path: 'idea'|'traction', decided_by: string}}
 */
export function decideStage(intake = {}, facts = '') {
  const override = String(intake.stage ?? '').toLowerCase();
  const fromFacts = parseStageSection(facts);
  const traction = tractionFactCount(facts);
  let stage;
  let decidedBy;
  if (STAGES.includes(override)) {
    stage = override;
    decidedBy = 'intake (--stage)';
  } else if (fromFacts.stage) {
    stage = fromFacts.stage;
    decidedBy = 'step 01 (Stage section)';
  } else {
    stage = traction === 0 ? 'idea' : 'early-revenue';
    decidedBy = `count of [actual] traction facts (${traction})`;
  }
  const footprint = fromFacts.footprint ?? (intake.website ? 'thin' : 'none');
  // A company with no web presence and no traction facts is treated as idea stage even if
  // step 01 guessed higher: there is nothing public to check its claims against.
  if (!IDEA_STAGES.has(stage) && footprint === 'none' && traction === 0 && decidedBy !== 'intake (--stage)') {
    stage = 'pre-launch';
    decidedBy += '; no public footprint and no traction facts';
  }
  return { stage, footprint, path: IDEA_STAGES.has(stage) ? 'idea' : 'traction', traction_facts: traction, decided_by: decidedBy };
}

/** What the planner adds to step 02 on the idea path. */
export const IDEA_RESEARCH_BRIEF = [
  'This company is at idea or pre-launch stage with little or no public footprint, so research about the company itself will find nothing.',
  'Plan questions about the world around it instead:',
  '- problem: who has the problem, how often, and what it costs them today (time, money, risk), with dated sources;',
  '- buyer: who would pay, their budget line and how they buy today;',
  '- market_size: the official count of the buyers and the prices they pay for comparable products, for a bottom-up size;',
  '- competitors: direct products, adjacent platforms and substitutes, including doing nothing;',
  '- comparable_outcomes: companies that started with a similar idea, how they found their first customers, what they charged, and what they raised at a similar stage;',
  '- why_now: the change that makes this possible or urgent now.',
  'Ask nothing about the company, its founders or its traction.',
].join('\n');

/** What step 04 asks Perplexity for on the idea path, with no company name or website. */
export const IDEA_COMPETITOR_BRIEF = [
  'This is an idea-stage company with no public presence. Do not look for the company itself.',
  'List the alternatives a buyer would consider for the product described, as usual.',
  'Then add a section "Comparable companies": 3 to 5 companies that started with a similar idea,',
  'with when they started, their first buyers, their public pricing, and what they raised at seed, each with a citation.',
].join('\n');
