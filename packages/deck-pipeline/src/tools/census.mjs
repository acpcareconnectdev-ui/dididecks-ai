// US Census Bureau, County Business Patterns: establishments by industry (NAICS 2017).
// https://www.census.gov/data/developers/data-sets/cbp-zbp/cbp-api.html
// The API answers with an array of rows; the first row is the column names.

export async function censusBusinessCount({ naics, state, year = 2023 }, { fetchJson, env }) {
  if (!env.CENSUS_API_KEY) throw new Error('CENSUS_API_KEY is not set (free key: https://api.census.gov/data/key_signup.html)');
  if (!/^\d{2,6}(-\d{2})?$/.test(String(naics ?? ''))) throw new Error(`naics must be a NAICS 2017 code, got "${naics}"`);
  const geo = state ? `state:${String(state).padStart(2, '0')}` : 'us:*';
  const params = new URLSearchParams({ get: 'ESTAB,EMP,NAICS2017_LABEL,NAME', for: geo, NAICS2017: String(naics), LFO: '001', EMPSZES: '001', key: env.CENSUS_API_KEY });
  const url = `https://api.census.gov/data/${year}/cbp?${params}`;
  const rows = await fetchJson(url);
  const publicUrl = url.replace(/&key=[^&]+/, ''); // the key never goes into run files
  if (!Array.isArray(rows) || rows.length < 2) throw new Error(`no County Business Patterns row for NAICS ${naics}`);
  const [header, ...data] = rows;
  const col = (name) => header.indexOf(name);
  return data.map((row) => ({
    label: `Establishments in "${row[col('NAICS2017_LABEL')]}" (NAICS ${naics})`,
    value: Number(row[col('ESTAB')]),
    unit: 'establishments',
    geography: row[col('NAME')],
    year: Number(year),
    extra: { employees: Number(row[col('EMP')]) },
    source: `US Census Bureau, County Business Patterns ${year}`,
    url: publicUrl,
  }));
}
