import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CarFront, Eye, Plus } from "lucide-react";

import { BASE, RED, STATUS, autoPartnerApi, fcfa, img, t } from "./api";
import { Card, Chip, Spinner } from "./ui";

const FILTERS = [["", ["Tous", "All"]], ["active", ["En ligne", "Live"]], ["pending_review", ["En vérification", "In review"]], ["draft", ["Brouillons", "Drafts"]],
  ["reserved", ["Réservés", "Reserved"]], ["sold", ["Vendus", "Sold"]], ["rejected", ["Refusés", "Rejected"]], ["unpublished", ["Hors ligne", "Unpublished"]], ["archived", ["Archivés", "Archived"]]];

function Stat({ label, value, testid }) {
  return <Card className="p-5" data-testid={testid}><div className="text-[11px] uppercase tracking-[0.14em] text-white/50">{label}</div><div className="mt-2 text-3xl font-semibold">{value ?? 0}</div></Card>;
}

export function StatusBadge({ s }) {
  const [fr, en, cls] = STATUS[s] || [s, s, "bg-white/10"];
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls}`} data-testid="auto-status-badge">{t(fr, en)}</span>;
}

function VehicleTile({ v }) {
  return (
    <Link to={`${BASE}/vehicles/${v.id}`} className="group overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.025] transition-colors hover:border-white/20" data-testid={`auto-vehicle-tile-${v.reference}`}>
      <div className="relative aspect-[16/10] bg-white/[0.04]">
        {v.image ? <img src={img(v.image)} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <div className="flex h-full items-center justify-center text-white/30"><CarFront size={40} /></div>}
        <div className="absolute left-3 top-3 flex gap-1.5"><StatusBadge s={v.status} />{v.has_pending_changes ? <span className="rounded-full bg-amber-500/90 px-2.5 py-1 text-[11px] font-semibold text-black">{t("Modifs en attente", "Edits pending")}</span> : null}</div>
      </div>
      <div className="p-4">
        <div className="truncate font-semibold">{v.title} {v.year_manufactured}</div>
        <div className="mt-1 flex items-center justify-between text-sm text-white/60"><span>{v.price_type === "on_request" ? t("Prix sur demande", "Price on request") : fcfa(v.price)}</span><span className="inline-flex items-center gap-1 text-xs"><Eye size={13} />{v.view_count}</span></div>
        <div className="mt-1 text-xs text-white/40">{v.reference}{v.location ? ` · ${v.location}` : ""}</div>
        {v.rejection_reason && ["rejected", "suspended"].includes(v.status) ? <div className="mt-2 line-clamp-2 text-xs text-red-300">{v.rejection_reason}</div> : null}
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [status, setStatus] = useState("");
  const [data, setData] = useState(null);
  useEffect(() => { autoPartnerApi.get("/auto/partner/dashboard").then((r) => setStats(r.data)); }, []);
  useEffect(() => { setData(null); autoPartnerApi.get("/auto/partner/vehicles", { params: { status: status || undefined } }).then((r) => setData(r.data)); }, [status]);
  const s = stats?.by_status || {};
  return (
    <div data-testid="auto-partner-dashboard">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs uppercase tracking-[0.2em]" style={{ color: RED }}>{t("Tableau de bord", "Dashboard")}</p><h1 className="mt-2 text-4xl font-bold sm:text-5xl">{t("Mes véhicules", "My vehicles")}</h1></div>
        <Link to={`${BASE}/vehicles/new`} className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white" style={{ background: RED }} data-testid="auto-dash-new"><Plus size={16} />{t("Ajouter un véhicule", "Add a vehicle")}</Link>
      </div>
      {stats?.new_test_drives ? <Link to={`${BASE}/test-drives`} className="mt-6 flex items-center justify-between rounded-2xl border border-[#FF4C52]/40 bg-[#FF4C52]/10 px-5 py-4 text-sm" data-testid="auto-dash-new-test-drives"><span>{t(`${stats.new_test_drives} demande(s) d'essai à confirmer`, `${stats.new_test_drives} test-drive request(s) to confirm`)}</span><span className="font-semibold" style={{ color: RED }}>{t("Voir →", "View →")}</span></Link> : null}
      {stats?.new_owner_leads ? <Link to={`${BASE}/owner-leads`} className="mt-6 flex items-center justify-between rounded-2xl border border-[#FF4C52]/40 bg-[#FF4C52]/10 px-5 py-4 text-sm" data-testid="auto-dash-new-leads"><span>{t(`${stats.new_owner_leads} nouvelle(s) demande(s) de propriétaire à traiter`, `${stats.new_owner_leads} new owner request(s) to handle`)}</span><span className="font-semibold" style={{ color: RED }}>{t("Voir →", "View →")}</span></Link> : null}
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label={t("En ligne", "Live")} value={(s.active || 0) + (s.reserved || 0)} testid="auto-stat-live" />
        <Stat label={t("En vérification", "In review")} value={s.pending_review} testid="auto-stat-review" />
        <Stat label={t("Brouillons", "Drafts")} value={s.draft} testid="auto-stat-drafts" />
        <Stat label={t("Vendus", "Sold")} value={s.sold} testid="auto-stat-sold" />
        <Stat label={t("Modifs en attente", "Edits pending")} value={stats?.pending_changes} testid="auto-stat-changes" />
        <Stat label={t("Vues annonces", "Listing views")} value={stats?.views} testid="auto-stat-views" />
      </div>
      <div className="mt-10 flex gap-2 overflow-x-auto pb-1">{FILTERS.map(([k, l]) => <Chip key={k || "all"} active={status === k} onClick={() => setStatus(k)} data-testid={`auto-filter-${k || "all"}`}>{t(...l)}</Chip>)}</div>
      {!data ? <Spinner /> : data.items.length === 0 ? (
        <Card className="mt-6 text-center" data-testid="auto-vehicles-empty"><CarFront size={36} className="mx-auto text-white/30" /><p className="mt-3 text-white/60">{t("Aucun véhicule ici pour l'instant.", "No vehicles here yet.")}</p></Card>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{data.items.map((v) => <VehicleTile key={v.id} v={v} />)}</div>
      )}
    </div>
  );
}
