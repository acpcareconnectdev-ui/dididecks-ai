import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { parseCheckpoints } from '../src/checkpoints.mjs';
import { runPipeline } from '../src/run.mjs';
import { createMockClaude, createMockPerplexity, mockFetchJson, MOCK_ENV } from '../src/engines/mock.mjs';
import { createAgentTools } from '../src/agent/tools.mjs';

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'checkpoints-'));
  const source = join(dir, 'notes.md');
  writeFileSync(source, 'Mock Co. 40 paying clinics.');
  return { dir, source, runDir: join(dir, 'runs', 'mock'), intake: { company: 'Mock Co', website: 'https://mock.example', sources: [source] } };
}
const engines = () => ({ claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV });
const quiet = () => {};

test('checkpoint names are checked', () => {
  assert.deepEqual(parseCheckpoints('story, facts'), ['story', 'facts']);
  assert.deepEqual(parseCheckpoints('all'), ['facts', 'sources', 'story']);
  assert.deepEqual(parseCheckpoints('', { pauseForSources: true }), ['sources']);
  assert.throws(() => parseCheckpoints('ask'), /Unknown checkpoint: ask/);
});

test('the run stops at each checkpoint, stays stopped until approved, and passes notes on', async () => {
  const { runDir, intake } = setup();
  const first = await runPipeline({ runDir, intake, engines: engines(), checkpoints: ['facts', 'story'], say: quiet });
  assert.equal(first.checkpoint, 'facts');
  assert.match(readFileSync(join(runDir, 'FACTS-TO-APPROVE.md'), 'utf8'), /## Stage decided/);
  assert.ok(!existsSync(join(runDir, '02-research-plan.json')));

  const again = await runPipeline({ runDir, engines: engines(), say: quiet });
  assert.equal(again.checkpoint, 'facts', 'a re-run without approval stays at the checkpoint');

  writeFileSync(join(runDir, 'FACTS-APPROVED'), '');
  const second = await runPipeline({ runDir, engines: engines(), say: quiet });
  assert.equal(second.checkpoint, 'story');
  assert.match(readFileSync(join(runDir, 'STORY-TO-APPROVE.md'), 'utf8'), /\*\*Thesis:\*\*/);
  assert.ok(!existsSync(join(runDir, '08-deck-content.md')));

  writeFileSync(join(runDir, 'STORY-NOTES.md'), 'Lead with the problem, not the product. The ask is £500k.');
  writeFileSync(join(runDir, 'STORY-APPROVED'), '');
  const e = engines();
  const third = await runPipeline({ runDir, engines: e, say: quiet });
  assert.equal(third.paused, false);
  const step08 = e.claude.calls.find((c) => c.step === '08').content.map((b) => b.text ?? '').join('\n');
  assert.match(step08, /<founder-direction>[\s\S]*The ask is £500k/);
  assert.ok(existsSync(join(runDir, '12-scorecard.md')));
});

test('notes from a checkpoint reach only the steps after it', async () => {
  const { runDir, intake } = setup();
  await runPipeline({ runDir, intake, engines: engines(), only: ['01'], say: quiet });
  writeFileSync(join(runDir, 'STORY-NOTES.md'), 'Story note');
  const e = engines();
  await runPipeline({ runDir, engines: e, only: ['06'], say: quiet });
  assert.doesNotMatch(e.claude.calls[0].content.map((b) => b.text ?? '').join('\n'), /Story note/);
});

test('an agent can approve a checkpoint and the run carries on', async () => {
  const { dir, source } = setup();
  const tools = createAgentTools({ runsDir: join(dir, 'runs') });
  tools.start_deck_run({ company: 'Mock Co', website: 'https://mock.example', sources: [source], mock: true, checkpoints: ['story'] });
  const poll = async (want) => {
    for (let i = 0; i < 100; i++) {
      const s = tools.deck_run_status({ run: 'mock-co-investor' });
      if (want(s.state)) return s;
      await wait(200);
    }
    throw new Error('timed out');
  };
  const paused = await poll((s) => s.startsWith('paused') || s === 'failed');
  assert.match(paused.state, /paused at the story checkpoint/);
  assert.match(tools.read_deck_run_file({ run: 'mock-co-investor', file: 'STORY-TO-APPROVE.md' }), /Checkpoint: Story and ask/);
  tools.approve_checkpoint({ run: 'mock-co-investor', checkpoint: 'story', notes: 'Keep it to ten slides.', mock: true });
  const done = await poll((s) => s === 'finished' || s === 'failed');
  assert.equal(done.state, 'finished');
  assert.throws(() => tools.approve_checkpoint({ run: 'mock-co-investor', checkpoint: 'facts' }), /has not stopped/);
});
