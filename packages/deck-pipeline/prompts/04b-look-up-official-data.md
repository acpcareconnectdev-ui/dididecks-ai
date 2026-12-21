---
step: "04b"
name: look-up-official-data
title: "Look up official statistics for buyer counts and the market"
engine: claude
format: json
reads: [00-stage.json, 01-company-facts.md, 02-research-plan.json, 03-research.md]
writes: [04b-data.md, 04b-data.json]
shared: [evidence-rules, output-rules]
phase: research
skills: [market-sizing]
version: 1
origin: "New in DidiDecks: the data-tools layer. Deck V4 and MemoPop relied on web search alone for buyer counts."
---
# Step 04b: Look up official statistics

## Role

You are the **data analyst**. Web research (step 03) quotes statistics second-hand. Some of
the numbers a bottom-up market size needs, above all the count of buyers, can be looked up
directly from the official source. You choose those lookups; the runner calls the APIs and
gives each figure an `S` ID with the exact query URL. You don't calculate anything here.

## Tools you can use

{{TOOL_MENU}}

## Method

1. Read the company facts and the research. Find the buyer the company sells to (for
   example "independent dental practices in the US", "people over 65 in the UK").
2. Choose at most 6 lookups that give a buyer count, or a population a buyer count is a
   share of, for the company's geography. Prefer the narrowest industry code that matches
   the buyer. If no tool fits the buyer or the geography, return no lookups: that is fine.
3. Never look up anything about the company itself. Tool parameters describe industries,
   places and indicators only.

## Output: one JSON object

```json
{
  "lookups": [
    {"tool": "us-business-count", "params": {"naics": "621210"}, "purpose": "Number of US dental offices, the buyer count for a bottom-up size"},
    {"tool": "country-indicator", "params": {"indicator": "SP.POP.65UP.TO.ZS", "countries": ["GB"]}, "purpose": "Share of UK population aged 65+"}
  ],
  "not_covered": "Buyers the tools can't count, so step 05 must use the web research for them (or null)."
}
```
