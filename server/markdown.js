// Turns one paper and its notes into a readable Markdown document.
// This is what gets written to data/papers/<id>/notes.md and what "Export" downloads.

const STATUS = { unread: 'To read', reading: 'Reading', read: 'Read' };

const indent = (text, prefix) =>
  String(text)
    .split('\n')
    .map((line) => (line.length ? prefix + line : prefix.trimEnd()))
    .join('\n');

export function paperToMarkdown(paper, notes, library) {
  const titleOf = (id) => library.papers.find((p) => p.id === id)?.title || 'Unknown paper';
  const lines = [];

  lines.push(`# ${paper.title}`, '');
  const byline = [paper.authors, paper.year, paper.venue].filter(Boolean).join(' · ');
  if (byline) lines.push(`*${byline}*`, '');

  const facts = [`**Status:** ${STATUS[paper.status] || 'To read'}`];
  if (paper.rating) facts.push(`**Rating:** ${'★'.repeat(paper.rating)}${'☆'.repeat(5 - paper.rating)}`);
  if (paper.url) facts.push(`**Link:** ${paper.url}`);
  if (paper.tags?.length) facts.push(`**Tags:** ${paper.tags.join(', ')}`);
  const trails = library.groups.filter((g) => g.paperIds?.includes(paper.id)).map((g) => g.name);
  if (trails.length) facts.push(`**Trails:** ${trails.join(', ')}`);
  lines.push(facts.join('  \n'), '');

  const out = library.links.filter((l) => l.from === paper.id);
  const inc = library.links.filter((l) => l.to === paper.id);
  if (out.length || inc.length) {
    lines.push('## Connections', '');
    for (const l of out) lines.push(`- ${l.relation} → **${titleOf(l.to)}**`);
    for (const l of inc) lines.push(`- **${titleOf(l.from)}** ${l.relation} this paper`);
    lines.push('');
  }

  if (paper.summary?.trim()) lines.push('## TL;DR', '', paper.summary.trim(), '');

  const types = [...library.noteTypes];
  const known = new Set(types.map((t) => t.id));
  if (notes.some((n) => !known.has(n.typeId))) types.push({ id: '__other', name: 'Other notes' });

  for (const type of types) {
    const group = notes
      .filter((n) => (type.id === '__other' ? !known.has(n.typeId) : n.typeId === type.id))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.page ?? 1e9) - (b.page ?? 1e9));
    if (!group.length) continue;
    lines.push(`## ${type.name}`, '');
    for (const n of group) {
      const tag = [n.pinned ? 'pinned' : '', n.page ? `p. ${n.page}` : ''].filter(Boolean).join(' · ');
      lines.push(`- ${tag ? `*(${tag})* ` : ''}${n.quote ? '' : (n.body || '').split('\n')[0]}`.trimEnd());
      if (n.quote) {
        lines.push(indent(`> ${n.quote.replace(/\n/g, ' ')}`, '  '));
        if (n.body?.trim()) lines.push('', indent(n.body.trim(), '  '));
      } else {
        const rest = (n.body || '').split('\n').slice(1).join('\n').trim();
        if (rest) lines.push(indent(rest, '  '));
      }
    }
    lines.push('');
  }

  if (!notes.length && !paper.summary?.trim()) lines.push('_No notes yet._', '');
  return lines.join('\n');
}
