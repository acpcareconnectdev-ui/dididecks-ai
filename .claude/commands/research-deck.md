---
description: Research a company and write a VC-grade investor deck from its own material, with every claim sourced and checked
argument-hint: <Company> <website> <source path(s)> [CLIENT_SITE=client-sites/<slug>] [AUDIENCE=seed-vc] [CHECKPOINTS=facts,sources,story|all]
---

Read `packages/deck-pipeline/README.md`, then read
`context-v/plans/Research-and-Write-Investor-Deck.md` and execute it as the orchestrator.

Arguments: $ARGUMENTS

Map the arguments to the plan's variables:

1. The first argument is `COMPANY`. Quote a multi-word name.
2. The second argument is `WEBSITE`.
3. Every further argument that is a path is part of `SOURCE`.
4. Any `KEY=value` pairs override the plan's defaults.

If the required three are missing, ask for all of them in one question, then proceed.
