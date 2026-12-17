import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, X } from "lucide-react";

import { AUTO, OPTIONS, autoApi, label, pick, useT, useTop } from "./auto";
import { CardSkeleton, CompareBar, VehicleCard } from "./VehicleCard";

const sel = "h-10 w-full rounded-xl border border-border bg-background px-3 text-sm";
const FILTER_KEYS = ["q", "brand", "model", "category", "condition", "fuel_type", "transmission", "body_type", "location", "min_price", "max_price", "min_year", "max_km", "min_seats", "warranty", "inspected", "partner"];

function Select({ k, value, onChange, children, testid }) {
  return <select value={value || ""} onChange={(e) => onChange(k, e.target.value)} className={sel} data-testid={testid || `auto-f-${k}`}>{children}</select>;
}

const F = ({ l, children }) => <label className="block space-y-1"><span className="text-xs font-medium text-muted-foreground">{l}</span>{children}</label>;

function Filters({ p, set, tax }) {
  const { fr, t } = useT();
  const models = useMemo(() => tax.brands.find((b) => b.slug === p.brand)?.models || [], [tax.brands, p.brand]);
  const opt = (group) => Object.keys(OPTIONS[group]).map((k) => <option key={k} value={k}>{label(fr, group, k)}</option>);
  const any = <option value="">{t("Tous", "Any")}</option>;
  return (
    <div className="space-y-4" data-testid="auto-filters">
      <F l={t("Marque", "Brand")}><Select k="brand" value={p.brand} onChange={(k, v) => set({ brand: v, model: "" })}>{any}{tax.brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</Select></F>
      {models.length ? <F l={t("Modèle", "Model")}><Select k="model" value={p.model} onChange={(k, v) => set({ [k]: v })}>{any}{models.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}</Select></F> : null}
      <F l={t("Catégorie", "Category")}><Select k="category" value={p.category} onChange={(k, v) => set({ [k]: v })}>{any}{tax.categories.map((c) => <option key={c.slug} value={c.slug}>{pick(fr, c, "name")}</option>)}</Select></F>
      <F l={t("État", "Condition")}><Select k="condition" value={p.condition} onChange={(k, v) => set({ [k]: v })}>{any}{opt("condition")}</Select></F>
      <F l={t("Commune", "Area")}><Select k="location" value={p.location} onChange={(k, v) => set({ [k]: v })}>{any}{tax.locations.filter((l) => l.level === "commune").map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}</Select></F>
      <div className="grid grid-cols-2 gap-2">
        <F l={t("Prix min (FCFA)", "Min price (FCFA)")}><input type="number" min="0" value={p.min_price || ""} onChange={(e) => set({ min_price: e.target.value })} className={sel} data-testid="auto-f-min_price" /></F>
        <F l={t("Prix max (FCFA)", "Max price (FCFA)")}><input type="number" min="0" value={p.max_price || ""} onChange={(e) => set({ max_price: e.target.value })} className={sel} data-testid="auto-f-max_price" /></F>
      </div>
      <F l={t("Carburant", "Fuel")}><Select k="fuel_type" value={p.fuel_type} onChange={(k, v) => set({ [k]: v })}>{any}{opt("fuel_type")}</Select></F>
      <F l={t("Boîte", "Transmission")}><Select k="transmission" value={p.transmission} onChange={(k, v) => set({ [k]: v })}>{any}{opt("transmission")}</Select></F>
      <F l={t("Carrosserie", "Body type")}><Select k="body_type" value={p.body_type} onChange={(k, v) => set({ [k]: v })}>{any}{opt("body_type")}</Select></F>
      <div className="grid grid-cols-2 gap-2">
        <F l={t("Année min", "Min year")}><input type="number" min="1980" max="2030" value={p.min_year || ""} onChange={(e) => set({ min_year: e.target.value })} className={sel} data-testid="auto-f-min_year" /></F>
        <F l={t("Km max", "Max km")}><input type="number" min="0" value={p.max_km || ""} onChange={(e) => set({ max_km: e.target.value })} className={sel} data-testid="auto-f-max_km" /></F>
      </div>
      <F l={t("Places min", "Min seats")}><Select k="min_seats" value={p.min_seats} onChange={(k, v) => set({ [k]: v })}>{any}{[2, 4, 5, 7, 9].map((n) => <option key={n} value={n}>{n}+</option>)}</Select></F>
      {[["warranty", t("Sous garantie", "Under warranty")], ["inspected", t("Rapport d'inspection", "Inspection report")]].map(([k, l]) => (
        <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p[k] === "true"} onChange={(e) => set({ [k]: e.target.checked ? "true" : "" })} data-testid={`auto-f-${k}`} />{l}</label>))}
    </div>
  );
}

export default function AutoSearch() {
  const { t } = useT();
  const [sp, setSp] = useSearchParams();
  const p = Object.fromEntries(sp.entries());
  const [tax, setTax] = useState({ brands: [], categories: [], locations: [] });
  const [res, setRes] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(p.q || "");
  const [open, setOpen] = useState(false);
  useTop("search");
  const key = sp.toString();
  useEffect(() => { Promise.all([autoApi.brands(), autoApi.categories(), autoApi.locations()]).then(([brands, categories, locations]) => setTax({ brands, categories, locations })).catch(() => {}); }, []);
  useEffect(() => {
    let live = true;
    setRes((r) => (page === 1 ? null : r));
    autoApi.vehicles({ ...Object.fromEntries(new URLSearchParams(key)), page, page_size: 24 })
      .then((d) => live && setRes((r) => (page === 1 || !r ? d : { ...d, items: [...r.items, ...d.items] })))
      .catch(() => live && setRes({ items: [], total: 0 }));
    return () => { live = false; };
  }, [key, page]);
  const set = (patch) => {
    const next = { ...p, ...patch };
    Object.keys(next).forEach((k) => (next[k] === "" || next[k] == null) && delete next[k]);
    setPage(1);
    setSp(next);
  };
  const active = FILTER_KEYS.filter((k) => p[k] && k !== "q").length;
  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6" data-testid="auto-search">
      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={(e) => { e.preventDefault(); set({ q }); }} className="flex min-w-[260px] flex-1 items-center gap-2 rounded-full border border-border px-4">
          <Search size={17} className="text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Marque, modèle, commune…", "Brand, model, area…")} className="h-11 flex-1 bg-transparent text-sm outline-none" data-testid="auto-search-input" />
          {q ? <button type="button" onClick={() => { setQ(""); set({ q: "" }); }} data-testid="auto-search-clear"><X size={16} /></button> : null}
        </form>
        <select value={p.sort || "latest"} onChange={(e) => set({ sort: e.target.value })} className="h-11 rounded-full border border-border bg-background px-4 text-sm" data-testid="auto-sort">
          {[["latest", t("Plus récents", "Latest")], ["price_asc", t("Prix croissant", "Price low to high")], ["price_desc", t("Prix décroissant", "Price high to low")], ["mileage", t("Kilométrage le plus bas", "Lowest mileage")], ["year", t("Année la plus récente", "Newest year")]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button onClick={() => setOpen(!open)} className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 text-sm lg:hidden" data-testid="auto-filters-toggle"><SlidersHorizontal size={16} />{t("Filtres", "Filters")}{active ? ` (${active})` : ""}</button>
        {active || p.q || p.sort ? <button onClick={() => { setQ(""); setPage(1); setSp({}); }} className="text-sm font-semibold" style={{ color: AUTO }} data-testid="auto-filters-reset">{t("Réinitialiser", "Reset filters")}</button> : null}
      </div>
      <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className={`${open ? "block" : "hidden"} lg:block`}><Filters p={p} set={set} tax={tax} /></aside>
        <div>
          <div className="mb-4 text-sm text-muted-foreground" data-testid="auto-results-count">{res ? t(`${res.total} véhicule(s)`, `${res.total} vehicle(s)`) : "…"}</div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{!res ? [0, 1, 2, 3, 4, 5].map((i) => <CardSkeleton key={i} />) : res.items.map((v) => <VehicleCard key={v.id} v={v} />)}</div>
          {res && !res.items.length ? <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="auto-results-empty">{t("Aucun véhicule ne correspond. Essayez d'élargir vos filtres.", "No vehicles match. Try widening your filters.")}</div> : null}
          {res && res.items.length < res.total ? <button onClick={() => setPage(page + 1)} className="mx-auto mt-8 block rounded-full border border-border px-6 py-3 text-sm font-semibold" data-testid="auto-load-more">{t("Voir plus", "Load more")}</button> : null}
        </div>
      </div>
      <CompareBar />
    </div>
  );
}
