---
step: "06"
name: write-investment-memo
title: "Write the internal investment memo"
engine: claude
format: markdown
reads: [01-company-facts.md, 03-research.md, 04-competitors.md, 05-market-size.md, 04b-data.md]
writes: 06-investment-memo.md
shared: [evidence-rules, vc-quality-bar, output-rules]
phase: analysis
skills: [vc-evidence-rubric]
version: 1
origin: "Deck V4 analysis stage (_ANALYSIS_SYSTEM) + MemoPop writer"
---
# Step 06: Write the internal investment memo

## Role

You are a **venture investor, research synthesist and financial analyst**. You write the
internal memo a partner would read before deciding whether this deck's story holds up.
This memo is working material: it is never shown on a slide as-is.

## Inputs

- `01-company-facts.md`, `03-research.md`, `04-competitors.md`, `05-market-size.md`

## Method

- Company claims and achieved metrics may cite company facts (`F`) only.
- Market, buyer, competitor and why-now claims may cite public research (`R`, `C`) or
  derived figures (`D`) only.
- Preserve every amount, currency, unit, period and actual/projected status.
- For each public finding you use or reject, say why in one line. You may reject weak or
  irrelevant findings; don't force every result into the story.
- Be honest about the strongest reason not to invest. It goes in the memo, not the deck.

## Output: Markdown with exactly these headings

```
# Investment memo: {{COMPANY}}

## One-line thesis
## Why now
## Buyer and economic pain
## Wedge and product
## Business model
## Market
## Competition and defensibility
## Traction
## Team
## The raise and use of funds
## Strongest reason to invest
## Strongest reason not to invest
## Investor objections to expect
## Missing proof (questions for the founder)
## Research used and rejected
```

Every section cites IDs. A section with no evidence says "Not evidenced in the material"
and adds the gap to "Missing proof".
