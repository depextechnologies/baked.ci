import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, Calculator, Car, Handshake, Repeat, Search, Store } from "lucide-react";

import { BrandedModuleLabel } from "@/components/layout/BakedLogo";
import { AUTO, autoApi, img, label, pick, recentSlugs, useT, useTop } from "./auto";
import { CardSkeleton, CompareBar, VehicleCard } from "./VehicleCard";

function Banner({ banners }) {
  const { fr, t } = useT();
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (banners.length < 2) return undefined;
    const id = setInterval(() => setI((x) => (x + 1) % banners.length), 6000);
    return () => clearInterval(id);
  }, [banners.length]);
  const b = banners[i];
  const submit = (e) => { e.preventDefault(); nav(`/auto/vehicles?${new URLSearchParams(q.trim() ? { q: q.trim() } : {})}`); };
  return (
    <section className="relative overflow-hidden rounded-2xl bg-neutral-900 lg:min-h-[480px]" data-testid="auto-hero">
      {b ? <img key={b.id} src={img(b.image, 1800)} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-black/10" />
      <div className="relative max-w-2xl px-6 pb-12 pt-10 text-white sm:px-12 sm:pb-16 sm:pt-14">
        <BrandedModuleLabel code="auto" label="AUTO" color={AUTO} height={34} forceTheme="dark" />
        <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-6xl" data-testid="auto-hero-title">{b ? pick(fr, b, "title") : t("Votre prochaine voiture.", "Your next car.")}</h1>
        {b ? <p className="mt-4 text-sm text-white/75 sm:text-base">{pick(fr, b, "subtitle")}</p> : null}
        <form onSubmit={submit} className="mt-7 flex max-w-xl items-center gap-2 rounded-full bg-white p-1.5 pl-5 text-black">
          <Search size={18} className="shrink-0 text-neutral-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Marque, modèle, ex. Toyota RAV4", "Brand, model, e.g. Toyota RAV4")} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" data-testid="auto-hero-search" />
          <button className="rounded-full px-5 py-2.5 text-sm font-semibold text-white" style={{ background: AUTO }} data-testid="auto-hero-search-btn">{t("Rechercher", "Search")}</button>
        </form>
        {b?.cta_url ? <Link to={b.cta_url} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-white/90 hover:text-white" data-testid="auto-hero-cta">{pick(fr, b, "cta")}<ArrowRight size={14} /></Link> : null}
        {banners.length > 1 ? <div className="mt-6 flex gap-1.5">{banners.map((x, k) => <button key={x.id} onClick={() => setI(k)} className="h-1.5 rounded-full transition-all" style={{ width: k === i ? 28 : 10, background: k === i ? AUTO : "rgba(255,255,255,.4)" }} data-testid={`auto-hero-dot-${k}`} />)}</div> : null}
      </div>
    </section>
  );
}

function Actions() {
  const { t } = useT();
  const big = [["/auto/vehicles", Car, t("Acheter un véhicule", "Buy a vehicle"), t("Neuf et occasion, vendeurs vérifiés", "New and used, verified sellers"), "buy"],
    ["/auto/sell", Handshake, t("Vendre mon véhicule", "Sell my vehicle"), t("Un professionnel vérifié s'en occupe", "A verified professional handles it"), "sell"]];
  const small = [["/auto/dealers", Store, t("Concessionnaires & courtiers", "Dealers & brokers"), "dealers"], ["/auto/trade-in", Repeat, t("Reprise de véhicule", "Trade in your vehicle"), "tradein"],
    ["/auto/finance", Calculator, t("Calculer mes mensualités", "Calculate monthly payments"), "finance"]];
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">{big.map(([to, I, a, b, id]) => (
        <Link key={id} to={to} className="group flex items-center gap-4 rounded-2xl border border-border p-5 transition-colors hover:border-[#FF4C52]" data-testid={`auto-action-${id}`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-xl text-white" style={{ background: AUTO }}><I size={22} /></span>
          <div className="flex-1"><div className="font-bold">{a}</div><div className="text-sm text-muted-foreground">{b}</div></div><ArrowRight size={18} className="text-muted-foreground transition-transform group-hover:translate-x-1" />
        </Link>))}</div>
      <div className="grid grid-cols-3 gap-3">{small.map(([to, I, a, id]) => (
        <Link key={id} to={to} className="flex flex-col items-center gap-2 rounded-2xl border border-border p-4 text-center text-xs font-semibold transition-colors hover:bg-muted sm:flex-row sm:text-left sm:text-sm" data-testid={`auto-action-${id}`}>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: `${AUTO}1F` }}><I size={17} color={AUTO} /></span>{a}
        </Link>))}</div>
    </div>
  );
}

function Rail({ title, to, items, testid }) {
  const { t } = useT();
  if (items && !items.length) return null;
  return (
    <section data-testid={testid}>
      <div className="mb-4 flex items-end justify-between"><h2 className="text-xl font-bold sm:text-2xl">{title}</h2>
        {to ? <Link to={to} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: AUTO }}>{t("Voir tout", "See all")}<ArrowRight size={14} /></Link> : null}</div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{!items ? [0, 1, 2, 3].map((i) => <CardSkeleton key={i} />) : items.slice(0, 4).map((v) => <VehicleCard key={v.id} v={v} />)}</div>
    </section>
  );
}

function Categories({ items }) {
  const { fr, t } = useT();
  if (!items.length) return null;
  return (
    <section data-testid="auto-categories">
      <h2 className="mb-4 text-xl font-bold sm:text-2xl">{t("Parcourir par catégorie", "Browse by category")}</h2>
      <div className="flex gap-3 overflow-x-auto pb-2">{items.map((c) => (
        <Link key={c.slug} to={`/auto/vehicles?category=${c.slug}`} className="group relative h-32 w-44 shrink-0 overflow-hidden rounded-2xl bg-muted" data-testid={`auto-cat-${c.slug}`}>
          {c.image ? <img src={img(c.image, 400)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" /> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" /><div className="absolute bottom-3 left-3 font-bold text-white">{pick(fr, c, "name")}</div>
        </Link>))}</div>
    </section>
  );
}

function Brands({ items }) {
  const { t } = useT();
  if (!items.length) return null;
  return (
    <section data-testid="auto-brands">
      <h2 className="mb-4 text-xl font-bold sm:text-2xl">{t("Marques populaires", "Popular brands")}</h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">{items.map((b) => (
        <Link key={b.slug} to={`/auto/vehicles?brand=${b.slug}`} className="flex h-16 items-center justify-center rounded-xl border border-border px-3 text-sm font-semibold transition-colors hover:border-[#FF4C52]" data-testid={`auto-brand-${b.slug}`}>
          {b.logo ? <img src={img(b.logo)} alt={b.name} className="max-h-8 max-w-full object-contain" /> : b.name}
        </Link>))}</div>
    </section>
  );
}

function Partners({ items }) {
  const { fr, t } = useT();
  if (!items.length) return null;
  return (
    <section data-testid="auto-partners">
      <div className="mb-4 flex items-end justify-between"><h2 className="text-xl font-bold sm:text-2xl">{t("Concessionnaires et courtiers vérifiés", "Verified dealers and brokers")}</h2>
        <Link to="/auto/dealers" className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: AUTO }}>{t("Voir tout", "See all")}<ArrowRight size={14} /></Link></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{items.map((p) => (
        <Link key={p.slug} to={`/auto/dealers/${p.slug}`} className="flex items-center gap-3 rounded-2xl border border-border p-4 hover:bg-muted" data-testid={`auto-partner-${p.slug}`}>
          {p.logo ? <img src={img(p.logo)} alt="" className="h-11 w-11 rounded-xl object-cover" /> : <span className="flex h-11 w-11 items-center justify-center rounded-xl text-lg font-bold text-white" style={{ background: AUTO }}>{p.display_name[0]}</span>}
          <div className="min-w-0"><div className="flex items-center gap-1 truncate text-sm font-semibold">{p.display_name}{p.is_verified ? <BadgeCheck size={14} style={{ color: AUTO }} /> : null}</div><div className="text-xs text-muted-foreground">{label(fr, "kind", p.kind)}</div></div>
        </Link>))}</div>
    </section>
  );
}

function Finance() {
  const { t } = useT();
  return (
    <section className="flex flex-col items-start justify-between gap-5 rounded-[28px] p-8 text-white sm:flex-row sm:items-center sm:p-10" style={{ background: "linear-gradient(120deg,#3B0A0C,#B3262B)" }} data-testid="auto-finance-cta">
      <div className="flex items-center gap-4"><Calculator size={36} /><div><div className="text-xl font-bold">{t("Estimez vos mensualités", "Estimate your monthly payments")}</div>
        <div className="text-sm text-white/75">{t("Simulation indicative : BAKED ne propose pas de crédit.", "Indicative estimate only: BAKED does not provide loans.")}</div></div></div>
      <Link to="/auto/finance" className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-black" data-testid="auto-finance-cta-btn">{t("Calculer", "Calculate")}</Link>
    </section>
  );
}

export default function AutoHome() {
  const { t } = useT();
  const [d, setD] = useState(null);
  const [recent, setRecent] = useState(null);
  useTop("home");
  useEffect(() => {
    autoApi.home().then(setD).catch(() => setD({ banners: [], categories: [], brands: [], featured: [], latest: [], certified: [], partners: [] }));
    const slugs = recentSlugs();
    if (slugs.length) autoApi.compare(slugs.slice(0, 4)).then((r) => setRecent(r)).catch(() => setRecent([])); else setRecent([]);
  }, []);
  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 pb-24 pt-4 sm:px-6 sm:pt-6" data-testid="auto-home">
      <Banner banners={d?.banners || []} />
      <Actions />
      <Categories items={d?.categories || []} />
      <Brands items={d?.brands || []} />
      <Rail title={t("Véhicules à la une", "Featured vehicles")} to="/auto/vehicles" items={d?.featured} testid="auto-rail-featured" />
      <Rail title={t("Derniers arrivages", "Latest arrivals")} to="/auto/vehicles?sort=latest" items={d?.latest} testid="auto-rail-latest" />
      <Rail title={t("Occasions certifiées", "Certified pre-owned")} to="/auto/vehicles?condition=certified" items={d?.certified} testid="auto-rail-certified" />
      <Partners items={d?.partners || []} />
      <Rail title={t("Vus récemment", "Recently viewed")} items={recent} testid="auto-rail-recent" />
      <Finance />
      <CompareBar />
    </div>
  );
}
