// Calls Perplexity's Sonar API (the research engine MemoPop uses).
// Credentials: PERPLEXITY_API_KEY.
const ENDPOINT = 'https://api.perplexity.ai/chat/completions';

export function createPerplexity({ apiKey = process.env.PERPLEXITY_API_KEY, fetchImpl = fetch } = {}) {
  return {
    name: 'perplexity',
    /**
     * @returns {Promise<{text: string, sources: Array<{url: string, title?: string, date?: string}>}>}
     * `sources` is in the order Perplexity numbered them, so `[1]` is sources[0].
     */
    async complete({ system, user, model = 'sonar-pro' }) {
      if (!apiKey) {
        throw new Error('PERPLEXITY_API_KEY is not set. Add it to your environment (never to a file in the repo).');
      }
      const response = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Perplexity returned ${response.status}: ${detail.slice(0, 300)}`);
      }
      const data = await response.json();
      return { text: data.choices?.[0]?.message?.content ?? '', sources: sourcesFrom(data), model: data.model };
    },
  };
}

/** Perplexity returns `search_results` (title, url, date) and/or `citations` (bare URLs). */
export function sourcesFrom(data) {
  if (Array.isArray(data.search_results) && data.search_results.length) {
    return data.search_results.map((r) => ({ url: r.url, title: r.title || null, date: r.date || null }));
  }
  if (Array.isArray(data.citations)) {
    return data.citations.map((url) => ({ url, title: null, date: null }));
  }
  return [];
}
