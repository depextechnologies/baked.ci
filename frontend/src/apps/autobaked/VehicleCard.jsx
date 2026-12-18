import React from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Gauge, GitCompare, Fuel, MapPin, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { FavHeart } from "@/lib/moduleFavourites";
import { AUTO, img, km, label, priceLabel, useCompare, useT } from "./auto";

export function CardSkeleton() {
  return <div className="animate-pulse rounded-2xl border border-border"><div className="aspect-[4/3] rounded-t-2xl bg-muted" /><div className="space-y-2 p-4"><div className="h-4 w-2/3 rounded bg-muted" /><div className="h-4 w-1/3 rounded bg-muted" /></div></div>;
}

export function VehicleCard({ v }) {
  const { fr, t } = useT();
  const cmp = useCompare();
  const year = v.year_manufactured ? `${v.year_manufactured}` : null;
  const toggle = (e) => {
    e.preventDefault();
    if (!cmp.toggle(v.slug)) toast.error(t("4 véhicules maximum à comparer", "You can compare up to 4 vehicles"));
  };
  return (
    <Link to={`/auto/vehicles/${v.slug}`} className="group block overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-lg" data-testid={`auto-card-${v.reference}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        {v.image ? <img src={img(v.image, 600)} alt={v.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : null}
        <div className="absolute left-3 right-24 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">{label(fr, "condition", v.condition)}</span>
          {v.is_featured && !v.is_sample ? <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-white" style={{ background: AUTO }}>{t("À la une", "Featured")}</span> : null}
          {v.is_sample ? <span className="rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-black">{t("Exemple", "Sample")}</span> : null}
        </div>
        <FavHeart module="auto" id={v.id} color={AUTO} className="absolute right-14 top-3" testid={`auto-card-fav-${v.reference}`} />
        <button onClick={toggle} title={t("Comparer", "Compare")} className={`absolute right-3 top-3 rounded-full p-2 ${cmp.has(v.slug) ? "text-white" : "bg-white/90 text-black"}`} style={cmp.has(v.slug) ? { background: AUTO } : undefined} data-testid={`auto-card-compare-${v.reference}`}><GitCompare size={15} /></button>
      </div>
      <div className="p-4">
        <div className="text-xs text-muted-foreground">{year ? t(`Année ${year}`, `Year ${year}`) : null}</div>
        <div className="mt-0.5 line-clamp-1 font-semibold">{v.title}</div>
        <div className="mt-2 text-lg font-bold" style={{ color: AUTO }} data-testid={`auto-card-price-${v.reference}`}>{priceLabel(v, t)}{v.price_type === "negotiable" ? <span className="ml-2 text-xs font-medium text-muted-foreground">{t("négociable", "negotiable")}</span> : null}</div>
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {v.mileage_km != null ? <span className="inline-flex items-center gap-1"><Gauge size={13} />{km(v.mileage_km)}</span> : null}
          {v.fuel_type ? <span className="inline-flex items-center gap-1"><Fuel size={13} />{label(fr, "fuel_type", v.fuel_type)}</span> : null}
          {v.transmission ? <span className="inline-flex items-center gap-1"><Settings2 size={13} />{label(fr, "transmission", v.transmission)}</span> : null}
          {v.location ? <span className="inline-flex items-center gap-1"><MapPin size={13} />{v.location}</span> : null}
        </div>
        {v.partner ? <div className="mt-3 flex items-center gap-1 border-t border-border pt-3 text-xs"><span className="truncate">{v.partner.display_name}</span>{v.partner.is_verified ? <BadgeCheck size={14} style={{ color: AUTO }} /> : null}</div> : null}
      </div>
    </Link>
  );
}

export function CompareBar() {
  const { t } = useT();
  const cmp = useCompare();
  if (!cmp.ids.length) return null;
  return (
    <div className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-black px-5 py-3 text-sm text-white shadow-2xl md:bottom-6" data-testid="auto-compare-bar">
      <GitCompare size={16} />{cmp.ids.length}/4 {t("à comparer", "to compare")}
      <Link to="/auto/compare" className="rounded-full px-4 py-1.5 font-semibold" style={{ background: AUTO }} data-testid="auto-compare-bar-open">{t("Comparer", "Compare")}</Link>
      <button onClick={cmp.clear} className="text-white/60 hover:text-white" data-testid="auto-compare-bar-clear">{t("Vider", "Clear")}</button>
    </div>
  );
}
