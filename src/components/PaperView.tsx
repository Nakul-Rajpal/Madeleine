import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleAlert, CircleCheck, Download, FileText, LoaderCircle, NotebookPen } from 'lucide-react';
import { api } from '../api';
import { useStore, uid } from '../store';
import { openMap } from '../lib/route';
import type { Note, Rect } from '../types';
import { PdfPane, type PdfApi } from './PdfPane';
import { NotesPane, type NotesApi } from './NotesPane';

const SPLIT_KEY = 'paper-island.split';
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type SaveState = 'saved' | 'saving' | 'error';

export function PaperView({ id }: { id: string }) {
  const paper = useStore((s) => s.library.papers.find((p) => p.id === id));
  const status = useStore((s) => s.status);
  const iris = useStore((s) => s.iris);
  const replacePaperLocal = useStore((s) => s.replacePaperLocal);
  const toast = useStore((s) => s.toast);

  const rootRef = useRef<HTMLDivElement>(null);
  const pdfApi = useRef<PdfApi | null>(null);
  const notesApi = useRef<NotesApi | null>(null);

  const [notes, setNotes] = useState<Note[] | null>(null);
  const notesRef = useRef<Note[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const saveTimer = useRef<number | undefined>(undefined);
  const dirty = useRef(false);
  const [split, setSplit] = useState(() => Number(localStorage.getItem(SPLIT_KEY)) || 0.56);
  const [mobilePane, setMobilePane] = useState<'pdf' | 'notes'>('pdf');

  // ---------- load + autosave notes ----------
  // A paper that isn't in the library gets the friendly "isn't on the island" card, not an error toast.
  const exists = Boolean(paper);
  useEffect(() => {
    if (!exists) return;
    let alive = true;
    api
      .notes(id)
      .then((r) => {
        if (!alive) return;
        notesRef.current = r.notes;
        setNotes(r.notes);
      })
      .catch((err) => alive && toast(err.message, 'error'));
    return () => {
      alive = false;
    };
  }, [id, exists, toast]);

  const flush = useCallback(async () => {
    window.clearTimeout(saveTimer.current);
    if (!dirty.current) return;
    dirty.current = false;
    setSaveState('saving');
    try {
      const r = await api.saveNotes(id, notesRef.current);
      replacePaperLocal(r.paper);
      if (!dirty.current) setSaveState('saved');
    } catch (err) {
      dirty.current = true;
      setSaveState('error');
      toast(`Notes not saved: ${(err as Error).message}`, 'error');
    }
  }, [id, replacePaperLocal, toast]);

  const updateNotes = useCallback(
    (fn: (notes: Note[]) => Note[]) => {
      const next = fn(notesRef.current);
      notesRef.current = next;
      setNotes(next);
      dirty.current = true;
      setSaveState('saving');
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(flush, 600);
    },
    [flush],
  );

  // Save on the way out, and warn before closing the tab mid-save.
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty.current) return;
      fetch(`/api/papers/${id}/notes`, {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notesRef.current }),
      });
      e.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      flush();
    };
  }, [id, flush]);

  // ---------- iris in / out ----------
  const origin = useRef(iris);
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el || reduceMotion()) return;
    const o = origin.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = Math.hypot(Math.max(o.x, window.innerWidth - o.x), Math.max(o.y, window.innerHeight - o.y));
    el.animate(
      [{ clipPath: `circle(0px at ${o.x}px ${o.y}px)` }, { clipPath: `circle(${r}px at ${o.x}px ${o.y}px)` }],
      { duration: 560, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  }, []);

  const close = useCallback(() => {
    const el = rootRef.current;
    if (!el || reduceMotion()) return openMap();
    const o = origin.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = Math.hypot(Math.max(o.x, window.innerWidth - o.x), Math.max(o.y, window.innerHeight - o.y));
    const anim = el.animate(
      [{ clipPath: `circle(${r}px at ${o.x}px ${o.y}px)` }, { clipPath: `circle(0px at ${o.x}px ${o.y}px)` }],
      { duration: 420, easing: 'cubic-bezier(0.7, 0, 0.84, 0)', fill: 'forwards' },
    );
    anim.onfinish = () => openMap();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const t = e.target as Element;
      if (t.closest('input, textarea, select, dialog, [contenteditable]')) return;
      if (window.getSelection()?.toString()) return;
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  // ---------- split divider ----------
  const onDividerDown = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const next = Math.min(0.78, Math.max(0.28, ev.clientX / window.innerWidth));
      setSplit(next);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      setSplit((s) => {
        localStorage.setItem(SPLIT_KEY, String(s));
        return s;
      });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };
  const onDividerKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -0.03 : e.key === 'ArrowRight' ? 0.03 : 0;
    if (!step) return;
    e.preventDefault();
    setSplit((s) => {
      const next = Math.min(0.78, Math.max(0.28, s + step));
      localStorage.setItem(SPLIT_KEY, String(next));
      return next;
    });
  };

  // ---------- notes <-> pdf ----------
  const createFromSelection = useCallback(
    (typeId: string, sel: { text: string; page: number; rects: Rect[] }) => {
      const now = new Date().toISOString();
      const note: Note = {
        id: uid(),
        typeId,
        body: '',
        quote: sel.text,
        page: sel.page,
        highlight: { page: sel.page, rects: sel.rects },
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      updateNotes((ns) => [...ns, note]);
      setMobilePane('notes');
      requestAnimationFrame(() => notesApi.current?.focusNote(note.id, true));
    },
    [updateNotes],
  );

  if (!paper) {
    return (
      <div className="paper-view paper-view--missing">
        <div className="board missing-card">
          {status === 'loading' ? (
            <LoaderCircle className="spin" size={28} />
          ) : (
            <>
              <h2>That paper isn’t on the island</h2>
              <p>It may have been removed.</p>
              <button className="btn btn--sun" onClick={openMap}>
                <ArrowLeft size={18} strokeWidth={2.8} /> Back to the map
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`paper-view show-${mobilePane}`} style={{ ['--split' as string]: `${split * 100}%` }}>
      <header className="paper-top">
        <button className="btn btn--sm" onClick={close}>
          <ArrowLeft size={17} strokeWidth={2.8} /> Map
        </button>
        <span className="year-chip num">{paper.year}</span>
        <h1 className="paper-top__title" title={paper.title}>
          {paper.title}
        </h1>
        <SaveBadge state={saveState} />
        <div className="seg paper-top__switch" role="group" aria-label="Show">
          <button aria-pressed={mobilePane === 'pdf'} onClick={() => setMobilePane('pdf')}>
            <FileText size={15} strokeWidth={2.6} /> Paper
          </button>
          <button aria-pressed={mobilePane === 'notes'} onClick={() => setMobilePane('notes')}>
            <NotebookPen size={15} strokeWidth={2.6} /> Notes
          </button>
        </div>
        <a className="btn btn--sm paper-top__export" href={api.exportUrl(paper.id)} download title="Download this paper's notes as Markdown">
          <Download size={16} strokeWidth={2.6} /> Export .md
        </a>
      </header>

      <div className="paper-split">
        <section className="pane pane--pdf" aria-label="Paper">
          <PdfPane
            paper={paper}
            notes={notes ?? []}
            apiRef={pdfApi}
            onCreateFromSelection={createFromSelection}
            onHighlightClick={(noteId) => {
              setMobilePane('notes');
              notesApi.current?.focusNote(noteId, false);
            }}
          />
        </section>
        <div
          className="divider"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize paper and notes"
          aria-valuenow={Math.round(split * 100)}
          tabIndex={0}
          onPointerDown={onDividerDown}
          onKeyDown={onDividerKey}
          onDoubleClick={() => setSplit(0.56)}
        >
          <span />
        </div>
        <section className="pane pane--notes" aria-label="Notes">
          <NotesPane
            paper={paper}
            notes={notes}
            updateNotes={updateNotes}
            apiRef={notesApi}
            currentPage={() => pdfApi.current?.currentPage() ?? null}
            onJump={(note) => {
              setMobilePane('pdf');
              if (note.page) pdfApi.current?.scrollToPage(note.page, note.highlight?.rects[0], note.id);
            }}
          />
        </section>
      </div>
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  return (
    <span className={`save-badge save-badge--${state}`} role="status" aria-live="polite">
      {state === 'saving' ? (
        <>
          <LoaderCircle size={14} strokeWidth={2.8} className="spin" /> Saving
        </>
      ) : state === 'error' ? (
        <>
          <CircleAlert size={14} strokeWidth={2.8} /> Not saved
        </>
      ) : (
        <>
          <CircleCheck size={14} strokeWidth={2.8} /> Saved
        </>
      )}
    </span>
  );
}
