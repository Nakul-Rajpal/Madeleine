// Paper Island local server.
// Serves the app and a small JSON API that reads and writes your data/ folder.
// It only listens on your own computer (127.0.0.1) unless you set HOST yourself.

import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, isValidId } from './store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3737;
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = path.resolve(root, process.env.DATA_DIR || 'data');
const isProd = process.argv.includes('--production') || process.env.NODE_ENV === 'production';

const store = await createStore(DATA_DIR);
const app = express();
app.disable('x-powered-by');

// ---------- API ----------
const api = express.Router();
api.use(express.json({ limit: '25mb' }));

// Wrap async handlers so errors become a JSON 500 instead of crashing the server.
const route = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Something went wrong' });
  }
};
const withPaper = (fn) =>
  route(async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id) || !store.getLibrary().papers.some((p) => p.id === id)) {
      return res.status(404).json({ error: 'Paper not found' });
    }
    await fn(req, res, id);
  });

api.get('/library', (_req, res) => res.json(store.getLibrary()));

api.put('/settings', route(async (req, res) => res.json(await store.setSettings(req.body || {}))));

for (const name of ['groups', 'links', 'noteTypes']) {
  api.put(`/${name}`, route(async (req, res) => res.json(await store.setCollection(name, req.body))));
}

api.post('/papers', route(async (req, res) => res.status(201).json(await store.createPaper(req.body || {}))));

api.patch('/papers/:id', withPaper(async (req, res, id) => res.json(await store.updatePaper(id, req.body || {}))));

api.delete('/papers/:id', withPaper(async (_req, res, id) => {
  await store.deletePaper(id);
  res.json({ ok: true });
}));

api.put(
  '/papers/:id/pdf',
  express.raw({ type: 'application/pdf', limit: '300mb' }),
  withPaper(async (req, res, id) => {
    if (!Buffer.isBuffer(req.body) || req.body.subarray(0, 5).toString() !== '%PDF-') {
      return res.status(400).json({ error: 'That file does not look like a PDF.' });
    }
    const raw = String(req.get('x-file-name') || 'paper.pdf');
    let name = raw;
    try {
      name = decodeURIComponent(raw);
    } catch {
      // not valid percent-encoding: keep the name as sent
    }
    res.json(await store.savePdf(id, req.body, name));
  }),
);

api.get('/papers/:id/pdf', withPaper(async (_req, res, id) => {
  const file = store.pdfPath(id);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'No PDF attached yet' });
  res.type('application/pdf');
  res.set('Cache-Control', 'no-cache');
  res.sendFile(file);
}));

api.get('/papers/:id/notes', withPaper(async (_req, res, id) => res.json({ notes: await store.getNotes(id) })));

api.put('/papers/:id/notes', withPaper(async (req, res, id) => res.json(await store.saveNotes(id, req.body?.notes))));

api.get('/papers/:id/export.md', withPaper(async (_req, res, id) => {
  const file = path.join(DATA_DIR, 'papers', id, 'notes.md');
  res.type('text/markdown; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${id}.md"`);
  res.send(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
}));

api.get('/export.md', route(async (_req, res) => {
  res.type('text/markdown; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="research-library.md"');
  res.send(await store.exportAllMarkdown());
}));

api.use((_req, res) => res.status(404).json({ error: 'Unknown API route' }));
app.use('/api', api);

// ---------- App ----------
const server = http.createServer(app);

if (isProd) {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('No build found. Run `npm run build` first, or just use `npm start`.');
    process.exit(1);
  }
  app.use(express.static(dist));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    appType: 'spa',
    server: { middlewareMode: true, ws: { server } },
  });
  app.use(vite.middlewares);
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${PORT} is already in use. Try:  PORT=4000 npm start\n`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n  🏝️  Paper Island is open at  ${url}`);
  console.log(`  📁  Your data folder:          ${DATA_DIR}`);
  console.log(`\n  Press Ctrl+C to stop.\n`);
});
