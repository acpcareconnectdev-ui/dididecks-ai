import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { createAgentTools, TOOL_DEFINITIONS } from '../src/agent/tools.mjs';

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'agent-'));
  const notes = join(dir, 'notes.md');
  writeFileSync(notes, '# Mock Co\nFounded 2022. 40 paying clinics.');
  return { dir, notes, tools: createAgentTools({ runsDir: join(dir, 'runs') }) };
}

async function until(check, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = check();
    if (value) return value;
    await wait(200);
  }
  throw new Error('timed out');
}

test('every tool has a definition and a handler', () => {
  const { tools } = workspace();
  assert.deepEqual(TOOL_DEFINITIONS.map((t) => t.name).sort(), Object.keys(tools).sort());
});

test('an agent can start a run, follow it, read the deck and answer founder questions', async () => {
  const { tools, notes } = workspace();
  const started = tools.start_deck_run({ company: 'Mock Co', website: 'https://mock.example', sources: [notes], mock: true });
  assert.equal(started.run, 'mock-co-investor');
  const status = await until(() => {
    const s = tools.deck_run_status({ run: 'mock-co-investor' });
    return s.state === 'finished' || s.state === 'failed' ? s : null;
  });
  assert.equal(status.state, 'finished', status.error);
  assert.equal(status.stage.path, 'traction');
  assert.ok(status.grade.rounds.length >= 1);
  assert.match(tools.read_deck_run_file({ run: 'mock-co-investor', file: '12-deck-content-graded.md' }), /# Deck content/);

  const { open } = tools.list_founder_questions({ company: 'Mock Co' });
  assert.ok(open.length > 0);
  const result = tools.answer_founder_questions({ company: 'Mock Co', answers: [{ question: open[0].question, answer: '£8k MRR, Nov 2026' }, { question: 'Not asked?', answer: 'x' }] });
  assert.equal(result.saved, 1);
  assert.deepEqual(result.not_found, ['Not asked?']);
  assert.equal(tools.list_founder_questions({ company: 'Mock Co' }).answered[0].answer, '£8k MRR, Nov 2026');
});

test('tools refuse paths outside the run and missing inputs', () => {
  const { tools, notes } = workspace();
  assert.throws(() => tools.read_deck_run_file({ run: 'x', file: '../../etc/passwd' }), /not a run output file/);
  assert.throws(() => tools.deck_run_status({ run: '_memory' }), /not a run name/);
  assert.throws(() => tools.start_deck_run({ company: 'Tiny', sources: [notes] }), /website is required/);
  assert.throws(() => tools.start_deck_run({ company: 'Tiny', stage: 'idea', sources: ['/no/such/file'] }), /source not found/);
});

test('the MCP server speaks JSON-RPC over stdio', async () => {
  const { dir } = workspace();
  const server = spawn(process.execPath, [new URL('../src/agent/server.mjs', import.meta.url).pathname], { env: { ...process.env, DECK_PIPELINE_RUNS_DIR: join(dir, 'runs') } });
  const replies = [];
  let buffer = '';
  server.stdout.on('data', (chunk) => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      replies.push(JSON.parse(buffer.slice(0, i)));
      buffer = buffer.slice(i + 1);
    }
  });
  const send = (msg) => server.stdin.write(JSON.stringify(msg) + '\n');
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'deck_run_status', arguments: { run: 'nope' } } });
  send({ jsonrpc: '2.0', id: 4, method: 'unknown/method' });
  await until(() => replies.length >= 4, 5000);
  server.kill();
  const byId = Object.fromEntries(replies.map((r) => [r.id, r]));
  assert.equal(byId[1].result.protocolVersion, '2025-06-18');
  assert.equal(byId[1].result.serverInfo.name, 'dididecks-pipeline');
  assert.ok(byId[2].result.tools.some((t) => t.name === 'start_deck_run' && t.inputSchema.type === 'object'));
  assert.equal(byId[3].result.isError, true);
  assert.match(byId[3].result.content[0].text, /no run named nope/);
  assert.equal(byId[4].error.code, -32601);
});
