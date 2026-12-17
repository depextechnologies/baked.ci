import React, { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { BadgeCheck, Clock, Globe, Mail, MapPin, MessageCircle, Phone } from "lucide-react";

import { AUTO, autoApi, img, label, pick, useT, useTop } from "./auto";
import { CompareBar, VehicleCard } from "./VehicleCard";

const sel = "h-10 rounded-full border border-border bg-background px-4 text-sm";

function PartnerRow({ p }) {
  const { fr, t } = useT();
  return (
    <Link to={`/auto/dealers/${p.slug}`} className="flex gap-4 rounded-2xl border border-border p-5 transition-colors hover:border-[#FF4C52]" data-testid={`auto-dealer-${p.slug}`}>
      {p.logo ? <img src={img(p.logo)} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white" style={{ background: AUTO }}>{p.display_name[0]}</span>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 font-semibold">{p.display_name}{p.is_verified ? <BadgeCheck size={15} style={{ color: AUTO }} /> : null}{p.is_sample ? <span className="ml-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-semibold text-black">{t("Exemple", "Sample")}</span> : null}</div>
        <div className="text-xs text-muted-foreground">{label(fr, "kind", p.kind)} · {p.address_text}</div>
        <div className="mt-2 line-clamp-2 text-sm text-muted-foreground">{pick(fr, p, "bio")}</div>
        <div className="mt-2 text-xs font-semibold" style={{ color: AUTO }}>{t(`${p.active_listings} véhicule(s) en vente`, `${p.active_listings} vehicle(s) for sale`)}</div>
      </div>
    </Link>
  );
}

export function AutoDealers() {
  const { t } = useT();
  const [sp, setSp] = useSearchParams();
  const p = Object.fromEntries(sp.entries());
  const [rows, setRows] = useState(null);
  const [tax, setTax] = useState({ brands: [], locations: [] });
  const key = sp.toString();
  useEffect(() => { Promise.all([autoApi.brands(), autoApi.locations()]).then(([brands, locations]) => setTax({ brands, locations })).catch(() => {}); }, []);
  useEffect(() => { setRows(null); autoApi.dealers(Object.fromEntries(new URLSearchParams(key))).then(setRows).catch(() => setRows([])); }, [key]);
  const set = (k, v) => { const n = { ...p, [k]: v }; if (!v) delete n[k]; setSp(n); };
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6" data-testid="auto-dealers">
      <h1 className="text-3xl font-extrabold sm:text-4xl">{t("Concessionnaires et courtiers", "Dealers and brokers")}</h1>
      <p className="mt-2 text-muted-foreground">{t("Professionnels de l'automobile approuvés par BAKED à Abidjan.", "Automotive professionals approved by BAKED in Abidjan.")}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <select value={p.kind || ""} onChange={(e) => set("kind", e.target.value)} className={sel} data-testid="auto-dealers-kind"><option value="">{t("Tous les types", "All types")}</option><option value="dealer">{t("Concessionnaires", "Dealerships")}</option><option value="broker">{t("Courtiers indépendants", "Independent brokers")}</option></select>
        <select value={p.location || ""} onChange={(e) => set("location", e.target.value)} className={sel} data-testid="auto-dealers-location"><option value="">{t("Toutes les communes", "All areas")}</option>{tax.locations.filter((l) => l.level === "commune").map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}</select>
        <select value={p.brand || ""} onChange={(e) => set("brand", e.target.value)} className={sel} data-testid="auto-dealers-brand"><option value="">{t("Toutes les marques", "All brands")}</option>{tax.brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>
        <select value={p.specialization || ""} onChange={(e) => set("specialization", e.target.value)} className={sel} data-testid="auto-dealers-spec"><option value="">{t("Neuf et occasion", "New and used")}</option><option value="new">{t("Neuf", "New")}</option><option value="used">{t("Occasion", "Used")}</option></select>
        <label className="inline-flex items-center gap-2 px-2 text-sm"><input type="checkbox" checked={p.verified === "true"} onChange={(e) => set("verified", e.target.checked ? "true" : "")} data-testid="auto-dealers-verified" />{t("Vérifiés uniquement", "Verified only")}</label>
      </div>
      <div className="mt-6 grid gap-3 md:grid-cols-2">{!rows ? [0, 1].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-muted" />) : rows.map((r) => <PartnerRow key={r.slug} p={r} />)}</div>
      {rows && !rows.length ? <div className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="auto-dealers-empty">{t("Aucun professionnel ne correspond.", "No professionals match.")}</div> : null}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border p-6" data-testid="auto-dealers-join">
        <div><div className="font-semibold">{t("Vous êtes concessionnaire ou courtier ?", "Are you a dealership or broker?")}</div><div className="text-sm text-muted-foreground">{t("Publiez votre stock sur bAUTO et recevez des acheteurs par appel et WhatsApp.", "List your stock on bAUTO and get buyers by call and WhatsApp.")}</div></div>
        <Link to="/auto/partner/register" className="rounded-full px-5 py-2.5 text-sm font-semibold text-white" style={{ background: "#FF4C52" }} data-testid="auto-dealers-join-btn">{t("Devenir partenaire", "Become a partner")}</Link>
      </div>
    </div>
  );
}

export function AutoDealer() {
  const { slug } = useParams();
  const { fr, t } = useT();
  const [p, setP] = useState(null);
  const [err, setErr] = useState(false);
  useTop(slug);
  const [cats, setCats] = useState([]);
  useEffect(() => { autoApi.dealer(slug).then(setP).catch(() => setErr(true)); }, [slug]);
  useEffect(() => { autoApi.categories().then(setCats).catch(() => {}); }, []);
  if (err) return <div className="py-24 text-center text-muted-foreground" data-testid="auto-dealer-404">{t("Professionnel introuvable", "Professional not found")}</div>;
  if (!p) return <div className="mx-auto max-w-6xl px-6 py-10"><div className="h-48 animate-pulse rounded-2xl bg-muted" /></div>;
  const wa = p.whatsapp ? `https://wa.me/${p.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(fr ? "Bonjour, je vous contacte depuis bAUTO." : "Hello, I'm contacting you from bAUTO.")}` : null;
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6" data-testid="auto-dealer">
      <div className="relative overflow-hidden rounded-2xl bg-neutral-900 text-white">
        {p.cover ? <img src={img(p.cover, 1600)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" /> : null}
        <div className="relative p-6 sm:p-10">
          {p.logo ? <img src={img(p.logo)} alt="" className="mb-4 h-16 w-16 rounded-2xl bg-white object-cover" data-testid="auto-dealer-logo" /> : null}
          <div className="flex items-center gap-2 text-3xl font-extrabold" data-testid="auto-dealer-name">{p.display_name}{p.is_verified ? <BadgeCheck size={24} style={{ color: AUTO }} /> : null}</div>
          <div className="mt-1 text-sm text-white/75">{label(fr, "kind", p.kind)}{p.is_verified ? ` · ${t("Vérifié par BAKED", "Verified by BAKED")}` : ""}</div>
          <div className="mt-5 flex flex-wrap gap-2">
            {wa ? <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold" data-testid="auto-dealer-whatsapp"><MessageCircle size={16} />WhatsApp</a> : null}
            {p.phone ? <a href={`tel:${p.phone}`} className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold" style={{ background: AUTO }} data-testid="auto-dealer-call"><Phone size={16} />{t("Appeler", "Call")}</a> : null}
            {p.accepts_requests ? <>
              <Link to={`/auto/sell?partner=${p.slug}`} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black" data-testid="auto-dealer-sell">{t("Vendre mon véhicule via ce partenaire", "Sell my vehicle through this partner")}</Link>
              <Link to={`/auto/trade-in?partner=${p.slug}`} className="inline-flex items-center gap-2 rounded-full border border-white/40 px-5 py-2.5 text-sm font-semibold" data-testid="auto-dealer-tradein">{t("Reprise", "Trade-in")}</Link>
              <Link to={`/auto/sell?partner=${p.slug}&contact=callback`} className="inline-flex items-center gap-2 rounded-full border border-white/40 px-5 py-2.5 text-sm font-semibold" data-testid="auto-dealer-callback">{t("Être rappelé", "Request a callback")}</Link>
            </> : <Link to="/auto/sell?start=1" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black" data-testid="auto-dealer-sell-baked">{t("Vendre via BAKED", "Sell through BAKED")}</Link>}
          </div>
        </div>
      </div>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div>
          <p className="text-sm leading-relaxed text-muted-foreground">{pick(fr, p, "bio")}</p>
          <h2 className="mb-4 mt-8 text-xl font-bold">{t(`Véhicules en vente (${p.active_listings})`, `Vehicles for sale (${p.active_listings})`)}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{p.vehicles.length ? p.vehicles.map((v) => <VehicleCard key={v.id} v={v} />) : <p className="text-sm text-muted-foreground" data-testid="auto-dealer-no-vehicles">{t("Aucun véhicule en vente pour le moment.", "No vehicles for sale right now.")}</p>}</div>
        </div>
        <aside className="space-y-3 rounded-2xl border border-border p-5 text-sm lg:self-start" data-testid="auto-dealer-info">
          {p.address_text ? <div className="flex gap-2"><MapPin size={16} className="shrink-0" />{p.address_text}</div> : null}
          {p.business_hours ? <div className="flex gap-2"><Clock size={16} className="shrink-0" />{p.business_hours}</div> : null}
          {p.email ? <div className="flex gap-2 break-all"><Mail size={16} className="shrink-0" />{p.email}</div> : null}
          {p.website ? <a href={p.website} target="_blank" rel="noreferrer" className="flex gap-2"><Globe size={16} />{p.website}</a> : null}
          {p.brands.length ? <div><div className="mb-1 text-xs font-medium text-muted-foreground">{t("Marques", "Brands")}</div><div className="flex flex-wrap gap-1.5">{p.brands.map((b) => <span key={b} className="rounded-full bg-muted px-2.5 py-1 text-xs capitalize">{b.replace(/-/g, " ")}</span>)}</div></div> : null}
          {p.categories.length ? <div data-testid="auto-dealer-categories"><div className="mb-1 text-xs font-medium text-muted-foreground">{t("Catégories", "Categories")}</div><div className="flex flex-wrap gap-1.5">{p.categories.map((c) => { const x = cats.find((k) => k.slug === c); return <span key={c} className="rounded-full bg-muted px-2.5 py-1 text-xs">{x ? pick(fr, x, "name") : c}</span>; })}</div></div> : null}
          {p.service_areas.length ? <div><div className="mb-1 text-xs font-medium text-muted-foreground">{t("Zones desservies", "Service areas")}</div><div className="flex flex-wrap gap-1.5">{p.service_areas.map((a) => <span key={a} className="rounded-full bg-muted px-2.5 py-1 text-xs capitalize">{a.replace(/-/g, " ")}</span>)}</div></div> : null}
        </aside>
      </div>
      <CompareBar />
    </div>
  );
}
