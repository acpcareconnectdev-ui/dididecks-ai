# DidiDecks investor pipeline

This folder is DidiDecks' memory of how to turn a company's own material into a
VC-grade deck. Every step that used to happen by someone prompting Claude in a chat is
written down here as a prompt file, with fixed inputs and outputs, so the product does the
work instead of whoever is typing.

It brings together three bodies of work:

- **Deck V4** (Andrea's Instant Deck, `acpcareconnectdev-ui/deck-v-4-`): the research
  planning, investor analysis, narrative, copywriting and factual-review stages, the
  market-sizing method, and the VC evidence rubric skill.
- **MemoPop** (`lossless-group/investment-memo-orchestrator`): research with Perplexity,
  citations on every claim, competitor discovery, and re-checking facts on the live web.
- **DidiDecks** itself: the VC Evidence Rubric, the rubric-driven evaluator, and the
  `/remake-deck` design loop that turns content into designed, playable decks.

## The method, in plain words

The pipeline works like a small diligence team where each person has one job and hands a
file to the next. Nobody relies on chat history; each step reads files and writes a file.

| # | Step | Who does it | Reads | Writes |
|---|---|---|---|---|
| 01 | Understand the company from its own material | Claude | the founder's deck, extraction or notes | `01-company-facts.md`: numbered facts `F1, F2...` with quotes |
| 02 | Plan the public research | Claude | facts | `02-research-plan.json`: 6-10 questions an investor needs answered |
| 03 | Research each question on the web | Perplexity | the plan | `03-research.md`, `03-sources.json`: findings `R1, R2...`, each with its URL |
| 04 | Find competitors and substitutes | Perplexity | facts | `04-competitors.md`: competitors `C1, C2...` with sources |
| 05 | Size the market the way investors accept | Claude | facts, research, competitors | `05-market-size.md`: founder claim vs published estimate vs bottom-up |
| 06 | Write the internal investment memo | Claude | all of the above | `06-investment-memo.md`: thesis, objections, missing proof |
| 07 | Outline the story slide by slide | Claude | memo, facts, market | `07-outline.json`: slide roles, evidence allowed per slide |
| 08 | Write the slide copy | Claude | outline and evidence | `08-deck-content.md`: headline, body, stats, sources per slide |
| 09 | Check every claim against its evidence | Claude | copy and evidence | `09-claim-review.json`: problems and exact fixes |
| 10 | Re-check public claims on the live web | Perplexity | the claims to re-check | `10-public-verification.json` |
| 11 | Apply the corrections | Claude | copy, review, verification | `11-slides.json` (DidiDecks' slides.json shape) and `11-deck-content-final.md` |
| 12 | Score the deck against the VC rubric | Claude | final content, memo | `12-scorecard.md` (advisory, never blocks) |

After step 11 the content is in the same shape as an extracted source deck.
`deck-pipeline export` (step 13) copies it into a client-site, and `/remake-deck` then
skips extraction and goes straight to design, so the shell can play it.

### The rules that hold it together

1. **Three kinds of evidence, never mixed.** Company facts (`F`) come only from the
   founder's material and are the only proof of traction, revenue, customers and team.
   Public research (`R`, `C`) can support market, buyer, competitor and why-now points,
   never company traction. Derived figures (`D`) are arithmetic on the two, with the
   formula shown. See [`prompts/shared/evidence-rules.md`](prompts/shared/evidence-rules.md).
2. **Every claim carries its ID** from step 01 to the final footnote, so an investor can
   check where any number came from.
3. **Missing evidence becomes a question, not a guess.** A slide with no evidence is cut
   or kept with a `[Founder to supply: ...]` placeholder.
4. **The company's private details never go to web search.** Research questions describe
   the category, buyer and geography only. The company name is used only to tell it apart
   from similarly named companies when finding competitors.
5. **Research is reviewed twice:** once against the evidence it cites (step 09) and once
   against the live web (step 10).
6. **The scorecard advises, it doesn't gate.** The person running the deck decides.
7. **Skills fit the company.** Every company gets the core skills; a SaaS, marketplace,
   fintech, hardware or biotech company also gets its sector skill. See
   [`skills/README.md`](skills/README.md).

## What's in this folder

```
prompts/          one file per step, 01-12, plus shared/ rules every step includes
skills/           25 portable SKILL.md files: Deck V4's 19 skills, market sizing, the evidence
                  rubric, and V4's enrichment, design and review prompts (see skills/README.md)
methods/          the research behind the methods (how VCs judge a market size)
captured/         inbox for prompts typed into a chat that should become steps
charts/           draw_charts.py: turns grounded tables in a designed deck into SVG charts (Deck V4's data_charts.py)
src/              the runner (cli.mjs, run.mjs) and the Claude, Perplexity and mock engines
test/             tests, offline
```

Each prompt file starts with a header that says which step it is, which engine runs it,
what it reads and writes, which shared rules and skills it includes, its version, and
where it came from. A run records those versions, so you can always tell which prompts
made a deck.

## How to run it

To test it against the way decks are made today, follow [`TRY-IT.md`](TRY-IT.md).

**In Claude Code** (no API keys needed beyond Claude Code itself), from the repo root:

```text
/research-deck "Company Name" https://company.example path/to/deck.pdf
```

That runs [`context-v/plans/Research-and-Write-Investor-Deck.md`](../../context-v/plans/Research-and-Write-Investor-Deck.md),
which walks the same twelve prompts with Claude Code's own web search standing in for
Perplexity.

**As a program** (the product path, no one prompting): the runner in this package calls
Claude and Perplexity directly, step by step, and saves every output into a run folder.
See "Runner" below.

## Runner

`src/cli.mjs` runs the twelve steps from the same prompt files, with no one prompting.

```bash
pnpm install --no-lockfile                 # once, from the repo root
export ANTHROPIC_API_KEY=...               # or sign in once with: ant auth login
export PERPLEXITY_API_KEY=...              # for steps 03, 04 and 10

pnpm research-deck --company "Mock Co" --website https://mock.example \
  --source path/to/deck.pdf --source path/to/founder-notes.md
```

- Output goes to `runs/<company>-investor/` (gitignored), one file per step, plus
  `run-log.json` (which step ran, which prompt version, how long it took).
- **Resumable.** A finished step is skipped next time. If a step fails, fix the problem
  and run the same command again. To redo a step after editing its prompt or its input,
  use `--from 05` (and `--force` to redo finished ones).
- **A person can step in anywhere.** Edit any output file and re-run from the next step.
  `--pause-for-sources` stops after step 04 so someone can strike weak sources first,
  the same halt MemoPop has before its writer.
- **Try it for free.** `--mock` swaps Claude and Perplexity for offline stand-ins, so you
  can see every file the pipeline writes without keys or cost.
- **Engines.** Claude runs on `claude-opus-5-5` at high effort with server-side refusal
  fallbacks; change it with `DECK_PIPELINE_CLAUDE_MODEL` and `DECK_PIPELINE_CLAUDE_EFFORT`.
  Perplexity runs on the model named in each step's header (`sonar-pro`).
- **Keys stay in the environment,** never in a file in this repo.
- **Private details stay private.** The runner removes the company's name from research
  questions before they go to the web, as a backstop to step 02's own rule.

Tests: `pnpm test:deck-pipeline` (or `node --test "test/*.test.mjs"` in this folder).
They use the mock engines, so they run in CI with no keys.

## Adding to the memory

When someone gets a good result by typing a prompt into a chat, paste it into
[`captured/`](captured/README.md) the same day. Once it has worked on two decks, turn it
into a step here (or improve an existing one), bump the step's `version`, and note in
`captured/` what it became.
