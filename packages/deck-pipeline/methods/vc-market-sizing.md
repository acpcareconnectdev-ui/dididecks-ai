# What makes a market-size estimate VC-credible?

Research first done for Deck V4 (acpcareconnectdev-ui/deck-v-4-, issue #46) and carried into DidiDecks unchanged. Date of research: 2026-12-09. Every claim below carries the URL it comes from. "Inference" marks a conclusion drawn by this note, not stated by a source.

## Answer in short

- Early-stage VCs and accelerators prefer a **bottom-up** estimate: number of buyers that fit a defined customer profile x annual price per buyer. Top-down is acceptable only as a **sanity check**; value-theory is for genuinely new categories and is the least checkable.
- They distrust a **lone analyst-report number**, a **"we only need 1%/10%"** share claim, **global or whole-industry** figures for a product that serves one segment, **GMV/AUM presented as revenue**, and **undated or unsourced** report figures.
- To survive diligence, each layer (TAM/SAM/SOM) must name its method, and every input must show **definition, unit, geography, year, and source**, with the figure expressed as **annual revenue at today's price**.
- For an automated research step: an agent can reliably do a **sourced top-down cross-check** and assemble the **count side of a bottom-up** from official statistics, but it must refuse to invent price, share, SOM or forecasts that no source supplies.

## 1. Methods VCs accept

### Bottom-up is the preferred method

- Y Combinator: "There are two methods for estimating market size – top down and bottom up. The bottom up approach is more credible, therefore we suggest using that." Method: find who buys similar products, estimate what they would pay, multiply. (Y Combinator blog, "Practical Design: Pitching", 2016-08-15) https://www.ycombinator.com/blog/practical-design-pitching
- Pear VC: "Use the bottom-up approach to estimate market size" (customers x annual revenue per customer); "VCs also prefer bottom-up because the underlying assumptions can be tested and validated"; "Ideally you will only use top-down to sanity check the magnitude of your bottom-up estimate." (Pear VC Market Sizing Guide, 2021-08-03) https://pear.vc/market-sizing-guide/
- Antler (Tammer Kamel, GP): "Top-down TAM estimates are at best futile"; TAM = buyers matching the customer profile x what each would pay. https://canada.antler.co/blog/a-quick-primer-on-tam
- Matrix Partners (forEntrepreneurs, Jared Sleeper): bottom-up (price x units a segment could buy) and value-theory are preferred; top-down is least favored. https://www.forentrepreneurs.com/calculating-tam/
- CRV: investors check the bottom-up model customer by customer and use a published total as a cross-check; a wide gap between the two is a reason to investigate. Example: 200,000 target businesses x $6,000 annual contract = $1.2B. (CRV, 2026-09-01) https://www.crv.com/content/how-investors-evaluate-market-size
- Hustle Fund: build at least two estimates, triangulate, and record the key assumptions. https://www.hustlefund.vc/post/tam-vs-market-pull

### Top-down: allowed as a cross-check, not alone

- Top-down starts from a published industry figure and filters to a segment (CRV example: $7B category narrowed to ~$980M serviceable). A top-down figure presented alone "draws more skepticism than almost anything else on a market slide." https://www.crv.com/content/how-investors-evaluate-market-size
- Top-down figures "contain remarkably little information" and rest on analysts' estimates, often from self-reported data. https://www.forentrepreneurs.com/calculating-tam/
- Academic example of top-down done transparently: Damodaran sized the taxi/limo market from city/country revenue estimates (citing IBISWorld and press), labelled the rest-of-world figure as his own judgment, stated the growth assumption (6%/yr) and separated gross fares from the company's revenue share (20%). (Aswath Damodaran, NYU Stern, 2014-06-09) https://aswathdamodaran.blogspot.com/2014/06/a-disruptive-cab-ride-to-riches-uber.html

### Value-theory: for new categories, hardest to verify

- Value theory "most often applies to entirely new products, services and categories": estimate what customers would pay and how much value pricing can capture. (TechCrunch, 2022-03-09) https://techcrunch.com/2022/03/09/how-to-calculate-your-startups-tam-sam-and-som/
- Matrix: estimate the value created for users and the share capturable through pricing. https://www.forentrepreneurs.com/calculating-tam/
- Why historical market size can mislead for new products: "The past can be a poor guide for the future if the future offering is materially different than the past." Gurley's alternative is scenario-based expansion estimates plus a customer spend check. (Bill Gurley, Benchmark, 2014-07-11) https://abovethecrowd.com/2014/07/11/how-to-miss-by-a-mile-an-alternative-look-at-ubers-potential-market-size/
- CRV: for markets with no existing report, support the estimate with displaced spend, pilots or signed commitments, and state the range of uncertainty. https://www.crv.com/content/how-investors-evaluate-market-size

## 2. Public sources VCs accept

- Pear VC lists: US Census Bureau data; government agencies (BLS, BEA, SBA); research firms (Gartner, Forrester, McKinsey, BCG); industry bodies, NGOs; company S-1 filings. https://pear.vc/market-sizing-guide/
- Official counts usable as the "number of buyers" input:
  - US Census Statistics of US Businesses (SUSB): annual counts of firms and establishments by industry and enterprise size, at US/state/MSA/county level; latest data year 2022. https://www.census.gov/programs-surveys/susb.html
  - BLS Occupational Employment and Wage Statistics (OEWS): annual employment and wages for ~830 occupations, national/state/metro; latest reference period May 2025. https://www.bls.gov/oes/
- Price input: actual sales, primary research, or competitor pricing (Antler). https://canada.antler.co/blog/a-quick-primer-on-tam

## 3. What VCs distrust on a market slide

| Red flag | Source |
|---|---|
| Lone analyst/consultancy report figure; "all it says is that there exists some category of buyers" | https://canada.antler.co/blog/a-quick-primer-on-tam ; https://www.crv.com/content/how-investors-evaluate-market-size |
| Unsupported share claims ("we only need 1%", "10% potential market share"); tech IPOs typically hold only 0.1%-2% of their addressable market | https://pear.vc/market-sizing-guide/ ; https://www.hustlefund.vc/post/tam-vs-market-pull |
| Global market size ("rarely relevant") or whole-industry size for a one-segment product | https://pear.vc/market-sizing-guide/ ; https://www.crv.com/content/how-investors-evaluate-market-size |
| GMV / transaction value / AUM presented instead of take rate or fees | https://pear.vc/market-sizing-guide/ ; https://www.crv.com/content/how-investors-evaluate-market-size |
| Old or undated figures; reports cited without source, year or segment definition | https://www.crv.com/content/how-investors-evaluate-market-size ; https://www.hustlefund.vc/post/tam-vs-market-pull |
| A single point estimate with no range or sensitivity | https://www.hustlefund.vc/post/tam-vs-market-pull |
| SOM ignoring sales capacity, conversion or competition; SOM that does not reconcile with the financial model | https://www.hustlefund.vc/post/tam-vs-market-pull ; https://www.crv.com/content/how-investors-evaluate-market-size |
| Nested-circles diagram used as a substitute for analysis | https://canada.antler.co/blog/a-quick-primer-on-tam |
| Incumbent market size kept while undercutting incumbent prices by 50%+ | https://www.forentrepreneurs.com/calculating-tam/ |
| "Ridiculous / silly market size numbers without clear justification" | https://www.ycombinator.com/blog/this-brief-guide-is-a-summary-of-what-startup-founders-need-to-know-about-raising-the-seed-funds-critical-to-getting-their-company-off-the-ground |

## 4. What the slide must show to survive diligence

- **Method named per layer** (TAM, SAM, SOM). https://www.crv.com/content/how-investors-evaluate-market-size
- **Definition stated, not assumed**: "explicitly state your methodology rather than assume universal definitions." https://pear.vc/market-sizing-guide/
- **Tight market definition**: buyer, geography, use case / segment filters explained. https://www.crv.com/content/how-investors-evaluate-market-size ; https://www.hustlefund.vc/post/tam-vs-market-pull
- **Unit**: annual revenue ("Ensure that the revenue you are presenting is annual"), at the price customers pay today. https://pear.vc/market-sizing-guide/ ; https://www.crv.com/content/how-investors-evaluate-market-size
- **Inputs with their own source and year**: customer count and price, each defensible. https://www.crv.com/content/how-investors-evaluate-market-size ; https://www.hustlefund.vc/post/tam-vs-market-pull
- **Range / uncertainty**, especially for new markets. https://www.crv.com/content/how-investors-evaluate-market-size ; https://www.hustlefund.vc/post/tam-vs-market-pull
- YC seed guidance: TAM ">$1B if possible" with "the most persuasive evidence you have that this is real"; TAM = "estimated total revenue available for the product(s) you are selling". https://www.ycombinator.com/blog/this-brief-guide-is-a-summary-of-what-startup-founders-need-to-know-about-raising-the-seed-funds-critical-to-getting-their-company-off-the-ground

## 5. Recommendation for an automated "researched" estimate (inference)

Context (Deck V4, December 2026): its research worker said "Do not calculate TAM/SAM/SOM or forecasts" (`backend/app/services/llm/investor_public_research.py`, system prompt) and has one search and at most three pages.

What an agent can do reliably from public sources:

1. **Sourced top-down cross-check** — quote one published market figure verbatim with its publisher, year, geography, definition and unit. This is the cross-check role the sources assign to top-down (Pear, CRV above). Label it "published market estimate", not TAM.
2. **Count side of a bottom-up** — buyer counts from official statistics (Census SUSB by industry/size, BLS OEWS by occupation). Multiply only by a price that is itself sourced: the founder's stated price (labelled "founder input") or a public competitor list price (labelled with its URL). Show the formula `count x annual price = $X` with each input's source and year.
3. **Show both beside the founder's number**, and flag a large gap rather than reconciling it (CRV: a wide gap is a reason to investigate).

What it must refuse:

- Inventing any input it did not read on a page (price, adoption, penetration, growth rate).
- Producing a SOM or a market-share percentage (needs sales capacity and the financial model; sources call unsupported share claims a red flag).
- Forecasting/extrapolating a figure forward to a future year.
- Converting GMV/transaction value/AUM into revenue without a sourced take rate.
- Value-theory estimates (depend on willingness-to-pay evidence that public web search does not provide).
- Using a search snippet, a global figure for a regional product, or a figure with no year as an input.
- Presenting any figure as "verified"; the label is "researched, from public sources" with each URL.

Implementation note (inference): the three-page budget fits roughly one report page plus one official-statistics page plus one pricing page; if any of the three is missing, output the parts found and state the gap instead of a number.

## Not verified

- An older Sequoia business-plan outline circulating online reportedly said "Calculate the TAM (top down), SAM (bottoms up) and SOM". Sequoia's current page (https://sequoiacap.com/article/writing-a-business-plan) only says "Identify your customer and your market. Some of the best companies invent their own markets." The older wording could not be confirmed on a Sequoia domain, so it is not relied on.
- YC Startup Library pages (e.g. https://www.ycombinator.com/library/4b-how-to-pitch-your-company) render client-side and could not be read; YC claims above come from YC blog pages.
- No primary a16z page on market sizing was found.
- The 0.1%-2% IPO market-share figure is Pear VC's statement; its underlying dataset is not given on the page.
