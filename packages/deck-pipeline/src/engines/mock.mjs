// Offline stand-ins for Claude and Perplexity. They return small, well-formed outputs for
// each step so the whole pipeline can be run and tested without API keys or cost.
// `--mock` on the command line uses these; the output is obviously fake.
function stepOf(system) {
  return system.match(/# Step (\d\d[a-z]?)/)?.[1];
}

const CLAUDE_OUTPUTS = {
  '01': `# Company facts: Mock Co\n\n## What the company is\nMock Co sells booking software to independent clinics in the UK. (Mock output.)\n\n## Facts\n- F1 [actual] Founded 2022. "Founded 2022" (slide 1)\n- F2 [actual] 40 paying clinics. "40 paying clinics" (slide 4)\n\n## Contradictions\n- None found\n\n## Missing evidence\n- Revenue\n\n## Stage\nstage: early-revenue\npublic footprint: thin\nF2 shows paying clinics.\n\n## Public research context\nBooking software for independent clinics in the UK.`,
  '02': JSON.stringify({
    company_category: 'booking software for independent clinics',
    geography: 'United Kingdom',
    questions: [
      { id: 'Q1', purpose: 'market_size', question: 'How many independent clinics operate in the UK as of 2024? Mock Co', related_facts: ['F2'], why_it_matters: 'Buyer count for a bottom-up size.' },
      { id: 'Q2', purpose: 'pricing', question: 'What do clinic booking tools cost per year in the UK?', related_facts: [], why_it_matters: 'Price side of a bottom-up size.' },
    ],
  }),
  '04b': JSON.stringify({
    lookups: [
      { tool: 'us-business-count', params: { naics: '621111' }, purpose: 'US physician offices' },
      { tool: 'country-indicator', params: { indicator: 'SP.POP.TOTL', countries: ['GB'] }, purpose: 'UK population' },
    ],
    not_covered: 'UK clinic counts: use the web research.',
  }),
  '05': `# Market size: Mock Co\n\n## Figures\n| Figure | Method | Value | Geography | Year | Built from |\n|---|---|---|---|---|---|\n| D1 Bottom-up | buyers x price | £6m | UK | 2024 | R1 x R2 |\n\n## Inputs\n- 5,000 clinics [R1] x £1,200 a year [R2]\n\n## What the market slide can say\n- 5,000 clinics [R1]\n\n## Gaps and objections\n- None\n\n\`\`\`market-inputs\n{"founder_claims":[{"id":"F9","value":100000000,"currency":"GBP"}],"published":[],"bottom_up":[{"label":"UK clinics x tool price","buyers":{"value":5000,"unit":"clinics","id":"R1","year":2024},"price":{"value":100,"currency":"GBP","per":"month","id":"R2"},"geography":"United Kingdom","year":2024}]}\n\`\`\``,
  '06': `# Investment memo: Mock Co\n\n## One-line thesis\nMock thesis [F2].\n\n## Missing proof (questions for the founder)\n- Revenue`,
  '07': JSON.stringify({
    thesis: 'Mock thesis',
    slides: [
      { slot: '01', role: 'cover', purpose: 'What is it', key_message: 'Booking for clinics', evidence: ['F1'], visual_idea: 'none', status: 'ready' },
      { slot: '02', role: 'traction', purpose: 'Demand', key_message: '40 clinics pay', evidence: ['F2'], visual_idea: 'stat row', status: 'ready' },
    ],
    omitted_facts: [],
    questions_for_founder: ['What is monthly revenue?'],
  }),
  '08': `# Deck content: Mock Co\n\n### 01: cover\n- **Headline:** Booking for independent clinics [F1]\n\n### 02: traction\n- **Headline:** 40 clinics pay today [F2]`,
  '09': JSON.stringify({
    findings: [{ slot: '02', claim: '40 clinics pay today', cited: ['F2'], verdict: 'supported', explanation: 'Matches F2', replacement: null }],
    recheck_on_web: [{ slot: '03', claim: 'The UK has about 5,000 independent clinics.', cited: ['R1'] }],
  }),
  '11': JSON.stringify({
    slides: [
      { slot: '01', title: 'Cover', role: 'cover', blocks: [{ type: 'h1', text: 'Booking for independent clinics' }], data: [], images: [], flags: [], citations: [{ n: 1, id: 'F1', label: 'Company material, slide 1', url: null }] },
      { slot: '02', title: 'Traction', role: 'traction', blocks: [{ type: 'stat', text: '40', sub: 'paying clinics' }], data: [], images: [], flags: [], citations: [{ n: 1, id: 'F2', label: 'Company material, slide 4', url: null }] },
    ],
    changes: [],
    questions_for_founder: ['What is monthly revenue?'],
  }),
  // The grader: the first grade finds slide 02 weak, later grades find nothing weak.
  '12': (round) =>
    JSON.stringify({
      rubric: 'traction',
      questions: [{ n: 5, question: 'Traction', slot: '02', score: round === 1 ? 1 : 3, why: round === 1 ? 'No period' : 'Dated' }],
      slides: [
        { slot: '01', score: 2, weak: false, problems: [], fix: null, evidence_to_use: [], fixable: true },
        round === 1
          ? { slot: '02', score: 1, weak: true, problems: ['No period on the metric'], fix: 'Say when the 40 clinics were counted', evidence_to_use: ['F2'], fixable: true }
          : { slot: '02', score: 3, weak: false, problems: [], fix: null, evidence_to_use: [], fixable: true },
      ],
      distinctions_blurred: [],
      top_improvements: ['Add revenue', 'Add retention', 'Add the ask'],
      questions_for_founder: ['What is monthly revenue?'],
      overall: 'Mock grade.',
    }),
  '12b': JSON.stringify({
    slides: [{ slot: '02', title: 'Traction', role: 'traction', blocks: [{ type: 'stat', text: '40', sub: 'paying clinics, 2024' }], data: [], images: [], flags: [], citations: [{ n: 1, id: 'F2', label: 'Company material, slide 4', url: null }] }],
    changes: [{ slot: '02', what: 'Added the year to the clinic count', why: 'No period on the metric' }],
    questions_for_founder: ['When were the 40 clinics counted?'],
  }),
};

export function createMockClaude() {
  const calls = [];
  return {
    name: 'claude (mock)',
    model: 'mock',
    calls,
    async complete({ system, content }) {
      const step = stepOf(system);
      calls.push({ step, system, content });
      const output = CLAUDE_OUTPUTS[step];
      const text = typeof output === 'function' ? output(calls.filter((c) => c.step === step).length) : output;
      if (!text) throw new Error(`Mock Claude has no output for step ${step}`);
      return { text, model: 'mock', usage: {} };
    },
  };
}

export function createMockPerplexity() {
  const calls = [];
  return {
    name: 'perplexity (mock)',
    calls,
    async complete({ system, user }) {
      calls.push({ system, user });
      if (/fact-checker/.test(system)) {
        return {
          text: JSON.stringify({ verifications: [{ claim_index: 1, original_claim: 'The UK has about 5,000 independent clinics.', verification_result: 'corrected', correct_value: 'about 4,800 (2024)', evidence_summary: 'Mock', source_url: 'https://example.org/stats', source_title: 'Mock stats', source_date: '2024-05-01', confidence: 'medium' }] }),
          sources: [{ url: 'https://example.org/stats', title: 'Mock stats', date: '2024-05-01' }],
        };
      }
      if (/competitive-landscape/.test(system)) {
        return {
          text: '- **RivalBook** (rivalbook.example) - Direct. Booking for clinics. [1]\n- **Spreadsheets** - Substitute. [2]',
          sources: [{ url: 'https://rivalbook.example', title: 'RivalBook', date: null }, { url: 'https://example.org/survey', title: 'Survey', date: '2025-01-01' }],
        };
      }
      return {
        text: 'About 5,000 independent clinics operate in the UK (2024). [1] Tools cost £1,200 a year. [2][1]',
        sources: [{ url: 'https://example.org/stats', title: 'Mock stats', date: '2024-05-01' }, { url: 'https://example.org/prices', title: 'Mock prices', date: '2025-02-01' }],
      };
    },
  };
}

/** Offline stand-in for the statistics APIs, shaped like their real answers. */
export async function mockFetchJson(url) {
  if (url.includes('api.census.gov')) {
    return [['ESTAB', 'EMP', 'NAICS2017_LABEL', 'NAME', 'NAICS2017', 'LFO', 'EMPSZES', 'us'], ['171234', '2500000', 'Offices of physicians (except mental health specialists)', 'United States', '621111', '001', '001', '1']];
  }
  if (url.includes('api.worldbank.org')) {
    return [{ page: 1, pages: 1, per_page: 100, total: 1 }, [{ indicator: { id: 'SP.POP.TOTL', value: 'Population, total' }, country: { id: 'GB', value: 'United Kingdom' }, countryiso3code: 'GBR', date: '2024', value: 69200000, unit: '', obs_status: '', decimal: 0 }]];
  }
  throw new Error(`mock has no data for ${url}`);
}

export const MOCK_ENV = { CENSUS_API_KEY: 'mock-key' };
