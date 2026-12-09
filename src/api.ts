import type { Group, Library, Link, NewPaper, Note, NoteType, Paper, Settings } from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error('Can’t reach the Paper Island server. Is “npm start” still running in your terminal?');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  library: () => request<Library>('/api/library'),
  settings: (patch: Partial<Settings>) => request<Settings>('/api/settings', json('PUT', patch)),
  groups: (groups: Group[]) => request<Group[]>('/api/groups', json('PUT', groups)),
  links: (links: Link[]) => request<Link[]>('/api/links', json('PUT', links)),
  noteTypes: (types: NoteType[]) => request<NoteType[]>('/api/noteTypes', json('PUT', types)),
  createPaper: (paper: NewPaper) => request<Paper>('/api/papers', json('POST', paper)),
  updatePaper: (id: string, patch: Partial<Paper>) => request<Paper>(`/api/papers/${id}`, json('PATCH', patch)),
  deletePaper: (id: string) => request<{ ok: true }>(`/api/papers/${id}`, { method: 'DELETE' }),
  uploadPdf: (id: string, file: File) =>
    request<Paper>(`/api/papers/${id}/pdf`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf', 'X-File-Name': encodeURIComponent(file.name) },
      body: file,
    }),
  notes: (id: string) => request<{ notes: Note[] }>(`/api/papers/${id}/notes`),
  saveNotes: (id: string, notes: Note[]) =>
    request<{ notes: Note[]; paper: Paper }>(`/api/papers/${id}/notes`, json('PUT', { notes })),
  pdfUrl: (id: string, version: string) => `/api/papers/${id}/pdf?v=${encodeURIComponent(version)}`,
  exportUrl: (id: string) => `/api/papers/${id}/export.md`,
};
