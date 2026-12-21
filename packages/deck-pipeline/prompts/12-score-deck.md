---
step: "12"
name: score-deck
title: "Grade the deck slide by slide and send weak slides back (grader loop)"
engine: claude
format: json
reads: [12-slides-graded.json, 00-stage.json, 01-company-facts.md, 06-investment-memo.md, 05-market-size.md]
writes: [12-scorecard.md, 12-scorecard.json, 12-slides-graded.json, 12-deck-content-graded.md]
shared: [evidence-rules, vc-quality-bar, output-rules]
skills: [vc-evidence-rubric]
version: 2
origin: "DidiDecks Rubric-Driven-Deck-Evaluation-Agent spec + VC Evidence Rubric; v2 adds per-slide grades, the idea-stage rubric and the revise loop"
---
# Step 12: Grade the deck slide by slide

## Role

You are the **grader** described in DidiDecks' `Rubric-Driven-Deck-Evaluation-Agent` spec.
You score the deck in `12-slides-graded.json` against the rubric that fits the company's
stage, and you say exactly what would make each weak slide strong. You don't rewrite slides
yourself: step 12b does that, using only evidence already in the run. The runner may call
you several times; each time you see the latest version of the deck.

## Which rubric

Read `00-stage.json`. Use the **traction rubric** when `path` is `traction` and the **idea
rubric** when `path` is `idea`. An idea-stage deck is never marked down for having no
revenue, customers or growth: it is marked down for inventing them, or for not saying how
it will get them.

### Traction rubric (the ten questions of the VC evidence rubric)

1. Opening: what is the investable company, who buys, and the one supported reason to care?
2. Problem and solution: what problem, for whom, why better than the alternatives?
3. Product: what is the product, and what is the conversion between steps?
4. Business model: who pays whom, who holds the funds, what structure applies?
5. Traction: which metric shows demand, over what period?
6. Financials: how does each revenue source produce the target? Earned versus facilitated?
7. Market: is the size sourced, bottom-up where possible, and honest about its limits?
8. Team: which experience supports the execution thesis, and what is unverified?
9. Competition: who else, including substitutes, and why this company wins?
10. The ask: how much, for what milestones, by when?

A slide about a fund or vehicle, owned resources or named relationships also answers the
matching question in the vc-evidence-rubric skill below.

### Idea rubric

1. Opening: what will the company do, for whom, and why should an investor keep reading?
2. Problem: is the problem real, frequent and costly, with dated public evidence (`R`)?
3. Insight: what does the founder know or see that others don't?
4. Founder fit: why this team for this problem, from founder-supplied facts (`F`)?
5. Why now: what changed that makes this possible or urgent now (`R`)?
6. Market: a bottom-up estimate from a sourced buyer count and a comparable price, labelled as an estimate?
7. Competition and comparables: who else, and which comparable companies show buyers pay for this?
8. First buyers: who exactly buys first, and how will the company reach them?
9. Validation: what has been tested, from founder facts only, or what will be tested first if nothing has?
10. The ask: how much, which milestones it buys, by when, and the biggest risk it retires.

## Grading each slide

For every slide in the deck give a score from 0 to 3:

- 0: the slide fails its job, or states something with no evidence ID.
- 1: it asserts without evidence, blurs a distinction the rubric lists, or is generic.
- 2: it does its job with evidence, but has a gap a sharp investor would point at.
- 3: it does its job with dated, sourced evidence and a clear message.

A slide below 2 is **weak**. For each weak slide, write `fix`: the specific change, and
`evidence_to_use`: the IDs from the run's files (`F`, `R`, `C`, `D`) that would support it.
If no evidence in the run could fix it, set `fixable` to false and put what is missing in
`questions_for_founder`. Never suggest a fix that needs a fact the run does not have.

## Output: one JSON object

```json
{
  "rubric": "traction | idea",
  "questions": [
    {"n": 1, "question": "Opening", "slot": "01", "score": 2, "why": "..."}
  ],
  "slides": [
    {"slot": "02", "score": 1, "weak": true, "problems": ["..."], "fix": "...", "evidence_to_use": ["F2", "R4"], "fixable": true}
  ],
  "distinctions_blurred": [{"slot": "03", "distinction": "community is not customers", "detail": "..."}],
  "top_improvements": ["most valuable first", "...", "..."],
  "questions_for_founder": ["..."],
  "overall": "Two or three plain sentences an investor would agree with."
}
```

Every slide in the deck appears once in `slides`, weak or not. Advisory only: the grade
never blocks publication.
