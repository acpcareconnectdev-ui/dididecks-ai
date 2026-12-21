---
name: visual-storytelling
description: Translate each investor belief into a decision-relevant visual primitive while preserving available company branding.
phases: [narrative, visual]
retrieval_purposes: [design_guidance, visual_chart_guidance, visual_diagram_guidance, visual_financial_guidance, visual_market_guidance]
allowed_tools: [evidence_search, methodology_retrieval]
---
# Visual storytelling

- Assign a visual job before choosing layout: explain system, compare alternatives, show sequence, quantify evidence, or create emotional focus.
- Prefer diagrams, charts, timelines, product flows, and purposeful composition over editorial callouts.
- Preserve source or website branding when available while improving hierarchy and polish.
- Never visualize an unsupported number or imply precision that the evidence lacks.
- Keep internal methodology and diligence critique out of exported slides. Retain required visible attribution and factual qualifications; expanded source summaries may live in notes.

## Trigger and inputs
Run for narrative visual intent, deck design and per-slide authoring. Inputs are
approved narrative, selected evidence, BrandDNA, authentic assets and adjacent slides.

## Steps and output
Select a dominant visual job and feasible composition before writing display copy.
Reserve space for headline, facts, qualifications and source attribution. Vary deck
rhythm deliberately; do not repeat identical peer-card grids or text-left/image-right
compositions across the deck. Keep strategy and
speaker notes separate from the SlideContentSpec consumed by HTML authoring.
For systems/processes, use only supported nodes and edges, explicit direction and
short readable labels. A decorative connector must not invent causation or order.
For charts, require a complete comparable series with units, periods and scope;
otherwise show the supported fact without implying an invented series.

## Failure and review
If pinned content exceeds capacity, revise composition with a new recorded version;
if still infeasible, return structure_revision_required for narrative revision.
Never delete required meaning or reduce readable font floors. Planning estimates
are not render certification: existing browser measurements, factual validation,
whole-deck consistency review and exact-version release gates remain authoritative.
