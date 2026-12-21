---
name: data-charts
description: Show numbers as a chart by writing them as a grounded table inside a figure that names the chart kind; the app draws the chart from the cells, so geometry always matches the evidence.
phases: [visual]
retrieval_purposes: [visual_chart_guidance]
allowed_tools: []
origin: "Deck V4 data-charts.v1 (backend/app/services/rendering/data_charts.py and the designer instruction that pins it)"
---
# Data charts

Don't draw chart geometry by hand: bar heights, line points and circle sizes you compute
yourself will drift from the numbers. Write the numbers as a table and let the app draw it.

## How to write a chart

```html
<figure data-chart-kind="bar">
  <figcaption>Revenue, actual and projected</figcaption>
  <table><tbody>
    <tr><th>2024</th><td data-source-refs="F5">$1.2M</td></tr>
    <tr class="projected"><th>2026</th><td data-source-refs="F6">$7.5M</td></tr>
  </tbody></table>
</figure>
```

- Kinds: `bar` (columns), `hbar` (comparisons, long labels), `line` (trends), `market`
  (nested TAM/SAM/SOM circles, area follows the number), `share` (parts of a whole).
- Every value cell carries `data-source-refs` with its evidence IDs. A value without
  evidence leaves the whole figure as a table.
- One plain figure per cell (`$4.2B`, `35%`, `18 months`). Ranges, "about", `+` and mixed
  units leave it as a table.
- Mark forecasts and targets with `class="projected"` (or `target`, `plan`, `estimate`) on
  the row; they are drawn dashed and labelled "Projected".
- At least two rows, at most three value columns, no merged cells.

Then run `python3 packages/deck-pipeline/charts/draw_charts.py <deck.html>`. It replaces
each figure's table with an SVG chart and says which ones it left as tables, and why.
Chart colours come from `--chart-1`, `--chart-2`... CSS variables, falling back to
`currentColor`, so they follow the deck's theme.
