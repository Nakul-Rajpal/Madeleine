import { useEffect, useRef, useState } from 'react';
import { FileText, FileUp, LoaderCircle, Plus, Trash2, Upload, X } from 'lucide-react';
import { useStore } from '../store';
import { guessPdfMeta } from '../lib/pdfMeta';
import { openPaper } from '../lib/route';

interface Row {
  key: string;
  file: File | null;
  title: string;
  authors: string;
  year: string;
  venue: string;
  reading: boolean;
  touched: boolean;
}

let rowKey = 0;
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const startsLikePdf = (f: File) =>
  f
    .slice(0, 5)
    .text()
    .then((head) => head === '%PDF-')
    .catch(() => true); // can't tell: let the server decide

export function AddPaperDialog() {
  const adding = useStore((s) => s.adding);
  const setUi = useStore((s) => s.setUi);
  const createPaper = useStore((s) => s.createPaper);
  const toast = useStore((s) => s.toast);
  const ref = useRef<HTMLDialogElement>(null);
  const seen = useRef(new WeakSet<File>());
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const defaultYear = String(adding?.year ?? new Date().getFullYear());

  const addFiles = async (files: File[]) => {
    const named = files.filter((f) => isPdf(f) && !seen.current.has(f));
    // A real PDF starts with "%PDF-" (the server checks the same). Catch renamed files here,
    // before a paper is created for them.
    const real = await Promise.all(named.map(startsLikePdf));
    const pdfs = named.filter((f, i) => real[i] && !seen.current.has(f));
    const fakes = named.filter((_, i) => !real[i]);
    if (fakes.length)
      toast(
        fakes.length === 1 ? `“${fakes[0].name}” isn’t really a PDF, so it was skipped.` : `${fakes.length} files aren’t really PDFs, so they were skipped.`,
        'error',
      );
    else if (files.length && !pdfs.length) toast('Only PDF files can be added.', 'error');
    const fresh: Row[] = pdfs.map((file) => {
      seen.current.add(file);
      return {
        key: `r${++rowKey}`,
        file,
        title: file.name.replace(/\.pdf$/i, ''),
        authors: '',
        year: defaultYear,
        venue: '',
        reading: true,
        touched: false,
      };
    });
    setRows((rs) => [...rs, ...fresh]);
    for (const row of fresh) {
      guessPdfMeta(row.file!).then((g) =>
        setRows((rs) =>
          rs.map((r) =>
            r.key !== row.key
              ? r
              : r.touched
                ? { ...r, reading: false }
                : { ...r, reading: false, title: g.title, authors: g.authors, year: adding?.year ? r.year : String(g.year) },
          ),
        ),
      );
    }
  };

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (adding) {
      if (!dialog.open) dialog.showModal();
      addFiles(adding.files);
    } else {
      if (dialog.open) dialog.close();
      setRows([]);
      seen.current = new WeakSet();
    }
  }, [adding]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => setUi({ adding: null });

  const edit = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch, touched: true } : r)));

  const submit = async () => {
    setBusy(true);
    const added = [];
    for (const r of rows) {
      const paper = await createPaper(
        { title: r.title.trim() || 'Untitled paper', authors: r.authors.trim(), year: Number(r.year) || new Date().getFullYear(), venue: r.venue.trim() },
        r.file,
      );
      if (paper) added.push(paper);
    }
    setBusy(false);
    if (!added.length) return;
    close();
    if (added.length === 1) {
      setUi({ iris: null });
      openPaper(added[0].id);
    } else {
      toast(`${added.length} papers planted on the island`, 'success');
    }
  };

  const reading = rows.some((r) => r.reading);

  return (
    <dialog
      ref={ref}
      className="sheet add-sheet"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="add-title"
    >
      <div className="sheet__band">
        <span className="band-icon band-icon--ink">
          <Upload size={18} strokeWidth={2.8} />
        </span>
        <h2 id="add-title">{adding?.year ? `Add a ${adding.year} paper` : 'Add papers'}</h2>
        <button className="btn btn--sm btn--icon btn--flat" onClick={close} aria-label="Close">
          <X size={18} strokeWidth={2.8} />
        </button>
      </div>

      <div className="sheet__body add-sheet__body">
        <label
          className={`dropzone ${dragging ? 'is-over' : ''} ${rows.length ? 'dropzone--compact' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragging(false);
            addFiles([...e.dataTransfer.files]);
          }}
        >
          <input
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="sr-only"
            onChange={(e) => {
              addFiles([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
          <span className="dropzone__icon">
            <FileUp size={rows.length ? 20 : 30} strokeWidth={2.4} />
          </span>
          <span>
            <strong>{rows.length ? 'Add more PDFs' : 'Drop PDFs here'}</strong>
            <span className="dropzone__sub">or click to pick files from your computer</span>
          </span>
        </label>

        {rows.length > 0 && (
          <ul className="add-rows">
            {rows.map((r) => (
              <li key={r.key} className="add-row">
                <div className="add-row__file">
                  {r.reading ? <LoaderCircle size={16} strokeWidth={2.6} className="spin" /> : <FileText size={16} strokeWidth={2.6} />}
                  <span>{r.file ? (r.reading ? `Reading ${r.file.name}…` : r.file.name) : 'No PDF yet. You can attach one later.'}</span>
                  <button className="btn btn--sm btn--icon btn--flat" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label="Remove from list">
                    <Trash2 size={15} strokeWidth={2.6} />
                  </button>
                </div>
                <div className="add-row__fields">
                  <label className="add-row__title">
                    <span className="label">Title</span>
                    <input className="field" value={r.title} onChange={(e) => edit(r.key, { title: e.target.value })} />
                  </label>
                  <label>
                    <span className="label">Authors</span>
                    <input className="field" value={r.authors} placeholder="e.g. Vaswani, Shazeer, Parmar" onChange={(e) => edit(r.key, { authors: e.target.value })} />
                  </label>
                  <label>
                    <span className="label">Venue</span>
                    <input className="field" value={r.venue} placeholder="e.g. NeurIPS" onChange={(e) => edit(r.key, { venue: e.target.value })} />
                  </label>
                  <label className="add-row__year">
                    <span className="label">Year</span>
                    <input className="field num" type="number" min={1800} max={2100} value={r.year} onChange={(e) => edit(r.key, { year: e.target.value })} />
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}

        <button
          className="btn btn--sm btn--flat add-manual"
          onClick={() =>
            setRows((rs) => [
              ...rs,
              { key: `r${++rowKey}`, file: null, title: '', authors: '', year: defaultYear, venue: '', reading: false, touched: true },
            ])
          }
        >
          <Plus size={16} strokeWidth={3} /> Add a paper without a PDF
        </button>
      </div>

      <div className="sheet__foot">
        <button className="btn" onClick={close}>
          Cancel
        </button>
        <button className="btn btn--sun" disabled={!rows.length || busy || reading} onClick={submit}>
          {busy ? (
            <>
              <LoaderCircle size={18} strokeWidth={2.8} className="spin" /> Planting…
            </>
          ) : reading ? (
            <>Reading PDFs…</>
          ) : (
            <>
              <Plus size={18} strokeWidth={3} /> {rows.length > 1 ? `Add ${rows.length} papers` : 'Add paper'}
            </>
          )}
        </button>
      </div>
    </dialog>
  );
}
