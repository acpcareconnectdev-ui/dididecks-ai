---
name: research-deck
description: Research a company and write a VC-grade investor deck from the founder's own material (deck PDF, DidiDecks extraction, or notes). Runs the dididecks-ai twelve-step investor pipeline - understand the source, plan research, research the market and competitors on the web, size the market credibly, write the investment memo, outline the story, write slide copy, check every claim against its evidence and on the live web, apply corrections, and score against the VC evidence rubric - then hands the content to /remake-deck's designers. Use when the user says "/research-deck", "research this company and write the deck", "make this deck VC-ready", or "do what MemoPop does, for a deck".
---

# research-deck

A thin entry point. The procedure lives in the `dididecks-ai` repo:

| Layer | File (relative to the `dididecks-ai` root) |
|---|---|
| The method in plain words | `packages/deck-pipeline/README.md` |
| **The plan you execute** | `context-v/plans/Research-and-Write-Investor-Deck.md` |
| One prompt per step | `packages/deck-pipeline/prompts/01-...12-*.md` (+ `shared/`) |
| Skills the steps include | `packages/deck-pipeline/skills/{market-sizing, vc-evidence-rubric}/SKILL.md` |

Find the repo by walking up from the current directory for
`context-v/plans/Research-and-Write-Investor-Deck.md`. If you can't find it, ask once for
the path. Then follow the plan.
