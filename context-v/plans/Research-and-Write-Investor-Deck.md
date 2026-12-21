---
title: "Plan: Research a company and write a VC-grade investor deck"
lede: "The orchestrator plan for the twelve-step investor pipeline. From a founder's own material, research the market and competitors on the public web, size the market credibly, write the story and the slide copy, check every claim twice, and hand the result to /remake-deck's designers."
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
  - Subagent-Orchestration
  - Investor-Research
  - VC-Evidence
calls:
  - "packages/deck-pipeline/prompts/01-understand-source.md ... 12-score-deck.md"
hands_off_to: "[[Remake-Source-Deck-into-Design-Variants]] (from its design step)"
prior_art: "Deck V4 Instant Deck stages (acpcareconnectdev-ui/deck-v-4-); MemoPop investment-memo-orchestrator src/workflow.py"
type: Plans
---

# Plan: Research a company and write a VC-grade investor deck

> The method, in plain words: [`packages/deck-pipeline/README.md`](../../packages/deck-pipeline/README.md)
> The prompts this plan runs: [`packages/deck-pipeline/prompts/`](../../packages/deck-pipeline/prompts/)
> Skills to load: `deck-iteration-workflow` (for the design hand-off)

## Why this plan exists

`/remake-deck` redesigns a deck from its content, but nothing upstream of it researches
the company, sizes the market, writes the investor story or checks the facts. That work
was done by someone prompting Claude in a chat, so it was never kept. This plan keeps it:
every step is a prompt file in `packages/deck-pipeline/prompts/`, and the same files are
run by the program in that package, so a chat session and the product do the same thing.

## Variables

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `COMPANY` | yes | | Company display name |
| `WEBSITE` | yes, unless `STAGE` is idea or pre-launch | | The company's website, used to tell it apart from similarly named companies |
| `STAGE` | no | decided in step 01 | `idea`, `pre-launch`, `early-revenue` or `scaling`. Idea and pre-launch take the idea path (below) |
| `SOURCE` | yes | | The founder's material: a deck PDF, a DidiDecks extraction (`Source-Deck-Extraction--<slug>.md` + `slides.json`), or notes. Several paths are fine. |
| `RUN_SLUG` | no | `<company-slug>-investor` | Name of the run folder |
| `RUN_DIR` | no | `runs/<RUN_SLUG>/` (gitignored) | Where every step writes its output |
| `CLIENT_SITE` | no | | If set, step 13 copies the result into this client-site for `/remake-deck` |
| `AUDIENCE` | no | `seed-vc` | Who the deck is for (angel, seed-vc, series-a-vc, ic) |
| `PAUSE_FOR_SOURCES` | no | `false` | Same as `CHECKPOINTS=sources` |
| `CHECKPOINTS` | no | none | Founder checkpoints to stop at: `facts` (after 01), `sources` (after 04), `story` (after 07), or `all` |

## Your role

You are the **orchestrator**. You don't write the deck yourself. For each step:

1. Open the step's prompt file. Read its header: which files it reads and writes, which
   `shared/` rules and `skills/` to include.
2. Hand the step to a subagent with exactly: the prompt body, the shared rules and skills
   named in the header, the company's skills for the step's `phase` (see
   `packages/deck-pipeline/skills/README.md`: the core set plus one sector skill, decided
   after step 01 and saved to `00-skill-plan.json`), and the input files named in `reads`.
   Nothing else. No chat history.
3. Check the output exists at the path in `writes`, has the headings or JSON shape the
   prompt asks for, and cites IDs. If not, send it back once with the specific problem.
   On a second failure, stop and report.

The Perplexity steps (03, 04, 10): in Claude Code, run them with your web search tool,
using the prompt's "System prompt sent to Perplexity" section as the brief. Give every
finding the IDs the step names and keep the URL, title and date of each source in
`03-sources.json` (`[{"id":"R1","url":"...","title":"...","date":"...","question":"Q1"}]`).
If `PERPLEXITY_API_KEY` is set and Node is available, you may instead run that one step
with the program (`node packages/deck-pipeline/src/cli.mjs run ... --only 03`).

## Founder checkpoints

At each enabled checkpoint, stop after its step and write `<NAME>-TO-APPROVE.md` (facts and
stage; sources; or the outline's thesis, slide table and questions). Wait for the founder.
They may edit the step's output, write direction in `<NAME>-NOTES.md`, and then create
`<NAME>-APPROVED`. Every later Claude step receives the notes inside `<founder-direction>`.
Don't stop anywhere else: the founder's time goes on judgment, not on checking copy.

## Company memory

Before step 01, read the company memory folder (`runs/_memory/<company-slug>/`, or
`MEMORY_DIR`): answered questions in `questions-for-founder.md` and the lines in
`corrections.md`. Give them to step 01 inside `<company-memory>`. After step 12, add the
deck's and the grader's founder questions to `questions-for-founder.md` (skip ones already
there, keep existing answers) and append the run to `runs.json`.

## The grader loop

Step 12 copies `11-slides.json` to `12-slides-graded.json` and grades every slide (JSON).
While any slide is weak (score below 2) and fixable, write the grade to
`12-round-grade.json`, run `12b-revise-weak-slides.md`, and put each rewritten slide into
`12-slides-graded.json` only if it cites IDs that exist in the run's facts, sources and
market files. Grade again. Stop when nothing is weak, the average score stops rising (keep
the better version), or after two rewrites. Write `12-scorecard.json`, `12-scorecard.md`
(with a table of rounds) and `12-deck-content-graded.md`.

## The idea path

Most companies that come through here are tiny, not launched, or only an idea, so a web
search for the company finds nothing. Step 01 writes a `## Stage` section (stage and public
footprint). After step 01, write `00-stage.json` with `stage`, `footprint` and `path`:
`idea` for idea or pre-launch (or no footprint and no `[actual]` traction facts), else
`traction`. `STAGE`, if given, wins. On the idea path:

- Every Claude step after 01 also gets `prompts/shared/idea-stage.md`.
- Step 02 plans questions about the problem, buyers, market, competitors, comparable
  companies and why now, and nothing about the company.
- Step 04 gets no company name or website, only what the company plans to do, and also
  lists comparable companies.
- Missing traction goes to the founder questions, never onto a slide as a number.

## Steps

| # | Prompt | Gate |
|---|---|---|
| 00 | Write `00-intake.json` from the variables | |
| 01 | `01-understand-source.md` | Facts have IDs and quotes |
| 02 | `02-plan-research.md` | Questions contain no company name, customer names or private numbers |
| 03 | `03-research-market.md` (once per question) | Every finding has a URL |
| 04 | `04-research-competitors.md` | The company itself isn't listed |
| | Checkpoint `sources` if enabled | A person deletes weak sources from `03-sources.json` |
| 04b | `04b-look-up-official-data.md` | Lookups name industries, places and indicators only. In Claude Code, run it with the program (`node packages/deck-pipeline/src/cli.mjs run --run runs/{{RUN_SLUG}} --only 04b`) or fetch each API URL yourself and number the figures `S1`... A lookup that fails is skipped |
| 05 | `05-size-market.md` | No figure without IDs; no SOM, no forecast |
| 06 | `06-write-investment-memo.md` | Every section cites IDs or says "Not evidenced" |
| 07 | `07-outline-story.md` | No standard slide invented without evidence |
| 08 | `08-write-slide-copy.md` | Placeholders, not numbers, where evidence is missing |
| 09 | `09-review-claims.md` | |
| 10 | `10-verify-public-claims.md` | |
| 11 | `11-apply-corrections.md` | `11-slides.json` parses |
| 12 | `12-score-deck.md`, looping with `12b-revise-weak-slides.md` | Advisory, never blocks. See "The grader loop" |
| 13 | Hand-off (if `CLIENT_SITE`) | see below |

## Step 13: Hand-off to design

Run the export command, which copies the result into the client-site in the same places
an extracted, audited source deck lives (`SOURCE_SLUG = RUN_SLUG` unless `--slug` is given):

```bash
node packages/deck-pipeline/src/cli.mjs export --run runs/{{RUN_SLUG}} --client-site {{CLIENT_SITE}}
```

- `12-slides-graded.json` (or `11-slides.json` if step 12 hasn't run) → `{{CLIENT_SITE}}/src/content/source-decks/{{RUN_SLUG}}/slides.json`
- `12-deck-content-graded.md` (or `11-deck-content-final.md`) → `{{CLIENT_SITE}}/context-v/narratives/Source-Deck-Extraction--{{RUN_SLUG}}.md`, with a provenance section that records the prompt versions and an audit PASS from steps 09-11
- `05-market-size.md`, `06-investment-memo.md`, `12-scorecard.md` → `{{CLIENT_SITE}}/context-v/narratives/` (internal, for the operator)

Then run `/remake-deck "{{COMPANY}}" {{CLIENT_SITE}} runs/{{RUN_SLUG}}/12-slides-graded.json SOURCE_SLUG={{RUN_SLUG}}`.
The remake plan sees the audited content, skips extract and audit, and goes straight to
design. Give each designer the `visual` skills from `packages/deck-pipeline/skills/`
(`whole-deck-design`, `visual-storytelling`, `presentation-layout`, `theme-contrast`,
`image-layout`, `data-charts`) alongside its design seed. After each variant's HTML is
written, run `python3 packages/deck-pipeline/charts/draw_charts.py <variant.html>` so
every `<figure data-chart-kind>` table becomes a chart drawn from its own numbers. Check the client-site is private before exporting (see the privacy note in
`Extract-Source-Deck.md`).

## Report

When done, report: the run folder, the slide count, how many claims step 09 changed,
how step 10's verifications came out (confirmed / corrected / unverifiable), the
scorecard's top three improvements, and the questions for the founder.
