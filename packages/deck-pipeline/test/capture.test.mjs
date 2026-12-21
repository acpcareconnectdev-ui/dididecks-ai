import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanPrompt, importTranscripts, promptFromTranscriptLine, record } from '../src/capture.mjs';
import { PACKAGE_DIR } from '../src/prompts.mjs';

test('slash commands are kept as "/name args"', () => {
  assert.equal(cleanPrompt('<command-message>remake</command-message>\n<command-name>/remake-deck</command-name>\n<command-args>"Acme" acme deck.pdf</command-args>'), '/remake-deck "Acme" acme deck.pdf');
  assert.equal(cleanPrompt('  make the ask slide one number  '), 'make the ask slide one number');
});

test('only what a person typed is taken from a transcript', () => {
  assert.equal(promptFromTranscriptLine({ type: 'user', message: { content: 'never call registrations customers' } }), 'never call registrations customers');
  assert.equal(promptFromTranscriptLine({ type: 'user', message: { content: [{ type: 'text', text: 'tighten slide 4' }] } }), 'tighten slide 4');
  assert.equal(promptFromTranscriptLine({ type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } }), null);
  assert.equal(promptFromTranscriptLine({ type: 'user', isMeta: true, message: { content: 'Caveat' } }), null);
  assert.equal(promptFromTranscriptLine({ type: 'user', message: { content: '<local-command-stdout>done</local-command-stdout>' } }), null);
  assert.equal(promptFromTranscriptLine({ type: 'assistant', message: { content: 'hi' } }), null);
});

test('the hook appends the prompt, prints nothing, and never fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'capture-'));
  const file = record({ prompt: 'market slide: bottom-up first', session: 's1', cwd: dir, at: '2026-12-21T10:00:00Z', dir });
  const line = JSON.parse(readFileSync(file, 'utf8').trim());
  assert.equal(line.prompt, 'market slide: bottom-up first');
  assert.equal(line.source, 'hook');
  const hook = join(PACKAGE_DIR, 'scripts', 'capture-prompt.mjs');
  for (const input of ['not json', '{}']) {
    const run = spawnSync(process.execPath, [hook], { input, env: { ...process.env, DIDIDECKS_CAPTURE: 'off' } });
    assert.equal(run.status, 0);
    assert.equal(run.stdout.toString(), '');
  }
  const broken = spawnSync(process.execPath, [hook], { input: 'not json' });
  assert.equal(broken.status, 0);
  assert.equal(broken.stdout.toString(), '');
});

test('importing transcripts keeps this repo’s sessions and adds nothing the second time', () => {
  const projects = mkdtempSync(join(tmpdir(), 'projects-'));
  const out = mkdtempSync(join(tmpdir(), 'captured-'));
  mkdirSync(join(projects, 'p1'));
  const lines = [
    { type: 'user', cwd: '/code/ai-labs/dididecks-ai', sessionId: 'a', timestamp: '2026-11-02T09:00:00Z', message: { content: 'the ask slide should be one number' } },
    { type: 'user', cwd: '/code/other-repo', sessionId: 'b', timestamp: '2026-11-02T09:00:00Z', message: { content: 'unrelated' } },
    { type: 'user', cwd: '/code/ai-labs/dididecks-ai', sessionId: 'a', message: { content: [{ type: 'tool_result', content: 'x' }] } },
  ];
  writeFileSync(join(projects, 'p1', 'a.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n'));
  assert.deepEqual(importTranscripts({ projectsDir: projects, dir: out }), { added: 1, sessions: 1 });
  assert.deepEqual(importTranscripts({ projectsDir: projects, dir: out }), { added: 0, sessions: 0 });
  const files = readdirSync(out);
  assert.deepEqual(files, ['2026-11-02.jsonl']);
  assert.equal(JSON.parse(readFileSync(join(out, files[0]), 'utf8')).source, 'transcript');
});
