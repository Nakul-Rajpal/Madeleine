export type PaperStatus = 'unread' | 'reading' | 'read';

export interface Paper {
  id: string;
  title: string;
  authors: string;
  year: number;
  venue: string;
  url: string;
  summary: string;
  tags: string[];
  status: PaperStatus;
  rating: number;
  hasPdf: boolean;
  pdfName: string;
  pdfVersion?: number;
  noteCounts: Record<string, number>;
  addedAt: string;
  updatedAt: string;
}

export interface Group {
  id: string;
  name: string;
  color: string;
  hidden: boolean;
  paperIds: string[];
}

export interface Link {
  id: string;
  from: string;
  to: string;
  relation: string;
}

export interface NoteType {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Note {
  id: string;
  typeId: string;
  body: string;
  quote?: string;
  page?: number;
  highlight?: { page: number; rects: Rect[] };
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  startYear: number | null;
  endYear: number;
  orientation: 'columns' | 'rows';
  showWires: boolean;
  colorBy: 'trail' | 'status';
}

export interface Library {
  version: number;
  settings: Settings;
  noteTypes: NoteType[];
  groups: Group[];
  links: Link[];
  papers: Paper[];
}

export type NewPaper = Pick<Paper, 'title' | 'authors' | 'year'> & Partial<Pick<Paper, 'venue' | 'url'>>;
