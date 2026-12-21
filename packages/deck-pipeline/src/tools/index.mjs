// Data tools: official statistics the pipeline can look up directly, instead of hoping a web
// search quotes them correctly. Each finding gets an `S` ID (S1, S2...) and keeps the exact
// API URL it came from, so an investor can re-run the query. Market sizing uses these first
// for buyer counts. A tool that can't run (no key, no network) is skipped with a note; it
// never stops the pipeline.
import { censusBusinessCount } from './census.mjs';
import { worldBankIndicator } from './worldbank.mjs';

export const TOOLS = {
  'us-business-count': {
    run: censusBusinessCount,
    describe: 'Count of US business establishments in one industry (NAICS 2017 code, 2 to 6 digits), nationally or for one state. US Census Bureau County Business Patterns. Params: naics (e.g. "621111"), state (optional 2-digit FIPS code, e.g. "06"), year (optional, default 2023). Needs CENSUS_API_KEY (free).',
  },
  'country-indicator': {
    run: worldBankIndicator,
    describe: 'One World Bank indicator for one or more countries: population (SP.POP.TOTL), GDP in current US$ (NY.GDP.MKTP.CD), GDP per capita (NY.GDP.PCAP.CD), urban population (SP.URB.TOTL), people aged 65+ as % (SP.POP.65UP.TO.ZS), internet users % (IT.NET.USER.ZS), or any other World Bank code. Params: indicator, countries (ISO codes, e.g. ["GB","US"]), year (optional; latest available if omitted). No key needed.',
  },
};

/** The menu the planning prompt shows Claude. */
export function toolMenu() {
  return Object.entries(TOOLS).map(([name, t]) => `- \`${name}\`: ${t.describe}`).join('\n');
}

/**
 * Runs the lookups Claude planned. Returns findings with S IDs and the lookups that failed.
 * @param {{tool: string, params: object, purpose?: string}[]} lookups
 * @param {{fetchJson: (url: string) => Promise<any>, env?: object}} deps
 */
export async function runLookups(lookups, { fetchJson, env = process.env, say = () => {} }) {
  const findings = [];
  const skipped = [];
  for (const lookup of lookups) {
    const tool = TOOLS[lookup.tool];
    if (!tool) {
      skipped.push({ ...lookup, reason: `no tool named ${lookup.tool}` });
      continue;
    }
    try {
      const rows = await tool.run(lookup.params ?? {}, { fetchJson, env });
      for (const row of rows) findings.push({ id: `S${findings.length + 1}`, tool: lookup.tool, purpose: lookup.purpose ?? null, ...row });
      say(`    ${lookup.tool}: ${rows.length} figure(s)`);
    } catch (error) {
      skipped.push({ ...lookup, reason: error.message });
      say(`    ${lookup.tool}: skipped (${error.message})`);
    }
  }
  return { findings, skipped };
}

/** fetch() that returns parsed JSON and turns HTTP errors into readable messages. */
export async function fetchJson(url) {
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
  return response.json();
}

export function renderFindings({ findings, skipped }) {
  const out = ['# Official statistics', '', 'Looked up directly from the source APIs. Each figure has an S ID; the URL re-runs the query.', ''];
  for (const f of findings) out.push(`- ${f.id} ${f.label}: **${f.value.toLocaleString('en-GB')}** ${f.unit} (${f.geography}, ${f.year}). ${f.source}. ${f.url}`);
  if (findings.length === 0) out.push('- No figures.');
  if (skipped.length) out.push('', '## Skipped', '', ...skipped.map((s) => `- ${s.tool}: ${s.reason}`));
  return out.join('\n');
}
