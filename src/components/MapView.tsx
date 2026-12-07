import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Plus } from 'lucide-react';
import { useStore, uid } from '../store';
import { badgeText, computeLayout, curve, linkPath, NODE_R, truncate, type Layout, type PlacedNode, type YearLayer } from '../lib/layout';
import { inkOn, pillColors, pillVars, shade, zoneIcon } from '../lib/icons';
import { openPaper } from '../lib/route';
import type { Group, Paper } from '../types';
import { Dock, EmptyIsland, TopBar, TrailsPanel } from './MapChrome';

const THIS_YEAR = new Date().getFullYear();
const STATUS_COLOR = { unread: '#9DB4D3', reading: '#FFB020', read: '#2FB874' } as const;
const UNTRAILED = '#2E9BFF';
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface View {
  x: number;
  y: number;
  k: number;
}

export function MapView({ hidden }: { hidden: boolean }) {
  const library = useStore((s) => s.library);
  const tool = useStore((s) => s.tool);
  const activeGroupId = useStore((s) => s.activeGroupId);
  const linkFrom = useStore((s) => s.linkFrom);
  const search = useStore((s) => s.search);
  const spotlightGroupId = useStore((s) => s.spotlightGroupId);
  const setUi = useStore((s) => s.setUi);
  const setGroups = useStore((s) => s.setGroups);
  const setLinks = useStore((s) => s.setLinks);
  const toast = useStore((s) => s.toast);

  const { papers, groups, links, settings } = library;
  const layout = useMemo(() => computeLayout(papers, groups, links, settings), [papers, groups, links, settings]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth > 900);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  // ---------- fit / zoom ----------
  // 'all' shows the whole network (the Fit button). 'comfort' (on open) never zooms out so far
  // that titles become unreadable; it starts at the earliest year and you pan from there.
  const fit = useCallback(
    (mode: 'all' | 'comfort' = 'all') => {
      const el = wrapRef.current;
      if (!el) return;
      const W = el.clientWidth;
      const H = el.clientHeight;
      const padL = panelOpen && W > 900 ? 330 : 20;
      const padR = 28;
      const padT = W > 600 ? 104 : 150;
      const padB = 124;
      const b = layout.bounds;
      const bw = b.maxX - b.minX;
      const bh = b.maxY - b.minY;
      const kAll = clamp(Math.min((W - padL - padR) / bw, (H - padT - padB) / bh), 0.15, 1.1);
      const comfort = W > 600 ? 0.82 : 0.62;
      if (mode === 'comfort' && kAll < comfort) {
        // Zoom in as far as the height allows (up to 100%) so the network fills the screen.
        const k = clamp((H - padT - padB) / bh, comfort, W > 600 ? 1 : 0.72);
        const fitsX = bw * k <= W - padL - padR;
        const fitsY = bh * k <= H - padT - padB;
        // Start of the years sits at the leading edge; the layers stay centred across.
        const cols = settings.orientation === 'columns';
        const centreX = padL + (W - padL - padR - bw * k) / 2 - b.minX * k;
        const centreY = padT + (H - padT - padB - bh * k) / 2 - b.minY * k;
        setView({
          k,
          x: fitsX ? centreX : cols ? padL - b.minX * k : padL + (W - padL - padR) / 2,
          y: fitsY ? centreY : cols ? padT + (H - padT - padB) / 2 - ((b.minY + b.maxY) / 2) * k : padT - b.minY * k,
        });
        return;
      }
      setView({
        k: kAll,
        x: padL + (W - padL - padR - bw * kAll) / 2 - b.minX * kAll,
        y: padT + (H - padT - padB - bh * kAll) / 2 - b.minY * kAll,
      });
    },
    [layout.bounds, panelOpen, settings.orientation],
  );

  const fitKey = `${settings.orientation}|${layout.layers[0]?.year}|${layout.layers.length}|${papers.length === 0}`;
  useLayoutEffect(() => fit('comfort'), [fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const v = viewRef.current;
    const px = cx ?? el.clientWidth / 2;
    const py = cy ?? el.clientHeight / 2;
    const k = clamp(v.k * factor, 0.15, 2.6);
    const f = k / v.k;
    setView({ k, x: px - (px - v.x) * f, y: py - (py - v.y) * f });
  }, []);

  // Trackpad: two-finger scroll pans, pinch (ctrl+wheel) zooms. Mouse wheel + Ctrl/Cmd zooms.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest('[data-ui]')) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY * 0.0105), e.clientX - r.left, e.clientY - r.top);
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // ---------- drag to pan ----------
  const drag = useRef<{ sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);
  const toWorld = (clientX: number, clientY: number) => {
    const r = wrapRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - r.left - v.x) / v.k, y: (clientY - r.top - v.y) / v.k };
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('.node, .ghost, [data-ui]')) return;
    drag.current = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
      if (d.moved) setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
    }
    if (tool === 'link' && linkFrom) setPointer(toWorld(e.clientX, e.clientY));
  };
  const onPointerUp = () => {
    if (drag.current && !drag.current.moved && linkFrom) setUi({ linkFrom: null });
    drag.current = null;
  };

  // ---------- keyboard ----------
  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest('input, textarea, [contenteditable]');
      if (e.key === 'Escape' && !typing) {
        if (linkFrom) setUi({ linkFrom: null });
        else if (tool !== 'explore') setUi({ tool: 'explore' });
      }
      if (e.key === '/' && !typing) {
        e.preventDefault();
        document.getElementById('map-search')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hidden, linkFrom, tool, setUi]);

  // ---------- clicking nodes ----------
  const onNodeActivate = useCallback(
    (node: PlacedNode, disc: Element | null) => {
      if (!node.paper) {
        setUi({ adding: { files: [], year: node.year } });
        return;
      }
      const id = node.paper.id;
      const state = useStore.getState();
      if (state.tool === 'paint') {
        const group = state.library.groups.find((g) => g.id === state.activeGroupId);
        if (!group) {
          toast('Pick a trail in the Trails board first, then click papers to add them.', 'info');
          return;
        }
        const has = group.paperIds.includes(id);
        setGroups((gs) =>
          gs.map((g) =>
            g.id === group.id ? { ...g, paperIds: has ? g.paperIds.filter((p) => p !== id) : [...g.paperIds, id] } : g,
          ),
        );
        return;
      }
      if (state.tool === 'link') {
        if (!state.linkFrom) setUi({ linkFrom: id });
        else if (state.linkFrom === id) setUi({ linkFrom: null });
        else {
          const from = state.linkFrom;
          if (state.library.links.some((l) => l.from === from && l.to === id)) {
            toast('Those two are already linked.', 'info');
          } else {
            const link = { id: uid(), from, to: id, relation: 'builds on' };
            setLinks((ls) => [...ls, link]);
            toast('Linked. Change “builds on” in the paper’s Connections tab.', 'success', {
              label: 'Undo',
              run: () => setLinks((ls) => ls.filter((l) => l.id !== link.id)),
            });
          }
          setUi({ linkFrom: null });
          setPointer(null);
        }
        return;
      }
      const r = disc?.getBoundingClientRect();
      setUi({ iris: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null });
      openPaper(id);
    },
    [setUi, setGroups, setLinks, toast],
  );

  // ---------- derived highlight state ----------
  const query = search.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!query) return null;
    return new Set(
      papers
        .filter((p) => [p.title, p.authors, p.venue, p.tags.join(' '), String(p.year)].join(' ').toLowerCase().includes(query))
        .map((p) => p.id),
    );
  }, [papers, query]);

  const hovered = hoverId ? layout.byId.get(hoverId)?.paper ?? null : null;

  return (
    <div className={`map ${hidden ? 'map--behind' : ''} tool-${tool}`} inert={hidden} aria-hidden={hidden}>
      <div
        ref={wrapRef}
        className="map__canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <svg
          className={`map__svg ${view.k < 0.6 ? 'is-far' : ''}`}
          // labels counter-scale so they never print smaller than ~12px on screen
          style={{ ['--label-s' as string]: Math.min(1.35, Math.max(1, 12 / (14 * view.k))) }}
          role="img"
          aria-label="Paper map: each year is a layer of papers"
        >
          <defs>
            <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle cx="14" cy="14" r="1.6" fill="#fff" opacity="0.55" />
            </pattern>
            <marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M1,1 L9,5 L1,9 z" fill="#34507c" stroke="#34507c" strokeWidth="1.5" strokeLinejoin="round" />
            </marker>
          </defs>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            <rect x={layout.bounds.minX - 3000} y={layout.bounds.minY - 3000} width={layout.bounds.maxX - layout.bounds.minX + 6000} height={layout.bounds.maxY - layout.bounds.minY + 6000} fill="url(#dots)" />
            <World
              layout={layout}
              groups={groups}
              links={library.links}
              colorBy={settings.colorBy}
              showWires={settings.showWires}
              hoverId={hoverId}
              matches={matches}
              spotlightGroupId={spotlightGroupId}
              tool={tool}
              activeGroupId={activeGroupId}
              linkFrom={linkFrom}
              onHover={setHoverId}
              onActivate={onNodeActivate}
            />
            {tool === 'link' && linkFrom && pointer && layout.byId.get(linkFrom) && (
              <path
                className="link-preview"
                d={`M${layout.byId.get(linkFrom)!.x},${layout.byId.get(linkFrom)!.y} L${pointer.x},${pointer.y}`}
                markerEnd="url(#arrow)"
              />
            )}
          </g>
        </svg>

        {hovered && tool === 'explore' && <NodeTip paper={hovered} node={layout.byId.get(hovered.id)!} view={view} wrap={wrapRef.current} />}
      </div>

      <TopBar />
      <TrailsPanel open={panelOpen} onToggle={() => setPanelOpen((o) => !o)} />
      <Dock view={view} onZoom={(f) => zoomAt(f)} onFit={() => fit('all')} />
      {papers.length === 0 && <EmptyIsland />}
    </div>
  );
}

// ------------------------------------------------------------------
// The world: signposts, wires, trails, links and paper markers
// ------------------------------------------------------------------

interface WorldProps {
  layout: Layout;
  groups: Group[];
  links: { id: string; from: string; to: string; relation: string }[];
  colorBy: 'trail' | 'status';
  showWires: boolean;
  hoverId: string | null;
  matches: Set<string> | null;
  spotlightGroupId: string | null;
  tool: string;
  activeGroupId: string | null;
  linkFrom: string | null;
  onHover: (id: string | null) => void;
  onActivate: (node: PlacedNode, disc: Element | null) => void;
}

const World = memo(function World({
  layout,
  groups,
  links,
  colorBy,
  showWires,
  hoverId,
  matches,
  spotlightGroupId,
  tool,
  activeGroupId,
  linkFrom,
  onHover,
  onActivate,
}: WorldProps) {
  const { orientation } = layout;
  const visibleGroups = groups.filter((g) => !g.hidden);

  const colorOf = (paper: Paper) => {
    if (colorBy === 'status') return STATUS_COLOR[paper.status];
    const g = visibleGroups.find((gr) => gr.paperIds.includes(paper.id));
    return g ? g.color : UNTRAILED;
  };

  // Neural-net wiring: every node to every node in the next layer.
  const wires = useMemo(() => {
    if (!showWires) return '';
    const parts: string[] = [];
    for (let i = 1; i < layout.layers.length; i++) {
      const a = layout.layers[i - 1].nodes;
      const b = layout.layers[i].nodes;
      if (a.length * b.length > 900) continue;
      for (const p of a) for (const q of b) parts.push(`M${p.x},${p.y}L${q.x},${q.y}`);
    }
    return parts.join('');
  }, [layout, showWires]);

  // Trails: members in neighbouring years (of that trail) are fully connected.
  const trailSegs = useMemo(() => {
    const segs: { key: string; group: Group; a: PlacedNode; b: PlacedNode; d: string }[] = [];
    for (const g of visibleGroups) {
      const members = layout.nodes.filter((n) => g.paperIds.includes(n.id));
      const years = [...new Set(members.map((n) => n.year))].sort((x, y) => x - y);
      for (let i = 1; i < years.length; i++) {
        for (const a of members.filter((n) => n.year === years[i - 1])) {
          for (const b of members.filter((n) => n.year === years[i])) {
            segs.push({ key: `${g.id}:${a.id}:${b.id}`, group: g, a, b, d: curve(a, b, orientation, NODE_R + 2) });
          }
        }
      }
    }
    return segs;
  }, [visibleGroups, layout, orientation]);

  const linkSegs = useMemo(
    () =>
      links.flatMap((l) => {
        const a = layout.byId.get(l.from);
        const b = layout.byId.get(l.to);
        return a && b ? [{ link: l, ...linkPath(a, b, orientation) }] : [];
      }),
    [links, layout, orientation],
  );

  const spot = spotlightGroupId ? groups.find((g) => g.id === spotlightGroupId) : null;
  const activeGroup = tool === 'paint' ? groups.find((g) => g.id === activeGroupId) ?? null : null;
  const isDim = (id: string) => (matches ? !matches.has(id) : spot ? !spot.paperIds.includes(id) : false);
  const touches = (a: string, b: string) => hoverId !== null && (a === hoverId || b === hoverId);

  const crossEnd = orientation === 'columns' ? layout.bounds.maxY - 30 : layout.bounds.maxX - 30;

  return (
    <g>
      {/* layer guides from each signpost */}
      {layout.layers.map((layer) => (
        <line
          key={`guide-${layer.year}`}
          className="layer-guide"
          {...(orientation === 'columns'
            ? { x1: layer.main, x2: layer.main, y1: layer.signAt + 50, y2: crossEnd }
            : { y1: layer.main, y2: layer.main, x1: layer.signAt + 70, x2: crossEnd })}
        />
      ))}
      {wires && <path className="wires" d={wires} />}

      {/* trails: white casing under a coloured route */}
      <g className={`trails ${hoverId || spot ? 'trails--focus' : ''}`}>
        {trailSegs.map((s) => {
          const hot = touches(s.a.id, s.b.id) || spot?.id === s.group.id;
          return (
            <g key={s.key} className={`trail ${hot ? 'is-hot' : ''}`} style={{ ['--trail' as string]: s.group.color }}>
              <path className="trail__casing" d={s.d} />
              <path className="trail__route" d={s.d} />
            </g>
          );
        })}
      </g>

      <g className={`links ${hoverId ? 'links--focus' : ''}`}>
        {linkSegs.map(({ link, d, mx, my }) => {
          const hot = touches(link.from, link.to);
          return (
            <g key={link.id} className={`link ${hot ? 'is-hot' : ''}`}>
              <path className="link__path" d={d} markerEnd="url(#arrow)" />
              {hot && (
                <g transform={`translate(${mx} ${my})`} className="link__label">
                  <rect x={-(link.relation.length * 3.6 + 12)} y={-12} width={link.relation.length * 7.2 + 24} height={24} rx={12} />
                  <text textAnchor="middle" dy="4.5">
                    {link.relation}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>

      {layout.ghosts.map((g) => (
        <g
          key={g.id}
          className="ghost"
          transform={`translate(${g.x} ${g.y})`}
          role="button"
          tabIndex={0}
          aria-label={`Add a paper from ${g.year}`}
          onClick={() => onActivate(g, null)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onActivate(g, null))}
        >
          <circle r={21} className="ghost__ring" />
          <Plus x={-9} y={-9} width={18} height={18} strokeWidth={3} className="ghost__plus" />
        </g>
      ))}

      {layout.nodes.map((n) => (
        <NodeMarker
          key={n.id}
          node={n}
          color={colorOf(n.paper!)}
          dim={isDim(n.id)}
          match={matches?.has(n.id) ?? false}
          painted={activeGroup ? activeGroup.paperIds.includes(n.id) : false}
          paintColor={activeGroup?.color}
          linkSource={linkFrom === n.id}
          onHover={onHover}
          onActivate={onActivate}
        />
      ))}

      {layout.layers.map((layer) => (
        <YearSign key={`sign-${layer.year}`} layer={layer} orientation={orientation} />
      ))}
    </g>
  );
});

const NodeMarker = memo(function NodeMarker({
  node,
  color,
  dim,
  match,
  painted,
  paintColor,
  linkSource,
  onHover,
  onActivate,
}: {
  node: PlacedNode;
  color: string;
  dim: boolean;
  match: boolean;
  painted: boolean;
  paintColor?: string;
  linkSource: boolean;
  onHover: (id: string | null) => void;
  onActivate: (node: PlacedNode, disc: Element | null) => void;
}) {
  const paper = node.paper!;
  const badge = badgeText(paper.title);
  const face = pillColors(color); // badge letters are text: keep them at 4.5:1 on the disc
  const label = truncate(paper.title, 22);
  const labelW = Math.max(60, label.length * 7.7 + 24);
  const notes = Object.values(paper.noteCounts || {}).reduce((a, b) => a + b, 0);
  const discRef = useRef<SVGGElement>(null);
  const fire = () => onActivate(node, discRef.current);

  return (
    <g
      className={`node ${dim ? 'is-dim' : ''} ${match ? 'is-match' : ''} ${linkSource ? 'is-source' : ''}`}
      transform={`translate(${node.x} ${node.y})`}
      role="button"
      tabIndex={0}
      aria-label={`${paper.title}, ${paper.year}. ${notes} notes.`}
      onPointerEnter={() => onHover(paper.id)}
      onPointerLeave={() => onHover(null)}
      onFocus={() => onHover(paper.id)}
      onBlur={() => onHover(null)}
      onClick={fire}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fire();
        }
      }}
    >
      {painted && <circle r={NODE_R + 11} className="node__paint" style={{ stroke: paintColor }} />}
      {(match || linkSource) && <circle r={NODE_R + 10} className="node__halo" />}
      <g ref={discRef} className="node__disc">
        <circle r={NODE_R} cy={4} fill={shade(face.fill, 0.25)} />
        <circle r={NODE_R} fill={face.fill} className="node__face" />
        <ellipse cx={0} cy={-NODE_R * 0.45} rx={NODE_R * 0.6} ry={NODE_R * 0.28} fill="#fff" opacity={0.38} />
        <text className="node__badge" textAnchor="middle" dy={badge.length > 3 ? 4.5 : 6} fill={face.ink} style={{ fontSize: badge.length > 4 ? 11 : badge.length > 2 ? 13 : 17 }}>
          {badge}
        </text>
        {paper.status !== 'unread' && (
          <g transform={`translate(${NODE_R * 0.72} ${NODE_R * 0.7})`}>
            <circle r={10} fill="#fff" />
            {paper.status === 'read' ? (
              <Check x={-6.5} y={-6.5} width={13} height={13} strokeWidth={3.4} color="#1f8a54" />
            ) : (
              <BookOpen x={-6.5} y={-6.5} width={13} height={13} strokeWidth={2.8} color="#d98a00" />
            )}
          </g>
        )}
        {notes > 0 && (
          <g transform={`translate(${NODE_R * 0.74} ${-NODE_R * 0.74})`}>
            <circle r={11} className="node__count" />
            <text textAnchor="middle" dy={4} className="node__count-text">
              {notes > 99 ? '99+' : notes}
            </text>
          </g>
        )}
      </g>
      <g transform={`translate(0 ${NODE_R + 20})`} className="node__label">
        <rect x={-labelW / 2} y={-13} width={labelW} height={26} rx={13} />
        <text textAnchor="middle" dy={5}>
          {label}
        </text>
      </g>
    </g>
  );
});

function YearSign({ layer, orientation }: { layer: YearLayer; orientation: 'columns' | 'rows' }) {
  const future = layer.year > THIS_YEAR;
  const now = layer.year === THIS_YEAR;
  const band = future ? '#8B6CFF' : now ? '#FFB020' : '#13B3C6';
  const [x, y] = orientation === 'columns' ? [layer.main, layer.signAt] : [layer.signAt, layer.main];
  return (
    <g className={`sign ${future ? 'sign--future' : ''}`} transform={`translate(${x} ${y})`}>
      {orientation === 'columns' ? (
        <path d="M-10,30 L0,44 L10,30 Z" className="sign__board" />
      ) : (
        <path d="M54,-10 L68,0 L54,10 Z" className="sign__board" />
      )}
      <rect x={-54} y={-31} width={108} height={62} rx={17} className="sign__board" />
      {/* a plain colour header: sea for past years, sun for this year, grape for years ahead */}
      <path d="M-54,-14 a17,17 0 0 1 17,-17 h74 a17,17 0 0 1 17,17 v2 h-108 z" fill={band} />
      <text y={19} textAnchor="middle" className="sign__year">
        {layer.year}
      </text>
      {layer.count > 0 && (
        <g className="sign__count" transform="translate(50 -27)">
          <title>{`${layer.count} paper${layer.count === 1 ? '' : 's'}`}</title>
          <circle r={14} stroke={band} />
          <text textAnchor="middle" dy={5}>
            {layer.count}
          </text>
        </g>
      )}
    </g>
  );
}

function NodeTip({ paper, node, view, wrap }: { paper: Paper; node: PlacedNode; view: View; wrap: HTMLDivElement | null }) {
  const noteTypes = useStore((s) => s.library.noteTypes);
  const groups = useStore((s) => s.library.groups);
  const W = wrap?.clientWidth ?? 1200;
  const sx = view.x + node.x * view.k;
  const sy = view.y + node.y * view.k;
  const offset = (NODE_R + 16) * view.k;
  const left = sx + offset + 300 > W ? sx - offset - 300 : sx + offset;
  const trails = groups.filter((g) => g.paperIds.includes(paper.id));
  const counts = noteTypes.filter((t) => paper.noteCounts?.[t.id]);
  return (
    <div className="tip" style={{ left, top: Math.max(90, sy - 40) }} data-ui>
      <p className="tip__title">{paper.title}</p>
      <p className="tip__meta">{[paper.authors, paper.venue, paper.year].filter(Boolean).join(' · ')}</p>
      {paper.summary && <p className="tip__summary">{truncate(paper.summary, 180)}</p>}
      {counts.length > 0 && (
        <div className="tip__zones">
          {counts.map((t) => {
            const Icon = zoneIcon(t.icon);
            return (
              <span key={t.id} className="tip__zone" title={t.name}>
                <span className="zone-disc" style={{ width: 22, height: 22, background: t.color, color: inkOn(t.color) }}>
                  <Icon size={12} strokeWidth={2.8} />
                </span>
                <span className="num">{paper.noteCounts[t.id]}</span>
              </span>
            );
          })}
        </div>
      )}
      {trails.length > 0 && (
        <div className="tip__trails">
          {trails.map((g) => (
            <span key={g.id} className="tip__trail" style={pillVars(g.color)}>
              {g.name}
            </span>
          ))}
        </div>
      )}
      <p className="tip__hint">Click to open</p>
    </div>
  );
}
