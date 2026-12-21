// Loads the step prompt files in ../prompts and builds what each engine receives.
// The prompt files are the source of truth: Claude Code's /research-deck plan reads the
// same files, so a chat run and a program run follow the same instructions.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PROMPTS_DIR = join(PACKAGE_DIR, 'prompts');
export const SKILLS_DIR = join(PACKAGE_DIR, 'skills');

/** Parse the small YAML subset the prompt headers use: `key: value` and `key: [a, b]`. */
export function parseFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: text };
  const meta = {};
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value.startsWith('[') && value.endsWith(']')) {
      value = value.slice(1, -1).split(',').map((v) => unquote(v.trim())).filter(Boolean);
    } else {
      value = unquote(value);
    }
    meta[kv[1]] = value;
  }
  return { meta, body: match[2] };
}

function unquote(v) {
  return v.replace(/^["']|["']$/g, '');
}

/** All step prompts, keyed by their step number (`01`...`12`, and loop steps such as `12b`). */
export function loadSteps() {
  const steps = {};
  for (const file of readdirSync(PROMPTS_DIR).sort()) {
    if (!/^\d\d[a-z]?-.*\.md$/.test(file)) continue;
    const { meta, body } = parseFrontmatter(readFileSync(join(PROMPTS_DIR, file), 'utf8'));
    steps[meta.step] = { ...meta, file, body };
  }
  return steps;
}

function asList(v) {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

/** Text of one `## Heading` section of a prompt body (until the next `## `). */
export function section(body, heading) {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => l.trim().toLowerCase() === `## ${heading}`.toLowerCase());
  if (start < 0) return '';
  const out = [];
  for (const line of lines.slice(start + 1)) {
    if (/^## /.test(line)) break;
    out.push(line);
  }
  return out.join('\n').trim();
}

export function fillVariables(text, vars) {
  return text.replace(/\{\{(\w+)\}\}/g, (m, name) => (vars[name] ?? m));
}

/**
 * Claude's system prompt for a step: its body, then its shared rules, then its skills.
 * `extraShared` adds rules the run chose, such as `idea-stage` on the idea path.
 */
export function claudeSystem(step, vars, skillNames = step.skills, extraShared = []) {
  const parts = [step.body.trim()];
  for (const name of [...asList(step.shared), ...extraShared]) {
    parts.push(readFileSync(join(PROMPTS_DIR, 'shared', `${name}.md`), 'utf8').trim());
  }
  for (const name of asList(skillNames)) {
    const { body } = parseFrontmatter(readFileSync(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8'));
    parts.push(`# Skill: ${name}\n\n${body.trim()}`);
  }
  return fillVariables(parts.join('\n\n---\n\n'), vars);
}

/** Perplexity's system prompt for a step: only the section written for it. */
export function perplexitySystem(step, vars) {
  const text = section(step.body, 'System prompt sent to Perplexity');
  if (!text) throw new Error(`Step ${step.step} has no "System prompt sent to Perplexity" section`);
  return fillVariables(text, vars);
}

export function stepVersions(steps) {
  return Object.fromEntries(Object.values(steps).map((s) => [s.step, `${s.name}@v${s.version}`]));
}
