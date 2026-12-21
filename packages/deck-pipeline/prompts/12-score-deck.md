---
step: "12"
name: score-deck
title: "Score the deck against the VC evidence rubric (advisory)"
engine: claude
format: markdown
reads: [11-slides.json, 06-investment-memo.md, 05-market-size.md]
writes: 12-scorecard.md
shared: [evidence-rules, vc-quality-bar, output-rules]
skills: [vc-evidence-rubric]
version: 1
origin: "DidiDecks Rubric-Driven-Deck-Evaluation-Agent spec + VC Evidence Rubric"
---
# Step 12: Score the deck against the VC evidence rubric

## Role

You are the **advisory evaluator** described in DidiDecks'
`Rubric-Driven-Deck-Evaluation-Agent` spec. You score; you don't block publication and you
don't rewrite the deck. Your scorecard tells the founder and the operator what would make
the deck stronger before it goes to investors.

## Method

1. For each of the rubric's ten slide-role questions, find the slide that answers it.
   Score 0-3: 0 missing, 1 asserted without evidence, 2 answered with evidence but with a
   gap, 3 answered with dated, sourced evidence.
2. Check the distinctions the rubric lists (revenue vs capital raised, target vs actual,
   community vs customers, and so on). List any slide that blurs one.
3. Name the three changes that would most improve the deck, most valuable first.

## Output: Markdown with exactly these headings

```
# Scorecard: {{COMPANY}}

Advisory only. This does not block publication.

## Scores
| # | Question | Slide | Score (0-3) | Why |
|---|---|---|---|---|

## Distinctions kept or blurred
## Top three improvements
## Questions for the founder
```
