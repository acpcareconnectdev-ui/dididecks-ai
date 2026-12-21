import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMarketInputs, bottomUp, gaps, short } from '../src/market.mjs';

test('buyers × annual price, with the formula and both evidence IDs', () => {
  const r = bottomUp({ buyers: { value: 5200, unit: 'clinics', id: 'R5' }, price: { value: 99, currency: 'GBP', per: 'month', id: 'C3' } });
  assert.equal(r.ok, true);
  assert.equal(r.value, 5200 * 99 * 12);
  assert.deepEqual(r.inputs, ['R5', 'C3']);
  assert.match(r.formula, /5,200 clinics \[R5\] × £1,188 a year \[C3, £99 per month × 12\] = £6,177,600 a year/);
  assert.equal(r.display, '£6.2m');
});

test('refuses inputs without evidence, unknown periods, or non-numbers', () => {
  assert.equal(bottomUp({ buyers: { value: 10, id: 'R1' }, price: { value: 5, currency: 'USD' } }).ok, false);
  assert.equal(bottomUp({ buyers: { value: 10, id: 'R1' }, price: { value: 5, currency: 'USD', id: 'F1', per: 'lifetime' } }).ok, false);
  assert.equal(bottomUp({ buyers: { value: 'many', id: 'R1' }, price: { value: 5, currency: 'USD', id: 'F1' } }).ok, false);
  assert.equal(bottomUp({ buyers: { value: '12,000', id: 'R1' }, price: { value: '1,000', currency: 'USD', id: 'F1' } }).value, 12e6);
});

test('flags figures more than three times apart, in the same currency only', () => {
  const flagged = gaps([{ label: 'a', value: 1e6, currency: 'USD' }, { label: 'b', value: 5e6, currency: 'USD' }, { label: 'c', value: 9e9, currency: 'GBP' }]);
  assert.deepEqual(flagged, [{ between: ['a', 'b'], ratio: 5 }]);
});

test('step 05 output: the block is replaced by the app’s own calculation', () => {
  const md = 'text\n```market-inputs\n{"bottom_up":[{"buyers":{"value":100,"id":"R1"},"price":{"value":10,"currency":"USD","id":"F2"}}]}\n```\n';
  const { markdown, data } = applyMarketInputs(md);
  assert.doesNotMatch(markdown, /market-inputs/);
  assert.match(markdown, /\*\*D1\*\*.*\$1k/);
  assert.equal(data.bottom_up[0].value, 1000);
  assert.match(applyMarketInputs('no block').data.note, /No market-inputs block/);
  assert.equal(short(1.4e9, 'USD'), '$1.4bn');
});
