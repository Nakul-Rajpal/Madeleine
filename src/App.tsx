import { useEffect, useState } from 'react';
import { FileUp, RotateCw } from 'lucide-react';
import { useStore } from './store';
import { useRoute } from './lib/route';
import { MapView } from './components/MapView';
import { PaperView } from './components/PaperView';
import { AddPaperDialog } from './components/AddPaperDialog';
import { Logo, Sky, Toasts } from './components/Chrome';

export function App() {
  const status = useStore((s) => s.status);
  const error = useStore((s) => s.error);
  const load = useStore((s) => s.load);
  const route = useRoute();

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const paper = route.name === 'paper' ? useStore.getState().library.papers.find((p) => p.id === route.id) : null;
    document.title = paper ? `${paper.title} · Paper Island` : 'Paper Island';
  }, [route, status]);

  if (status !== 'ready') {
    return (
      <div className="splash">
        <Sky />
        <div className="splash__card board">
          <Logo size={72} />
          {status === 'loading' ? (
            <p>Sailing to your island…</p>
          ) : (
            <>
              <h1>Can’t reach the island</h1>
              <p>{error}</p>
              <button className="btn btn--sun" onClick={load}>
                <RotateCw size={18} strokeWidth={2.8} /> Try again
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <Sky />
      <MapView hidden={route.name === 'paper'} />
      {route.name === 'paper' && <PaperView key={route.id} id={route.id} />}
      <AddPaperDialog />
      <GlobalDrop enabled={route.name === 'map'} />
      <Toasts />
    </>
  );
}

/** Drag PDFs anywhere onto the map to add them. Elsewhere, stray drops are swallowed
 *  so the browser never navigates away from your notes to open the file. */
function GlobalDrop({ enabled }: { enabled: boolean }) {
  const setUi = useStore((s) => s.setUi);
  const [over, setOver] = useState(false);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!enabled || !hasFiles(e) || useStore.getState().adding) return;
      depth++;
      setOver(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overFn = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      if (!enabled || useStore.getState().adding) return; // paper view / open dialog handle their own drops
      setUi({ adding: { files: [...(e.dataTransfer?.files ?? [])] } });
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', overFn);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', overFn);
      window.removeEventListener('drop', drop);
    };
  }, [enabled, setUi]);

  if (!over) return null;
  return (
    <div className="drop-overlay">
      <div className="drop-overlay__card">
        <FileUp size={40} strokeWidth={2.2} color="#2E9BFF" />
        Drop to plant on the island
      </div>
    </div>
  );
}
