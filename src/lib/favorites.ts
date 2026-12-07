import { useSyncExternalStore } from 'react';
import { createLocalStore } from '@/lib/local-store';

// Hotéis favoritos: guardados só neste telemóvel/computador (não precisa de conta).

const EMPTY: string[] = [];

const store = createLocalStore<string[]>('luvconect:favoritos', EMPTY, (raw) =>
  Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(0, 200) : EMPTY,
);

export function useFavorites(): string[] {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

/** Liga ou desliga um favorito. Devolve true se passou a ser favorito. */
export function toggleFavorite(id: string): boolean {
  const current = store.getSnapshot();
  const has = current.includes(id);
  store.set(has ? current.filter((x) => x !== id) : [id, ...current]);
  return !has;
}
