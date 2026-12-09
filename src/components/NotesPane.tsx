import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react';
import { BookOpen, Check, Clock, Info, LayoutList, ListOrdered, LoaderCircle, NotebookPen, Plus, Search, SlidersHorizontal, Star, Waypoints, X } from 'lucide-react';
import { useStore, uid } from '../store';
import { ZoneDisc, pillVars } from '../lib/icons';
import type { Note, NoteType, Paper, PaperStatus } from '../types';
import { NoteCard } from './NoteCard';
import { ConnectionsTab, DetailsTab } from './PaperTabs';
import { ZoneManager } from './ZoneManager';
import { AutoTextarea } from './AutoTextarea';

export interface NotesApi {
  focusNote: (id: string, edit: boolean) => void;
}

const PROMPTS: Record<string, string> = {
  'main-idea': 'What is the core idea, in your own words?',
  'key-finding': 'What did they actually show? Numbers, results, claims.',
  gap: 'What’s missing, shaky, or left for future work?',
  background: 'What do you need to know to follow this paper?',
  method: 'How did they do it? Data, model, setup.',
  question: 'What do you want to check, ask, or follow up on?',
};
const UNSORTED: NoteType = { id: '__unsorted', name: 'Unsorted', color: '#9DB4D3', icon: 'sticky-note' };
const VIEW_KEY = 'paper-island.notes-view';

type Tab = 'notes' | 'connections' | 'details';

export function NotesPane({
  paper,
  notes,
  updateNotes,
  apiRef,
  currentPage,
  onJump,
}: {
  paper: Paper;
  notes: Note[] | null;
  updateNotes: (fn: (n: Note[]) => Note[]) => void;
  apiRef: RefObject<NotesApi | null>;
  currentPage: () => number | null;
  onJump: (note: Note) => void;
}) {
  const noteTypes = useStore((s) => s.library.noteTypes);
  const groups = useStore((s) => s.library.groups);
  const links = useStore((s) => s.library.links);
  const updatePaper = useStore((s) => s.updatePaper);
  const [tab, setTab] = useState<Tab>('notes');
  const [view, setView] = useState<'zones' | 'pages'>(() => (localStorage.getItem(VIEW_KEY) === 'pages' ? 'pages' : 'zones'));
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const [summary, setSummary] = useState(paper.summary);
  const scrollRef = useRef<HTMLDivElement>(null);
  const summaryTimer = useRef<number | undefined>(undefined);

  useEffect(() => setSummary(paper.summary), [paper.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => localStorage.setItem(VIEW_KEY, view), [view]);

  const types = useMemo(() => {
    const known = new Set(noteTypes.map((t) => t.id));
    return notes?.some((n) => !known.has(n.typeId)) ? [...noteTypes, UNSORTED] : noteTypes;
  }, [noteTypes, notes]);
  const typeOf = (n: Note) => noteTypes.find((t) => t.id === n.typeId) ?? UNSORTED;

  useImperativeHandle(
    apiRef,
    () => ({
      focusNote(id, edit) {
        setTab('notes');
        setQuery('');
        const note = notes?.find((n) => n.id === id);
        if (note) setHidden((h) => (h.has(note.typeId) ? new Set([...h].filter((x) => x !== note.typeId)) : h));
        if (edit) setEditingId(id);
        setFlashId(id);
        window.setTimeout(() => setFlashId((f) => (f === id ? null : f)), 1600);
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            scrollRef.current?.querySelector(`[data-note="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
          ),
        );
      },
    }),
    [notes],
  );

  const addNote = (typeId: string) => {
    const now = new Date().toISOString();
    const page = paper.hasPdf ? currentPage() : null;
    const note: Note = { id: uid(), typeId, body: '', pinned: false, createdAt: now, updatedAt: now, ...(page ? { page } : {}) };
    updateNotes((ns) => [...ns, note]);
    setHidden((h) => new Set([...h].filter((x) => x !== typeId)));
    setEditingId(note.id);
  };
  const changeNote = (id: string, patch: Partial<Note>) =>
    updateNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)));
  const toast = useStore((s) => s.toast);
  const deleteNote = (id: string) => {
    const index = notes?.findIndex((n) => n.id === id) ?? -1;
    const removed = notes?.[index];
    updateNotes((ns) => ns.filter((n) => n.id !== id));
    if (removed)
      toast('Note deleted', 'info', {
        label: 'Undo',
        run: () =>
          updateNotes((ns) => {
            const next = [...ns];
            next.splice(Math.min(index, next.length), 0, removed);
            return next;
          }),
      });
  };

  // The TL;DR saves shortly after you stop typing. Anything still waiting is saved right away
  // when you leave the paper, and sent on its way if you close the tab.
  const pendingSummary = useRef<{ id: string; summary: string } | null>(null);
  const flushSummary = useCallback(() => {
    window.clearTimeout(summaryTimer.current);
    const pending = pendingSummary.current;
    pendingSummary.current = null;
    if (pending) updatePaper(pending.id, { summary: pending.summary });
  }, [updatePaper]);
  const onSummary = (value: string) => {
    setSummary(value);
    pendingSummary.current = { id: paper.id, summary: value };
    window.clearTimeout(summaryTimer.current);
    summaryTimer.current = window.setTimeout(flushSummary, 600);
  };
  useEffect(() => {
    const beforeUnload = () => {
      const pending = pendingSummary.current;
      if (!pending) return;
      fetch(`/api/papers/${pending.id}`, {
        method: 'PATCH',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ summary: pending.summary }),
      });
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      flushSummary();
    };
  }, [flushSummary]);

  const q = query.trim().toLowerCase();
  const visibleNotes = (notes ?? []).filter(
    (n) => !hidden.has(typeOf(n).id) && (!q || `${n.body} ${n.quote ?? ''}`.toLowerCase().includes(q)),
  );
  const sortNotes = (list: Note[]) =>
    [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.page ?? 1e9) - (b.page ?? 1e9) || a.createdAt.localeCompare(b.createdAt));

  const trails = groups.filter((g) => g.paperIds.includes(paper.id));
  const linkCount = links.filter((l) => l.from === paper.id || l.to === paper.id).length;

  const cardProps = (n: Note) => ({
    note: n,
    type: typeOf(n),
    types: noteTypes,
    editing: editingId === n.id,
    flash: flashId === n.id,
    onEdit: (on: boolean) => setEditingId(on ? n.id : null),
    onChange: (patch: Partial<Note>) => changeNote(n.id, patch),
    onDelete: () => deleteNote(n.id),
    onJump: () => onJump(n),
  });

  return (
    <div className="notes" ref={scrollRef}>
      <div className="paper-card">
        <p className="paper-card__byline">{[paper.authors || 'Unknown authors', paper.venue, paper.year].filter(Boolean).join(' · ')}</p>
        {/* one row: reading status, rating and trail pills, so notes start high on the pane */}
        <div className="paper-card__row">
          <StatusSwitch value={paper.status} onChange={(status) => updatePaper(paper.id, { status })} />
          <Stars value={paper.rating} onChange={(rating) => updatePaper(paper.id, { rating })} />
          {trails.map((g) => (
            <span key={g.id} className="trail-pill" style={pillVars(g.color)} title={`On the ${g.name} trail`}>
              {g.name}
            </span>
          ))}
        </div>
      </div>

      <div className="notes__tabs seg" role="tablist" aria-label="Paper sections">
        <button role="tab" aria-selected={tab === 'notes'} aria-pressed={tab === 'notes'} onClick={() => setTab('notes')}>
          <NotebookPen size={15} strokeWidth={2.6} /> Notes <span className="tab-count num">{notes?.length ?? 0}</span>
        </button>
        <button role="tab" aria-selected={tab === 'connections'} aria-pressed={tab === 'connections'} onClick={() => setTab('connections')}>
          <Waypoints size={15} strokeWidth={2.6} /> Connections <span className="tab-count num">{trails.length + linkCount}</span>
        </button>
        <button role="tab" aria-selected={tab === 'details'} aria-pressed={tab === 'details'} onClick={() => setTab('details')}>
          <Info size={15} strokeWidth={2.6} /> Details
        </button>
      </div>

      {tab === 'connections' && <ConnectionsTab paper={paper} />}
      {tab === 'details' && <DetailsTab paper={paper} />}

      {tab === 'notes' && (
        <div className="notes__body">
          <section className="tldr">
            <label className="tldr__label" htmlFor="tldr">
              TL;DR
            </label>
            <AutoTextarea
              id="tldr"
              className="tldr__input"
              value={summary}
              placeholder="In a sentence or two: what is this paper, and why does it matter to you?"
              onChange={(e) => onSummary(e.target.value)}
            />
          </section>

          <div className="notes__tools">
            <label className="notes__search">
              <Search size={16} strokeWidth={2.6} aria-hidden="true" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search notes" aria-label="Search notes" />
              {query && (
                <button className="btn btn--sm btn--icon btn--flat" onClick={() => setQuery('')} aria-label="Clear">
                  <X size={14} strokeWidth={2.8} />
                </button>
              )}
            </label>
            <div className="seg" role="group" aria-label="Arrange notes">
              <button aria-pressed={view === 'zones'} onClick={() => setView('zones')} title="Group notes by zone" aria-label="Zones">
                <LayoutList size={15} strokeWidth={2.6} /> <span className="seg-label">Zones</span>
              </button>
              <button aria-pressed={view === 'pages'} onClick={() => setView('pages')} title="All notes in page order" aria-label="Page order">
                <ListOrdered size={15} strokeWidth={2.6} /> <span className="seg-label">Page order</span>
              </button>
            </div>
            <button className="btn btn--sm btn--icon" aria-expanded={managing} onClick={() => setManaging((m) => !m)} title="Edit note zones" aria-label="Edit note zones">
              <SlidersHorizontal size={16} strokeWidth={2.6} />
            </button>
          </div>

          {managing && <ZoneManager onClose={() => setManaging(false)} />}

          <div className="zone-filter" role="group" aria-label="Show zones">
            {types.map((t) => {
              const count = (notes ?? []).filter((n) => typeOf(n).id === t.id).length;
              const on = !hidden.has(t.id);
              return (
                <button
                  key={t.id}
                  className="chip chip--dim"
                  style={pillVars(t.color)}
                  aria-pressed={on}
                  onClick={() => setHidden((h) => (on ? new Set([...h, t.id]) : new Set([...h].filter((x) => x !== t.id))))}
                  title={on ? `Hide ${t.name}` : `Show ${t.name}`}
                >
                  <span className="dot" /> {t.name} <span className="num">{count}</span>
                </button>
              );
            })}
          </div>

          {notes === null ? (
            <div className="notes__loading">
              <LoaderCircle className="spin" size={22} /> Loading notes…
            </div>
          ) : view === 'zones' ? (
            <div className="zones">
              {types
                .filter((t) => !hidden.has(t.id))
                .map((t) => {
                  const list = sortNotes(visibleNotes.filter((n) => typeOf(n).id === t.id));
                  if (t.id === UNSORTED.id && !list.length) return null;
                  return (
                    <section key={t.id} className="zone" style={{ ['--z' as string]: t.color }}>
                      <header className="zone__head">
                        <ZoneDisc icon={t.icon} color={t.color} size={30} />
                        <h3>{t.name}</h3>
                        <span className="zone__count num">{list.length}</span>
                        {t.id !== UNSORTED.id && (
                          <button className="btn btn--sm zone__add" onClick={() => addNote(t.id)} aria-label={`Add ${t.name} note`}>
                            <Plus size={15} strokeWidth={3} /> Add
                          </button>
                        )}
                      </header>
                      {list.length ? (
                        <div className="zone__notes">
                          {list.map((n) => (
                            <NoteCard key={n.id} {...cardProps(n)} />
                          ))}
                        </div>
                      ) : (
                        !q && (
                          <button className="zone__empty" onClick={() => addNote(t.id)}>
                            {PROMPTS[t.id] ?? `Add a ${t.name.toLowerCase()} note`}
                          </button>
                        )
                      )}
                    </section>
                  );
                })}
            </div>
          ) : (
            <div className="page-order">
              <div className="quick-add">
                <span className="quick-add__label">New note</span>
                {noteTypes.map((t) => (
                  <button key={t.id} className="chip" style={pillVars(t.color)} onClick={() => addNote(t.id)}>
                    <span className="dot" /> {t.name}
                  </button>
                ))}
              </div>
              {visibleNotes.length === 0 ? (
                <p className="notes__none">
                  {q ? 'No notes match that search.' : 'No notes yet. Select text in the paper to save a quote, or start a note above.'}
                </p>
              ) : (
                [...visibleNotes]
                  .sort((a, b) => (a.page ?? 1e9) - (b.page ?? 1e9) || a.createdAt.localeCompare(b.createdAt))
                  .map((n) => <NoteCard key={n.id} {...cardProps(n)} showZone />)
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const STATUSES: { id: PaperStatus; label: string; Icon: typeof Clock }[] = [
  { id: 'unread', label: 'To read', Icon: Clock },
  { id: 'reading', label: 'Reading', Icon: BookOpen },
  { id: 'read', label: 'Read', Icon: Check },
];

function StatusSwitch({ value, onChange }: { value: PaperStatus; onChange: (s: PaperStatus) => void }) {
  return (
    <div className="seg status-seg" role="group" aria-label="Reading status">
      {STATUSES.map(({ id, label, Icon }) => (
        <button key={id} aria-pressed={value === id} data-status={id} onClick={() => onChange(id)}>
          <Icon size={15} strokeWidth={2.8} /> {label}
        </button>
      ))}
    </div>
  );
}

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="stars" role="group" aria-label={`Rating: ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={n <= value ? 'is-on' : ''} onClick={() => onChange(n === value ? 0 : n)} aria-label={`${n} star${n > 1 ? 's' : ''}`}>
          <Star size={20} strokeWidth={2.4} />
        </button>
      ))}
    </div>
  );
}
