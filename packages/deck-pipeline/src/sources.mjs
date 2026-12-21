// Gives every web source a stable evidence ID (R1, R2... or C1, C2...) across a whole step,
// and rewrites Perplexity's per-answer markers ([1], [2]) to those IDs.
export class SourceRegistry {
  constructor(prefix) {
    this.prefix = prefix;
    this.byUrl = new Map();
    this.list = [];
  }

  idFor(source, extra = {}) {
    const key = source.url;
    if (!this.byUrl.has(key)) {
      const id = `${this.prefix}${this.list.length + 1}`;
      const entry = { id, url: source.url, title: source.title ?? null, date: source.date ?? null, ...extra };
      this.byUrl.set(key, entry);
      this.list.push(entry);
    }
    return this.byUrl.get(key).id;
  }

  /** Replace `[1]`, `[2][3]` and `[1, 2]` with `[R4]`, `[R5][R6]`, `[R4, R5]`. */
  relabel(text, sources, extra = {}) {
    return text.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (match, nums) => {
      const ids = nums.split(',').map((n) => {
        const source = sources[Number(n.trim()) - 1];
        return source?.url ? this.idFor(source, extra) : 'unsourced';
      });
      return `[${ids.join(', ')}]`;
    });
  }
}
