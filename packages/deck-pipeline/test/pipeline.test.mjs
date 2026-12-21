import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPipeline, scrubQuestion } from '../src/run.mjs';
import { createMockClaude, createMockPerplexity, mockFetchJson, MOCK_ENV } from '../src/engines/mock.mjs';
import { SourceRegistry } from '../src/sources.mjs';
import { sourcesFrom } from '../src/engines/perplexity.mjs';
import { parseJsonLoose } from '../src/json.mjs';

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'deck-pipeline-'));
  const source = join(dir, 'notes.md');
  writeFileSync(source, '# Mock Co\nFounded 2022. 40 paying clinics.');
  const engines = { claude: createMockClaude(), perplexity: createMockPerplexity(), fetchJson: mockFetchJson, env: MOCK_ENV };
  const intake = { company: 'Mock Co', website: 'https://mock.example', sources: [source], audience: 'seed-vc' };
  return { runDir: join(dir, 'run'), engines, intake };
}

const quiet = () => {};

test('a full mock run writes every step output', async () => {
  const { runDir, engines, intake } = setup();
  const result = await runPipeline({ runDir, intake, engines, say: quiet });
  assert.equal(result.paused, false);
  for (const file of [
    '00-intake.json', '00-stage.json', '01-company-facts.md', '02-research-plan.json', '03-research.md', '03-sources.json',
    '04-competitors.md', '04-sources.json', '04b-data.md', '04b-data.json', '05-market-size.md', '05-market-size.json', '06-investment-memo.md', '07-outline.json',
    '08-deck-content.md', '09-claim-review.json', '10-public-verification.json', '11-slides.json',
    '11-deck-content-final.md', '12-scorecard.md', '12-scorecard.json', '12-slides-graded.json', '12-deck-content-graded.md', 'run-log.json',
  ]) {
    assert.ok(existsSync(join(runDir, file)), `missing ${file}`);
  }
  const deck = JSON.parse(readFileSync(join(runDir, '11-slides.json'), 'utf8'));
  assert.equal(deck.company, 'Mock Co');
  assert.equal(deck.slide_count, 2);
  const log = JSON.parse(readFileSync(join(runDir, 'run-log.json'), 'utf8'));
  assert.equal(log.length, 13);
  const intakeSaved = JSON.parse(readFileSync(join(runDir, '00-intake.json'), 'utf8'));
  assert.equal(intakeSaved.prompt_versions['05'], 'size-market@v3');
  assert.equal(intakeSaved.prompt_versions['01'], 'understand-source@v3');
});

test('research questions never carry the company name to the web', async () => {
  const { runDir, engines, intake } = setup();
  await runPipeline({ runDir, intake, engines, only: ['01', '02', '03'], say: quiet });
  const plan = JSON.parse(readFileSync(join(runDir, '02-research-plan.json'), 'utf8'));
  assert.ok(plan.questions.every((q) => !/mock co/i.test(q.question)));
  for (const call of engines.perplexity.calls) assert.doesNotMatch(call.user, /mock co/i);
});

test('web findings are relabelled to stable source IDs', async () => {
  const { runDir, engines, intake } = setup();
  await runPipeline({ runDir, intake, engines, only: ['01', '02', '03'], say: quiet });
  const research = readFileSync(join(runDir, '03-research.md'), 'utf8');
  const sources = JSON.parse(readFileSync(join(runDir, '03-sources.json'), 'utf8'));
  assert.match(research, /\[R1\]/);
  assert.match(research, /\[R2\]\[R1\]/);
  assert.deepEqual(sources.map((s) => s.id), ['R1', 'R2']);
  assert.equal(sources[0].question, 'Q1');
});

test('finished steps are skipped on a re-run; --force redoes them', async () => {
  const { runDir, engines, intake } = setup();
  await runPipeline({ runDir, intake, engines, only: ['01'], say: quiet });
  await runPipeline({ runDir, engines, only: ['01'], say: quiet });
  assert.equal(engines.claude.calls.length, 1);
  await runPipeline({ runDir, engines, only: ['01'], force: true, say: quiet });
  assert.equal(engines.claude.calls.length, 2);
});

test('the run pauses after step 04 for source approval when asked', async () => {
  const { runDir, engines, intake } = setup();
  const first = await runPipeline({ runDir, intake, engines, pauseForSources: true, say: quiet });
  assert.equal(first.paused, true);
  assert.ok(existsSync(join(runDir, 'SOURCES-TO-APPROVE.md')));
  assert.ok(!existsSync(join(runDir, '05-market-size.md')));
  writeFileSync(join(runDir, 'SOURCES-APPROVED'), '');
  const second = await runPipeline({ runDir, engines, pauseForSources: true, say: quiet });
  assert.equal(second.paused, false);
  assert.ok(existsSync(join(runDir, '12-scorecard.md')));
});

test('step 01 sends a PDF source to Claude as a document', async () => {
  const { runDir, engines, intake } = setup();
  const pdf = join(runDir, '..', 'deck.pdf');
  writeFileSync(pdf, '%PDF-1.4 mock');
  await runPipeline({ runDir, intake: { ...intake, sources: [pdf] }, engines, only: ['01'], say: quiet });
  const doc = engines.claude.calls[0].content.find((b) => b.type === 'document');
  assert.equal(doc.source.media_type, 'application/pdf');
});

test('helpers', () => {
  assert.equal(scrubQuestion('How big is ACME Ltd’s market?', 'Acme Ltd'), 'How big is the company’s market?');
  const reg = new SourceRegistry('C');
  assert.equal(reg.relabel('a [1, 2] b [3]', [{ url: 'u1' }, { url: 'u2' }]), 'a [C1, C2] b [unsourced]');
  assert.deepEqual(sourcesFrom({ citations: ['https://a'] }), [{ url: 'https://a', title: null, date: null }]);
  assert.deepEqual(parseJsonLoose('Here:\n```json\n{"a":1}\n```'), { a: 1 });
});

test('export hands a finished run to a client-site in /remake-deck shape', async () => {
  const { exportRun } = await import('../src/export.mjs');
  const { mkdirSync } = await import('node:fs');
  const { runDir, engines, intake } = setup();
  await runPipeline({ runDir, intake, engines, say: quiet });
  const site = join(runDir, '..', 'client-site');
  mkdirSync(join(site, 'src'), { recursive: true });
  const { sourceSlug, written } = exportRun({ runDir, clientSite: site, today: '2026-12-21' });
  assert.equal(sourceSlug, 'run');
  const slides = JSON.parse(readFileSync(join(site, 'src/content/source-decks/run/slides.json'), 'utf8'));
  assert.equal(slides.source, 'run');
  const narrative = readFileSync(join(site, 'context-v/narratives/Source-Deck-Extraction--run.md'), 'utf8');
  assert.match(narrative, /## Provenance & flags/);
  assert.match(narrative, /Audited: PASS \(2026-12-21\)/);
  assert.equal(written.length, 6);
  assert.ok(written.some((p) => p.endsWith('Founder-Questions--run.md')));
});
