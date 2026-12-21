import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decideStage, parseStageSection, tractionFactCount } from '../src/stage.mjs';
import { runPipeline } from '../src/run.mjs';
import { createMockClaude, createMockPerplexity, mockFetchJson, MOCK_ENV } from '../src/engines/mock.mjs';

const IDEA_FACTS = `# Company facts: Tiny Co

## Facts
- F1 [plan] Will launch a booking app for dog walkers in 2027. "launching 2027" (notes)
- F2 [actual] Founder ran a dog-walking business for 6 years. "6 years running Paws" (notes)

## Stage
stage: idea
public footprint: none
No product yet (F1).
`;

test('reads the Stage section step 01 writes', () => {
  assert.deepEqual(parseStageSection(IDEA_FACTS), { stage: 'idea', footprint: 'none' });
  assert.deepEqual(parseStageSection('# no stage here'), { stage: null, footprint: null });
});

test('counts only actual facts that show customers or money', () => {
  assert.equal(tractionFactCount(IDEA_FACTS), 0);
  assert.equal(tractionFactCount('- F3 [actual] 40 paying clinics\n- F4 [target] £1m revenue'), 1);
});

test('the stage comes from --stage first, then step 01, then the facts', () => {
  assert.equal(decideStage({ stage: 'pre-launch' }, '').path, 'idea');
  assert.equal(decideStage({}, IDEA_FACTS).path, 'idea');
  assert.equal(decideStage({ website: 'https://x' }, '- F1 [actual] 40 paying clinics').path, 'traction');
  assert.equal(decideStage({}, '- F1 [plan] an app').stage, 'idea');
});

test('a company with no footprint and no traction facts takes the idea path whatever step 01 guessed', () => {
  const facts = '## Facts\n- F1 [plan] an app\n\n## Stage\nstage: early-revenue\npublic footprint: none\n';
  const plan = decideStage({}, facts);
  assert.equal(plan.path, 'idea');
  assert.equal(plan.stage, 'pre-launch');
});

test('an idea-stage run researches the world around the company, not the company', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-pipeline-idea-'));
  const source = join(dir, 'notes.md');
  writeFileSync(source, 'Tiny Co: an idea for dog walkers.');
  const engines = { claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV };
  const runDir = join(dir, 'run');
  const intake = { company: 'Tiny Co', website: null, sources: [source], audience: 'angel', stage: 'idea' };
  await runPipeline({ runDir, intake, engines, only: ['01', '02', '03', '04', '05', '06'], say: () => {} });

  const stage = JSON.parse(readFileSync(join(runDir, '00-stage.json'), 'utf8'));
  assert.equal(stage.path, 'idea');
  assert.equal(stage.decided_by, 'intake (--stage)');

  for (const call of engines.perplexity.calls) assert.doesNotMatch(call.user, /tiny co/i);
  const competitorCall = engines.perplexity.calls.at(-1);
  assert.match(competitorCall.user, /Comparable companies/);
  assert.doesNotMatch(competitorCall.user, /Website:/);

  const byStep = Object.fromEntries(engines.claude.calls.map((c) => [c.step, c]));
  assert.doesNotMatch(byStep['01'].system, /# Idea-stage rules/);
  assert.match(byStep['06'].system, /# Idea-stage rules/);
  const plannerBrief = byStep['02'].content.map((b) => b.text ?? '').join('\n');
  assert.match(plannerBrief, /comparable_outcomes/);
  assert.match(plannerBrief, /Ask nothing about the company/);
});

test('a company with traction keeps the usual path', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-pipeline-traction-'));
  const source = join(dir, 'notes.md');
  writeFileSync(source, 'Mock Co. 40 paying clinics.');
  const engines = { claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV };
  const runDir = join(dir, 'run');
  await runPipeline({ runDir, intake: { company: 'Mock Co', website: 'https://mock.example', sources: [source] }, engines, only: ['01', '04', '06'], say: () => {} });
  assert.equal(JSON.parse(readFileSync(join(runDir, '00-stage.json'), 'utf8')).path, 'traction');
  assert.match(engines.perplexity.calls[0].user, /Website: https:\/\/mock.example/);
  assert.ok(existsSync(join(runDir, '06-investment-memo.md')));
  assert.doesNotMatch(engines.claude.calls.at(-1).system, /# Idea-stage rules/);
});
