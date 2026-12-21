import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareScores, learn, readOutcomes, recordOutcome } from '../src/outcomes.mjs';
import { runPipeline } from '../src/run.mjs';
import { createMockClaude, createMockPerplexity, mockFetchJson, MOCK_ENV } from '../src/engines/mock.mjs';
import { createAgentTools } from '../src/agent/tools.mjs';

function fakeRun(runsDir, name, { path = 'idea', scores }) {
  const dir = join(runsDir, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '00-intake.json'), JSON.stringify({ company: name, prompt_versions: { '12': 'score-deck@v2' }, memory_dir: join(runsDir, '_memory', name) }));
  writeFileSync(join(dir, '12-scorecard.json'), JSON.stringify({ stage: { stage: path, path }, final: { rubric: path, questions: scores.map((score, i) => ({ n: i + 1, question: `Q${i + 1}`, score })) } }));
  return dir;
}

test('outcomes are compared per rubric question, with small numbers marked', () => {
  const runsDir = mkdtempSync(join(tmpdir(), 'outcomes-'));
  for (let i = 0; i < 3; i++) recordOutcome(fakeRun(runsDir, `good${i}`, { scores: [3, 2] }), { result: 'meeting' });
  for (let i = 0; i < 3; i++) recordOutcome(fakeRun(runsDir, `weak${i}`, { scores: [1, 2] }), { result: 'pass', reason: 'Problem not proven' });
  recordOutcome(fakeRun(runsDir, 'one', { path: 'traction', scores: [3] }), { result: 'term-sheet' });

  const outcomes = readOutcomes(join(runsDir, '_learning'));
  assert.equal(outcomes.length, 7);
  const rows = compareScores(outcomes);
  const q1 = rows.find((r) => r.rubric === 'idea' && r.n === 1);
  assert.equal(q1.gap, 2);
  assert.equal(q1.enough, true);
  assert.equal(rows.find((r) => r.rubric === 'traction').enough, false);

  const { path } = learn(runsDir);
  const lessons = readFileSync(path, 'utf8');
  assert.match(lessons, /idea rubric, question 1 \(Q1\): decks that got meetings scored 2\.00 higher/);
  assert.match(lessons, /"Problem not proven"/);
  assert.ok(existsSync(join(runsDir, '_memory', 'good0', 'outcomes.jsonl')));
  assert.throws(() => recordOutcome(join(runsDir, 'good0'), { result: 'maybe' }), /result must be one of/);
});

test('the grader reads the lessons, and an agent can record an outcome', async () => {
  const runsDir = mkdtempSync(join(tmpdir(), 'outcomes-run-'));
  const notes = join(runsDir, '..', `notes-${Date.now()}.md`);
  writeFileSync(notes, 'Mock Co. 40 paying clinics.');
  const engines = () => ({ claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV });
  const intake = { company: 'Mock Co', website: 'https://mock.example', sources: [notes] };
  await runPipeline({ runDir: join(runsDir, 'first'), intake, engines: engines(), say: () => {} });

  const tools = createAgentTools({ runsDir });
  const out = tools.record_deck_outcome({ run: 'first', result: 'pass', investor: 'seed fund', reason: 'Too early' });
  assert.equal(out.outcomes_so_far, 1);
  assert.ok(existsSync(join(runsDir, '_learning', 'LESSONS.md')));

  const e = engines();
  await runPipeline({ runDir: join(runsDir, 'second'), intake, engines: e, graderRounds: 0, say: () => {} });
  const grade = e.claude.calls.find((c) => c.step === '12').content.map((b) => b.text ?? '').join('\n');
  assert.match(grade, /<lessons-from-outcomes>[\s\S]*Too early/);
});
