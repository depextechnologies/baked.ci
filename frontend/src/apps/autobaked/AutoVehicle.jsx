import { FavHeart } from "@/lib/moduleFavourites";
import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BadgeCheck, Calculator, Check, ChevronLeft, ChevronRight, ClipboardCheck, GitCompare, Info, MapPin, MessageCircle, Phone, Repeat, Share2, X } from "lucide-react";
import { toast } from "sonner";

import { AUTO, autoApi, img, km, label, pick, priceLabel, pushRecent, useCompare, useT, useTop, waLink } from "./auto";
import { CompareBar, VehicleCard } from "./VehicleCard";
import { TestDriveButton } from "./TestDrive";

function Gallery({ images, title }) {
  const [i, setI] = useState(0);
  const [full, setFull] = useState(false);
  const go = (d) => setI((x) => (x + d + images.length) % images.length);
  useEffect(() => {
    if (!full) return undefined;
    const on = (e) => { if (e.key === "Escape") setFull(false); if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!images.length) return <div className="aspect-[16/10] rounded-2xl bg-muted" />;
  return (
    <div data-testid="auto-gallery">
      <div className="relative overflow-hidden rounded-2xl bg-muted">
        <button onClick={() => setFull(true)} className="block w-full" data-testid="auto-gallery-open"><img src={img(images[i], 1400)} alt={title} className="aspect-[16/10] max-h-[520px] w-full object-cover" /></button>
        {images.length > 1 ? <>
          <button onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-black" data-testid="auto-gallery-prev"><ChevronLeft size={18} /></button>
          <button onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-black" data-testid="auto-gallery-next"><ChevronRight size={18} /></button>
          <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-3 py-1 text-xs text-white">{i + 1}/{images.length}</span></> : null}
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto">{images.map((u, k) => (
        <button key={u + k} onClick={() => setI(k)} className={`shrink-0 overflow-hidden rounded-lg border-2 ${k === i ? "" : "border-transparent opacity-70"}`} style={k === i ? { borderColor: AUTO } : undefined} data-testid={`auto-gallery-thumb-${k}`}>
          <img src={img(u, 200)} alt="" loading="lazy" className="h-16 w-24 object-cover" /></button>))}</div>
      {full ? <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95" data-testid="auto-gallery-full">
        <button onClick={() => setFull(false)} className="absolute right-4 top-4 text-white" data-testid="auto-gallery-close"><X size={28} /></button>
        <button onClick={() => go(-1)} className="absolute left-4 text-white"><ChevronLeft size={36} /></button>
        <img src={img(images[i], 2000)} alt="" className="max-h-[90vh] max-w-[92vw] object-contain" />
        <button onClick={() => go(1)} className="absolute right-4 text-white"><ChevronRight size={36} /></button></div> : null}
    </div>
  );
}

const Spec = ({ l, v }) => (v == null || v === "" ? null : <div className="flex justify-between gap-3 border-b border-border py-2.5 text-sm"><span className="text-muted-foreground">{l}</span><span className="text-right font-medium">{v}</span></div>);

function Specs({ v }) {
  const { fr, t } = useT();
  const yn = (b) => (b == null ? null : b ? t("Oui", "Yes") : t("Non", "No"));
  return (
    <section data-testid="auto-specs"><h2 className="mb-2 text-lg font-bold">{t("Caractéristiques", "Specifications")}</h2>
      <div className="grid gap-x-8 sm:grid-cols-2">
        <Spec l={t("Marque", "Brand")} v={v.brand} /><Spec l={t("Modèle", "Model")} v={v.model} /><Spec l={t("Version", "Variant")} v={v.variant} />
        <Spec l={t("Catégorie", "Category")} v={v.category ? pick(fr, v.category, "name") : null} /><Spec l={t("Carrosserie", "Body type")} v={label(fr, "body_type", v.body_type)} />
        <Spec l={t("Année de fabrication", "Manufacturing year")} v={v.year_manufactured} /><Spec l={t("Année d'immatriculation", "Registration year")} v={v.year_registered} />
        <Spec l={t("État", "Condition")} v={label(fr, "condition", v.condition)} /><Spec l={t("Kilométrage", "Mileage")} v={km(v.mileage_km)} />
        <Spec l={t("Carburant", "Fuel")} v={label(fr, "fuel_type", v.fuel_type)} /><Spec l={t("Boîte", "Transmission")} v={label(fr, "transmission", v.transmission)} />
        <Spec l={t("Couleur", "Colour")} v={v.colour} /><Spec l={t("Cylindrée", "Engine")} v={v.engine_cc ? `${v.engine_cc} cc` : null} />
        <Spec l={t("Puissance", "Power")} v={v.power_hp ? `${v.power_hp} ch` : null} /><Spec l={t("Consommation", "Fuel use")} v={v.fuel_l_100km ? `${v.fuel_l_100km} L/100 km` : null} />
        <Spec l={t("Places", "Seats")} v={v.seats} /><Spec l={t("Portes", "Doors")} v={v.doors} /><Spec l={t("Propriétaires précédents", "Previous owners")} v={v.previous_owners} />
        <Spec l={t("Garantie", "Warranty")} v={v.warranty_months ? t(`${v.warranty_months} mois`, `${v.warranty_months} months`) : v.warranty_text} />
        <Spec l={t("Carnet d'entretien", "Service history")} v={yn(v.service_history)} /><Spec l={t("Historique d'accidents", "Accident history")} v={v.accident_history} />
        <Spec l={t("N° de châssis", "VIN")} v={v.vin_masked} />
      </div>
    </section>
  );
}

const SOURCE = { declared: ["Déclaré par le vendeur", "Declared by the seller"], report: ["Rapport d'inspection fourni", "Inspection report provided"], certified: ["Inspecté / certifié", "Independently inspected / certified"] };

function Contact({ v }) {
  const { fr, t } = useT();
  const cmp = useCompare();
  const p = v.partner || {};
  const share = async () => {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ title: v.title, url }); else { await navigator.clipboard.writeText(url); toast.success(t("Lien copié", "Link copied")); } } catch { /* cancelled */ }
  };
  return (
    <div className="space-y-4 rounded-2xl border border-border p-5" data-testid="auto-contact">
      <div className="text-2xl font-extrabold" style={{ color: AUTO }} data-testid="auto-price">{priceLabel(v, t)}</div>
      {v.price_type === "negotiable" ? <div className="-mt-3 text-xs text-muted-foreground">{t("Prix négociable", "Negotiable price")}</div> : null}
      <div className="grid grid-cols-2 gap-2">
        {p.whatsapp ? <a href={waLink(p.whatsapp, v, fr)} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white" data-testid="auto-whatsapp"><MessageCircle size={16} />WhatsApp</a> : null}
        {p.phone ? <a href={`tel:${p.phone}`} className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-white" style={{ background: AUTO }} data-testid="auto-call"><Phone size={16} />{t("Appeler", "Call")}</a> : null}
      </div>
      <TestDriveButton v={v} />
      <div className="grid grid-cols-2 gap-2 text-sm">
        <button onClick={() => { if (!cmp.toggle(v.slug)) toast.error(t("4 véhicules maximum", "Up to 4 vehicles")); }} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-3 py-2.5" data-testid="auto-compare-toggle"><GitCompare size={15} />{cmp.has(v.slug) ? t("Retirer", "Remove") : t("Comparer", "Compare")}</button>
        <button onClick={share} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-3 py-2.5" data-testid="auto-share"><Share2 size={15} />{t("Partager", "Share")}</button>
        <Link to={`/auto/finance?price=${v.price || ""}`} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-3 py-2.5" data-testid="auto-finance-link"><Calculator size={15} />{t("Mensualités", "Payments")}</Link>
        <Link to={`/auto/trade-in?vehicle=${v.slug}${v.partner && !v.is_sample ? `&partner=${p.slug}` : ""}`} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-3 py-2.5" data-testid="auto-tradein-link"><Repeat size={15} />{t("Reprise", "Trade in")}</Link>
      </div>
      <p className="text-xs text-muted-foreground">{t("La vente se conclut directement avec le vendeur. BAKED ne prend aucun paiement.", "The sale is completed directly with the seller. BAKED takes no payment.")}</p>
      {v.partner ? <Link to={`/auto/dealers/${p.slug}`} className="flex items-center gap-3 border-t border-border pt-4" data-testid="auto-partner-link">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl text-lg font-bold text-white" style={{ background: AUTO }}>{p.display_name[0]}</span>
        <div className="min-w-0"><div className="flex items-center gap-1 font-semibold">{p.display_name}{p.is_verified ? <BadgeCheck size={15} style={{ color: AUTO }} /> : null}</div><div className="text-xs text-muted-foreground">{label(fr, "kind", p.kind)} · {p.address_text}</div></div></Link> : null}
    </div>
  );
}

export default function AutoVehicle() {
  const { slug } = useParams();
  const { fr, t } = useT();
  const [v, setV] = useState(null);
  const [err, setErr] = useState(false);
  useTop(slug);
  useEffect(() => { setV(null); autoApi.vehicle(slug).then((d) => { setV(d); pushRecent(slug); document.title = `${d.title} · bAUTO`; }).catch(() => setErr(true)); }, [slug]);
  if (err) return <div className="mx-auto max-w-xl px-6 py-24 text-center" data-testid="auto-vehicle-404"><h1 className="text-2xl font-bold">{t("Véhicule introuvable", "Vehicle not found")}</h1><Link to="/auto/vehicles" className="mt-4 inline-block font-semibold" style={{ color: AUTO }}>{t("Voir les véhicules", "Browse vehicles")}</Link></div>;
  if (!v) return <div className="mx-auto max-w-7xl px-6 py-10"><div className="aspect-[16/10] animate-pulse rounded-2xl bg-muted" /></div>;
  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6" data-testid="auto-vehicle">
      <Link to="/auto/vehicles" className="inline-flex items-center gap-1 text-sm text-muted-foreground" data-testid="auto-back"><ChevronLeft size={15} />{t("Tous les véhicules", "All vehicles")}</Link>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-muted px-2.5 py-1 font-medium">{label(fr, "condition", v.condition)}</span>
        {v.is_certified ? <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-white" style={{ background: AUTO }}><BadgeCheck size={12} />{t("Certifié", "Certified")}</span> : null}
        {v.is_sample ? <span className="rounded-full bg-amber-400 px-2.5 py-1 font-semibold text-black" data-testid="auto-sample-badge">{t("Annonce d'exemple", "Sample listing")}</span> : null}
        {v.status === "reserved" ? <span className="rounded-full bg-neutral-800 px-2.5 py-1 text-white">{t("Réservé", "Reserved")}</span> : null}
        <span className="text-muted-foreground">Réf. {v.reference}</span>
      </div>
      <div className="mt-2 flex items-start justify-between gap-3"><h1 className="text-3xl font-extrabold sm:text-4xl" data-testid="auto-vehicle-title">{v.title}</h1><FavHeart module="auto" id={v.id} color={AUTO} size={18} className="shrink-0 border border-border" testid="auto-vehicle-fav" /></div>
      <div className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground">{v.year_manufactured ? <span>{t("Année", "Year")} {v.year_manufactured}</span> : null}{v.mileage_km != null ? <span>{km(v.mileage_km)}</span> : null}{v.location ? <span className="inline-flex items-center gap-1"><MapPin size={13} />{v.location}</span> : null}</div>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-8">
          <Gallery images={v.images} title={v.title} />
          <section><h2 className="mb-2 text-lg font-bold">{t("Description", "Description")}</h2><p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground" data-testid="auto-description">{pick(fr, v, "description")}</p></section>
          <Specs v={v} />
          {v.features.length ? <section data-testid="auto-features"><h2 className="mb-3 text-lg font-bold">{t("Équipements", "Features")}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{v.features.map((f) => <div key={f.slug} className="flex items-center gap-2 text-sm"><Check size={15} style={{ color: AUTO }} />{pick(fr, f, "name")}</div>)}</div></section> : null}
          {v.inspection_source !== "none" ? <section className="flex items-start gap-3 rounded-2xl border border-border p-4 text-sm" data-testid="auto-inspection"><ClipboardCheck size={18} style={{ color: AUTO }} /><div><div className="font-semibold">{t(...SOURCE[v.inspection_source])}</div>
            {v.inspection_source === "declared" ? <div className="text-xs text-muted-foreground">{t("Informations fournies par le vendeur, non vérifiées par BAKED.", "Information supplied by the seller, not verified by BAKED.")}</div> : null}</div></section> : null}
          {v.similar?.length ? <section><h2 className="mb-4 text-lg font-bold">{t("Véhicules similaires", "Similar vehicles")}</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{v.similar.slice(0, 3).map((s) => <VehicleCard key={s.id} v={s} />)}</div></section> : null}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start"><Contact v={v} />
          <div className="mt-3 flex items-start gap-2 px-1 text-xs text-muted-foreground"><Info size={13} className="mt-0.5 shrink-0" />{t("Ne versez jamais d'acompte avant d'avoir vu le véhicule et ses papiers.", "Never pay a deposit before seeing the vehicle and its papers.")}</div></aside>
      </div>
      <MobileBar v={v} />
      <CompareBar />
    </div>
  );
}

function MobileBar({ v }) {
  const { fr, t } = useT();
  const p = v.partner || {};
  return (
    <div className="fixed inset-x-0 bottom-16 z-40 flex items-center gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden" data-testid="auto-mobile-bar">
      <div className="min-w-0 flex-1 truncate text-base font-extrabold" style={{ color: AUTO }}>{priceLabel(v, t)}</div>
      <TestDriveButton v={v} compact />
      {p.whatsapp ? <a href={waLink(p.whatsapp, v, fr)} target="_blank" rel="noreferrer" className="rounded-full bg-[#25D366] p-3 text-white" data-testid="auto-mobile-whatsapp"><MessageCircle size={18} /></a> : null}
      {p.phone ? <a href={`tel:${p.phone}`} className="rounded-full p-3 text-white" style={{ background: AUTO }} data-testid="auto-mobile-call"><Phone size={18} /></a> : null}
    </div>
  );
}
