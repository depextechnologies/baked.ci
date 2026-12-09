import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, Building2, PlusCircle, ShieldCheck, MessageCircle } from "lucide-react";

import { IMMO, immoApi, img, pick, useT } from "./immo";
import { CardSkeleton, PropertyCard } from "./PropertyCard";
import { ImmoMapsProvider } from "./ImmoMap";
import { LocationSearch } from "./LocationSearch";

const HERO = "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1800&q=70&auto=format";

function Hero({ categories }) {
  const { fr, t } = useT();
  const nav = useNavigate();
  const [tx, setTx] = useState("rent");
  const go = (extra = {}) => nav(`/immo/search?${new URLSearchParams({ transaction: tx, ...extra })}`);
  return (
    <section className="relative overflow-hidden rounded-2xl lg:min-h-[520px]" data-testid="immo-hero">
      <img src={HERO} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />
      <Link to="/immo/list-property" data-testid="immo-hero-list-property" className="absolute right-4 top-4 z-10 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-black shadow-xl transition-transform hover:scale-[1.03] sm:right-6 sm:top-6">
        <PlusCircle size={16} color={IMMO} />{t("Publier mon bien", "List your property")}
      </Link>
      <div className="relative max-w-2xl px-6 pb-14 pt-20 sm:px-12 sm:pb-20 sm:pt-24 lg:px-14 text-white">
        <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: "#CDA8FF" }}>bIMMO · Abidjan</p>
        <h1 className="mt-4 text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-6xl">{t("Trouvez le bien qui vous ressemble.", "Find the place that fits you.")}</h1>
        <p className="mt-4 text-sm text-white/75 sm:text-base">{t("Locations et ventes publiées par des agences et courtiers vérifiés par BAKED.", "Rentals and sales listed by agencies and brokers verified by BAKED.")}</p>
        <div className="mt-8 inline-flex rounded-full bg-white/10 p-1 backdrop-blur-md">
          {[["rent", t("Louer", "Rent")], ["sale", t("Acheter", "Buy")]].map(([k, l]) => (
            <button key={k} onClick={() => setTx(k)} data-testid={`immo-hero-tx-${k}`} className="rounded-full px-5 py-2 text-sm font-semibold transition-colors" style={tx === k ? { background: IMMO } : undefined}>{l}</button>
          ))}
        </div>
        <div className="mt-4"><LocationSearch variant="hero" onPick={(v) => v && go({ lat: v.lat.toFixed(6), lng: v.lng.toFixed(6), place: v.label, radius_km: "5" })} /></div>
        <div className="mt-5 flex flex-wrap gap-2">{categories.slice(0, 6).map((c) => (
          <button key={c.slug} onClick={() => go({ category: c.slug })} className="rounded-full border border-white/25 px-3.5 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/15" data-testid={`immo-hero-cat-${c.slug}`}>{pick(fr, c, "name")}</button>
        ))}</div>
      </div>
    </section>
  );
}

function Rail({ title, to, items, testid }) {
  const { t } = useT();
  if (items && !items.length) return null;
  return (
    <section data-testid={testid}>
      <div className="mb-4 flex items-end justify-between">
        <h2 className="text-xl font-bold sm:text-2xl">{title}</h2>
        <Link to={to} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: IMMO }}>{t("Voir tout", "See all")}<ArrowRight size={14} /></Link>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {!items ? [0, 1, 2, 3].map((i) => <CardSkeleton key={i} />) : items.slice(0, 4).map((p) => <PropertyCard key={p.id} p={p} compact />)}
      </div>
    </section>
  );
}

function Communes({ locations }) {
  const { t } = useT();
  const communes = locations.filter((l) => l.level === "commune" && l.is_popular);
  if (!communes.length) return null;
  return (
    <section data-testid="immo-communes">
      <h2 className="mb-4 text-xl font-bold sm:text-2xl">{t("Communes populaires", "Popular communes")}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{communes.map((c) => (
        <Link key={c.slug} to={`/immo/search?location=${c.slug}`} data-testid={`immo-commune-${c.slug}`} className="group relative aspect-[4/5] overflow-hidden rounded-2xl bg-muted">
          {c.image ? <img src={img(c.image, 500)} alt={c.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" /> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
          <div className="absolute bottom-3 left-3 text-lg font-bold text-white">{c.name}</div>
        </Link>
      ))}</div>
    </section>
  );
}

function Trust() {
  const { t } = useT();
  const items = [[BadgeCheck, t("Partenaires vérifiés", "Verified partners"), t("Chaque agence est contrôlée", "Every agency is checked")],
    [ShieldCheck, t("Annonces relues", "Reviewed listings"), t("Validées avant publication", "Approved before going live")],
    [MessageCircle, t("Contact direct", "Direct contact"), t("Appel, WhatsApp ou message", "Call, WhatsApp or message")]];
  return (
    <div className="grid gap-3 sm:grid-cols-3">{items.map(([I, a, b]) => (
      <div key={a} className="flex items-center gap-3 rounded-2xl border border-border p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${IMMO}1F` }}><I size={18} color={IMMO} /></span><div><div className="text-sm font-semibold">{a}</div><div className="text-xs text-muted-foreground">{b}</div></div></div>
    ))}</div>
  );
}

function PartnerCta() {
  const { t } = useT();
  return (
    <section className="flex flex-col items-start justify-between gap-5 rounded-[28px] p-8 text-white sm:flex-row sm:items-center sm:p-10" style={{ background: "linear-gradient(120deg,#2A1247,#5B2A9E)" }} data-testid="immo-partner-cta">
      <div className="flex items-center gap-4"><Building2 size={36} /><div><div className="text-xl font-bold">{t("Propriétaire, agence ou courtier ?", "Owner, agency or broker?")}</div><div className="text-sm text-white/75">{t("Confiez votre bien à BAKED ou publiez vos annonces sur bIMMO.", "Hand your property to BAKED or publish your listings on bIMMO.")}</div></div></div>
      <Link to="/immo/list-property" className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-[1.03]" data-testid="immo-partner-cta-btn">{t("Publier mon bien", "List your property")}</Link>
    </section>
  );
}

export default function ImmoHome() {
  return <ImmoMapsProvider><HomePage /></ImmoMapsProvider>;
}

function HomePage() {
  const { t } = useT();
  const [tax, setTax] = useState({ categories: [], locations: [] });
  const [featured, setFeatured] = useState(null);
  const [rent, setRent] = useState(null);
  const [sale, setSale] = useState(null);
  useEffect(() => {
    immoApi.taxonomy().then(setTax).catch(() => {});
    immoApi.properties({ sort: "featured", limit: 4 }).then((d) => setFeatured(d.items)).catch(() => setFeatured([]));
    immoApi.properties({ transaction: "rent", limit: 4 }).then((d) => setRent(d.items)).catch(() => setRent([]));
    immoApi.properties({ transaction: "sale", limit: 4 }).then((d) => setSale(d.items)).catch(() => setSale([]));
  }, []);
  const empty = featured && rent && sale && !featured.length && !rent.length && !sale.length;
  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 pb-24 pt-4 sm:px-6 sm:pt-6" data-testid="immo-home">
      <Hero categories={tax.categories} />
      <Trust />
      {empty ? <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="immo-home-empty">{t("Les premières annonces arrivent bientôt.", "The first listings are arriving soon.")}</div> : null}
      <Rail title={t("À la une", "Featured")} to="/immo/search?sort=featured" items={featured} testid="immo-rail-featured" />
      <Communes locations={tax.locations} />
      <Rail title={t("Nouvelles locations", "New rentals")} to="/immo/search?transaction=rent" items={rent} testid="immo-rail-rent" />
      <Rail title={t("Nouveautés à vendre", "New for sale")} to="/immo/search?transaction=sale" items={sale} testid="immo-rail-sale" />
      <div className="flex justify-end"><Link to="/immo/agencies" className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: IMMO }} data-testid="immo-home-agencies">{t("Toutes les agences", "All agencies")}<ArrowRight size={14} /></Link></div>
      <PartnerCta />
    </div>
  );
}
