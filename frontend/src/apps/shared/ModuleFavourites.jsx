import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, Loader2 } from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";
import { useModuleFavourites } from "@/lib/moduleFavourites";
import { VehicleCard } from "@/apps/autobaked/VehicleCard";
import { PropertyCard } from "@/apps/immobaked/PropertyCard";

const CFG = {
  auto: { color: "#FF4C52", Card: ({ x }) => <VehicleCard v={x} />, browse: "/auto/vehicles", fr: ["Mes véhicules favoris", "Aucun véhicule favori. Touchez le cœur sur une annonce pour la retrouver ici.", "Voir les véhicules"], en: ["My favourite vehicles", "No favourite vehicles yet. Tap the heart on a listing to keep it here.", "Browse vehicles"] },
  immo: { color: "#A659FF", Card: ({ x }) => <PropertyCard p={x} />, browse: "/immo/search", fr: ["Mes biens favoris", "Aucun bien favori. Touchez le cœur sur une annonce pour la retrouver ici.", "Voir les biens"], en: ["My favourite properties", "No favourite properties yet. Tap the heart on a listing to keep it here.", "Browse properties"] },
};

export default function ModuleFavourites({ module }) {
  const c = CFG[module];
  const fr = (localStorage.getItem("baked_language") || "fr").toLowerCase().startsWith("fr");
  const [title, empty, browse] = fr ? c.fr : c.en;
  const { customer, openLogin } = useAuth() || {};
  const fav = useModuleFavourites(module);
  const [items, setItems] = useState(null);
  useEffect(() => { if (customer) api.get(`/${module}/favourites`).then((r) => setItems(r.data.items)).catch(() => setItems([])); }, [customer, module]);
  const shown = (items || []).filter((x) => fav.has(x.id));
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6" data-testid={`${module}-favourites-page`}>
      <h1 className="flex items-center gap-3 text-3xl font-extrabold sm:text-4xl"><Heart color={c.color} fill={c.color} />{title}</h1>
      {!customer ? (
        <div className="mt-10 rounded-3xl border border-border p-10 text-center" data-testid={`${module}-favourites-login`}>
          <p className="text-muted-foreground">{fr ? "Connectez-vous pour retrouver vos favoris sur tous vos appareils." : "Sign in to keep your favourites on all your devices."}</p>
          <button onClick={() => openLogin?.(`/${module}/favourites`)} className="mt-5 rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: c.color }} data-testid={`${module}-favourites-login-btn`}>{fr ? "Se connecter" : "Sign in"}</button>
        </div>
      ) : !items ? <Loader2 className="mt-10 animate-spin" /> : shown.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid={`${module}-favourites-empty`}>
          <p>{empty}</p>
          <Link to={c.browse} className="mt-4 inline-block font-semibold" style={{ color: c.color }} data-testid={`${module}-favourites-browse`}>{browse}</Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid={`${module}-favourites-grid`}>{shown.map((x) => <c.Card key={x.id} x={x} />)}</div>
      )}
    </div>
  );
}
