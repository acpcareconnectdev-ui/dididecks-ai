# Skills

Portable `SKILL.md` files: short, reusable methods a step follows. Each has a header
with its `phases` (when in the pipeline it applies), what it is for, and where it came from.
No skill refers to Deck V4's code, so they work in any agent or program.

## How the runner picks them

Like Deck V4's skill resolver: every company gets the **core** set, plus **one sector
skill** (SaaS, marketplace, fintech, hardware, biotech) when the company's own material
clearly points at that sector. The choice is saved to `00-skill-plan.json` in the run
folder. Each step then loads the chosen skills whose `phases` match the step's `phase`,
plus any skill its header names in `skills:`. The `visual` skills are for the design step
(`/remake-deck`'s designers), which the program doesn't run itself.

Step 02 also gets the sector's research priorities (which public questions matter
first), from the same resolver.

## The skills

| Skill | What it does | Phases | Used in steps | From |
|---|---|---|---|---|
| `biotech-analysis` | Evaluate life-sciences opportunities through scientific evidence, clinical pathway, regulatory milestones, intellectual property, capital needs, and partnering logic. | research, analysis | 02, 06 (when the company is biotech) | Deck V4 ai_vc/skills/builtins, as is |
| `business-model` | Determine who pays, what they pay for, revenue mechanics, expansion paths, sales motion, margins, and capital requirements. | research, analysis | 02, 06 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `company-understanding` | Reconstruct what the company sells, who buys, how the workflow works, what is proven, and what remains hypothesis. | understanding, analysis | 01, 06 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `competitor-landscape` | Map incumbents, substitutes, adjacent products, workflow boundaries, and the strategic wedge without creating a superficial feature matrix. | research, analysis | 02, 06 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `constructive-review` | Review a finished deck in good faith - flag specific factual discrepancies, not every rewrite - so a coherent, source-faithful deck can proceed. | review | 09 (always) | Deck V4 stage prompt, rewritten |
| `customer-economics` | Analyze the buyer's economic pain, value creation, willingness to pay, retention drivers, and measurable return on investment. | research, analysis | 02, 06 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `financial-scenario` | Select investor-relevant financial facts and construct only transparent, provenance-linked illustrative scenarios when inputs permit. | analysis, narrative | 06, 07, 08 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `data-charts` | Show numbers as a chart by writing them as a grounded table inside a figure that names the chart kind; the app draws the chart from the cells. | visual | design (/remake-deck), then `charts/draw_charts.py` | Deck V4 data-charts.v1, rewritten |
| `fintech-economics` | Evaluate regulated financial products through revenue mechanics, risk ownership, compliance, loss exposure, capital intensity, and distribution. | research, analysis | 02, 06 (when the company is fintech) | Deck V4 ai_vc/skills/builtins, as is |
| `hardware-economics` | Evaluate hardware through unit economics, manufacturing readiness, supply chain, certification, working capital, service revenue, and deployment risk. | research, analysis | 02, 06 (when the company is hardware) | Deck V4 ai_vc/skills/builtins, as is |
| `ic-critique` | Stress-test the investment case, identify objections and missing proof, and recommend improvements without blocking deck completion. | analysis | 06 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `image-layout` | Repair approved image placement and accessibility failures while preserving the exact source asset identity. | visual | design (/remake-deck) (design step) | Deck V4 ai_vc/skills/builtins, as is |
| `investment-memo` | Synthesize evidence into the strongest credible investment thesis, financing logic, risks, open questions, and proof priorities. | analysis | 06 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `market-sizing` | Find and present a VC-credible market size from public sources, a published estimate plus the inputs of a bottom-up count, each with its publisher, year, geography and unit, and never an invented figure. | research, analysis, narrative | 02, 05 (always) | Deck V4 PR 58 |
| `market-structure` | Define the investable category, economic buyer, market boundaries, structural drivers, and adjacent spend before making market claims. | research, analysis | 02, 06 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `marketplace-economics` | Evaluate two-sided liquidity, frequency, take rate, acquisition loops, disintermediation, and contribution economics. | research, analysis | 02, 06 (when the company is marketplace) | Deck V4 ai_vc/skills/builtins, as is |
| `narrative-architecture` | Reconstruct the investor story from first principles and choose the slide count, sequence, evidence, and visual job required for belief. | narrative | 07, 08 (always) | Deck V4 ai_vc/skills/builtins, as is |
| `presentation-layout` | Repair measured presentation geometry and typography failures without changing evidence, claims, or unrelated composition. | visual | design (/remake-deck) (design step) | Deck V4 ai_vc/skills/builtins, as is |
| `saas-economics` | Evaluate recurring software economics, retention, gross margin, acquisition efficiency, implementation burden, and expansion revenue. | research, analysis | 02, 06 (when the company is saas) | Deck V4 ai_vc/skills/builtins, as is |
| `theme-contrast` | Repair measured contrast and tonal-rhythm failures using existing brand roles without changing factual or narrative content. | visual | design (/remake-deck) (design step) | Deck V4 ai_vc/skills/builtins, as is |
| `vc-evidence-rubric` | Keep a redesigned investor deck due-diligence grade, preserving every qualifier, never upgrading a metric, and turning missing evidence into a question for the founder. | analysis, narrative | 06-09, 12 (always) | Deck V4 PR 58 |
| `vc-narrative-enrichment` | Reconstruct the investment case (what is sold, who pays, pain, wedge, proof, financing logic) and turn it into a sequence of investor beliefs, one per slide, without inventing metrics. | analysis, narrative | 06, 07, 08 (always) | Deck V4 stage prompt, rewritten |
| `visual-storytelling` | Translate each investor belief into a decision-relevant visual primitive while preserving available company branding. | narrative, visual | 07, 08, design (/remake-deck) (always) | Deck V4 ai_vc/skills/builtins, as is |
| `whole-deck-design` | Design one finished, coherent investor presentation from evidence-bound content, a brand and a chosen visual direction, varying composition per slide without inventing claims, data or assets. | visual | design (/remake-deck) (design step) | Deck V4 stage prompt, rewritten |
| `why-now` | Identify current technology, behavior, channel, cost, or regulatory shifts that make the opportunity newly possible or urgent. | research, analysis | 02, 06 (always) | Deck V4 ai_vc/skills/builtins, as is |

A few skills that came over as they are still use Deck V4 words for its own records (for
example `SlideContentSpec`, `BrandDNA`). Read them as "the slide's content" and "the
brand"; the method is what matters.

## Adding a skill

Write `skills/<name>/SKILL.md` with `name`, `description` and `phases` in the header and
a short body. Add it to `CORE_SKILLS` in `src/skills.mjs` if every company needs it, or
name it in a step's `skills:` list if only that step does.
