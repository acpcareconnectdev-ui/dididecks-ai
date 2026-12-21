import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CORE_SKILLS, inferSector, loadSkillCatalog, resolveSkillPlan, SECTOR_SKILLS, skillsForStep } from '../src/skills.mjs';
import { loadSteps } from '../src/prompts.mjs';
import { runPipeline } from '../src/run.mjs';
import { createMockClaude, createMockPerplexity } from '../src/engines/mock.mjs';

const catalog = loadSkillCatalog();

test('all Deck V4 skills and the DidiDecks additions are present and well-formed', () => {
  assert.equal(Object.keys(catalog).length, 24);
  for (const skill of Object.values(catalog)) {
    assert.ok(skill.description, `${skill.name} has no description`);
    assert.ok(skill.phases.length, `${skill.name} has no phases`);
  }
  for (const name of [...CORE_SKILLS, ...Object.values(SECTOR_SKILLS), 'market-sizing', 'constructive-review', 'whole-deck-design']) {
    assert.ok(catalog[name], `missing skill ${name}`);
  }
});

test('the sector skill joins the core set when the material points at a sector', () => {
  assert.equal(inferSector('A two-sided marketplace with a take rate'), 'marketplace');
  assert.equal(inferSector('A bakery'), 'general');
  const plan = resolveSkillPlan('Subscription software for clinics');
  assert.equal(plan.sector, 'saas');
  assert.ok(plan.selected.includes('saas-economics'));
  assert.ok(!resolveSkillPlan('A bakery').selected.some((s) => s.endsWith('-economics') && s !== 'customer-economics'));
});

test('each step loads only skills for its phase, plus the ones it names', () => {
  const steps = loadSteps();
  const plan = resolveSkillPlan('Subscription software');
  const memo = skillsForStep(steps['06'], plan, catalog);
  assert.ok(memo.includes('ic-critique') && memo.includes('saas-economics') && memo.includes('vc-evidence-rubric'));
  assert.ok(!memo.includes('presentation-layout'));
  assert.deepEqual(skillsForStep(steps['05'], plan, catalog), ['market-sizing']);
  assert.ok(skillsForStep(steps['07'], plan, catalog).includes('narrative-architecture'));
});

test('a run records the skill plan and gives step 02 the sector research priorities', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-pipeline-skills-'));
  const source = join(dir, 'notes.md');
  writeFileSync(source, 'Booking software for clinics.');
  const engines = { claude: createMockClaude(), perplexity: createMockPerplexity() };
  const runDir = join(dir, 'run');
  await runPipeline({ runDir, intake: { company: 'Mock Co', website: 'https://mock.example', sources: [source] }, engines, only: ['01', '02', '06'], say: () => {} });
  const plan = JSON.parse(readFileSync(join(runDir, '00-skill-plan.json'), 'utf8'));
  assert.equal(plan.sector, 'saas');
  const step02 = engines.claude.calls.find((c) => c.step === '02');
  assert.ok(step02.content.some((b) => /Research priorities for a saas company/.test(b.text ?? '')));
  const step06 = engines.claude.calls.find((c) => c.step === '06');
  assert.match(step06.system, /# Skill: saas-economics/);
});
