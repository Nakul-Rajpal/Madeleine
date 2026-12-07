import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useStore, uid } from '../store';
import { SWATCHES, ZONE_ICONS, ZoneDisc, inkOn } from '../lib/icons';

/** Edit the kinds of notes ("zones"): rename, recolour, re-icon, reorder, add, remove. */
export function ZoneManager({ onClose }: { onClose: () => void }) {
  const noteTypes = useStore((s) => s.library.noteTypes);
  const setNoteTypes = useStore((s) => s.setNoteTypes);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const update = (id: string, patch: Partial<(typeof noteTypes)[number]>) =>
    setNoteTypes((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const move = (i: number, dir: -1 | 1) =>
    setNoteTypes((ts) => {
      const next = [...ts];
      const j = i + dir;
      if (j < 0 || j >= next.length) return ts;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return (
    <section className="zone-manager" aria-label="Note zones">
      <div className="zone-manager__head">
        <div>
          <h3>Note zones</h3>
          <p>Every note lives in a zone. Rename them, recolour them, or add your own. Changes apply to all papers.</p>
        </div>
        <button className="btn btn--sm btn--sky" onClick={onClose}>
          Done
        </button>
      </div>

      <ul className="zm-list">
        {noteTypes.map((t, i) => (
          <li key={t.id} className="zm-row">
            <div className="zm-row__main">
              <button className="zm-row__disc" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id} aria-label={`Change icon and colour of ${t.name}`}>
                <ZoneDisc icon={t.icon} color={t.color} size={32} />
              </button>
              <input className="field" value={t.name} aria-label="Zone name" onChange={(e) => update(t.id, { name: e.target.value })} />
              <button className="btn btn--sm btn--icon btn--flat" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                <ChevronUp size={16} strokeWidth={2.8} />
              </button>
              <button className="btn btn--sm btn--icon btn--flat" onClick={() => move(i, 1)} disabled={i === noteTypes.length - 1} aria-label="Move down">
                <ChevronDown size={16} strokeWidth={2.8} />
              </button>
              {confirm === t.id ? (
                <button className="btn btn--sm btn--coral" onClick={() => setNoteTypes((ts) => ts.filter((x) => x.id !== t.id))}>
                  Remove
                </button>
              ) : (
                <button
                  className="btn btn--sm btn--icon btn--flat danger-text"
                  onClick={() => setConfirm(t.id)}
                  disabled={noteTypes.length <= 1}
                  aria-label={`Remove ${t.name}`}
                  title="Remove zone (its notes move to Unsorted)"
                >
                  <Trash2 size={15} strokeWidth={2.6} />
                </button>
              )}
            </div>
            {open === t.id && (
              <div className="zm-pick">
                <div className="swatches" role="group" aria-label="Colour">
                  {SWATCHES.map((c) => (
                    <button key={c} className="swatch" style={{ background: c }} aria-pressed={t.color === c} aria-label={`Colour ${c}`} onClick={() => update(t.id, { color: c })} />
                  ))}
                </div>
                <div className="icon-grid" role="group" aria-label="Icon">
                  {Object.entries(ZONE_ICONS).map(([key, Icon]) => (
                    <button
                      key={key}
                      className="icon-grid__btn"
                      aria-pressed={t.icon === key}
                      aria-label={key.replace(/-/g, ' ')}
                      onClick={() => update(t.id, { icon: key })}
                      style={t.icon === key ? { background: t.color, color: inkOn(t.color) } : undefined}
                    >
                      <Icon size={17} strokeWidth={2.4} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <button
        className="btn btn--sm"
        onClick={() => {
          const id = uid();
          const used = new Set(noteTypes.map((t) => t.color));
          setNoteTypes((ts) => [...ts, { id, name: 'New zone', color: SWATCHES.find((c) => !used.has(c)) ?? SWATCHES[0], icon: 'sparkles' }]);
          setOpen(id);
        }}
      >
        <Plus size={16} strokeWidth={3} /> Add a zone
      </button>
    </section>
  );
}
