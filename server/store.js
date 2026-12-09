// Everything the app knows lives in one folder on disk:
//
//   data/
//     library.json                 papers, trails (groups), links, note types, settings
//     papers/<paper-id>/paper.pdf  the PDF you uploaded
//     papers/<paper-id>/notes.json your notes for that paper
//     papers/<paper-id>/notes.md   the same notes as readable Markdown (rewritten on every save)
//     .trash/                      deleted papers are moved here, never erased
//
// Writes are atomic (write to a temp file, then rename) so a crash can't corrupt your library.

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { paperToMarkdown } from './markdown.js';

export const DEFAULT_NOTE_TYPES = [
  { id: 'main-idea', name: 'Main Idea', color: '#FFB020', icon: 'lightbulb' },
  { id: 'key-finding', name: 'Key Finding', color: '#2FB874', icon: 'trophy' },
  { id: 'gap', name: 'Gap', color: '#FF5E57', icon: 'puzzle' },
  { id: 'background', name: 'Important Background', color: '#2E9BFF', icon: 'book-open' },
  { id: 'method', name: 'Method', color: '#8B6CFF', icon: 'flask-conical' },
  { id: 'question', name: 'Question', color: '#FF6FAE', icon: 'circle-help' },
];

const DEFAULT_SETTINGS = {
  startYear: null, // null = start at the earliest paper
  endYear: 2027,
  orientation: 'columns', // 'columns' (years left -> right) or 'rows' (years top -> bottom)
  showWires: true,
  colorBy: 'trail', // 'trail' or 'status'
};

const ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
export const isValidId = (id) => typeof id === 'string' && ID_RE.test(id);

const str = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, fallback) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : fallback);

function slugify(text) {
  return (
    String(text || 'paper')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '') || 'paper'
  );
}

async function writeAtomic(file, contents) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, contents);
  await fs.rename(tmp, file);
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw new Error(`Could not read ${file}: ${err.message}`);
  }
}

function cleanPaperFields(input, base = {}) {
  const out = { ...base };
  if ('title' in input) out.title = str(input.title, 500).trim() || 'Untitled paper';
  if ('authors' in input) out.authors = str(input.authors, 1000).trim();
  if ('year' in input) out.year = Math.min(2100, Math.max(1800, int(input.year, new Date().getFullYear())));
  if ('venue' in input) out.venue = str(input.venue, 300).trim();
  if ('url' in input) out.url = str(input.url, 1000).trim();
  if ('summary' in input) out.summary = str(input.summary, 20000);
  if ('tags' in input)
    out.tags = Array.isArray(input.tags)
      ? [...new Set(input.tags.map((t) => str(t, 60).trim()).filter(Boolean))].slice(0, 40)
      : [];
  if ('status' in input) out.status = ['unread', 'reading', 'read'].includes(input.status) ? input.status : 'unread';
  if ('rating' in input) out.rating = Math.min(5, Math.max(0, int(input.rating, 0)));
  return out;
}

function cleanNote(n) {
  const note = {
    id: isValidId(n?.id) ? n.id : crypto.randomUUID(),
    typeId: str(n?.typeId, 80) || 'main-idea',
    body: str(n?.body, 50000),
    pinned: Boolean(n?.pinned),
    createdAt: str(n?.createdAt, 40) || new Date().toISOString(),
    updatedAt: str(n?.updatedAt, 40) || new Date().toISOString(),
  };
  if (n?.quote) note.quote = str(n.quote, 5000);
  if (Number.isFinite(Number(n?.page)) && Number(n.page) > 0) note.page = Math.round(Number(n.page));
  if (n?.highlight && Array.isArray(n.highlight.rects)) {
    note.highlight = {
      page: Math.max(1, int(n.highlight.page, 1)),
      rects: n.highlight.rects.slice(0, 200).map((r) => ({
        x: Number(r.x) || 0,
        y: Number(r.y) || 0,
        w: Number(r.w) || 0,
        h: Number(r.h) || 0,
      })),
    };
  }
  return note;
}

export async function createStore(dataDir) {
  const libraryFile = path.join(dataDir, 'library.json');
  const papersDir = path.join(dataDir, 'papers');
  await fs.mkdir(papersDir, { recursive: true });

  const loaded = await readJson(libraryFile, null);
  const library = {
    version: 1,
    settings: { ...DEFAULT_SETTINGS, ...(loaded?.settings || {}) },
    noteTypes: loaded?.noteTypes?.length ? loaded.noteTypes : DEFAULT_NOTE_TYPES,
    groups: loaded?.groups || [],
    links: loaded?.links || [],
    papers: loaded?.papers || [],
  };

  // Serialise writes so two quick saves can never interleave.
  let writeChain = Promise.resolve();
  const queue = (fn) => (writeChain = writeChain.then(fn, fn));
  const saveLibrary = () => queue(() => writeAtomic(libraryFile, JSON.stringify(library, null, 2)));
  if (!loaded) await saveLibrary();

  const paperDir = (id) => path.join(papersDir, id);
  const findPaper = (id) => library.papers.find((p) => p.id === id);

  async function getNotes(id) {
    const data = await readJson(path.join(paperDir(id), 'notes.json'), { notes: [] });
    return Array.isArray(data.notes) ? data.notes : [];
  }

  async function writeMarkdown(id) {
    const paper = findPaper(id);
    if (!paper) return;
    const notes = await getNotes(id);
    await writeAtomic(path.join(paperDir(id), 'notes.md'), paperToMarkdown(paper, notes, library));
  }

  return {
    dataDir,
    getLibrary: () => library,

    async createPaper(input) {
      const fields = cleanPaperFields(
        { title: 'Untitled paper', authors: '', year: new Date().getFullYear(), venue: '', url: '', summary: '', tags: [], status: 'unread', rating: 0, ...input },
      );
      let id;
      do {
        id = `${fields.year}-${slugify(fields.title)}-${crypto.randomBytes(2).toString('hex')}`;
      } while (findPaper(id));
      const now = new Date().toISOString();
      const paper = { id, ...fields, hasPdf: false, pdfName: '', noteCounts: {}, addedAt: now, updatedAt: now };
      library.papers.push(paper);
      await fs.mkdir(paperDir(id), { recursive: true });
      await saveLibrary();
      await queue(() => writeMarkdown(id));
      return paper;
    },

    async updatePaper(id, patch) {
      const paper = findPaper(id);
      if (!paper) return null;
      Object.assign(paper, cleanPaperFields(patch), { updatedAt: new Date().toISOString() });
      await saveLibrary();
      await queue(() => writeMarkdown(id));
      return paper;
    },

    async deletePaper(id) {
      const paper = findPaper(id);
      if (!paper) return false;
      library.papers = library.papers.filter((p) => p.id !== id);
      library.links = library.links.filter((l) => l.from !== id && l.to !== id);
      for (const g of library.groups) g.paperIds = (g.paperIds || []).filter((pid) => pid !== id);
      await saveLibrary();
      if (existsSync(paperDir(id))) {
        const trash = path.join(dataDir, '.trash', `${id}-${Date.now()}`);
        await fs.mkdir(path.dirname(trash), { recursive: true });
        await fs.rename(paperDir(id), trash);
        await writeAtomic(path.join(trash, 'paper-record.json'), JSON.stringify(paper, null, 2));
      }
      return true;
    },

    pdfPath: (id) => path.join(paperDir(id), 'paper.pdf'),

    async savePdf(id, buffer, originalName) {
      const paper = findPaper(id);
      if (!paper) return null;
      await writeAtomic(path.join(paperDir(id), 'paper.pdf'), buffer);
      paper.hasPdf = true;
      paper.pdfName = str(originalName, 300);
      paper.pdfVersion = Date.now(); // lets the viewer reload when a PDF is replaced
      paper.updatedAt = new Date().toISOString();
      await saveLibrary();
      return paper;
    },

    getNotes,

    async saveNotes(id, rawNotes) {
      const paper = findPaper(id);
      if (!paper) return null;
      const notes = (Array.isArray(rawNotes) ? rawNotes : []).slice(0, 5000).map(cleanNote);
      const counts = {};
      for (const n of notes) counts[n.typeId] = (counts[n.typeId] || 0) + 1;
      paper.noteCounts = counts;
      paper.updatedAt = new Date().toISOString();
      await queue(() =>
        writeAtomic(path.join(paperDir(id), 'notes.json'), JSON.stringify({ paperId: id, notes }, null, 2)),
      );
      await saveLibrary();
      await queue(() => writeMarkdown(id));
      return { notes, paper };
    },

    async setCollection(name, items) {
      if (!Array.isArray(items)) throw new Error(`${name} must be a list`);
      if (name === 'groups') {
        const known = new Set(library.papers.map((p) => p.id));
        library.groups = items.slice(0, 500).map((g) => ({
          id: isValidId(g.id) ? g.id : crypto.randomUUID(),
          name: str(g.name, 120).trim() || 'Untitled trail',
          color: /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : '#2E9BFF',
          hidden: Boolean(g.hidden),
          paperIds: [...new Set((Array.isArray(g.paperIds) ? g.paperIds : []).filter((pid) => known.has(pid)))],
        }));
      } else if (name === 'links') {
        const known = new Set(library.papers.map((p) => p.id));
        library.links = items
          .slice(0, 5000)
          .filter((l) => known.has(l.from) && known.has(l.to) && l.from !== l.to)
          .map((l) => ({
            id: isValidId(l.id) ? l.id : crypto.randomUUID(),
            from: l.from,
            to: l.to,
            relation: str(l.relation, 80).trim() || 'related to',
          }));
      } else if (name === 'noteTypes') {
        library.noteTypes = items.slice(0, 60).map((t) => ({
          id: isValidId(t.id) ? t.id : crypto.randomUUID(),
          name: str(t.name, 60).trim() || 'Untitled',
          color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#2E9BFF',
          icon: str(t.icon, 40) || 'sticky-note',
        }));
      } else {
        throw new Error(`Unknown collection: ${name}`);
      }
      await saveLibrary();
      // Trail names, links and note-type names all appear in notes.md, so refresh them in the background.
      for (const p of library.papers) queue(() => writeMarkdown(p.id)).catch(() => {});
      return library[name];
    },

    async setSettings(patch) {
      const s = library.settings;
      // Same range a paper's year may take, so a mistyped year can't push every paper off the map.
      const year = (v, fallback) => {
        const y = int(v, fallback);
        return y === null ? null : Math.min(2100, Math.max(1800, y));
      };
      if ('startYear' in patch) s.startYear = patch.startYear === null || patch.startYear === '' ? null : year(patch.startYear, null);
      if ('endYear' in patch) s.endYear = year(patch.endYear, 2027);
      if ('orientation' in patch) s.orientation = patch.orientation === 'rows' ? 'rows' : 'columns';
      if ('showWires' in patch) s.showWires = Boolean(patch.showWires);
      if ('colorBy' in patch) s.colorBy = patch.colorBy === 'status' ? 'status' : 'trail';
      await saveLibrary();
      return s;
    },

    async exportAllMarkdown() {
      const parts = [];
      const sorted = [...library.papers].sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
      for (const p of sorted) parts.push(paperToMarkdown(p, await getNotes(p.id), library));
      return `# Research library\n\nExported ${new Date().toLocaleString()} · ${sorted.length} papers\n\n---\n\n${parts.join('\n\n---\n\n')}`;
    },
  };
}
