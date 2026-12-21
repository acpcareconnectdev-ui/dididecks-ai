// World Bank Indicators API, no key. https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
// The JSON answer is [pageInfo, rows]; each row has country, countryiso3code, date and value.

export async function worldBankIndicator({ indicator, countries = [], year }, { fetchJson }) {
  if (!/^[A-Z0-9.]+$/i.test(String(indicator ?? ''))) throw new Error(`indicator must be a World Bank code, got "${indicator}"`);
  const codes = [].concat(countries).map((c) => String(c).toLowerCase()).filter((c) => /^[a-z]{2,3}$/.test(c));
  if (codes.length === 0) throw new Error('countries must hold ISO country codes');
  const query = year ? `date=${year}` : 'mrnev=1'; // mrnev: most recent non-empty value
  const url = `https://api.worldbank.org/v2/country/${codes.join(';')}/indicator/${indicator}?format=json&per_page=100&${query}`;
  const body = await fetchJson(url);
  const rows = Array.isArray(body) ? body[1] : null;
  if (!Array.isArray(rows)) throw new Error(body?.[0]?.message?.[0]?.value ?? `no data for ${indicator}`);
  return rows
    .filter((r) => r.value !== null)
    .map((r) => ({
      label: r.indicator.value,
      value: r.value,
      unit: unitOf(indicator),
      geography: r.country.value,
      year: Number(r.date),
      source: `World Bank, ${indicator}`,
      url,
    }));
}

function unitOf(indicator) {
  if (/\.ZS$/i.test(indicator)) return 'percent';
  if (/\.CD$/i.test(indicator)) return 'current US$';
  if (/^SP\.(POP|URB)/i.test(indicator)) return 'people';
  return '';
}
