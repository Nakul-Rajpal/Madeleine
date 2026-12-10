import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ExternalLink, FileUp, LoaderCircle, Maximize2, Minus, Plus, TriangleAlert } from 'lucide-react';
import { Document, Page } from '../lib/pdf';
import { useStore } from '../store';
import { api } from '../api';
import { inkOn, zoneIcon } from '../lib/icons';
import type { Note, Paper, Rect } from '../types';

export interface PdfApi {
  scrollToPage: (page: number, rect?: Rect, flashNoteId?: string) => void;
  currentPage: () => number;
}

interface Selection {
  text: string;
  page: number;
  rects: Rect[];
  x: number;
  y: number;
  /** true: the bar sits above the selection; false: flipped below it (not enough room above). */
  above: boolean;
}

const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];

/** Merge the many little rects a text selection produces into one per line. */
function mergeRects(rects: Rect[]): Rect[] {
  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: Rect[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.y - r.y) < Math.min(last.h, r.h) * 0.6 && r.x <= last.x + last.w + 0.012) {
      const x = Math.min(last.x, r.x);
      const y = Math.min(last.y, r.y);
      last.w = Math.max(last.x + last.w, r.x + r.w) - x;
      last.h = Math.max(last.y + last.h, r.y + r.h) - y;
      last.x = x;
      last.y = y;
    } else out.push({ ...r });
  }
  return out;
}

export function PdfPane({
  paper,
  notes,
  apiRef,
  onCreateFromSelection,
  onHighlightClick,
}: {
  paper: Paper;
  notes: Note[];
  apiRef: RefObject<PdfApi | null>;
  onCreateFromSelection: (typeId: string, sel: { text: string; page: number; rects: Rect[] }) => void;
  onHighlightClick: (noteId: string) => void;
}) {
  const noteTypes = useStore((s) => s.library.noteTypes);
  const uploadPdf = useStore((s) => s.uploadPdf);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [ratios, setRatios] = useState<number[]>([]);
  const [visible, setVisible] = useState<Set<number>>(() => new Set([1, 2]));
  const [page, setPage] = useState(1);
  const pageRef = useRef(1);
  const [pageInput, setPageInput] = useState('1');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const pdfKey = `${paper.pdfVersion ?? ''}-${paper.pdfName}`;
  const file = useMemo(() => (paper.hasPdf ? api.pdfUrl(paper.id, pdfKey) : null), [paper.hasPdf, paper.id, pdfKey]);
  const typeById = useMemo(() => new Map(noteTypes.map((t) => [t.id, t])), [noteTypes]);
  const highlights = useMemo(() => {
    const byPage = new Map<number, Note[]>();
    for (const n of notes) {
      if (!n.highlight?.rects.length) continue;
      byPage.set(n.highlight.page, [...(byPage.get(n.highlight.page) ?? []), n]);
    }
    return byPage;
  }, [notes]);

  // Keep the reading position when the pages change size (zoom, dragging the divider, resizing the window):
  // note how far into the current page we are, then put the view back there once the new sizes are laid out.
  const anchor = useRef<{ page: number; within: number } | null>(null);
  const holdPosition = () => {
    const root = scrollRef.current;
    const slot = root?.querySelector<HTMLElement>(`.pdf-slot[data-page="${pageRef.current}"]`);
    anchor.current = root && slot ? { page: pageRef.current, within: (root.scrollTop - slot.offsetTop) / slot.offsetHeight } : null;
  };

  // Fit-to-width sizing
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      holdPosition();
      setWidth(el.clientWidth);
    });
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [file]);
  const pageWidth = Math.max(240, Math.min(2600, Math.floor((width - 56) * zoom)));
  const ratioOf = (n: number) => ratios[n - 1] ?? ratios[0] ?? 1.294;

  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    const root = scrollRef.current;
    const slot = a && root?.querySelector<HTMLElement>(`.pdf-slot[data-page="${a.page}"]`);
    if (a && root && slot) root.scrollTop = slot.offsetTop + a.within * slot.offsetHeight;
  }, [pageWidth]);

  // Render only the pages near the viewport.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !numPages) return;
    const io = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          const next = new Set(prev);
          for (const e of entries) {
            const n = Number((e.target as HTMLElement).dataset.page);
            if (e.isIntersecting) next.add(n);
            else next.delete(n);
          }
          return next;
        });
      },
      { root, rootMargin: '1400px 0px' },
    );
    root.querySelectorAll('.pdf-slot').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [numPages]);

  const onScroll = () => {
    const root = scrollRef.current;
    if (!root) return;
    setSelection(null);
    const mark = root.scrollTop + root.clientHeight * 0.35;
    let current = 1;
    root.querySelectorAll<HTMLElement>('.pdf-slot').forEach((el) => {
      if (el.offsetTop <= mark) current = Number(el.dataset.page);
    });
    if (current !== pageRef.current) {
      pageRef.current = current;
      setPage(current);
      setPageInput(String(current));
    }
  };

  const scrollToPage = useCallback((n: number, rect?: Rect, flashNoteId?: string) => {
    const root = scrollRef.current;
    const slot = root?.querySelector<HTMLElement>(`.pdf-slot[data-page="${n}"]`);
    if (!root || !slot) return;
    const offset = rect ? rect.y * slot.offsetHeight - root.clientHeight * 0.3 : -16;
    root.scrollTo({ top: slot.offsetTop + offset, behavior: 'smooth' });
    if (flashNoteId) {
      setFlashId(flashNoteId);
      window.setTimeout(() => setFlashId((f) => (f === flashNoteId ? null : f)), 1800);
    }
  }, []);

  useImperativeHandle(apiRef, () => ({ scrollToPage, currentPage: () => pageRef.current }), [scrollToPage]);

  const setZoomKeeping = (z: number) => {
    holdPosition();
    setZoom(z);
  };
  const zoomStep = (dir: 1 | -1) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.001);
    const next = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (i === -1 ? ZOOMS.length - 1 : i) + dir))];
    setZoomKeeping(next);
  };

  // ---------- text selection -> note ----------
  const readSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return setSelection(null);
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (text.length < 2) return setSelection(null);
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
    const slot = startEl?.closest<HTMLElement>('.pdf-slot');
    const root = scrollRef.current;
    if (!slot || !root || !root.contains(slot)) return setSelection(null);
    const sr = slot.getBoundingClientRect();
    const rects = mergeRects(
      [...range.getClientRects()]
        .filter((r) => r.width > 1 && r.height > 1 && r.top >= sr.top - 2 && r.bottom <= sr.bottom + 2)
        .map((r) => ({ x: (r.left - sr.left) / sr.width, y: (r.top - sr.top) / sr.height, w: r.width / sr.width, h: r.height / sr.height })),
    );
    if (!rects.length) return setSelection(null);
    // Anchor the bar above the selection so it never covers the next line; flip below only if clipped.
    const box = range.getBoundingClientRect();
    const pane = root.getBoundingClientRect();
    const BAR_H = 52;
    const above = box.top - pane.top >= BAR_H + 20;
    setSelection({
      text,
      page: Number(slot.dataset.page),
      rects,
      x: Math.min(pane.width - 180, Math.max(180, box.left + box.width / 2 - pane.left)),
      y: above ? box.top - pane.top - 10 : box.bottom - pane.top + 10,
      above,
    });
  };

  const onSlotClick = (e: React.MouseEvent<HTMLDivElement>, n: number) => {
    if (window.getSelection()?.toString()) return;
    const sr = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - sr.left) / sr.width;
    const py = (e.clientY - sr.top) / sr.height;
    const hit = (highlights.get(n) ?? []).find((note) =>
      note.highlight!.rects.some((r) => px >= r.x - 0.004 && px <= r.x + r.w + 0.004 && py >= r.y - 0.004 && py <= r.y + r.h + 0.004),
    );
    if (hit) onHighlightClick(hit.id);
  };

  const onDocLoad = async (pdf: { numPages: number; getPage: (n: number) => Promise<{ getViewport: (o: { scale: number }) => { width: number; height: number } }> }) => {
    setNumPages(pdf.numPages);
    const out: number[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      try {
        const vp = (await pdf.getPage(i)).getViewport({ scale: 1 });
        out.push(vp.height / vp.width);
      } catch {
        out.push(out[0] ?? 1.294);
      }
    }
    setRatios(out);
  };

  if (!file) {
    return (
      <label
        className={`pdf-empty ${dragOver ? 'is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = [...e.dataTransfer.files].find((x) => /\.pdf$/i.test(x.name) || x.type === 'application/pdf');
          if (f) uploadPdf(paper.id, f);
        }}
      >
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadPdf(paper.id, f);
          }}
        />
        <span className="pdf-empty__icon">
          <FileUp size={36} strokeWidth={2.2} />
        </span>
        <strong>No PDF attached yet</strong>
        <span>Drop the PDF here, or click to pick it from your computer. Your notes stay as they are.</span>
      </label>
    );
  }

  return (
    <div className="pdf">
      <div className="pdf__scroll" ref={scrollRef} onScroll={onScroll} onMouseUp={() => setTimeout(readSelection, 0)} onKeyUp={(e) => e.shiftKey && readSelection()}>
        <Document
          file={file}
          suspense={false}
          onLoadSuccess={onDocLoad}
          loading={
            <div className="pdf__state">
              <LoaderCircle className="spin" size={28} strokeWidth={2.6} /> Opening the paper…
            </div>
          }
          error={
            <div className="pdf__state pdf__state--error">
              <TriangleAlert size={28} strokeWidth={2.4} />
              <strong>This PDF couldn’t be opened.</strong>
              <span>Try replacing it from the Details tab.</span>
            </div>
          }
          className="pdf__doc"
        >
          {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
            <div
              key={n}
              className="pdf-slot"
              data-page={n}
              style={{ width: pageWidth, height: Math.round(pageWidth * ratioOf(n)) }}
              onClick={(e) => onSlotClick(e, n)}
            >
              {visible.has(n) ? (
                <Page
                  pageNumber={n}
                  width={pageWidth}
                  suspense={false}
                  loading={<div className="pdf-slot__loading" />}
                  renderAnnotationLayer
                  renderTextLayer
                />
              ) : (
                <div className="pdf-slot__loading" />
              )}
              <div className="hl-layer" aria-hidden="true">
                {(highlights.get(n) ?? []).map((note) => {
                  const color = typeById.get(note.typeId)?.color ?? '#9DB4D3';
                  return note.highlight!.rects.map((r, i) => (
                    <span
                      key={`${note.id}-${i}`}
                      className={`hl ${flashId === note.id ? 'is-flash' : ''}`}
                      style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, ['--hl' as string]: color }}
                    />
                  ));
                })}
              </div>
              <span className="pdf-slot__num num">{n}</span>
            </div>
          ))}
        </Document>
      </div>

      {selection && (
        <div className={`sel-bar ${selection.above ? 'sel-bar--above' : ''}`} style={{ left: selection.x, top: selection.y }} onMouseDown={(e) => e.preventDefault()} role="toolbar" aria-label="Save selection as a note">
          <span className="sel-bar__label">Save as</span>
          {noteTypes.map((t) => {
            const Icon = zoneIcon(t.icon);
            return (
              <button
                key={t.id}
                className="sel-bar__zone"
                style={{ background: t.color, color: inkOn(t.color) }}
                title={t.name}
                aria-label={`Save as ${t.name}`}
                onClick={() => {
                  onCreateFromSelection(t.id, selection);
                  window.getSelection()?.removeAllRanges();
                  setSelection(null);
                }}
              >
                <Icon size={17} strokeWidth={2.6} />
                <span className="sel-bar__tip">{t.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {numPages > 0 && (
        <div className="pdf-bar board">
          <button className="btn btn--sm btn--icon btn--flat" onClick={() => zoomStep(-1)} aria-label="Zoom out">
            <Minus size={17} strokeWidth={2.8} />
          </button>
          <button className="pdf-bar__zoom num" onClick={() => setZoomKeeping(1)} title="Fit to width">
            {Math.round(zoom * 100)}%
          </button>
          <button className="btn btn--sm btn--icon btn--flat" onClick={() => zoomStep(1)} aria-label="Zoom in">
            <Plus size={17} strokeWidth={2.8} />
          </button>
          <button className="btn btn--sm btn--icon btn--flat" onClick={() => setZoomKeeping(1)} aria-label="Fit to width" title="Fit to width">
            <Maximize2 size={16} strokeWidth={2.6} />
          </button>
          <span className="dock__sep" />
          <form
            className="pdf-bar__page"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Math.min(numPages, Math.max(1, Number(pageInput) || 1));
              scrollToPage(n);
            }}
          >
            <span>Page</span>
            <input className="num" value={pageInput} onChange={(e) => setPageInput(e.target.value)} onBlur={() => setPageInput(String(page))} aria-label="Go to page" inputMode="numeric" />
            <span className="num">/ {numPages}</span>
          </form>
          <span className="dock__sep" />
          <a className="btn btn--sm btn--icon btn--flat" href={file} target="_blank" rel="noreferrer" aria-label="Open PDF in a new tab" title="Open in a new tab">
            <ExternalLink size={16} strokeWidth={2.6} />
          </a>
        </div>
      )}
    </div>
  );
}
