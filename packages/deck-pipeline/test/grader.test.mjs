import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyRevision, averageScore, citedIds, weakSlides } from '../src/grader.mjs';
import { runPipeline } from '../src/run.mjs';
import { createMockClaude, createMockPerplexity, mockFetchJson, MOCK_ENV } from '../src/engines/mock.mjs';

const deck = {
  company: 'Mock Co',
  slides: [
    { slot: '01', title: 'Cover', blocks: [{ type: 'h1', text: 'Booking [F1]' }], citations: [{ id: 'F1' }] },
    { slot: '02', title: 'Traction', blocks: [{ type: 'stat', text: '40' }], citations: [{ id: 'F2' }] },
  ],
  questions_for_founder: ['Revenue?'],
};
const knownIds = new Set(['F1', 'F2', 'R1']);

test('weak slides are the fixable ones below 2', () => {
  const grade = { slides: [{ slot: '01', score: 1 }, { slot: '02', score: 0, fixable: false }, { slot: '03', score: 3 }] };
  assert.deepEqual(weakSlides(grade).map((s) => s.slot), ['01']);
  assert.equal(averageScore(grade), 4 / 3);
});

test('a rewrite citing evidence the run does not have is rejected', () => {
  const revision = {
    slides: [{ slot: '02', title: 'Traction', blocks: [{ type: 'stat', text: '£2m ARR [F99]' }], citations: [{ id: 'F2' }] }],
    changes: [{ slot: '02', what: 'added ARR', why: 'weak' }],
  };
  const { deck: out, accepted, rejected } = applyRevision(deck, revision, { sentBack: ['02'], knownIds });
  assert.deepEqual(accepted, []);
  assert.match(rejected[0].reason, /F99/);
  assert.equal(out.slides[1].blocks[0].text, '40');
  assert.equal(out.changes.length, 0);
});

test('only slides the grader sent back can be rewritten', () => {
  const revision = { slides: [{ slot: '01', title: 'New cover', citations: [{ id: 'F1' }] }] };
  const { accepted, rejected } = applyRevision(deck, revision, { sentBack: ['02'], knownIds });
  assert.deepEqual(accepted, []);
  assert.equal(rejected[0].slot, '01');
});

test('an accepted rewrite replaces the slide and adds its founder questions', () => {
  const revision = {
    slides: [{ slot: '02', title: 'Traction', blocks: [{ type: 'stat', text: '40', sub: '2024' }], citations: [{ id: 'F2' }, { id: 'R1' }] }],
    changes: [{ slot: '02', what: 'added year', why: 'no period' }],
    questions_for_founder: ['When counted?'],
  };
  const { deck: out, accepted } = applyRevision(deck, revision, { sentBack: ['02'], knownIds });
  assert.deepEqual(accepted, ['02']);
  assert.equal(out.slides[1].blocks[0].sub, '2024');
  assert.deepEqual(out.questions_for_founder, ['Revenue?', 'When counted?']);
  assert.equal(out.changes[0].to, 'added year');
  assert.deepEqual(citedIds(out.slides[0]).sort(), ['F1']);
});

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'deck-pipeline-grader-'));
  const source = join(dir, 'notes.md');
  writeFileSync(source, 'Mock Co. 40 paying clinics.');
  return {
    runDir: join(dir, 'run'),
    engines: { claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV },
    intake: { company: 'Mock Co', website: 'https://mock.example', sources: [source] },
  };
}

test('the loop grades, rewrites the weak slide, grades again and stops', async () => {
  const { runDir, engines, intake } = setup();
  await runPipeline({ runDir, intake, engines, say: () => {} });
  const steps = engines.claude.calls.map((c) => c.step).filter((s) => s.startsWith('12'));
  assert.deepEqual(steps, ['12', '12b', '12']);
  const card = JSON.parse(readFileSync(join(runDir, '12-scorecard.json'), 'utf8'));
  assert.equal(card.rounds.length, 2);
  assert.deepEqual(card.rounds[0].accepted, ['02']);
  assert.equal(card.rounds[1].stopped, 'no weak slides left');
  const graded = JSON.parse(readFileSync(join(runDir, '12-slides-graded.json'), 'utf8'));
  assert.equal(graded.slides[1].blocks[0].sub, 'paying clinics, 2024');
  assert.match(readFileSync(join(runDir, '12-scorecard.md'), 'utf8'), /## Grader loop/);
});

test('--grader-rounds 0 grades without rewriting', async () => {
  const { runDir, engines, intake } = setup();
  await runPipeline({ runDir, intake, engines, graderRounds: 0, say: () => {} });
  const steps = engines.claude.calls.map((c) => c.step).filter((s) => s.startsWith('12'));
  assert.deepEqual(steps, ['12']);
  const card = JSON.parse(readFileSync(join(runDir, '12-scorecard.json'), 'utf8'));
  assert.match(card.rounds[0].stopped, /limit of 0/);
});

test('the grader uses the idea rubric context on the idea path', async () => {
  const { runDir, engines, intake } = setup();
  await runPipeline({ runDir, intake: { ...intake, stage: 'idea' }, engines, say: () => {} });
  const grade = engines.claude.calls.find((c) => c.step === '12');
  assert.match(grade.system, /### Idea rubric/);
  assert.match(grade.system, /# Idea-stage rules/);
  assert.ok(grade.content.some((b) => /"path": "idea"/.test(b.text ?? '')));
});
