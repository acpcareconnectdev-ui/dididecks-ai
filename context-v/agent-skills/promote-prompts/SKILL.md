---
name: promote-prompts
description: Review the prompts people typed to their agent while making DidiDecks decks (captured locally by a hook, or imported from Claude Code transcripts), keep the ones that encode product knowledge, strip client details, and turn them into investor-pipeline prompts or skills. Use when the user says "/promote-prompts", "turn Michael's prompts into the pipeline", "what did we learn from the chats", or "harvest the prompts".
---

# promote-prompts

A thin entry point. The procedure is
`context-v/plans/Promote-Captured-Prompts-into-the-Pipeline.md` in the `dididecks-ai`
repo. Find the repo by walking up from the current directory for that file; ask once for
the path if you can't find it. Captured prompts are in
`packages/deck-pipeline/captured/local/` (gitignored); the pipeline they feed is in
`packages/deck-pipeline/`.
