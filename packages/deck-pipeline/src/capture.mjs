// Keeps a local record of the prompts people type to their agent while working in this
// repo, so the useful ones can become pipeline steps instead of staying in chat history.
// Raw records stay on the machine that made them (captured/local/ is gitignored); only
// prompts someone has reviewed and stripped of client details are committed.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { PACKAGE_DIR } from './prompts.mjs';

export const LOCAL_DIR = join(PACKAGE_DIR, 'captured', 'local');
const REPO_DIR = join(PACKAGE_DIR, '..', '..');

/** Turn a Claude Code slash-command wrapper into "/name args"; leave other text alone. */
export function cleanPrompt(text) {
  const name = text.match(/<command-name>\s*\/?([^<]+?)\s*<\/command-name>/);
  if (name) {
    const args = text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1]?.trim() ?? '';
    return `/${name[1]}${args ? ` ${args}` : ''}`;
  }
  return text.trim();
}

/** Text a person typed, from one transcript line; null for tool results, system notes and agent turns. */
export function promptFromTranscriptLine(entry) {
  if (entry?.type !== 'user' || entry.isMeta || entry.isSidechain) return null;
  const content = entry.message?.content;
  let text;
  if (typeof content === 'string') text = content;
  else if (Array.isArray(content)) {
    if (content.some((b) => b.type === 'tool_result')) return null;
    text = content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  }
  if (!text) return null;
  if (/^<(local-command-stdout|local-command-stderr|system-reminder|bash-stdout|bash-stderr)>/.test(text.trim())) return null;
  if (/^\[Request interrupted/.test(text.trim())) return null;
  const cleaned = cleanPrompt(text);
  return cleaned || null;
}

export function record({ prompt, session, cwd, at = new Date().toISOString(), source = 'hook', dir = LOCAL_DIR }) {
  if (!prompt) return null;
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${at.slice(0, 10)}.jsonl`);
  const where = cwd ? relative(REPO_DIR, cwd) || '.' : null;
  appendFileSync(file, JSON.stringify({ at, session: session ?? null, where, source, prompt }) + '\n');
  return file;
}

/** Already-recorded (session, prompt) pairs, so importing transcripts twice adds nothing. */
function seen(dir) {
  const keys = new Set();
  if (!existsSync(dir)) return keys;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.jsonl'))) {
    for (const line of readFileSync(join(dir, file), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        keys.add(`${r.session}\u0000${r.prompt}`);
      } catch {
        // skip a damaged line
      }
    }
  }
  return keys;
}

/**
 * Import past prompts from Claude Code's own transcripts (~/.claude/projects/), keeping
 * only sessions that ran inside this repo (or a path containing `match`).
 */
export function importTranscripts({ projectsDir = join(homedir(), '.claude', 'projects'), match = 'dididecks', dir = LOCAL_DIR } = {}) {
  if (!existsSync(projectsDir)) return { added: 0, sessions: 0, note: `No transcripts at ${projectsDir}` };
  const known = seen(dir);
  let added = 0;
  const sessions = new Set();
  for (const project of readdirSync(projectsDir)) {
    const folder = join(projectsDir, project);
    let files;
    try {
      files = readdirSync(folder).filter((f) => f.endsWith('.jsonl'));
    } catch {
      continue;
    }
    for (const file of files) {
      for (const line of readFileSync(join(folder, file), 'utf8').split('\n')) {
        if (!line.trim()) continue;
        let entry;
        try {
          entry = JSON.parse(line);
        } catch {
          continue;
        }
        const cwd = entry.cwd ?? '';
        if (!cwd.toLowerCase().includes(match.toLowerCase()) && !cwd.startsWith(REPO_DIR)) continue;
        const prompt = promptFromTranscriptLine(entry);
        if (!prompt) continue;
        const session = entry.sessionId ?? file.replace(/\.jsonl$/, '');
        const key = `${session}\u0000${prompt}`;
        if (known.has(key)) continue;
        known.add(key);
        record({ prompt, session, cwd, at: entry.timestamp ?? new Date().toISOString(), source: 'transcript', dir });
        sessions.add(session);
        added++;
      }
    }
  }
  return { added, sessions: sessions.size };
}
