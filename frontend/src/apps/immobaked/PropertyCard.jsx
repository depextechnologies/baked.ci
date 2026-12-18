import { FavHeart } from "@/lib/moduleFavourites";
import React from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Bath, BedDouble, MapPin, Ruler } from "lucide-react";

import { IMMO, img, pick, priceLabel, useT } from "./immo";

export const SampleBadge = ({ className = "" }) => {
  const { t } = useT();
  return <span className={`rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-black ${className}`} data-testid="immo-sample-badge">{t("Exemple", "Sample")}</span>;
};

export const PropertyCard = ({ p, compact }) => {
  const { fr, t } = useT();
  const loc = [p.location?.name, p.location?.parent_name].filter(Boolean).join(", ");
  return (
    <Link to={`/immo/property/${p.slug}`} data-testid={`immo-card-${p.reference}`}
      className="group block overflow-hidden rounded-2xl border border-border bg-card transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgba(166,89,255,0.45)]">
      <div className={`relative overflow-hidden bg-muted ${compact ? "aspect-[4/3]" : "aspect-[16/11]"}`}>
        {p.image ? <img src={img(p.image, 700)} alt={p.title_fr} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /> : null}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-white" style={{ background: IMMO }}>{p.transaction_type === "rent" ? t("À louer", "For rent") : t("À vendre", "For sale")}</span>
          {p.availability === "under_offer" ? <span className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">{t("Sous offre", "Under offer")}</span> : null}
        </div>
        {p.is_sample ? <SampleBadge className="absolute bottom-3 right-3" /> : null}
        <FavHeart module="immo" id={p.id} color={IMMO} className="absolute right-3 top-3" testid={`immo-card-fav-${p.reference}`} />
        {p.distance_km != null ? <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur" data-testid={`immo-card-distance-${p.reference}`}><MapPin size={11} />{p.distance_km < 1 ? `${Math.round(p.distance_km * 1000)} m` : `${String(p.distance_km).replace(".", ",")} km`}</span> : null}
      </div>
      <div className="space-y-1.5 p-4">
        <div className="text-[17px] font-bold" style={{ color: IMMO }} data-testid={`immo-card-price-${p.reference}`}>{priceLabel(p, fr)}</div>
        <div className="line-clamp-1 font-semibold text-foreground">{(fr ? p.title_fr : p.title_en || p.title_fr)}</div>
        <div className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin size={12} />{loc || "Abidjan"} · {pick(fr, p.category, "name")}</div>
        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
          {p.bedrooms != null ? <span className="inline-flex items-center gap-1"><BedDouble size={13} />{p.bedrooms}</span> : null}
          {p.bathrooms != null ? <span className="inline-flex items-center gap-1"><Bath size={13} />{p.bathrooms}</span> : null}
          {p.area_m2 || p.land_area_m2 ? <span className="inline-flex items-center gap-1"><Ruler size={13} />{p.area_m2 || p.land_area_m2} m²</span> : null}
          {p.agency?.is_verified ? <span className="ml-auto inline-flex items-center gap-1 font-medium" style={{ color: IMMO }}><BadgeCheck size={13} />{t("Vérifié", "Verified")}</span> : null}
        </div>
      </div>
    </Link>
  );
};

export const CardSkeleton = () => <div className="h-[300px] animate-pulse rounded-2xl bg-muted" />;
