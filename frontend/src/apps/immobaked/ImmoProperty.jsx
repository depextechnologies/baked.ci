import { FavHeart } from "@/lib/moduleFavourites";
import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Bath, BedDouble, Check, ChevronLeft, ChevronRight, Hash, Loader2, MapPin, MessageCircle, Phone, Ruler, Share2, ShieldAlert, Sofa } from "lucide-react";
import { toast } from "sonner";

import { IMMO, immoApi, img, pick, priceLabel, track, useT, waLink } from "./immo";
import { PropertyCard, SampleBadge } from "./PropertyCard";
import { ImmoAreaMap, ImmoMapsProvider } from "./ImmoMap";
import EnquiryForm from "./EnquiryForm";

function Gallery({ images, title }) {
  const [i, setI] = useState(0);
  if (!images?.length) return <div className="aspect-[16/9] rounded-3xl bg-muted" />;
  const go = (d) => setI((i + d + images.length) % images.length);
  return (
    <div className="space-y-2" data-testid="immo-gallery">
      <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-muted sm:aspect-[16/9]">
        <img src={img(images[i], 1400)} alt={title} className="h-full w-full object-cover" />
        {images.length > 1 ? <>
          <button onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white backdrop-blur" data-testid="immo-gallery-prev"><ChevronLeft size={18} /></button>
          <button onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white backdrop-blur" data-testid="immo-gallery-next"><ChevronRight size={18} /></button>
          <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white" data-testid="immo-gallery-counter">{i + 1}/{images.length}</span>
        </> : null}
      </div>
      {images.length > 1 ? <div className="flex gap-2 overflow-x-auto">{images.map((u, k) => (
        <button key={u} onClick={() => setI(k)} className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl ring-2 transition-opacity ${k === i ? "ring-[#A659FF]" : "opacity-60 ring-transparent"}`} data-testid={`immo-thumb-${k}`}><img src={img(u, 200)} alt="" className="h-full w-full object-cover" /></button>
      ))}</div> : null}
    </div>
  );
}

function Facts({ p }) {
  const { t } = useT();
  const a = p.attributes || {};
  const area = p.area_m2 || a.area_m2;
  const land = p.land_area_m2 || a.land_area_m2;
  const rows = [
    p.bedrooms != null && [BedDouble, t("Chambres", "Bedrooms"), p.bedrooms],
    p.bathrooms != null && [Bath, t("Salles de bain", "Bathrooms"), p.bathrooms],
    area && [Ruler, t("Surface", "Floor area"), `${area} m²`],
    land && [Ruler, t("Terrain", "Land"), `${land} m²`],
    p.furnished != null && [Sofa, t("Ameublement", "Furnishing"), p.furnished ? t("Meublé", "Furnished") : t("Non meublé", "Unfurnished")],
    [Hash, t("Référence", "Reference"), p.reference],
  ].filter(Boolean);
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="immo-facts">{rows.map(([I, l, v]) => (
    <div key={l} className="rounded-2xl border border-border p-3.5"><I size={16} color={IMMO} /><div className="mt-2 text-xs text-muted-foreground">{l}</div><div className="font-semibold">{v}</div></div>
  ))}</div>;
}

function ContactCard({ p }) {
  const { fr, t } = useT();
  const a = p.agency || {};
  const phone = a.phone;
  const msg = t(`Bonjour, je suis intéressé(e) par l'annonce ${p.reference} sur bIMMO : ${window.location.href}`, `Hello, I'm interested in listing ${p.reference} on bIMMO: ${window.location.href}`);
  return (
    <div className="space-y-4 rounded-3xl border border-border bg-card p-5" data-testid="immo-contact-card">
      <div className="text-2xl font-extrabold" style={{ color: IMMO }} data-testid="immo-detail-price">{priceLabel(p, fr)}</div>
      {p.price_negotiable ? <div className="-mt-3 text-xs text-muted-foreground">{t("Prix négociable", "Price negotiable")}</div> : null}
      <Link to={`/immo/agency/${a.slug}`} className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3" data-testid="immo-detail-agency">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl text-lg font-bold text-white" style={{ background: IMMO }}>{a.logo ? <img src={img(a.logo)} alt="" className="h-full w-full object-cover" /> : (a.display_name || "?")[0]}</div>
        <div className="min-w-0"><div className="flex items-center gap-1 font-semibold leading-snug"><span className="line-clamp-2">{a.display_name}</span>{a.is_verified ? <BadgeCheck size={15} color={IMMO} /> : null}</div><div className="text-xs text-muted-foreground">{a.kind === "broker" ? t("Courtier", "Broker") : t("Agence", "Agency")} · {t("Voir le profil", "View profile")}</div></div>
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <a href={phone ? `tel:${phone}` : undefined} onClick={() => track("call", { property: p.slug })} className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border text-sm font-semibold" data-testid="immo-call-btn"><Phone size={15} />{t("Appeler", "Call")}</a>
        <a href={waLink(a.whatsapp || phone, msg)} onClick={() => track("whatsapp", { property: p.slug })} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#25D366] text-sm font-semibold text-white" data-testid="immo-whatsapp-btn"><MessageCircle size={15} />WhatsApp</a>
      </div>
      <div className="border-t border-border pt-4"><EnquiryForm p={p} /></div>
      <div className="flex gap-2 rounded-2xl bg-muted/60 p-3 text-xs text-muted-foreground"><ShieldAlert size={15} className="shrink-0" />{t("Ne versez jamais d'argent avant d'avoir visité le bien et vérifié les documents.", "Never pay any money before visiting the property and checking the documents.")}</div>
    </div>
  );
}

export default function ImmoProperty() {
  return <ImmoMapsProvider><PropertyPage /></ImmoMapsProvider>;
}

function PropertyPage() {
  const { slug } = useParams();
  const { fr, t } = useT();
  const [p, setP] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [missing, setMissing] = useState(false);
  const [amen, setAmen] = useState({});
  useEffect(() => { immoApi.taxonomy().then((x) => setAmen(Object.fromEntries(x.amenities.map((a) => [a.slug, a])))).catch(() => {}); }, []);

  useEffect(() => {
    setP(null); setMissing(false); window.scrollTo(0, 0);
    immoApi.property(slug).then((d) => {
      setP(d);
      const others = (r) => r.items.filter((x) => x.id !== d.id);
      immoApi.properties({ transaction: d.transaction_type, category: d.category?.slug, limit: 5 }).then(async (r) => {
        let list = others(r);
        if (list.length < 2) list = others(await immoApi.properties({ transaction: d.transaction_type, limit: 5 }));
        setSimilar(list.slice(0, 4));
      }).catch(() => {});
    }).catch(() => setMissing(true));
  }, [slug]);

  if (missing) return <div className="mx-auto max-w-7xl px-4 py-24 text-center" data-testid="immo-property-missing"><div className="text-2xl font-bold">{t("Annonce introuvable", "Listing not found")}</div><Link to="/immo/search" className="mt-4 inline-block font-semibold" style={{ color: IMMO }}>{t("Voir les autres biens", "Browse other properties")}</Link></div>;
  if (!p) return <div className="flex justify-center py-32"><Loader2 className="animate-spin" /></div>;

  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: p.title_fr, url: window.location.href }); else { await navigator.clipboard.writeText(window.location.href); toast.success(t("Lien copié", "Link copied")); } } catch { /* cancelled */ }
  };
  const desc = fr ? p.description_fr : p.description_en || p.description_fr;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6" data-testid="immo-property">
      <div className="mb-4 flex items-center justify-between">
        <Link to="/immo/search" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="immo-property-back"><ArrowLeft size={15} />{t("Résultats", "Results")}</Link>
        <button onClick={share} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm" data-testid="immo-share-btn"><Share2 size={14} />{t("Partager", "Share")}</button>
      </div>
      <Gallery images={p.images} title={p.title_fr} />
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: IMMO }}>{p.transaction_type === "rent" ? t("À louer", "For rent") : t("À vendre", "For sale")}</span>
              <span className="rounded-full border border-border px-2.5 py-1 text-xs">{pick(fr, p.category, "name")}</span>
              {p.availability === "under_offer" ? <span className="rounded-full bg-foreground px-2.5 py-1 text-xs text-background">{t("Sous offre", "Under offer")}</span> : null}
              {p.is_sample ? <SampleBadge /> : null}
            </div>
            <div className="mt-3 flex items-start justify-between gap-3"><h1 className="text-3xl font-extrabold leading-tight sm:text-4xl" data-testid="immo-detail-title">{fr ? p.title_fr : p.title_en || p.title_fr}</h1><FavHeart module="immo" id={p.id} color={IMMO} size={18} className="shrink-0 border border-border" testid="immo-detail-fav" /></div>
            <div className="mt-2 flex items-center gap-1 text-sm text-muted-foreground"><MapPin size={14} />{p.address_text || p.location?.name || "Abidjan"}</div>
          </div>
          <Facts p={p} />
          {desc ? <section><h2 className="mb-2 text-lg font-bold">{t("Description", "Description")}</h2><p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground" data-testid="immo-detail-desc">{desc}</p></section> : null}
          {p.amenities?.length ? <section><h2 className="mb-3 text-lg font-bold">{t("Équipements", "Amenities")}</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="immo-detail-amenities">{p.amenities.map((a) => (
            <div key={a} className="flex items-center gap-2 text-sm"><Check size={15} color={IMMO} />{amen[a] ? pick(fr, amen[a], "name") : String(a).replace(/_/g, " ")}</div>
          ))}</div></section> : null}
          <section>
            <h2 className="mb-1 text-lg font-bold">{t("Emplacement", "Location")}</h2>
            {!p.exact_location ? <p className="mb-3 text-xs text-muted-foreground">{t("Zone approximative : l'adresse exacte est communiquée par l'agence.", "Approximate area: the agency shares the exact address.")}</p> : null}
            <ImmoAreaMap p={p} />
          </section>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start"><ContactCard p={p} /></aside>
      </div>
      {similar.length ? <section className="mt-16"><h2 className="mb-4 text-xl font-bold">{t("Biens similaires", "Similar properties")}</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="immo-similar">{similar.map((x) => <PropertyCard key={x.id} p={x} compact />)}</div></section> : null}
    </div>
  );
}
