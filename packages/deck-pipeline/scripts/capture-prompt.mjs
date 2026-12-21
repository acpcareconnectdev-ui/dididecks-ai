#!/usr/bin/env node
// Claude Code UserPromptSubmit hook (wired in .claude/settings.json).
// Appends each prompt typed in this repo to packages/deck-pipeline/captured/local/,
// which is gitignored. It prints nothing (a hook's output would be added to the chat)
// and never blocks the prompt, whatever goes wrong.
// Turn it off with DIDIDECKS_CAPTURE=off in your environment.
import { record } from '../src/capture.mjs';

if (process.env.DIDIDECKS_CAPTURE === 'off') process.exit(0);

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(input || '{}');
    const prompt = typeof event.prompt === 'string' ? event.prompt.trim() : '';
    if (prompt) record({ prompt, session: event.session_id, cwd: event.cwd ?? process.cwd() });
  } catch {
    // Capturing is best effort; never get in the way of the person's prompt.
  }
  process.exit(0);
});
