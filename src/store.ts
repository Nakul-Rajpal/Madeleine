import { create } from 'zustand';
import { api } from './api';
import type { Group, Library, Link, NewPaper, NoteType, Paper, Settings } from './types';

export type Tool = 'explore' | 'paint' | 'link';

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
  action?: { label: string; run: () => void };
}

interface State {
  status: 'loading' | 'ready' | 'error';
  error: string;
  library: Library;

  // map UI
  tool: Tool;
  activeGroupId: string | null;
  linkFrom: string | null;
  search: string;
  spotlightGroupId: string | null;
  /** Screen point the paper view irises out of (the clicked node). */
  iris: { x: number; y: number } | null;
  /** Add-paper dialog: null = closed. `year` pre-fills papers planted from an empty year. */
  adding: { files: File[]; year?: number } | null;

  toasts: Toast[];

  load: () => Promise<void>;
  createPaper: (meta: NewPaper, file?: File | null) => Promise<Paper | null>;
  updatePaper: (id: string, patch: Partial<Paper>) => Promise<void>;
  replacePaperLocal: (paper: Paper) => void;
  /** Resolves true once the paper is gone; on failure it has already shown an error. */
  deletePaper: (id: string) => Promise<boolean>;
  uploadPdf: (id: string, file: File) => Promise<void>;
  setGroups: (fn: (groups: Group[]) => Group[]) => void;
  setLinks: (fn: (links: Link[]) => Link[]) => void;
  setNoteTypes: (fn: (types: NoteType[]) => NoteType[]) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setUi: (
    patch: Partial<Pick<State, 'tool' | 'activeGroupId' | 'linkFrom' | 'search' | 'spotlightGroupId' | 'iris' | 'adding'>>,
  ) => void;
  toast: (message: string, tone?: Toast['tone'], action?: Toast['action']) => void;
  dismissToast: (id: number) => void;
}

const EMPTY: Library = {
  version: 1,
  settings: { startYear: null, endYear: 2027, orientation: 'columns', showWires: true, colorBy: 'trail' },
  noteTypes: [],
  groups: [],
  links: [],
  papers: [],
};

// Collections are saved shortly after the last change, so rapid clicks become one write.
const timers: Record<string, number> = {};
function persistSoon(key: string, save: () => Promise<unknown>) {
  window.clearTimeout(timers[key]);
  timers[key] = window.setTimeout(() => {
    save().catch((err: Error) => useStore.getState().toast(err.message, 'error'));
  }, 250);
}

let toastId = 0;

export const useStore = create<State>((set, get) => ({
  status: 'loading',
  error: '',
  library: EMPTY,
  tool: 'explore',
  activeGroupId: null,
  linkFrom: null,
  search: '',
  spotlightGroupId: null,
  iris: null,
  adding: null,
  toasts: [],

  async load() {
    try {
      const library = await api.library();
      set({ library, status: 'ready', error: '' });
    } catch (err) {
      set({ status: 'error', error: (err as Error).message });
    }
  },

  async createPaper(meta, file) {
    let paper: Paper;
    try {
      paper = await api.createPaper(meta);
    } catch (err) {
      get().toast((err as Error).message, 'error');
      return null;
    }
    // The paper exists on disk now, so always show it. If its PDF didn't go up, say so
    // rather than leaving a paper the map can't see until the next reload.
    if (file) {
      try {
        paper = await api.uploadPdf(paper.id, file);
      } catch (err) {
        get().toast(`Added “${paper.title}” without its PDF: ${(err as Error).message} Attach it from the paper’s Details tab.`, 'error');
      }
    }
    set((s) => ({ library: { ...s.library, papers: [...s.library.papers, paper] } }));
    return paper;
  },

  async updatePaper(id, patch) {
    set((s) => ({
      library: { ...s.library, papers: s.library.papers.map((p) => (p.id === id ? { ...p, ...patch } : p)) },
    }));
    try {
      const saved = await api.updatePaper(id, patch);
      get().replacePaperLocal(saved);
    } catch (err) {
      get().toast((err as Error).message, 'error');
    }
  },

  replacePaperLocal(paper) {
    set((s) => ({
      library: { ...s.library, papers: s.library.papers.map((p) => (p.id === paper.id ? paper : p)) },
    }));
  },

  async deletePaper(id) {
    try {
      await api.deletePaper(id);
      set((s) => ({
        library: {
          ...s.library,
          papers: s.library.papers.filter((p) => p.id !== id),
          links: s.library.links.filter((l) => l.from !== id && l.to !== id),
          groups: s.library.groups.map((g) => ({ ...g, paperIds: g.paperIds.filter((pid) => pid !== id) })),
        },
      }));
      return true;
    } catch (err) {
      get().toast((err as Error).message, 'error');
      return false;
    }
  },

  async uploadPdf(id, file) {
    try {
      get().replacePaperLocal(await api.uploadPdf(id, file));
      get().toast('PDF attached', 'success');
    } catch (err) {
      get().toast((err as Error).message, 'error');
    }
  },

  setGroups(fn) {
    const groups = fn(get().library.groups);
    set((s) => ({ library: { ...s.library, groups } }));
    persistSoon('groups', () => api.groups(get().library.groups));
  },

  setLinks(fn) {
    const links = fn(get().library.links);
    set((s) => ({ library: { ...s.library, links } }));
    persistSoon('links', () => api.links(get().library.links));
  },

  setNoteTypes(fn) {
    const noteTypes = fn(get().library.noteTypes);
    set((s) => ({ library: { ...s.library, noteTypes } }));
    persistSoon('noteTypes', () => api.noteTypes(get().library.noteTypes));
  },

  setSettings(patch) {
    set((s) => ({ library: { ...s.library, settings: { ...s.library.settings, ...patch } } }));
    persistSoon('settings', () => api.settings(get().library.settings));
  },

  setUi(patch) {
    set(patch);
  },

  toast(message, tone = 'info', action) {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, tone, action }] }));
    window.setTimeout(() => get().dismissToast(id), action ? 7000 : tone === 'error' ? 6000 : 3200);
  },

  dismissToast(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

export const uid = () => crypto.randomUUID();
