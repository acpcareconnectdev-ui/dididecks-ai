import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { claudeSystem, loadSteps, parseFrontmatter, perplexitySystem, PROMPTS_DIR, SKILLS_DIR } from '../src/prompts.mjs';
import { LOOP_STEPS, STEP_ORDER } from '../src/run.mjs';

const steps = loadSteps();

test('every step 01-12 and loop step 12b has a prompt file with a complete header', () => {
  assert.deepEqual(Object.keys(steps).sort(), [...STEP_ORDER, ...LOOP_STEPS].sort());
  for (const step of Object.values(steps)) {
    for (const key of ['step', 'name', 'title', 'engine', 'format', 'reads', 'writes', 'version', 'origin']) {
      assert.ok(step[key] !== undefined && step[key] !== '', `${step.file} is missing "${key}"`);
    }
    assert.ok(['claude', 'perplexity'].includes(step.engine), `${step.file}: unknown engine ${step.engine}`);
  }
});

test('shared rules and skills named in headers exist', () => {
  for (const step of Object.values(steps)) {
    for (const name of [].concat(step.shared ?? [])) {
      assert.ok(existsSync(join(PROMPTS_DIR, 'shared', `${name}.md`)), `${step.file}: missing shared/${name}.md`);
    }
    for (const name of [].concat(step.skills ?? [])) {
      assert.ok(existsSync(join(SKILLS_DIR, name, 'SKILL.md')), `${step.file}: missing skills/${name}`);
    }
  }
});

test('Claude steps get their body, shared rules and skills; variables are filled', () => {
  const system = claudeSystem(steps['05'], { COMPANY: 'Acme' });
  assert.match(system, /# Step 05/);
  assert.match(system, /# Evidence rules/);
  assert.match(system, /# Skill: market-sizing/);
  assert.match(system, /# Market size: Acme/);
  assert.doesNotMatch(system, /\{\{COMPANY\}\}/);
});

test('Perplexity steps send only their Perplexity section', () => {
  for (const id of ['03', '04', '10']) {
    assert.equal(steps[id].engine, 'perplexity');
    const system = perplexitySystem(steps[id], {});
    assert.ok(system.length > 200);
    assert.doesNotMatch(system, /^# Step/m);
  }
});

test('frontmatter parser reads scalars and lists', () => {
  const { meta, body } = parseFrontmatter('---\nstep: "07"\nreads: [a.md, b.json]\n---\n# Body');
  assert.equal(meta.step, '07');
  assert.deepEqual(meta.reads, ['a.md', 'b.json']);
  assert.equal(body, '# Body');
});
