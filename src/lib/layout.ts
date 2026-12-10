import type { Group, Link, Paper, Settings } from '../types';

// Each year is a layer of the "network". Papers sit in their year's layer, centred like
// neurons. Layers run left -> right (columns) or top -> bottom (rows).

export const NODE_R = 28;
const SPACING = {
  columns: { layerGap: 232, nodeGap: 122 },
  rows: { layerGap: 210, nodeGap: 196 },
} as const;

export interface PlacedNode {
  id: string;
  paper: Paper | null; // null = empty-year placeholder
  year: number;
  x: number;
  y: number;
}

export interface YearLayer {
  year: number;
  index: number;
  count: number;
  /** Position of this layer along the main axis. */
  main: number;
  /** Cross-axis position of this year's signpost, seated just before its first node. */
  signAt: number;
  nodes: PlacedNode[];
}

export interface Layout {
  orientation: Settings['orientation'];
  layers: YearLayer[];
  nodes: PlacedNode[];
  ghosts: PlacedNode[];
  byId: Map<string, PlacedNode>;
  /** Outermost signpost position (above columns, left of rows). */
  signAt: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export function yearRange(papers: Paper[], settings: Settings): [number, number] {
  const years = papers.map((p) => p.year);
  const earliest = years.length ? Math.min(...years) : 2020;
  const latest = years.length ? Math.max(...years) : settings.endYear;
  let start = settings.startYear ? Math.min(settings.startYear, earliest) : earliest;
  let end = Math.max(settings.endYear || 2027, latest);
  if (end - start > 80) start = end - 80; // keep the map sane if a year is mistyped
  if (start > end) [start, end] = [end, start];
  return [start, end];
}

export function computeLayout(papers: Paper[], groups: Group[], links: Link[], settings: Settings): Layout {
  const orientation = settings.orientation;
  const { layerGap, nodeGap } = SPACING[orientation];
  const [start, end] = yearRange(papers, settings);

  // Who is related to whom (shares a trail or a link): used to untangle the lines.
  const related = new Map<string, Set<string>>();
  const relate = (a: string, b: string) => {
    if (!related.has(a)) related.set(a, new Set());
    related.get(a)!.add(b);
  };
  for (const g of groups) for (const a of g.paperIds) for (const b of g.paperIds) if (a !== b) relate(a, b);
  for (const l of links) {
    relate(l.from, l.to);
    relate(l.to, l.from);
  }
  const firstGroup = (id: string) => {
    const i = groups.findIndex((g) => g.paperIds.includes(id));
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };

  const columns: Paper[][] = [];
  for (let year = start; year <= end; year++) {
    columns.push(
      papers
        .filter((p) => p.year === year)
        .sort((a, b) => firstGroup(a.id) - firstGroup(b.id) || a.title.localeCompare(b.title)),
    );
  }

  // Barycentre sweeps: pull each paper toward its relatives in the neighbouring layer.
  const pos = new Map<string, number>();
  const index = () => columns.forEach((col) => col.forEach((p, i) => pos.set(p.id, i - (col.length - 1) / 2)));
  index();
  const sweep = (from: number, to: number, step: number) => {
    for (let i = from; i !== to; i += step) {
      const ref = new Set(columns[i - step].map((p) => p.id));
      const score = new Map<string, number>();
      for (const p of columns[i]) {
        const rel = [...(related.get(p.id) ?? [])].filter((id) => ref.has(id));
        score.set(p.id, rel.length ? rel.reduce((s, id) => s + pos.get(id)!, 0) / rel.length : pos.get(p.id)!);
      }
      columns[i].sort((a, b) => score.get(a.id)! - score.get(b.id)!);
      columns[i].forEach((p, j) => pos.set(p.id, j - (columns[i].length - 1) / 2));
    }
  };
  if (columns.length > 1) {
    for (let k = 0; k < 2; k++) {
      sweep(1, columns.length, 1);
      sweep(columns.length - 2, -1, -1);
    }
  }

  const place = (main: number, cross: number) =>
    orientation === 'columns' ? { x: main, y: cross } : { x: cross, y: main };

  const layers: YearLayer[] = [];
  const nodes: PlacedNode[] = [];
  const ghosts: PlacedNode[] = [];
  let maxCross: number = nodeGap;

  columns.forEach((col, i) => {
    const year = start + i;
    const main = i * layerGap;
    const layerNodes: PlacedNode[] = [];
    if (col.length === 0) {
      const ghost = { id: `ghost-${year}`, paper: null, year, ...place(main, 0) };
      ghosts.push(ghost);
      layerNodes.push(ghost);
    } else {
      col.forEach((paper, j) => {
        const cross = (j - (col.length - 1) / 2) * nodeGap;
        maxCross = Math.max(maxCross, Math.abs(cross));
        const node = { id: paper.id, paper, year, ...place(main, cross) };
        nodes.push(node);
        layerNodes.push(node);
      });
    }
    // Seat the signpost just before this layer's first node: its tail stops ~22px short of the disc.
    const reach = col.length ? ((col.length - 1) / 2) * nodeGap : 0;
    const signAt = -reach - (orientation === 'columns' ? 96 : 118);
    layers.push({ year, index: i, count: col.length, main, signAt, nodes: layerNodes });
  });

  const signAt = Math.min(...layers.map((l) => l.signAt), -maxCross);
  const mainEnd = (layers.length - 1) * layerGap;
  const pad = 90;
  const bounds =
    orientation === 'columns'
      ? { minX: -pad, maxX: mainEnd + pad, minY: signAt - 50, maxY: maxCross + pad }
      : { minX: signAt - 80, maxX: maxCross + pad + 40, minY: -pad, maxY: mainEnd + pad };

  const byId = new Map<string, PlacedNode>();
  for (const n of [...nodes, ...ghosts]) byId.set(n.id, n);
  return { orientation, layers, nodes, ghosts, byId, signAt, bounds };
}

type Pt = { x: number; y: number };

/** Control points of a smooth S-curve that leaves and enters along the layer direction. */
function sCurve(a: Pt, b: Pt, orientation: Settings['orientation'], inset: number): Pt[] {
  if (orientation === 'columns') {
    const dir = Math.sign(b.x - a.x) || 1;
    const x1 = a.x + dir * inset;
    const x2 = b.x - dir * inset;
    const dx = (x2 - x1) * 0.5;
    return [{ x: x1, y: a.y }, { x: x1 + dx, y: a.y }, { x: x2 - dx, y: b.y }, { x: x2, y: b.y }];
  }
  const dir = Math.sign(b.y - a.y) || 1;
  const y1 = a.y + dir * inset;
  const y2 = b.y - dir * inset;
  const dy = (y2 - y1) * 0.5;
  return [{ x: a.x, y: y1 }, { x: a.x, y: y1 + dy }, { x: b.x, y: y2 - dy }, { x: b.x, y: y2 }];
}

/** Control points of an arc that bows by (dx, dy) from the midpoint, trimmed `inset` short of each end. */
function arc(a: Pt, b: Pt, dx: number, dy: number, inset: number): Pt[] {
  const c = { x: (a.x + b.x) / 2 + dx, y: (a.y + b.y) / 2 + dy };
  const off = (p: Pt) => {
    const l = Math.hypot(c.x - p.x, c.y - p.y) || 1;
    return { x: p.x + ((c.x - p.x) / l) * inset, y: p.y + ((c.y - p.y) / l) * inset };
  };
  return [off(a), c, off(b)];
}

const pathOf = (p: Pt[]) =>
  p.length === 4
    ? `M${p[0].x},${p[0].y} C${p[1].x},${p[1].y} ${p[2].x},${p[2].y} ${p[3].x},${p[3].y}`
    : `M${p[0].x},${p[0].y} Q${p[1].x},${p[1].y} ${p[2].x},${p[2].y}`;

function pointAt(p: Pt[], t: number): Pt {
  const u = 1 - t;
  if (p.length === 3) {
    return { x: u * u * p[0].x + 2 * u * t * p[1].x + t * t * p[2].x, y: u * u * p[0].y + 2 * u * t * p[1].y + t * t * p[2].y };
  }
  const [k0, k1, k2, k3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: k0 * p[0].x + k1 * p[1].x + k2 * p[2].x + k3 * p[3].x, y: k0 * p[0].y + k1 * p[1].y + k2 * p[2].y + k3 * p[3].y };
}

const GHOST_R = 21;
/** How far an arc keeps from the papers it passes: clear of their discs and the labels under them. */
const CLEARANCE = { columns: 76, rows: 100 } as const;

/** Route for a trail or link between papers in different years. Neighbouring years get a smooth S-curve.
 *  Further apart, that curve can run straight through the papers, empty-year markers and signposts of the
 *  years in between, which reads as if it connected them too, so it bows out around them instead. */
export function pathBetween(a: PlacedNode, b: PlacedNode, layout: Layout, inset: number): { d: string; mx: number; my: number } {
  const { orientation } = layout;
  const done = (p: Pt[]) => {
    const m = pointAt(p, 0.5);
    return { d: pathOf(p), mx: m.x, my: m.y };
  };
  const s = sCurve(a, b, orientation, inset);
  const lo = Math.min(a.year, b.year);
  const hi = Math.max(a.year, b.year);
  const span = hi - lo;
  if (span < 2) return done(s);

  const discs: { x: number; y: number; r: number }[] = [];
  const signs: Pt[] = [];
  for (const layer of layout.layers) {
    if (layer.year < lo || layer.year > hi) continue;
    for (const n of layer.nodes) if (n.id !== a.id && n.id !== b.id) discs.push({ x: n.x, y: n.y, r: (n.paper ? NODE_R : GHOST_R) + 8 });
    signs.push(orientation === 'columns' ? { x: layer.main, y: layer.signAt } : { x: layer.signAt, y: layer.main });
  }
  // A signpost is a 108×62 board with a pointer towards its layer (down in columns, right in rows).
  const inSign = (q: Pt, g: Pt) => {
    const dx = q.x - g.x;
    const dy = q.y - g.y;
    return orientation === 'columns' ? Math.abs(dx) < 62 && dy > -39 && dy < 52 : Math.abs(dy) < 39 && dx > -62 && dx < 76;
  };
  const steps = Math.max(24, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 16));
  const hits = (p: Pt[]) => {
    const hit = new Set<object>();
    for (let i = 1; i < steps; i++) {
      const q = pointAt(p, i / steps);
      for (const d of discs) if (Math.hypot(q.x - d.x, q.y - d.y) < d.r) hit.add(d);
      for (const g of signs) if (inSign(q, g)) hit.add(g);
    }
    return hit.size;
  };

  // Bow so the arc clears the nearest layer in between by CLEARANCE: its offset there is 2f(1-f)·bow, f = 1/span.
  const base = (CLEARANCE[orientation] * span * span) / (2 * (span - 1));
  let best = s;
  let fewest = hits(s);
  for (const bow of [base, -base, base * 1.7, -base * 1.7]) {
    if (!fewest) break;
    const p = orientation === 'columns' ? arc(a, b, 0, bow, inset) : arc(a, b, bow, 0, inset);
    const n = hits(p);
    if (n < fewest) [best, fewest] = [p, n];
  }
  return done(best);
}

/** Link between two papers, plus a point to hang its label on.
 *  Same-year links bow outward so they don't run through the other nodes in that year. */
export function linkPath(a: PlacedNode, b: PlacedNode, layout: Layout) {
  if (a.year !== b.year) return pathBetween(a, b, layout, NODE_R + 7);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const bow = Math.min(150, 46 + len * 0.35);
  const p = layout.orientation === 'columns' ? arc(a, b, bow, 0, NODE_R + 7) : arc(a, b, 0, bow, NODE_R + 7);
  const m = pointAt(p, 0.5);
  return { d: pathOf(p), mx: m.x, my: m.y };
}

const STOP = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'for', 'and', 'to', 'with', 'via', 'is', 'are', 'by', 'from', 'at', 'towards', 'toward']);

/** Short badge text for a node: a leading acronym ("BERT: ...") or two initials. */
export function badgeText(title: string): string {
  const lead = title.split(/[:—–]/)[0].trim();
  if (lead && lead.length <= 6 && !/\s/.test(lead)) return lead;
  const words = title
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w.toLowerCase()));
  const letters = words.slice(0, 2).map((w) => w[0].toUpperCase());
  return letters.join('') || '?';
}

export function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
