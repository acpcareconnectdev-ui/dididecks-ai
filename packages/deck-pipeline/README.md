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

## What came over from Deck V4 and MemoPop

Deck V4 (Andrea's Instant Deck) was the workshop where these methods were built and tested.
Everything below now runs here without V4's servers, database or code.

| From | What it was there | Where it is here |
|---|---|---|
| Deck V4 `ai_vc/runtime.py` research planning stage | Reads the company before any search; plans bounded public research | Steps `01-understand-source`, `02-plan-research` |
| Deck V4 `ai_vc/runtime.py` analysis stage | Investor synthesis: thesis, objections, missing proof | Step `06-write-investment-memo` |
| Deck V4 `ai_vc/runtime.py` narrative stage | Restructures the deck for investors, evidence per slide | Step `07-outline-story` |
| Deck V4 `ai_vc/runtime.py` investor copywriting stage | Assertive headlines, evidence-locked copy | Step `08-write-slide-copy` |
| Deck V4 `instant_factual_review.py` | Checks every generated claim against the source | Step `09-review-claims` |
| Deck V4 `final_moderation.py` | Good-faith final review: flag real discrepancies only | Skill `constructive-review` (used in step 09) |
| Deck V4 `vc_enrichment.py` | VC narrative enrichment for analysis, narrative and design | Skills `vc-narrative-enrichment`, `whole-deck-design` |
| Deck V4 `instant_deck/packets.py` design system | Whole-deck art direction | Skill `whole-deck-design` |
| Deck V4 `ai_vc/skills/builtins/` (19 skills) | Reasoning methods, chosen per company by sector | `skills/`, chosen the same way by `src/skills.mjs` |
| Deck V4 PR 58 skills | Market sizing, VC evidence rubric | `skills/market-sizing`, `skills/vc-evidence-rubric` |
| Deck V4 research note on VC market sizing | How investors judge a market size, with sources | `methods/vc-market-sizing.md` |
| Deck V4 prompt-package shared rules | Anti-hallucination, source facts, VC quality bar | `prompts/shared/` |
| Deck V4 plan for an app-owned calculator | Buyers × price, computed by code | `src/market.mjs`, used by step 05 |
| Deck V4 `rendering/data_charts.py` | Charts drawn from grounded tables | `charts/data_charts.py` (unchanged) + `charts/draw_charts.py` |
| MemoPop `perplexity_section_researcher` | Research with a citation on every claim | Step `03-research-market` (Perplexity `sonar-pro`) |
| MemoPop competitive researcher and evaluator | Competitors, with name disambiguation | Step `04-research-competitors` |
| MemoPop `fact_verifier` and `fact_corrector` | Re-check claims on the live web, then fix them | Steps `10-verify-public-claims`, `11-apply-corrections` |
| MemoPop halt before the writer | A person approves sources, and now facts and story too | `--checkpoints` (`--pause-for-sources`) |
| DidiDecks VC Evidence Rubric and evaluator spec | Advisory scoring, then the grader loop | Steps `12-score-deck` and `12b-revise-weak-slides` |
| Chat prompts (Michael's and Andrea's) | Lived only in chat history | Captured by a hook, promoted with `/promote-prompts` (see `captured/README.md`) |

What did **not** come over: V4's servers, database, queue, cost accounting, HTML
compiler and browser render checks. DidiDecks already has its own design and render path
(`/remake-deck` and the shell), so the pipeline hands content to it instead.

## The method, in plain words

The pipeline works like a small diligence team where each person has one job and hands a
file to the next. Nobody relies on chat history; each step reads files and writes a file.

| # | Step | Who does it | Reads | Writes |
|---|---|---|---|---|
| 01 | Understand the company from its own material | Claude | the founder's deck, extraction or notes | `01-company-facts.md`: numbered facts `F1, F2...` with quotes |
| 02 | Plan the public research | Claude | facts | `02-research-plan.json`: 6-10 questions an investor needs answered |
| 03 | Research each question on the web | Perplexity | the plan | `03-research.md`, `03-sources.json`: findings `R1, R2...`, each with its URL |
| 04 | Find competitors and substitutes | Perplexity | facts | `04-competitors.md`: competitors `C1, C2...` with sources |
| 04b | Look up official statistics | Claude picks, the app calls the APIs | facts, research | `04b-data.md`, `04b-data.json`: figures `S1, S2...` (US Census business counts, World Bank indicators), each with its query URL |
| 05 | Size the market the way investors accept | Claude | facts, research, competitors | `05-market-size.md`: founder claim vs published estimate vs bottom-up |
| 06 | Write the internal investment memo | Claude | all of the above | `06-investment-memo.md`: thesis, objections, missing proof |
| 07 | Outline the story slide by slide | Claude | memo, facts, market | `07-outline.json`: slide roles, evidence allowed per slide |
| 08 | Write the slide copy | Claude | outline and evidence | `08-deck-content.md`: headline, body, stats, sources per slide |
| 09 | Check every claim against its evidence | Claude | copy and evidence | `09-claim-review.json`: problems and exact fixes |
| 10 | Re-check public claims on the live web | Perplexity | the claims to re-check | `10-public-verification.json` |
| 11 | Apply the corrections | Claude | copy, review, verification | `11-slides.json` (DidiDecks' slides.json shape) and `11-deck-content-final.md` |
| 12 | Grade every slide, rewrite the weak ones (12b), grade again | Claude | final content, stage, facts, memo, market | `12-slides-graded.json`, `12-deck-content-graded.md`, `12-scorecard.md` (advisory, never blocks) |

After step 11 the content is in the same shape as an extracted source deck.
`deck-pipeline export` (step 13) copies it into a client-site, and `/remake-deck` then
skips extraction and goes straight to design, so the shell can play it.

### The rules that hold it together

1. **Three kinds of evidence, never mixed.** Company facts (`F`) come only from the
   founder's material and are the only proof of traction, revenue, customers and team.
   Public research (`R`, `C`) and official statistics (`S`) can support market, buyer,
   competitor and why-now points, never company traction. Derived figures (`D`) are arithmetic on the two, with the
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
6. **The grader improves, it doesn't gate.** Step 12 grades every slide against the
   rubric for the company's stage (traction or idea) and sends weak slides to step 12b to
   be rewritten, up to two rounds (`--grader-rounds`). The code rejects any rewrite that
   cites evidence the run doesn't have, so a slide can get clearer but never gains
   invented proof. It keeps the best-scoring version. The person running the deck decides.
7. **Idea-stage companies get their own path.** Most companies here are too small or too
   early to be on the web. Step 01 decides the stage and the public footprint and saves it
   to `00-stage.json`. Idea and pre-launch companies take the idea path: research covers
   the problem, the buyers, the market, competitors and comparable companies, never the
   company; company facts come only from the founder; and missing traction becomes
   questions for the founder. See [`prompts/shared/idea-stage.md`](prompts/shared/idea-stage.md).
8. **Each company has a memory.** After a run, its open questions go to
   `runs/_memory/<company>/questions-for-founder.md` with a blank `Answer:` line each,
   next to `corrections.md` and a log of runs (`--memory` puts the folder elsewhere, for
   example in the client's private client-site). The next run's step 01 reads the answers
   as founder facts and the corrections as overrides, so the second deck starts where
   the first one stopped. It holds private founder data, so it never goes in this repo.
9. **The founder decides at three moments, and nowhere else.** `--checkpoints facts,sources,story`
   (or `all`) stops after the facts and stage, after the research, and after the story
   outline and ask. Each stop writes a one-page `<NAME>-TO-APPROVE.md`; the founder can
   edit the output, write direction in `<NAME>-NOTES.md` (later steps follow it where the
   evidence allows), and approve with `<NAME>-APPROVED`. Copy, checks and grading run on
   their own.
10. **What investors did teaches the next deck.** `deck-pipeline outcome --run runs/<slug>
    --result meeting|pass|no-reply|term-sheet --reason "..."` records each response.
    `runs/_learning/LESSONS.md` compares the grader's scores on decks that got meetings with
    decks that didn't, per rubric question, and lists investors' reasons. The grader reads
    it as advisory context, and `/promote-prompts` proposes rubric changes from it for a
    person to accept. With fewer than three decks on each side it says so.
11. **Skills fit the company.** Every company gets the core skills; a SaaS, marketplace,
   fintech, hardware or biotech company also gets its sector skill. See
   [`skills/README.md`](skills/README.md).

## What's in this folder

```
prompts/          one file per step, 01-12, plus shared/ rules every step includes
skills/           25 portable SKILL.md files: Deck V4's 19 skills, market sizing, the evidence
                  rubric, and V4's enrichment, design and review prompts (see skills/README.md)
methods/          the research behind the methods (how VCs judge a market size)
captured/         prompts typed while making decks: local raw log (gitignored) and reviewed ones
scripts/          capture-prompt.mjs, the Claude Code hook that saves each prompt locally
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
  `--checkpoints facts,sources,story` stops at the founder's three decisions (the
  `sources` stop is the same halt MemoPop has before its writer; `--pause-for-sources`
  still works).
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

## Use it from an agent (MCP server)

`src/agent/server.mjs` is a Model Context Protocol server with no dependencies, so Claude
Code, Claude Desktop or any other agent can make a deck without a UI. From the repo root:

```bash
claude mcp add dididecks-pipeline -- node packages/deck-pipeline/src/agent/server.mjs
```

Keys come from the environment it starts in. Runs go to `runs/` (or `DECK_PIPELINE_RUNS_DIR`).

| Tool | What it does |
|---|---|
| `start_deck_run` | Starts a run in the background (company, sources, optional website, stage, `mock`) |
| `deck_run_status` | Running, paused, failed or finished; steps done; stage; grader rounds; files |
| `read_deck_run_file` | Reads one output, e.g. `12-deck-content-graded.md` or `12-scorecard.md` |
| `list_founder_questions` | Open and answered questions in the company memory |
| `answer_founder_questions` | Saves the founder's answers for the next run |
| `approve_checkpoint` | Continues a run paused at a founder checkpoint, with optional notes |
| `record_deck_outcome` | Records what an investor did with a deck and rebuilds the lessons |

## Adding to the memory

When someone gets a good result by typing a prompt into a chat, paste it into
[`captured/`](captured/README.md) the same day. Once it has worked on two decks, turn it
into a step here (or improve an existing one), bump the step's `version`, and note in
`captured/` what it became.
