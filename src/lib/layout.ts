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

/** A smooth S-curve between two points that leaves and enters along the layer direction. */
export function curve(a: { x: number; y: number }, b: { x: number; y: number }, orientation: Settings['orientation'], inset = 0) {
  if (orientation === 'columns') {
    const dir = Math.sign(b.x - a.x) || 1;
    const x1 = a.x + dir * inset;
    const x2 = b.x - dir * inset;
    const dx = (x2 - x1) * 0.5;
    return `M${x1},${a.y} C${x1 + dx},${a.y} ${x2 - dx},${b.y} ${x2},${b.y}`;
  }
  const dir = Math.sign(b.y - a.y) || 1;
  const y1 = a.y + dir * inset;
  const y2 = b.y - dir * inset;
  const dy = (y2 - y1) * 0.5;
  return `M${a.x},${y1} C${a.x},${y1 + dy} ${b.x},${y2 - dy} ${b.x},${y2}`;
}

/** Link between two papers, plus a point to hang its label on.
 *  Same-year links bow outward so they don't run through the other nodes in that year. */
export function linkPath(a: PlacedNode, b: PlacedNode, orientation: Settings['orientation']) {
  if (a.year !== b.year) {
    return { d: curve(a, b, orientation, NODE_R + 7), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const bow = Math.min(150, 46 + len * 0.35);
  const cx = (a.x + b.x) / 2 + (orientation === 'columns' ? bow : 0);
  const cy = (a.y + b.y) / 2 + (orientation === 'columns' ? 0 : bow);
  const off = (p: { x: number; y: number }) => {
    const vx = cx - p.x;
    const vy = cy - p.y;
    const l = Math.hypot(vx, vy) || 1;
    return { x: p.x + (vx / l) * (NODE_R + 7), y: p.y + (vy / l) * (NODE_R + 7) };
  };
  const s = off(a);
  const e = off(b);
  return {
    d: `M${s.x},${s.y} Q${cx},${cy} ${e.x},${e.y}`,
    mx: 0.25 * s.x + 0.5 * cx + 0.25 * e.x,
    my: 0.25 * s.y + 0.5 * cy + 0.25 * e.y,
  };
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
