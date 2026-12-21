---
title: "Plan: Promote captured prompts into the pipeline"
lede: "Read the prompts people typed to their agent while making decks, find the ones that encode real product knowledge, and turn them into pipeline steps or skills, so the product keeps what the chat used to hold."
publish: false
date_created: 2026-12-21
date_modified: 2026-12-21
date_authored_initial_draft: 2026-12-21
date_authored_current_draft: 2026-12-21
authors:
  - Andrea
augmented_with:
  - Claude Code on Claude Opus 5.5
at_semantic_version: 0.0.0.1
status: Draft
tags:
  - Plan
  - Prompt-Capture
  - Investor-Research
reads: "packages/deck-pipeline/captured/local/*.jsonl"
writes: "packages/deck-pipeline/captured/YYYY-MM-DD-<topic>.md, prompts/*.md, skills/*/SKILL.md"
type: Plans
---

# Plan: Promote captured prompts into the pipeline

## Why this exists

Most of what makes a DidiDecks deck good has lived in the prompts someone typed to their
agent: "the market slide needs the bottom-up count first", "never call registrations
customers", "make the ask slide one number". Each was said once, in one chat, and lost.

Two things now keep it:

1. **Capture (automatic).** A Claude Code hook (`.claude/settings.json` →
   `packages/deck-pipeline/scripts/capture-prompt.mjs`) appends every prompt typed in this
   repo to `packages/deck-pipeline/captured/local/YYYY-MM-DD.jsonl`. That folder is
   **gitignored**: raw prompts can hold client names and numbers, so they never leave the
   machine on their own. Turn capture off with `DIDIDECKS_CAPTURE=off`.
   Older sessions can be imported once with `node packages/deck-pipeline/src/cli.mjs harvest`,
   which reads Claude Code's transcripts under `~/.claude/projects/`.
2. **Promotion (this plan).** An agent reads what was captured, keeps what matters for the
   product, and turns it into pipeline prompts or skills, for a person to review.

## Your role

You are the **prompt librarian**. You decide which captured prompts carry knowledge the
product should keep, and you write that knowledge into the pipeline in its proper place.
You don't change any step without showing the person what changed and why.

## Step 1: Read what is new

- Read `packages/deck-pipeline/captured/local/*.jsonl`. Skip records at or before the time
  in `captured/local/.last-promoted` if it exists.
- Read `packages/deck-pipeline/README.md`, `prompts/`, `skills/README.md` and
  `captured/README.md` ("Promoted" list) so you know what the pipeline already says.
- Read `runs/_learning/LESSONS.md` if it exists (run `pnpm research-deck learn` first).
  A question marked "Enough data: yes" with a large gap, or an investor reason that
  repeats, is a candidate change to the grader rubric (`prompts/12-score-deck.md`) or the
  story step (`prompts/07-outline-story.md`). Treat it like a captured prompt: propose the
  change, cite the outcomes behind it, and let a person decide. Never paste investor
  names or company details into a prompt.

## Step 2: Sort each prompt

Put every prompt in one of these groups:

| Group | Looks like | What to do |
|---|---|---|
| **Rule** | A standing instruction about quality, evidence or style: "never…", "always…", "investors want…" | Candidate for a step prompt, a skill, or `prompts/shared/` |
| **Method** | A repeatable way to do a deck task: how to size a market, how to order slides, how to write a headline | Candidate for a skill or a step |
| **Correction** | Fixing something the agent did wrong ("no, the ask slide should…") | Find the step that produced the mistake; the fix becomes a rule there |
| **Judgment** | A choice Michael or Andrea made with a reason (picked variant 2 because…) | Candidate for the rubric, `whole-deck-design`, or a design seed list |
| **Task** | One-off operational work (run this, commit that, fix a typo) | Ignore |
| **Private** | Only about one client's facts | Ignore, unless a general rule sits inside it |

A prompt is worth promoting when it would improve **another** deck, not only the one it
was typed for. When the same idea appears in several prompts or sessions, that is strong
evidence. One prompt on its own is weaker: record it in `captured/`, don't change a step yet.

## Step 3: Write the reviewed captures

For each Rule, Method, Correction or Judgment worth keeping, write
`packages/deck-pipeline/captured/YYYY-MM-DD-<short-topic>.md` in the format in
`captured/README.md`.

**This repo is public upstream.** Before writing, strip client names, people's names,
private numbers, URLs of private documents and anything under NDA. Replace them with
placeholders like `<Company>` or `<revenue figure>`. Keep the instruction itself word for
word where you can, because the wording is often the point.

## Step 4: Promote

For a group of captures that has worked on at least two decks (or that the person says
is right), change the pipeline:

- A rule for every step → `prompts/shared/evidence-rules.md` or `vc-quality-bar.md`.
- A rule or method for one step → that step's prompt in `prompts/`. Bump its `version`.
- A method that several steps use → a new or improved skill in `skills/`, with `phases`.
  Add it to `CORE_SKILLS` in `src/skills.mjs` only if every company needs it.
- A design judgment → `skills/whole-deck-design/SKILL.md` or `skills/data-charts/SKILL.md`.

Then add a line under "Promoted" in `captured/README.md`: the date, the capture files,
and what they became.

## Step 5: Check and hand over

- Run `node --test "packages/deck-pipeline/test/*.test.mjs"`.
- Write the current time to `captured/local/.last-promoted`.
- Report to the person: how many prompts you read, how many you kept, and for each
  change, the file, the old and new wording, and the captures behind it. Leave the commit
  to them, or commit on a branch if they asked you to.
