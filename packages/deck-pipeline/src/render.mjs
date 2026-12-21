// Turns step 11's slides.json into a Markdown document a person can read and edit.
export function renderSlidesMarkdown(deck) {
  const out = [`# Deck content: ${deck.company ?? ''}`.trim(), ''];
  for (const slide of deck.slides ?? []) {
    out.push(`### ${slide.slot}: ${slide.title ?? slide.role ?? ''}`.trimEnd(), '');
    if (slide.role) out.push(`- **Role:** ${slide.role}`);
    for (const block of slide.blocks ?? []) {
      if (block.type === 'list' && Array.isArray(block.items)) {
        out.push(`- **List:**`, ...block.items.map((item) => `  - ${item}`));
      } else if (block.type === 'stat') {
        out.push(`- **Stat:** ${block.text}${block.sub ? ` (${block.sub})` : ''}`);
      } else {
        out.push(`- **${capitalise(block.type)}:** ${block.text ?? ''}`);
      }
    }
    if (slide.visual) out.push(`- **Visual:** ${slide.visual}`);
    if (slide.speaker_notes) out.push(`- **Speaker notes:** ${slide.speaker_notes}`);
    if (slide.flags?.length) out.push(`- **Flags:** ${slide.flags.join('; ')}`);
    if (slide.citations?.length) {
      out.push('- **Sources:**', ...slide.citations.map((c) => `  - [${c.n}] ${c.label}${c.url ? ` ${c.url}` : ''} (${c.id})`));
    }
    out.push('');
  }
  if (deck.questions_for_founder?.length) {
    out.push('## Questions for the founder', '', ...deck.questions_for_founder.map((q) => `- ${q}`), '');
  }
  if (deck.changes?.length) {
    out.push('## Changes made by the fact check', '', ...deck.changes.map((c) => `- ${c.slot}: "${c.from}" → "${c.to}" (${c.why})`), '');
  }
  return out.join('\n');
}

function capitalise(s = '') {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
