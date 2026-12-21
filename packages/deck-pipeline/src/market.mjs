// The bottom-up market size, computed by the app instead of the model:
// buyers who fit the profile × what each pays per year = annual market at today's price.
// The model only chooses the inputs (each with its evidence ID); the arithmetic is code,
// so a slide can never show a multiplication the model got wrong.

const PER_YEAR = { year: 1, annual: 1, yr: 1, month: 12, monthly: 12, mo: 12, quarter: 4, quarterly: 4, week: 52, weekly: 52 };

/**
 * @param {{label?: string, buyers: {value: number, unit?: string, id: string, year?: string|number},
 *          price: {value: number, currency: string, per?: string, id: string, label?: string},
 *          geography?: string, year?: string|number}} input
 * @returns {{ok: true, ...} | {ok: false, reason: string}}
 */
export function bottomUp(input) {
  const { buyers, price } = input ?? {};
  if (!buyers || !price) return { ok: false, reason: 'needs both a buyer count and a price' };
  if (!buyers.id || !price.id) return { ok: false, reason: 'every input needs an evidence ID' };
  const count = toNumber(buyers.value);
  const amount = toNumber(price.value);
  if (!(count > 0) || !(amount > 0)) return { ok: false, reason: 'buyer count and price must be positive numbers' };
  if (!Number.isInteger(count)) return { ok: false, reason: 'buyer count must be a whole number' };
  const per = String(price.per ?? 'year').toLowerCase().replace(/^per\s+/, '');
  const factor = PER_YEAR[per];
  if (!factor) return { ok: false, reason: `can't turn a price per "${price.per}" into a yearly price` };
  const annualPrice = amount * factor;
  const value = count * annualPrice;
  const currency = price.currency ?? '';
  const formula = `${fmtInt(count)} ${buyers.unit ?? 'buyers'} [${buyers.id}] × ${money(annualPrice, currency)} a year [${price.id}${factor !== 1 ? `, ${money(amount, currency)} per ${per} × ${factor}` : ''}] = ${money(value, currency)} a year`;
  return {
    ok: true,
    label: input.label ?? 'Bottom-up market size',
    value,
    currency,
    annual_price: annualPrice,
    buyers: count,
    inputs: [buyers.id, price.id],
    price_label: price.label ?? null,
    geography: input.geography ?? null,
    year: input.year ?? buyers.year ?? null,
    formula,
    display: short(value, currency),
  };
}

/** Flags figures that differ by more than `ratio` times, as the market-sizing skill asks. */
export function gaps(figures, ratio = 3) {
  const out = [];
  for (let i = 0; i < figures.length; i++) {
    for (let j = i + 1; j < figures.length; j++) {
      const [a, b] = [figures[i], figures[j]];
      if (!(a.value > 0 && b.value > 0) || a.currency !== b.currency) continue;
      const r = Math.max(a.value, b.value) / Math.min(a.value, b.value);
      if (r > ratio) out.push({ between: [a.label, b.label], ratio: Math.round(r * 10) / 10 });
    }
  }
  return out;
}

function toNumber(v) {
  if (typeof v === 'number') return v;
  return Number(String(v ?? '').replace(/[,\s]/g, ''));
}

function fmtInt(n) {
  return n.toLocaleString('en-GB');
}

const SYMBOLS = { GBP: '£', USD: '$', EUR: '€', JPY: '¥', INR: '₹' };

function money(n, currency) {
  const symbol = SYMBOLS[currency];
  const amount = n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
  return symbol ? `${symbol}${amount}` : `${amount} ${currency}`.trim();
}

/** £6.2m, $1.4bn: the short form a slide uses. */
export function short(n, currency) {
  const units = [[1e12, 'tn'], [1e9, 'bn'], [1e6, 'm'], [1e3, 'k']];
  const [div, suffix] = units.find(([d]) => n >= d) ?? [1, ''];
  const scaled = n / div;
  const text = `${scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10}${suffix}`;
  const symbol = SYMBOLS[currency];
  return symbol ? `${symbol}${text}` : `${text} ${currency}`.trim();
}

/**
 * Step 05's model output ends with a ```market-inputs JSON block. Compute every bottom-up
 * figure in it, replace the block with the app's own table, and return both.
 */
export function applyMarketInputs(markdown) {
  const match = markdown.match(/```market-inputs\s*([\s\S]*?)```/);
  if (!match) return { markdown, data: { bottom_up: [], published: [], founder_claims: [], note: 'No market-inputs block: no bottom-up figure was computed.' } };
  let inputs;
  try {
    inputs = JSON.parse(match[1]);
  } catch {
    return { markdown: markdown.replace(match[0], '_The market inputs could not be read, so no bottom-up figure was computed._'), data: { bottom_up: [], error: 'market-inputs block is not valid JSON' } };
  }
  const computed = (inputs.bottom_up ?? []).map((entry, i) => ({ id: `D${i + 1}`, ...bottomUp(entry), request: entry }));
  const comparable = [
    ...(inputs.founder_claims ?? []).map((f) => ({ label: `Founder's claim (${f.id})`, value: toNumber(f.value), currency: f.currency })),
    ...(inputs.published ?? []).map((p) => ({ label: `Published estimate (${p.id})`, value: toNumber(p.value), currency: p.currency })),
    ...computed.filter((c) => c.ok).map((c) => ({ label: `${c.id} bottom-up`, value: c.value, currency: c.currency })),
  ];
  const flagged = gaps(comparable);
  const lines = ['## Calculated by the app', '', 'Bottom-up figures are computed in code from the inputs above; the model does not do this arithmetic.', ''];
  for (const c of computed) {
    lines.push(c.ok ? `- **${c.id}** ${c.label}: **${c.display}** a year. ${c.formula}.` : `- **${c.id}** not computed: ${c.reason}.`);
  }
  if (!computed.length) lines.push('- No bottom-up figure: the inputs were not both sourced.');
  for (const g of flagged) lines.push(`- ⚠ ${g.between[0]} and ${g.between[1]} differ by ${g.ratio}×. Raise it as an investor objection rather than reconciling it.`);
  return {
    markdown: markdown.replace(match[0], lines.join('\n')),
    data: { bottom_up: computed, published: inputs.published ?? [], founder_claims: inputs.founder_claims ?? [], gaps: flagged },
  };
}
