import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, FileUp, FolderOpen, Link2, Plus, Route, Trash2, X } from 'lucide-react';
import { useStore, uid } from '../store';
import { nextTrailColor, pillVars } from '../lib/icons';
import { openMap, openPaper } from '../lib/route';
import type { Paper } from '../types';
import { AutoTextarea } from './AutoTextarea';

const RELATIONS = ['builds on', 'extends', 'improves on', 'contradicts', 'compares with', 'uses', 'inspired by', 'related to'];

export function ConnectionsTab({ paper }: { paper: Paper }) {
  const groups = useStore((s) => s.library.groups);
  const links = useStore((s) => s.library.links);
  const papers = useStore((s) => s.library.papers);
  const setGroups = useStore((s) => s.setGroups);
  const setLinks = useStore((s) => s.setLinks);
  const setUi = useStore((s) => s.setUi);
  const [trailName, setTrailName] = useState('');
  const [relation, setRelation] = useState('builds on');
  const [query, setQuery] = useState('');

  const titleOf = (id: string) => papers.find((p) => p.id === id);
  const outgoing = links.filter((l) => l.from === paper.id);
  const incoming = links.filter((l) => l.to === paper.id);
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return papers
      .filter((p) => p.id !== paper.id && (!q || `${p.title} ${p.authors} ${p.year}`.toLowerCase().includes(q)))
      .sort((a, b) => a.year - b.year || a.title.localeCompare(b.title))
      .slice(0, 6);
  }, [papers, paper.id, query]);

  const go = (id: string) => {
    setUi({ iris: null });
    openPaper(id);
  };

  return (
    <div className="tab-body">
      <section className="conn">
        <h3>
          <Route size={18} strokeWidth={2.6} /> Trails
        </h3>
        <p className="muted">On the map, papers on the same trail are connected from one year to the next.</p>
        <div className="chip-row">
          {groups.map((g) => {
            const on = g.paperIds.includes(paper.id);
            return (
              <button
                key={g.id}
                className="chip"
                style={pillVars(g.color)}
                aria-pressed={on}
                onClick={() =>
                  setGroups((gs) => gs.map((x) => (x.id !== g.id ? x : { ...x, paperIds: on ? x.paperIds.filter((p) => p !== paper.id) : [...x.paperIds, paper.id] })))
                }
              >
                <span className="dot" /> {g.name}
              </button>
            );
          })}
        </div>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            const name = trailName.trim();
            if (!name) return;
            setGroups((gs) => [...gs, { id: uid(), name, color: nextTrailColor(gs.map((g) => g.color)), hidden: false, paperIds: [paper.id] }]);
            setTrailName('');
          }}
        >
          <input className="field" value={trailName} onChange={(e) => setTrailName(e.target.value)} placeholder="Start a new trail with this paper" aria-label="New trail name" />
          <button className="btn btn--sm btn--sky" disabled={!trailName.trim()}>
            <Plus size={16} strokeWidth={3} /> Trail
          </button>
        </form>
      </section>

      <section className="conn">
        <h3>
          <Link2 size={18} strokeWidth={2.6} /> Links
        </h3>
        <p className="muted">Direct arrows between two papers. They show up as dotted arrows on the map.</p>
        {outgoing.length + incoming.length > 0 && (
          <ul className="link-list">
            {outgoing.map((l) => (
              <li key={l.id} className="link-item">
                <span className="link-item__this">This paper</span>
                <input
                  className="link-item__rel"
                  list="relations"
                  value={l.relation}
                  onChange={(e) => setLinks((ls) => ls.map((x) => (x.id === l.id ? { ...x, relation: e.target.value } : x)))}
                  aria-label="Relation"
                />
                <ArrowRight size={16} strokeWidth={2.8} className="link-item__arrow" />
                <button className="link-item__paper" onClick={() => go(l.to)}>
                  <span className="num">{titleOf(l.to)?.year}</span> {titleOf(l.to)?.title}
                </button>
                <button className="btn btn--sm btn--icon btn--flat" onClick={() => setLinks((ls) => ls.filter((x) => x.id !== l.id))} aria-label="Remove link">
                  <X size={15} strokeWidth={2.8} />
                </button>
              </li>
            ))}
            {incoming.map((l) => (
              <li key={l.id} className="link-item">
                <button className="link-item__paper" onClick={() => go(l.from)}>
                  <span className="num">{titleOf(l.from)?.year}</span> {titleOf(l.from)?.title}
                </button>
                <input
                  className="link-item__rel"
                  list="relations"
                  value={l.relation}
                  onChange={(e) => setLinks((ls) => ls.map((x) => (x.id === l.id ? { ...x, relation: e.target.value } : x)))}
                  aria-label="Relation"
                />
                <ArrowRight size={16} strokeWidth={2.8} className="link-item__arrow" />
                <span className="link-item__this">This paper</span>
                <button className="btn btn--sm btn--icon btn--flat" onClick={() => setLinks((ls) => ls.filter((x) => x.id !== l.id))} aria-label="Remove link">
                  <X size={15} strokeWidth={2.8} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <datalist id="relations">
          {RELATIONS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>

        {papers.length > 1 ? (
          <div className="link-add">
            <div className="link-add__row">
              <span>This paper</span>
              <input className="field link-add__rel" list="relations" value={relation} onChange={(e) => setRelation(e.target.value)} aria-label="Relation" />
            </div>
            <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find the other paper…" aria-label="Find a paper to link" />
            <ul className="link-add__results">
              {candidates.map((p) => {
                const exists = outgoing.some((l) => l.to === p.id);
                return (
                  <li key={p.id}>
                    <button
                      disabled={exists}
                      onClick={() => {
                        setLinks((ls) => [...ls, { id: uid(), from: paper.id, to: p.id, relation: relation.trim() || 'related to' }]);
                        setQuery('');
                      }}
                    >
                      <span className="year-chip year-chip--sm num">{p.year}</span>
                      <span className="link-add__title">{p.title}</span>
                      {exists ? <span className="muted">linked</span> : <Plus size={16} strokeWidth={3} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="notes__none">Add another paper to the island to link them together.</p>
        )}
      </section>
    </div>
  );
}

export function DetailsTab({ paper }: { paper: Paper }) {
  const updatePaper = useStore((s) => s.updatePaper);
  const uploadPdf = useStore((s) => s.uploadPdf);
  const deletePaper = useStore((s) => s.deletePaper);
  const toast = useStore((s) => s.toast);
  const [form, setForm] = useState(() => toForm(paper));
  const [confirm, setConfirm] = useState(false);
  const dangerRef = useRef<HTMLElement>(null);
  // The question appears at the very bottom of the tab: bring its buttons into view.
  useEffect(() => {
    if (confirm) dangerRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [confirm]);

  useEffect(() => setForm(toForm(paper)), [paper.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // After a save, show what the server kept (it trims, de-duplicates tags, clamps the year, names untitled papers).
  const shownId = useRef(paper.id);
  shownId.current = paper.id;
  const save = async (key: keyof ReturnType<typeof toForm>) => {
    const id = paper.id;
    const value = form[key];
    if (key === 'tags') {
      await updatePaper(id, { tags: value.split(',').map((t) => t.trim()).filter(Boolean) });
    } else if (key === 'year') {
      const y = parseInt(value, 10);
      if (y) await updatePaper(id, { year: y });
    } else if (value !== String(paper[key] ?? '')) {
      await updatePaper(id, { [key]: value });
    }
    const saved = useStore.getState().library.papers.find((p) => p.id === id);
    if (saved && shownId.current === id) setForm((f) => ({ ...f, [key]: toForm(saved)[key] }));
  };
  const field = (key: keyof ReturnType<typeof toForm>) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
    onBlur: () => save(key),
  });

  return (
    <div className="tab-body details">
      <label>
        <span className="label">Title</span>
        <AutoTextarea className="field details__title" {...field('title')} />
      </label>
      <label>
        <span className="label">Authors</span>
        <input className="field" placeholder="e.g. Ada Lovelace, Alan Turing" {...field('authors')} />
      </label>
      <div className="details__row">
        <label>
          <span className="label">Year</span>
          <input className="field num" type="number" {...field('year')} />
        </label>
        <label>
          <span className="label">Venue</span>
          <input className="field" placeholder="Conference or journal" {...field('venue')} />
        </label>
      </div>
      <label>
        <span className="label">Link or DOI</span>
        <input className="field" placeholder="https://arxiv.org/abs/…" {...field('url')} />
      </label>
      {paper.url && /^https?:\/\//.test(paper.url) && (
        <a href={paper.url} target="_blank" rel="noreferrer" className="details__link">
          Open {paper.url.replace(/^https?:\/\//, '').slice(0, 48)}
        </a>
      )}
      <label>
        <span className="label">Tags (comma separated)</span>
        <input className="field" placeholder="e.g. attention, NLP, survey" {...field('tags')} />
      </label>

      <section className="details__files">
        <h3>
          <FolderOpen size={18} strokeWidth={2.6} /> Files
        </h3>
        <p className="muted">
          Everything for this paper is saved in <code>data/papers/{paper.id}/</code>: the PDF, <code>notes.json</code>, and a readable <code>notes.md</code>.
        </p>
        <label className="btn btn--sm details__upload">
          <FileUp size={16} strokeWidth={2.6} /> {paper.hasPdf ? 'Replace PDF' : 'Attach PDF'}
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadPdf(paper.id, f);
              e.target.value = '';
            }}
          />
        </label>
        {paper.pdfName && <span className="muted details__pdfname">Current: {paper.pdfName}</span>}
      </section>

      <section className="details__danger" ref={dangerRef}>
        {confirm ? (
          <>
            <p>
              Remove <b>{paper.title}</b> from the island? Its folder moves to <code>data/.trash</code>, so nothing is lost for good.
            </p>
            <div className="details__danger-row">
              <button className="btn btn--sm" onClick={() => setConfirm(false)}>
                Keep it
              </button>
              <button
                className="btn btn--sm btn--coral"
                onClick={async () => {
                  if (!(await deletePaper(paper.id))) return;
                  openMap();
                  toast('Paper removed. Its files are in data/.trash', 'info');
                }}
              >
                <Trash2 size={15} strokeWidth={2.6} /> Remove paper
              </button>
            </div>
          </>
        ) : (
          <button className="btn btn--sm btn--flat danger-text" onClick={() => setConfirm(true)}>
            <Trash2 size={15} strokeWidth={2.6} /> Remove this paper
          </button>
        )}
      </section>
    </div>
  );
}

function toForm(p: Paper) {
  return { title: p.title, authors: p.authors, year: String(p.year), venue: p.venue, url: p.url, tags: p.tags.join(', ') };
}
