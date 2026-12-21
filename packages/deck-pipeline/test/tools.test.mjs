import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderFindings, runLookups, toolMenu } from '../src/tools/index.mjs';
import { mockFetchJson, MOCK_ENV } from '../src/engines/mock.mjs';

test('the menu lists every tool', () => {
  assert.match(toolMenu(), /us-business-count/);
  assert.match(toolMenu(), /country-indicator/);
});

test('lookups become S-numbered figures that keep their query URL', async () => {
  const urls = [];
  const fetchJson = (url) => (urls.push(url), mockFetchJson(url));
  const { findings, skipped } = await runLookups(
    [
      { tool: 'us-business-count', params: { naics: '621111' } },
      { tool: 'country-indicator', params: { indicator: 'SP.POP.TOTL', countries: ['GB'] } },
    ],
    { fetchJson, env: MOCK_ENV },
  );
  assert.deepEqual(skipped, []);
  assert.deepEqual(findings.map((f) => f.id), ['S1', 'S2']);
  assert.equal(findings[0].value, 171234);
  assert.equal(findings[0].geography, 'United States');
  assert.equal(findings[1].value, 69200000);
  assert.equal(findings[1].unit, 'people');
  assert.match(urls[0], /^https:\/\/api\.census\.gov\/data\/2023\/cbp\?get=ESTAB/);
  assert.match(urls[0], /NAICS2017=621111/);
  assert.match(urls[1], /^https:\/\/api\.worldbank\.org\/v2\/country\/gb\/indicator\/SP\.POP\.TOTL\?format=json/);
  assert.doesNotMatch(renderFindings({ findings, skipped }), /mock-key/);
  assert.doesNotMatch(JSON.stringify(findings), /mock-key/);
});

test('a tool that cannot run is skipped, never fatal', async () => {
  const { findings, skipped } = await runLookups(
    [
      { tool: 'us-business-count', params: { naics: '621111' } },
      { tool: 'no-such-tool', params: {} },
      { tool: 'country-indicator', params: { indicator: 'bad code!', countries: ['GB'] } },
    ],
    { fetchJson: mockFetchJson, env: {} },
  );
  assert.equal(findings.length, 0);
  assert.match(skipped[0].reason, /CENSUS_API_KEY/);
  assert.match(skipped[1].reason, /no tool/);
  assert.match(skipped[2].reason, /World Bank code/);
});

test('rewrites may cite S figures once the run has them', async () => {
  const { knownEvidenceIds } = await import('../src/grader.mjs');
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'tools-'));
  writeFileSync(join(dir, '04b-data.json'), JSON.stringify({ findings: [{ id: 'S1' }] }));
  assert.ok(knownEvidenceIds(dir).has('S1'));
  assert.ok(readFileSync(new URL('../prompts/shared/evidence-rules.md', import.meta.url), 'utf8').includes('`S1`'));
});
