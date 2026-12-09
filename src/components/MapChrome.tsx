import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Columns3,
  Download,
  Eye,
  EyeOff,
  Link2,
  Minus,
  MousePointer2,
  Paintbrush,
  Pencil,
  Plus,
  Route,
  Rows3,
  Scan,
  Search,
  SlidersHorizontal,
  Trash2,
  Waypoints,
  X,
} from 'lucide-react';
import { useStore, uid } from '../store';
import { yearRange } from '../lib/layout';
import { SWATCHES, UNTRAILED, nextTrailColor, pillVars } from '../lib/icons';
import { Logo } from './Chrome';
import type { View } from './MapView';

export function TopBar() {
  const papers = useStore((s) => s.library.papers);
  const settings = useStore((s) => s.library.settings);
  const search = useStore((s) => s.search);
  const setUi = useStore((s) => s.setUi);
  const [start, end] = yearRange(papers, settings);
  const noteTotal = papers.reduce((sum, p) => sum + Object.values(p.noteCounts || {}).reduce((a, b) => a + b, 0), 0);

  return (
    <header className="hud-top" data-ui>
      <div className="brand board">
        <Logo size={44} />
        <div>
          <h1>Paper Island</h1>
          <p className="num">
            {papers.length} {papers.length === 1 ? 'paper' : 'papers'} · {noteTotal} notes · {start}–{end}
          </p>
        </div>
      </div>

      <label className="search board">
        <Search size={18} strokeWidth={2.6} aria-hidden="true" />
        <span className="sr-only">Search papers</span>
        <input
          id="map-search"
          type="search"
          placeholder="Search titles, authors, tags…"
          value={search}
          onChange={(e) => setUi({ search: e.target.value })}
          onKeyDown={(e) => e.key === 'Escape' && setUi({ search: '' })}
        />
        {search ? (
          <button className="btn btn--sm btn--icon btn--flat" onClick={() => setUi({ search: '' })} aria-label="Clear search">
            <X size={16} strokeWidth={2.6} />
          </button>
        ) : (
          <kbd aria-hidden="true">/</kbd>
        )}
      </label>

      <div className="hud-top__actions">
        {papers.length > 0 && (
          <a className="btn" href="/api/export.md" download title="Download every paper's notes as one Markdown file">
            <Download size={18} strokeWidth={2.6} /> Export notes
          </a>
        )}
        <button className="btn btn--sun btn--lg" onClick={() => setUi({ adding: { files: [] } })}>
          <Plus size={20} strokeWidth={3} /> Add paper
        </button>
      </div>
    </header>
  );
}

export function TrailsPanel({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const groups = useStore((s) => s.library.groups);
  const colorBy = useStore((s) => s.library.settings.colorBy);
  const tool = useStore((s) => s.tool);
  const activeGroupId = useStore((s) => s.activeGroupId);
  const setGroups = useStore((s) => s.setGroups);
  const setUi = useStore((s) => s.setUi);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  if (!open) {
    return (
      <button className="trails-tab board" onClick={onToggle} data-ui>
        <Route size={18} strokeWidth={2.6} /> Trails <span className="num">{groups.length}</span>
      </button>
    );
  }

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const color = nextTrailColor(groups.map((g) => g.color));
    const id = uid();
    setGroups((gs) => [...gs, { id, name: trimmed, color, hidden: false, paperIds: [] }]);
    setUi({ tool: 'paint', activeGroupId: id });
    setName('');
  };

  const update = (id: string, patch: Partial<(typeof groups)[number]>) =>
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));

  return (
    <aside className="trails board" data-ui aria-label="Trails">
      <div className="board__band">
        <span className="band-icon">
          <Route size={18} strokeWidth={2.8} />
        </span>
        <h2 className="board__title">Trails</h2>
        <button className="btn btn--sm btn--icon btn--flat band-btn" onClick={onToggle} aria-label="Hide trails board">
          <ChevronLeft size={18} strokeWidth={2.8} />
        </button>
      </div>

      <div className="trails__body">
        {groups.length === 0 ? (
          <p className="trails__intro">
            A trail is a line of work you want to follow. Name one, then click papers on the map to put them on it. Papers on the same trail get connected from year to year.
          </p>
        ) : (
          <ul className="trail-list">
            {groups.map((g) => {
              const painting = tool === 'paint' && activeGroupId === g.id;
              return (
                <li
                  key={g.id}
                  className={`trail-row ${painting ? 'is-painting' : ''} ${g.hidden ? 'is-hidden' : ''}`}
                  style={pillVars(g.color)}
                  onPointerEnter={() => setUi({ spotlightGroupId: g.id })}
                  onPointerLeave={() => setUi({ spotlightGroupId: null })}
                >
                  <div className="trail-row__main">
                    <button
                      className="trail-row__pick"
                      onClick={() => setUi(painting ? { tool: 'explore' } : { tool: 'paint', activeGroupId: g.id, linkFrom: null })}
                      aria-pressed={painting}
                      title={painting ? 'Stop painting' : 'Paint papers onto this trail'}
                    >
                      <span className="trail-row__swatch">
                        <Paintbrush size={14} strokeWidth={2.8} />
                      </span>
                      <span className="trail-row__name">{g.name}</span>
                      <span className="trail-row__count num">{g.paperIds.length}</span>
                    </button>
                    <button
                      className="btn btn--sm btn--icon btn--flat"
                      onClick={() => update(g.id, { hidden: !g.hidden })}
                      aria-label={g.hidden ? `Show ${g.name}` : `Hide ${g.name}`}
                      title={g.hidden ? 'Show on map' : 'Hide from map'}
                    >
                      {g.hidden ? <EyeOff size={16} strokeWidth={2.6} /> : <Eye size={16} strokeWidth={2.6} />}
                    </button>
                    <button
                      className="btn btn--sm btn--icon btn--flat"
                      onClick={() => {
                        setEditing(editing === g.id ? null : g.id);
                        setConfirmDelete(null);
                      }}
                      aria-expanded={editing === g.id}
                      aria-label={`Edit ${g.name}`}
                    >
                      <Pencil size={15} strokeWidth={2.6} />
                    </button>
                  </div>
                  {editing === g.id && (
                    <div className="trail-edit">
                      <input
                        className="field"
                        value={g.name}
                        aria-label="Trail name"
                        onChange={(e) => update(g.id, { name: e.target.value })}
                        onKeyDown={(e) => e.key === 'Enter' && setEditing(null)}
                      />
                      <div className="swatches" role="group" aria-label="Trail colour">
                        {SWATCHES.map((c) => (
                          <button
                            key={c}
                            className="swatch"
                            style={{ background: c }}
                            aria-pressed={g.color === c}
                            aria-label={`Colour ${c}`}
                            onClick={() => update(g.id, { color: c })}
                          />
                        ))}
                      </div>
                      <div className="trail-edit__foot">
                        {confirmDelete === g.id ? (
                          <button
                            className="btn btn--sm btn--coral"
                            onClick={() => {
                              setGroups((gs) => gs.filter((x) => x.id !== g.id));
                              if (activeGroupId === g.id) setUi({ activeGroupId: null, tool: 'explore' });
                            }}
                          >
                            <Trash2 size={15} strokeWidth={2.6} /> Yes, delete trail
                          </button>
                        ) : (
                          <button className="btn btn--sm btn--flat danger-text" onClick={() => setConfirmDelete(g.id)}>
                            <Trash2 size={15} strokeWidth={2.6} /> Delete trail
                          </button>
                        )}
                        <button className="btn btn--sm" onClick={() => setEditing(null)}>
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <form className="trail-new" onSubmit={create}>
          <input className="field" placeholder="New trail, e.g. Transformers" value={name} onChange={(e) => setName(e.target.value)} aria-label="New trail name" />
          <button className="btn btn--sm btn--sky" type="submit" disabled={!name.trim()}>
            <Plus size={16} strokeWidth={3} /> Add
          </button>
        </form>

        <div className="legend">
          {colorBy === 'status' ? (
            <>
              <span className="legend__item"><i style={{ background: '#9DB4D3' }} /> To read</span>
              <span className="legend__item"><i style={{ background: '#FFB020' }} /> Reading</span>
              <span className="legend__item"><i style={{ background: '#2FB874' }} /> Read</span>
            </>
          ) : (
            <span className="legend__item"><i style={{ background: UNTRAILED }} /> Blue papers aren’t on a trail yet</span>
          )}
        </div>
      </div>
    </aside>
  );
}

export function Dock({ view, onZoom, onFit }: { view: View; onZoom: (factor: number) => void; onFit: () => void }) {
  const tool = useStore((s) => s.tool);
  const linkFrom = useStore((s) => s.linkFrom);
  const settings = useStore((s) => s.library.settings);
  const groups = useStore((s) => s.library.groups);
  const activeGroupId = useStore((s) => s.activeGroupId);
  const setUi = useStore((s) => s.setUi);
  const setSettings = useStore((s) => s.setSettings);
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showSettings) return;
    const close = (e: PointerEvent) => {
      if (!settingsRef.current?.contains(e.target as Node)) setShowSettings(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [showSettings]);

  const active = groups.find((g) => g.id === activeGroupId);
  const hint =
    tool === 'paint'
      ? active
        ? (
            <>
              Click papers to add them to <b style={{ color: active.color }}>{active.name}</b>, or click again to remove them.
            </>
          )
        : 'Pick a trail on the Trails board, then click papers to paint them onto it.'
      : tool === 'link'
        ? linkFrom
          ? 'Now click the paper it leads to. Esc cancels.'
          : 'Click the paper the arrow starts from.'
        : null;

  return (
    <div className="dock-wrap" data-ui>
      {hint && (
        <p className="dock-hint" role="status">
          {hint}
        </p>
      )}
      <div className="dock board">
        <div className="seg" role="group" aria-label="Tool">
          <button aria-pressed={tool === 'explore'} aria-label="Explore" onClick={() => setUi({ tool: 'explore', linkFrom: null })}>
            <MousePointer2 size={16} strokeWidth={2.6} /> <span className="seg-label">Explore</span>
          </button>
          <button
            aria-pressed={tool === 'paint'}
            aria-label="Paint trail"
            onClick={() => setUi({ tool: 'paint', linkFrom: null, activeGroupId: activeGroupId ?? groups[0]?.id ?? null })}
          >
            <Paintbrush size={16} strokeWidth={2.6} /> <span className="seg-label">Paint trail</span>
          </button>
          <button aria-pressed={tool === 'link'} aria-label="Link papers" onClick={() => setUi({ tool: 'link', linkFrom: null })}>
            <Link2 size={16} strokeWidth={2.6} /> <span className="seg-label">Link</span>
          </button>
        </div>

        <span className="dock__sep" />

        <button
          className="btn btn--sm btn--icon"
          onClick={() => setSettings({ orientation: settings.orientation === 'columns' ? 'rows' : 'columns' })}
          title={settings.orientation === 'columns' ? 'Years run left → right. Switch to top → bottom' : 'Years run top → bottom. Switch to left → right'}
          aria-label="Flip year layers"
        >
          {settings.orientation === 'columns' ? <Columns3 size={18} strokeWidth={2.6} /> : <Rows3 size={18} strokeWidth={2.6} />}
        </button>
        <button
          className="btn btn--sm btn--icon"
          aria-pressed={settings.showWires}
          onClick={() => setSettings({ showWires: !settings.showWires })}
          title="Show network wires between every year"
          aria-label="Network wires"
        >
          <Waypoints size={18} strokeWidth={2.6} />
        </button>
        <div className="dock__settings" ref={settingsRef}>
          <button
            className="btn btn--sm btn--icon"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((s) => !s)}
            aria-label="Map settings"
            title="Map settings"
          >
            <SlidersHorizontal size={18} strokeWidth={2.6} />
          </button>
          {showSettings && (
            <div className="map-settings board">
              <div>
                <span className="label">Colour papers by</span>
                <div className="seg">
                  <button aria-pressed={settings.colorBy === 'trail'} onClick={() => setSettings({ colorBy: 'trail' })}>
                    Trail
                  </button>
                  <button aria-pressed={settings.colorBy === 'status'} onClick={() => setSettings({ colorBy: 'status' })}>
                    Reading status
                  </button>
                </div>
              </div>
              <div>
                <span className="label">Year layers run</span>
                <div className="seg">
                  <button aria-pressed={settings.orientation === 'columns'} onClick={() => setSettings({ orientation: 'columns' })}>
                    <Columns3 size={15} strokeWidth={2.6} /> Left → right
                  </button>
                  <button aria-pressed={settings.orientation === 'rows'} onClick={() => setSettings({ orientation: 'rows' })}>
                    <Rows3 size={15} strokeWidth={2.6} /> Top → bottom
                  </button>
                </div>
              </div>
              <div className="map-settings__years">
                <label>
                  <span className="label">First year</span>
                  <YearInput placeholder="Earliest paper" value={settings.startYear} onCommit={(startYear) => setSettings({ startYear })} />
                </label>
                <label>
                  <span className="label">Last year</span>
                  <YearInput value={settings.endYear} onCommit={(endYear) => endYear && setSettings({ endYear })} />
                </label>
              </div>
            </div>
          )}
        </div>

        <span className="dock__sep" />

        <button className="btn btn--sm btn--icon" onClick={() => onZoom(1 / 1.25)} aria-label="Zoom out">
          <Minus size={18} strokeWidth={2.8} />
        </button>
        <span className="dock__zoom num" aria-live="polite">
          {Math.round(view.k * 100)}%
        </span>
        <button className="btn btn--sm btn--icon" onClick={() => onZoom(1.25)} aria-label="Zoom in">
          <Plus size={18} strokeWidth={2.8} />
        </button>
        <button className="btn btn--sm btn--icon" onClick={onFit} aria-label="Fit the whole map" title="Fit the whole map">
          <Scan size={18} strokeWidth={2.6} />
        </button>
      </div>
    </div>
  );
}

const isYear = (text: string) => /^\d{4}$/.test(text) && Number(text) >= 1800 && Number(text) <= 2100;

/** A year field that only changes the map once it holds a whole year, so typing "2", "20", "203"
 *  on the way to "2030" never redraws the map with nonsense years. A half-typed year snaps back
 *  when you leave the field. With a placeholder, leaving it empty means "no limit". */
function YearInput({ value, placeholder, onCommit }: { value: number | null; placeholder?: string; onCommit: (year: number | null) => void }) {
  const shown = value == null ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);
  const settle = () => {
    const text = draft.trim();
    if (!text && placeholder) onCommit(null);
    else if (!isYear(text)) setDraft(shown);
  };
  return (
    <input
      className="field num"
      type="number"
      min={1800}
      max={2100}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        if (isYear(e.target.value)) onCommit(Number(e.target.value));
      }}
      onBlur={settle}
      onKeyDown={(e) => e.key === 'Enter' && settle()}
    />
  );
}

export function EmptyIsland() {
  const setUi = useStore((s) => s.setUi);
  return (
    <div className="empty-island board" data-ui>
      <Logo size={84} />
      <h2>Plant your first paper</h2>
      <p>
        Drop a PDF anywhere on this page, or pick one from your computer. Every year becomes a layer of the map, from your earliest paper up to 2027.
      </p>
      <button className="btn btn--sun btn--lg" onClick={() => setUi({ adding: { files: [] } })}>
        <Plus size={20} strokeWidth={3} /> Add a paper
      </button>
    </div>
  );
}
