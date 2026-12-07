import { useSyncExternalStore } from 'react';

// Tiny hash router: "#/" is the map, "#/paper/<id>" opens a paper.
export type Route = { name: 'map' } | { name: 'paper'; id: string };

function parse(hash: string): Route {
  const m = /^#\/paper\/([a-z0-9-]+)/.exec(hash);
  return m ? { name: 'paper', id: m[1] } : { name: 'map' };
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parse(hash);
}

export const openPaper = (id: string) => {
  window.location.hash = `#/paper/${id}`;
};
export const openMap = () => {
  window.location.hash = '#/';
};
