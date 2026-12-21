# Output rules

- Return only the output the step asks for. No preamble, no "Here is...", no closing remarks.
- When the step asks for JSON, return one valid JSON object and nothing else: no Markdown
  fence, no comments, no trailing commas.
- When the step asks for Markdown, use the headings the step names, in that order.
- Cite with the evidence IDs (`F3`, `R12`, `C2`, `D1`) in square brackets right after the
  claim, like this: "Sells to 4,200 independent clinics in the UK [R4]."
