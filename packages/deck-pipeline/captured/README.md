# Captured prompts

This is the inbox for prompts that someone typed into a chat to do deck work, so they can
become part of the product instead of living in one person's chat history.

Add one file per prompt, named `YYYY-MM-DD-short-topic.md`:

```
Who: (for example Michael, Andrea, Claude Code)
Used for: (which deck step it did, e.g. "rewrote the market slide")
Deck: (which company or client-site)
Result: (what it produced, and whether it was good)

<the prompt, pasted exactly>
```

When a captured prompt has worked on at least two decks, fold it into a step under
`../prompts/` (or a skill under `../skills/`), bump that step's `version`, and add a line
below saying what it became.

A good bulk source: Claude Code keeps each session's transcript under
`~/.claude/projects/` on the machine that ran it. An export of the DidiDecks sessions
would let us harvest months of prompts at once.

## Promoted

(none yet)
