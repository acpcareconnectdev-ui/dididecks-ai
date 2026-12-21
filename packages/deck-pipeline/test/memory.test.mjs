import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { memoryForStep01, parseQuestions, rememberRun } from '../src/memory.mjs';
import { runPipeline } from '../src/run.mjs';
import { createMockClaude, createMockPerplexity, mockFetchJson, MOCK_ENV } from '../src/engines/mock.mjs';

test('questions keep their answers when a later run adds more', () => {
  const dir = mkdtempSync(join(tmpdir(), 'memory-'));
  rememberRun(dir, { company: 'X', run: 'r1', date: '2026-12-01', stage: 'idea', grade: 1.5, questions: ['What is revenue?', 'Who is the CTO?'] });
  const file = join(dir, 'questions-for-founder.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('  Answer: \n', '  Answer: None yet; first pilot in March.\n'));
  const { open, total } = rememberRun(dir, { company: 'X', run: 'r2', date: '2026-12-20', stage: 'idea', grade: 2, questions: ['what is REVENUE?', 'How many interviews?'] });
  assert.equal(total, 3);
  assert.equal(open, 2);
  const items = parseQuestions(readFileSync(file, 'utf8'));
  assert.equal(items[0].answer, 'None yet; first pilot in March.');
  assert.equal(items[2].asked, '2026-12-20 (r2)');
  assert.equal(JSON.parse(readFileSync(join(dir, 'runs.json'), 'utf8')).length, 2);
});

test('step 01 gets answers and corrections, not the blank template', () => {
  const dir = mkdtempSync(join(tmpdir(), 'memory-'));
  assert.equal(memoryForStep01(join(dir, 'nothing')), null);
  rememberRun(dir, { company: 'X', run: 'r1', date: '2026-12-01', questions: ['Q one?'] });
  let text = memoryForStep01(dir);
  assert.doesNotMatch(text, /Example/);
  assert.doesNotMatch(text, /## Founder answers/);
  writeFileSync(join(dir, 'corrections.md'), readFileSync(join(dir, 'corrections.md'), 'utf8') + '- Never call it a marketplace.\n');
  const qf = join(dir, 'questions-for-founder.md');
  writeFileSync(qf, readFileSync(qf, 'utf8').replace('  Answer: ', '  Answer: Yes, 12 interviews.'));
  text = memoryForStep01(dir);
  assert.match(text, /Never call it a marketplace/);
  assert.match(text, /A: Yes, 12 interviews\./);
});

test('a second run reads what the first run left in memory', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'memory-run-'));
  const source = join(dir, 'notes.md');
  writeFileSync(source, 'Mock Co. 40 paying clinics.');
  const engines = () => ({ claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV });
  const intake = { company: 'Mock Co', website: 'https://mock.example', sources: [source] };
  await runPipeline({ runDir: join(dir, 'runs', 'first'), intake, engines: engines(), say: () => {} });
  const memDir = join(dir, 'runs', '_memory', 'mock-co');
  assert.ok(existsSync(join(memDir, 'questions-for-founder.md')));
  const qf = join(memDir, 'questions-for-founder.md');
  assert.match(readFileSync(qf, 'utf8'), /What is monthly revenue\?/);
  writeFileSync(qf, readFileSync(qf, 'utf8').replace(/(What is monthly revenue\?\n  Asked: .*\n  Answer: )/, '$1£8k in November 2026'));

  const second = engines();
  await runPipeline({ runDir: join(dir, 'runs', 'second'), intake, engines: second, only: ['01'], say: () => {} });
  const step01 = second.claude.calls[0].content.map((b) => b.text ?? '').join('\n');
  assert.match(step01, /<company-memory>/);
  assert.match(step01, /£8k in November 2026/);
});
