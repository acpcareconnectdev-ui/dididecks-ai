# Try the investor pipeline

A short guide for testing whether the pipeline gives a better deck, with less prompting,
than doing the same work by hand in a Claude Code chat.

## What it is meant to change

Today a good DidiDecks deck depends on someone prompting Claude through research, market
sizing, the story, the copy and the fact check. The pipeline does those steps from saved
prompt files (`prompts/01` to `12`), then hands the content to `/remake-deck` for design.
The question to answer is: **with one command and no prompting, is the content as good as
or better than what the chat produces, and is every claim easier to trust?**

## 1. See it run, with no keys (2 minutes)

From the repo root:

```bash
node packages/deck-pipeline/src/cli.mjs run --company "Mock Co" --website https://mock.example \
  --source README.md --run /tmp/mock-run --mock
ls /tmp/mock-run
```

The mock engines return placeholder text, so the content is meaningless. This only shows
the files each step writes and the order they come in.

## 2. Run it on a real deck

You need two keys in your environment (never in a file in the repo):

```bash
pnpm install --no-lockfile
export ANTHROPIC_API_KEY=...        # or sign in once with: ant auth login
export PERPLEXITY_API_KEY=...
export CENSUS_API_KEY=...           # optional, free: US business counts for market sizing

pnpm research-deck --company "EventCut" --website https://eventcut.ai \
  --source client-sites/eventcut-ai/inputs/<deck>.pdf --checkpoints all
```

Pick a deck you have already remade by hand, so you have something to compare against.
A deck PDF works directly; an existing `Source-Deck-Extraction--<slug>.md` plus its
`slides.json` works too (pass both with `--source`). Founder notes in a `.md` file work
when there is no deck.

With `--checkpoints all` it stops three times for the founder: after the facts and stage,
after the research, and after the story outline. Each time, open the `*-TO-APPROVE.md` page
in `runs/eventcut-investor/`, edit the output or write direction in the matching
`*-NOTES.md` if you want, create the matching `*-APPROVED` file, and run the same command
again. Leave the flag off to run straight through.

**Just an idea, or not launched yet?** That is the usual case, and it works. Pass the
founder's notes and `--stage idea` (no `--website` needed):

```bash
pnpm research-deck --company "Tiny Co" --stage idea --source notes/tiny-co.md
```

The research then covers the problem, buyers, market, competitors and comparable
companies instead of the company, and every traction gap becomes a question for the
founder. Without `--stage`, step 01 decides; check `00-stage.json` after it runs.

A full run makes roughly 10 Claude calls and 10 to 15 Perplexity calls.

## 3. Read these four files

| File | What to judge |
|---|---|
| `05-market-size.md` | Would an investor accept these numbers? Is every input sourced? |
| `06-investment-memo.md` | Is the thesis right? Are the objections the ones a partner would raise? |
| `12-deck-content-graded.md` | Is the slide copy deck-ready? Does every claim carry a source? (`11-deck-content-final.md` is the version before the grader rewrote weak slides.) |
| `12-scorecard.md` | Do you agree with the scores, the top three improvements, and what the grader loop changed? |

`09-claim-review.json` and `10-public-verification.json` show what the fact check caught.

### Answer the founder questions, then run again

Every run leaves its open questions in `runs/_memory/<company>/questions-for-founder.md`.
Fill in the `Answer:` lines with the founder (and add anything every run should know to
`corrections.md` in the same folder), then start a new run for the same company. Step 01
reads the answers as founder facts, so traction gaps close instead of coming back.

### Or ask Claude to do it

Add the pipeline to Claude Code once: `claude mcp add dididecks-pipeline -- node packages/deck-pipeline/src/agent/server.mjs`.
Then say, for example, "Make an investor deck for Tiny Co from notes/tiny-co.md, it's just an
idea", and Claude starts the run, checks on it, and reads you the deck and the open questions.

### Tell it what investors did

When a deck goes out, record each response:

```bash
pnpm research-deck outcome --run runs/eventcut-investor --result pass --investor "seed fund, events" --reason "Not sure venues will pay"
```

After a handful, `runs/_learning/LESSONS.md` shows which rubric questions separated decks
that got meetings from decks that didn't. The grader reads it, and `/promote-prompts` can
turn it into prompt changes for you to approve.

## 4. Design it

```bash
node packages/deck-pipeline/src/cli.mjs export --run runs/eventcut-investor --client-site client-sites/eventcut-ai
```

Then, in Claude Code:

```text
/remake-deck "EventCut" client-sites/eventcut-ai runs/eventcut-investor/11-slides.json SOURCE_SLUG=eventcut-investor
```

The remake plan sees audited content and goes straight to its design step.
Then draw the charts from each variant's own numbers:

```bash
python3 packages/deck-pipeline/charts/draw_charts.py client-sites/eventcut-ai/design-drafts/pitch/v1.html
```

## 5. Improve it

- If a step's output is weak, edit that step's prompt in `prompts/`, bump its `version`,
  and re-run from that step: `pnpm research-deck --run runs/eventcut-investor --from 05 --force`.
- If you find yourself typing a prompt in chat to fix something, paste it into
  `captured/` with the date. That is how the pipeline learns what you do by hand.
- `run-log.json` records which prompt versions made a run, so two runs can be compared.

## 6. Your prompts are saved as you work

Once this is merged, Claude Code saves every prompt you type in this repo to
`packages/deck-pipeline/captured/local/` on your machine (gitignored, never pushed). Set
`DIDIDECKS_CAPTURE=off` if you don't want that. To pull in your earlier sessions too:

```bash
node packages/deck-pipeline/src/cli.mjs harvest
```

Every so often, run `/promote-prompts` in Claude Code. An agent reads the saved prompts,
keeps the ones that would improve another deck (rules, methods, corrections, design
judgments), strips client details, and updates the steps and skills for you to review.
That is how the way you work by hand becomes the product.

## Not there yet

- The PDF route gives designers content only: no logos, photos or screenshots. For
  those, run `/remake-deck`'s extract step on the deck as well.
- Converting Scroll-UI sections to Play-UI slides is still the separate, manual step.
- It runs from the command line or Claude Code, not from the app. Wiring it into the
  product backend is a later step.
