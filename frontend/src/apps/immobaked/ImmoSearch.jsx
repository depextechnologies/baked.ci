import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { List, Loader2, Map as MapIcon, Search, SlidersHorizontal, X } from "lucide-react";

import { IMMO, immoApi, pick, useT } from "./immo";
import { CardSkeleton, PropertyCard } from "./PropertyCard";
import { ImmoMapsProvider, ImmoResultsMap } from "./ImmoMap";
import { LocationSearch, RadiusPicker } from "./LocationSearch";

const PAGE = 18;
const FILTER_KEYS = ["transaction", "category", "location", "min_price", "max_price", "bedrooms", "furnished"];

const Pill = ({ active, children, ...rest }) => (
  <button type="button" {...rest} className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition-colors ${active ? "border-transparent text-white" : "border-border text-foreground hover:bg-muted"}`} style={active ? { background: IMMO } : undefined}>{children}</button>
);

function Filters({ params, set, tax }) {
  const { fr, t } = useT();
  const communes = tax.locations.filter((l) => l.level === "commune");
  const inp = "h-10 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-[#A659FF]";
  return (
    <div className="space-y-6" data-testid="immo-filters">
      <Group label={t("Transaction", "Transaction")}>
        {[["", t("Tout", "All")], ["rent", t("Louer", "Rent")], ["sale", t("Acheter", "Buy")]].map(([k, l]) => <Pill key={k || "all"} active={(params.transaction || "") === k} onClick={() => set({ transaction: k })} data-testid={`immo-f-tx-${k || "all"}`}>{l}</Pill>)}
      </Group>
      <Group label={t("Type de bien", "Property type")}>
        {tax.categories.map((c) => <Pill key={c.slug} active={params.category === c.slug} onClick={() => set({ category: params.category === c.slug ? "" : c.slug })} data-testid={`immo-f-cat-${c.slug}`}>{pick(fr, c, "name")}</Pill>)}
      </Group>
      <Group label={t("Commune", "Commune")}>
        <select className={inp} value={params.location || ""} onChange={(e) => set({ location: e.target.value })} data-testid="immo-f-location">
          <option value="">{t("Toutes les communes", "All communes")}</option>
          {communes.map((c) => (
            <optgroup key={c.slug} label={c.name}>
              <option value={c.slug}>{c.name}</option>
              {tax.locations.filter((n) => n.parent_id === c.id).map((n) => <option key={n.slug} value={n.slug}>{n.name}</option>)}
            </optgroup>
          ))}
        </select>
      </Group>
      <Group label={t("Budget (F CFA)", "Budget (F CFA)")}>
        <div className="grid w-full grid-cols-2 gap-2">
          <input type="number" min={0} placeholder="Min" className={inp} key={`min-${params.min_price || ""}`} defaultValue={params.min_price || ""} onBlur={(e) => set({ min_price: e.target.value })} data-testid="immo-f-min" />
          <input type="number" min={0} placeholder="Max" className={inp} key={`max-${params.max_price || ""}`} defaultValue={params.max_price || ""} onBlur={(e) => set({ max_price: e.target.value })} data-testid="immo-f-max" />
        </div>
      </Group>
      <Group label={t("Chambres min.", "Min. bedrooms")}>
        {["", "1", "2", "3", "4"].map((n) => <Pill key={n || "any"} active={(params.bedrooms || "") === n} onClick={() => set({ bedrooms: n })} data-testid={`immo-f-bed-${n || "any"}`}>{n ? `${n}+` : t("Tout", "Any")}</Pill>)}
      </Group>
      <Group label={t("Ameublement", "Furnishing")}>
        {[["", t("Tout", "Any")], ["true", t("Meublé", "Furnished")], ["false", t("Non meublé", "Unfurnished")]].map(([k, l]) => <Pill key={k || "any"} active={(params.furnished || "") === k} onClick={() => set({ furnished: k })} data-testid={`immo-f-furn-${k || "any"}`}>{l}</Pill>)}
      </Group>
    </div>
  );
}

const Group = ({ label, children }) => (
  <div><div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</div><div className="flex flex-wrap gap-2">{children}</div></div>
);

function useResults(params) {
  const [state, setState] = useState({ items: null, total: 0, fallback: false });
  const [loadingMore, setLoadingMore] = useState(false);
  const query = useMemo(() => {
    const out = Object.fromEntries(Object.entries(params).filter(([k, v]) => v !== "" && v != null && k !== "place"));
    if (out.lat && !out.sort) out.sort = "distance";
    return out;
  }, [params]);
  useEffect(() => {
    setState({ items: null, total: 0 });
    immoApi.properties({ ...query, limit: PAGE }).then((d) => setState({ items: d.items, total: d.total, fallback: !!d.nearest_fallback })).catch(() => setState({ items: [], total: 0, fallback: false }));
  }, [query]);
  const more = () => {
    setLoadingMore(true);
    immoApi.properties({ ...query, limit: PAGE, offset: state.items.length })
      .then((d) => setState((s) => ({ ...s, items: [...s.items, ...d.items], total: d.total }))).finally(() => setLoadingMore(false));
  };
  return { ...state, more, loadingMore };
}

export default function ImmoSearch() {
  return <ImmoMapsProvider><SearchPage /></ImmoMapsProvider>;
}

function NearbyBar({ params, set, total, fallback, loaded }) {
  const { t } = useT();
  const place = params.lat ? { lat: Number(params.lat), lng: Number(params.lng), label: params.place || t("Lieu choisi", "Chosen place") } : null;
  const radius = Number(params.radius_km || 5);
  return (
    <div className="mt-3 space-y-3">
      <LocationSearch value={place} onPick={(v) => set(v ? { lat: v.lat.toFixed(6), lng: v.lng.toFixed(6), place: v.label, radius_km: params.radius_km || "5", location: "", sort: "" } : { lat: "", lng: "", place: "", radius_km: "" })} />
      {place ? <RadiusPicker value={radius} onChange={(r) => set({ radius_km: String(r) })} /> : null}
      {place && loaded && fallback && total ? (
        <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm" data-testid="immo-nearest-fallback">
          {t(`Aucun bien à moins de ${radius} km de ${place.label} — voici les plus proches.`, `Nothing within ${radius} km of ${place.label} — showing the closest properties.`)}
        </div>
      ) : null}
    </div>
  );
}

function SearchPage() {
  const { t } = useT();
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => Object.fromEntries(sp.entries()), [sp]);
  const [tax, setTax] = useState({ categories: [], locations: [], amenities: [] });
  const [view, setView] = useState("list");
  const [sheet, setSheet] = useState(false);
  const [q, setQ] = useState(params.q || "");
  const { items, total, fallback, more, loadingMore } = useResults(params);
  useEffect(() => { immoApi.taxonomy().then(setTax).catch(() => {}); }, []);

  const set = (patch) => {
    const next = { ...params, ...patch };
    Object.keys(next).forEach((k) => (next[k] === "" || next[k] == null) && delete next[k]);
    setSp(next, { replace: true });
  };
  const active = FILTER_KEYS.filter((k) => params[k]).length;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-4 sm:px-6 sm:pt-6" data-testid="immo-search">
      <form onSubmit={(e) => { e.preventDefault(); set({ q }); }} className="flex items-center gap-2 rounded-full border border-border bg-card p-1.5 pl-4">
        <Search size={17} className="shrink-0 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Rechercher un bien…", "Search properties…")} className="min-w-0 flex-1 bg-transparent text-sm outline-none" data-testid="immo-search-input" />
        {params.q ? <button type="button" onClick={() => { setQ(""); set({ q: "" }); }} className="p-1 text-muted-foreground" data-testid="immo-search-clear"><X size={15} /></button> : null}
        <button type="submit" className="rounded-full px-4 py-2 text-sm font-semibold text-white" style={{ background: IMMO }} data-testid="immo-search-submit">{t("Rechercher", "Search")}</button>
      </form>

      <NearbyBar params={params} set={set} total={total} fallback={fallback} loaded={!!items} />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="whitespace-nowrap text-sm text-muted-foreground" data-testid="immo-results-count">{!items ? "…" : params.lat && !fallback ? t(`${total} bien${total > 1 ? "s" : ""} à moins de ${params.radius_km || 5} km`, `${total} propert${total === 1 ? "y" : "ies"} within ${params.radius_km || 5} km`) : t(`${total} bien${total > 1 ? "s" : ""}`, `${total} propert${total === 1 ? "y" : "ies"}`)}</div>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <button onClick={() => setSheet(true)} className="relative inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm lg:hidden" data-testid="immo-filters-open"><SlidersHorizontal size={14} />{t("Filtres", "Filters")}{active ? <span className="ml-1 rounded-full px-1.5 text-[11px] font-bold text-white" style={{ background: IMMO }} data-testid="immo-filters-count">{active}</span> : null}</button>
          <select value={params.sort || (params.lat ? "distance" : "newest")} onChange={(e) => set({ sort: e.target.value === (params.lat ? "distance" : "newest") ? "" : e.target.value })} className="h-9 w-[130px] min-w-0 rounded-full border border-border bg-background px-3 text-sm sm:w-auto" data-testid="immo-sort">
            {params.lat ? <option value="distance">{t("Plus proches", "Nearest")}</option> : null}
            <option value="newest">{t("Plus récents", "Newest")}</option>
            <option value="price_asc">{t("Prix croissant", "Price: low to high")}</option>
            <option value="price_desc">{t("Prix décroissant", "Price: high to low")}</option>
            <option value="featured">{t("À la une", "Featured")}</option>
          </select>
          <div className="inline-flex shrink-0 rounded-full border border-border p-0.5">
            {[["list", List], ["map", MapIcon]].map(([k, I]) => <button key={k} onClick={() => setView(k)} className={`rounded-full p-2 ${view === k ? "text-white" : "text-muted-foreground"}`} style={view === k ? { background: IMMO } : undefined} data-testid={`immo-view-${k}`}><I size={15} /></button>)}
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block"><Filters params={params} set={set} tax={tax} />{active ? <button onClick={() => setSp({}, { replace: true })} className="mt-6 text-sm font-semibold" style={{ color: IMMO }} data-testid="immo-filters-reset">{t("Réinitialiser", "Reset filters")}</button> : null}</aside>
        <div className="min-w-0">
          {view === "map" && items ? <ImmoResultsMap items={items} center={params.lat ? { lat: Number(params.lat), lng: Number(params.lng) } : null} /> : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {!items ? [0, 1, 2, 3, 4, 5].map((i) => <CardSkeleton key={i} />) : items.map((p) => <PropertyCard key={p.id} p={p} />)}
            </div>
          )}
          {items && !items.length ? (
            <div className="rounded-2xl border border-dashed border-border p-12 text-center" data-testid="immo-search-empty">
              <div className="text-lg font-semibold">{t("Aucun bien trouvé", "No properties found")}</div>
              <div className="mt-1 text-sm text-muted-foreground">{t("Essayez d'élargir vos filtres.", "Try widening your filters.")}</div>
            </div>
          ) : null}
          {items && items.length < total && view === "list" ? (
            <div className="mt-8 flex justify-center"><button onClick={more} disabled={loadingMore} className="inline-flex items-center gap-2 rounded-full border border-border px-6 py-2.5 text-sm font-semibold" data-testid="immo-load-more">{loadingMore ? <Loader2 size={15} className="animate-spin" /> : null}{t("Voir plus", "Load more")}</button></div>
          ) : null}
        </div>
      </div>

      {sheet ? (
        <div className="fixed inset-0 z-[60] lg:hidden" data-testid="immo-filters-sheet">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSheet(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-background p-5 pb-28">
            <div className="mb-5 flex items-center justify-between"><div className="text-lg font-bold">{t("Filtres", "Filters")}</div><button onClick={() => setSheet(false)} data-testid="immo-filters-close"><X size={20} /></button></div>
            <Filters params={params} set={set} tax={tax} />
            <div className="fixed inset-x-0 bottom-0 flex gap-3 border-t border-border bg-background p-4">
              <button onClick={() => setSp({}, { replace: true })} className="flex-1 rounded-full border border-border py-3 text-sm font-semibold" data-testid="immo-sheet-reset">{t("Réinitialiser", "Reset")}</button>
              <button onClick={() => setSheet(false)} className="flex-1 rounded-full py-3 text-sm font-semibold text-white" style={{ background: IMMO }} data-testid="immo-sheet-apply">{t(`Voir ${total} bien${total > 1 ? "s" : ""}`, `Show ${total} result${total === 1 ? "" : "s"}`)}</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
