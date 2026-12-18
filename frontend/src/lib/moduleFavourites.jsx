import React, { useEffect, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";

// Server-side favourites for bIMMO ("immo") and bAUTO ("auto"); one shared store per module.
const stores = {};
function store(module) {
  if (!stores[module]) {
    const s = { ids: new Set(), loadedFor: null, subs: new Set() };
    s.emit = () => { s.ids = new Set(s.ids); s.subs.forEach((f) => f()); };
    stores[module] = s;
  }
  return stores[module];
}

const fr = () => (localStorage.getItem("baked_language") || "fr").toLowerCase().startsWith("fr");

export function useModuleFavourites(module) {
  const s = store(module);
  const { customer, openLogin } = useAuth() || {};
  const ids = useSyncExternalStore((cb) => { s.subs.add(cb); return () => s.subs.delete(cb); }, () => s.ids);
  useEffect(() => {
    const who = customer?.id || null;
    if (s.loadedFor === who) return;
    s.loadedFor = who;
    if (!who) { s.ids = new Set(); s.emit(); return; }
    api.get(`/${module}/favourites`).then((r) => { s.ids = new Set(r.data.ids); s.emit(); }).catch(() => {});
  }, [customer, module, s]);
  const toggle = async (id) => {
    if (!customer) { openLogin?.(`${window.location.pathname}${window.location.search}`); return; }
    const on = s.ids.has(id);
    on ? s.ids.delete(id) : s.ids.add(id);
    s.emit();
    try { on ? await api.delete(`/${module}/favourites/${id}`) : await api.post(`/${module}/favourites/${id}`); } catch {
      on ? s.ids.add(id) : s.ids.delete(id);
      s.emit();
      toast.error(fr() ? "Impossible de mettre à jour vos favoris" : "Could not update your favourites");
    }
  };
  return { ids, has: (id) => ids.has(id), toggle, count: ids.size };
}

export function FavHeart({ module, id, color, className = "", size = 15, testid }) {
  const fav = useModuleFavourites(module);
  const on = fav.has(id);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? "Remove from favourites" : "Add to favourites"}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); fav.toggle(id); }}
      className={`rounded-full p-2 shadow-sm transition-transform active:scale-90 ${on ? "text-white ring-2 ring-white" : "bg-white/90 text-black"} ${className}`}
      style={on ? { background: color } : undefined} data-testid={testid} data-active={on ? "true" : "false"}>
      <Heart size={size} fill={on ? "currentColor" : "none"} />
    </button>
  );
}
