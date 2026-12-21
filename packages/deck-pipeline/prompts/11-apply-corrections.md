---
step: "11"
name: apply-corrections
title: "Apply the corrections and produce the final content"
engine: claude
format: json
reads: [08-deck-content.md, 09-claim-review.json, 10-public-verification.json, 07-outline.json, 01-company-facts.md, 03-sources.json, 04-sources.json, 04b-data.json]
writes: [11-slides.json, 11-deck-content-final.md]
shared: [evidence-rules, output-rules]
skills: []
version: 1
origin: "MemoPop fact_corrector + DidiDecks Extract-Source-Deck slides.json schema"
---
# Step 11: Apply the corrections and produce the final content

## Role

You are the **corrections editor**. You apply every finding from steps 09 and 10 to the
deck copy, change nothing else, and return the result in the `slides.json` shape that
DidiDecks' design prompts already read. That way `/remake-deck`'s designers can work from
this content exactly as they work from an extracted source deck.

## Method

1. For each finding that isn't `supported`: use its replacement. If the replacement is
   `null`, cut the claim, or turn it into a `[Founder to supply: ...]` placeholder if the
   slide needs it.
2. For each web verification: `confirmed` keeps the claim; `corrected` or `contradicted`
   uses the corrected value with the new source; `unverifiable` keeps the claim only if
   its original source is a primary publisher, and otherwise softens it to what the
   source actually supports.
3. Turn each inline evidence ID into a footnote block on the same slide. For public
   sources, the footnote names the publisher, title, year and URL (from `03-sources.json`, `04-sources.json`
   or the verification). For company facts, it says "Company material" and where.
4. Keep every slide, in the outline's order.

## Output: one JSON object

Same schema as DidiDecks' `slides.json` (see `context-v/prompts/Extract-Source-Deck.md`),
plus a `citations` list on each slide and a `changes` log:

```json
{
  "source": "{{RUN_SLUG}}",
  "company": "{{COMPANY}}",
  "slide_count": 12,
  "captured_count": 12,
  "missing_slots": [],
  "slides": [
    {
      "slot": "01",
      "title": "short title",
      "role": "cover",
      "blocks": [
        { "type": "h1", "text": "..." },
        { "type": "sub", "text": "..." },
        { "type": "stat", "text": "1,240", "sub": "paying clinics, Oct 2026" },
        { "type": "list", "items": ["...", "..."] },
        { "type": "footnote", "text": "[1] Company material, slide 4. [2] RCVS, Facts 2024, https://..." }
      ],
      "data": [],
      "images": [],
      "flags": ["needs_evidence: monthly revenue"],
      "visual": "what to show",
      "speaker_notes": "...",
      "citations": [{ "n": 1, "id": "F5", "label": "Company material, slide 4", "url": null }]
    }
  ],
  "changes": [{ "slot": "05", "from": "...", "to": "...", "why": "09: lost qualifier" }],
  "questions_for_founder": ["..."]
}
```

The runner also writes `11-deck-content-final.md`, a readable version of the same JSON,
so you don't need to produce Markdown here.
