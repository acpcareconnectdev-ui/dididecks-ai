# Captured prompts

The prompts people type to their agent while making decks hold most of what the product
knows. This folder keeps them, so the good ones become part of the pipeline instead of
living in one person's chat history.

## How prompts get here

1. **Automatically, on your machine.** In Claude Code, a hook in `.claude/settings.json`
   saves every prompt you type in this repo to `captured/local/YYYY-MM-DD.jsonl`.
   `captured/local/` is **gitignored**: raw prompts can contain client names and numbers,
   so they stay on your machine. Set `DIDIDECKS_CAPTURE=off` to turn it off.
2. **From earlier sessions.** `node packages/deck-pipeline/src/cli.mjs harvest` imports the
   prompts from your past Claude Code sessions in this repo (from `~/.claude/projects/`).
   Running it twice adds nothing new.
3. **Reviewed and promoted.** `/promote-prompts` has an agent read the local captures,
   keep the ones that would improve another deck, strip client details, write them here as
   dated files, and fold them into the step prompts and skills. A person reviews the result.

## Reviewed captures

Add one file per prompt, named `YYYY-MM-DD-short-topic.md`:

```
Who: (for example Michael, Andrea, Claude Code)
Used for: (which deck step it did, e.g. "rewrote the market slide")
Deck: (the kind of company, e.g. "seed-stage SaaS"; no client name)
Result: (what it produced, and whether it was good)

<the prompt, word for word, with client details replaced by placeholders>
```

Strip client names, people's names and private numbers first: this repo is public
upstream. When a captured prompt has worked on at least two decks, fold it into a step
under `../prompts/` (or a skill under `../skills/`), bump that step's `version`, and add a
line below saying what it became.

## Promoted

(none yet)
