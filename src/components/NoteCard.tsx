import { memo, useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, ChevronDown, MapPin, Pin, Quote, Trash2 } from 'lucide-react';
import { ZoneDisc, tint } from '../lib/icons';
import type { Note, NoteType } from '../types';
import { AutoTextarea } from './AutoTextarea';

interface Props {
  note: Note;
  type: NoteType;
  types: NoteType[];
  editing: boolean;
  flash: boolean;
  showZone?: boolean;
  onEdit: (on: boolean) => void;
  onChange: (patch: Partial<Note>) => void;
  onDelete: () => void;
  onJump: () => void;
}

export const NoteCard = memo(function NoteCard({ note, type, types, editing, flash, showZone, onEdit, onChange, onDelete, onJump }: Props) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

  return (
    <article
      className={`note ${editing ? 'is-editing' : ''} ${flash ? 'is-flash' : ''} ${note.pinned ? 'is-pinned' : ''}`}
      data-note={note.id}
      style={{ ['--z' as string]: type.color, ['--z-bg' as string]: tint(type.color, 0.1), ['--z-line' as string]: tint(type.color, 0.32) }}
    >
      <header className="note__head">
        <div className="note__type" ref={menuRef}>
          <button className="note__type-btn" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} title="Change zone">
            <ZoneDisc icon={type.icon} color={type.color} size={24} />
            {showZone && <span>{type.name}</span>}
            <ChevronDown size={14} strokeWidth={2.8} />
          </button>
          {menu && (
            <div className="pop note__menu" role="menu">
              {types.map((t) => (
                <button
                  key={t.id}
                  role="menuitemradio"
                  aria-checked={t.id === note.typeId}
                  className="pop__item"
                  onClick={() => {
                    onChange({ typeId: t.id });
                    setMenu(false);
                  }}
                >
                  <ZoneDisc icon={t.icon} color={t.color} size={24} />
                  {t.name}
                  {t.id === note.typeId && <Check size={16} strokeWidth={3} style={{ marginLeft: 'auto' }} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {note.page && !editing && (
          <button className="note__page num" onClick={onJump} title={note.highlight ? 'Show the highlight in the paper' : 'Go to this page'}>
            <MapPin size={13} strokeWidth={2.8} /> p. {note.page}
          </button>
        )}
        {editing && (
          <label className="note__page-edit">
            <span>p.</span>
            <input
              className="num"
              inputMode="numeric"
              value={note.page ?? ''}
              placeholder="–"
              aria-label="Page"
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                onChange({ page: Number.isFinite(n) && n > 0 ? n : undefined });
              }}
            />
          </label>
        )}

        <span className="note__spacer" />
        <button
          className={`note__icon ${note.pinned ? 'is-on' : ''}`}
          onClick={() => onChange({ pinned: !note.pinned })}
          aria-pressed={note.pinned}
          aria-label={note.pinned ? 'Unpin note' : 'Pin note to the top'}
          title={note.pinned ? 'Unpin' : 'Pin to top'}
        >
          <Pin size={15} strokeWidth={2.6} />
        </button>
        <button className="note__icon note__icon--danger" onClick={onDelete} aria-label="Delete note" title="Delete">
          <Trash2 size={15} strokeWidth={2.6} />
        </button>
      </header>

      {note.quote && (
        <button className="note__quote" onClick={onJump} title="Show in the paper">
          <Quote size={15} strokeWidth={2.8} className="note__quote-mark" />
          <span>{note.quote}</span>
        </button>
      )}

      {editing ? (
        <AutoTextarea
          autoFocus
          className="note__editor"
          value={note.body}
          placeholder={note.quote ? 'Why does this matter? (Markdown works)' : 'Write your note… (Markdown works: **bold**, - lists, `code`)'}
          onChange={(e) => onChange({ body: e.target.value })}
          onBlur={() => onEdit(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
              e.preventDefault();
              e.stopPropagation();
              (e.target as HTMLTextAreaElement).blur();
            }
          }}
        />
      ) : note.body.trim() ? (
        <div
          className="note__body md"
          role="button"
          tabIndex={0}
          title="Click to edit"
          onClick={(e) => !(e.target as Element).closest('a') && onEdit(true)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), onEdit(true))}
        >
          <Markdown remarkPlugins={[remarkGfm]} components={{ a: (p) => <a {...p} target="_blank" rel="noreferrer" /> }}>
            {note.body}
          </Markdown>
        </div>
      ) : (
        <button className="note__placeholder" onClick={() => onEdit(true)}>
          {note.quote ? 'Add a thought about this quote…' : 'Empty note. Click to write.'}
        </button>
      )}
    </article>
  );
});
