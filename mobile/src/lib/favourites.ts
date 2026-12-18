import { useCallback, useEffect, useState } from 'react';

import { api } from '@/lib/api';

// Server-side favourites for bIMMO / bAUTO (signed-in customers). One shared store per module.
type Mod = 'immo' | 'auto';
const ids: Record<Mod, string[] | null> = { immo: null, auto: null };
const loading: Record<Mod, Promise<void> | null> = { immo: null, auto: null };
const listeners: Record<Mod, Set<() => void>> = { immo: new Set(), auto: new Set() };
const emit = (m: Mod) => listeners[m].forEach((f) => f());

export const favouritesVersion = (m: Mod) => (ids[m] || []).join(',');

export function useModuleFavourites(m: Mod, isAuthed: boolean) {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners[m].add(l);
    if (isAuthed && ids[m] === null && !loading[m]) {
      loading[m] = api<{ ids: string[] }>(`/${m}/favourites`).then((r) => { ids[m] = r.ids; emit(m); }).catch(() => {}).finally(() => { loading[m] = null; });
    }
    if (!isAuthed) ids[m] = null;
    return () => { listeners[m].delete(l); };
  }, [isAuthed, m]);
  const toggle = useCallback(async (id: string) => {
    const on = (ids[m] || []).includes(id);
    ids[m] = on ? (ids[m] || []).filter((x) => x !== id) : [...(ids[m] || []), id];
    emit(m);
    try { await api(`/${m}/favourites/${id}`, { method: on ? 'DELETE' : 'POST' }); } catch {
      ids[m] = on ? [...(ids[m] || []), id] : (ids[m] || []).filter((x) => x !== id);
      emit(m);
    }
  }, [m]);
  return { has: (id: string) => (ids[m] || []).includes(id), toggle };
}
