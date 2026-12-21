---
description: Turn the prompts captured while making decks into pipeline prompts and skills
argument-hint: "[harvest]  (also import past Claude Code transcripts first)"
---

Read `context-v/plans/Promote-Captured-Prompts-into-the-Pipeline.md` and execute it.

Arguments: $ARGUMENTS

If the arguments include `harvest`, first run
`node packages/deck-pipeline/src/cli.mjs harvest` to import prompts from earlier Claude
Code sessions in this repo.
