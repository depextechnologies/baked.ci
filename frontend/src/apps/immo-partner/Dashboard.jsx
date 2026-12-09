import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, ImageOff, Loader2, Plus } from "lucide-react";

import { AVAIL, BASE, PURPLE, STATUS, errMsg, fmtPrice, immoApi, img, t } from "./api";
import { Chip } from "./ui";

const FILTERS = ["", "draft", "pending_review", "active", "rejected", "archived"];

function Stat({ label, value, testid, accent }) {
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5" data-testid={testid}>
      <div className="text-[11px] uppercase tracking-[0.14em] text-white/45">{label}</div>
      <div className="mt-2 text-3xl font-bold" style={accent ? { color: PURPLE } : undefined}>{value ?? 0}</div>
    </div>
  );
}

function ListingRow({ p }) {
  const [fr, en, cls] = STATUS[p.status] || STATUS.draft;
  return (
    <Link to={`${BASE}/listings/${p.id}`} className="group flex min-w-0 gap-3 sm:gap-4 rounded-3xl border border-white/[0.07] bg-white/[0.02] p-3 transition-colors hover:border-white/20" data-testid={`immo-listing-${p.reference}`}>
      <div className="h-24 w-24 sm:w-32 shrink-0 overflow-hidden rounded-2xl bg-white/[0.05] flex items-center justify-center">
        {p.image ? <img src={img(p.image)} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <ImageOff size={20} className="text-white/30" />}
      </div>
      <div className="min-w-0 flex-1 py-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${cls}`} data-testid={`immo-listing-status-${p.reference}`}>{t(fr, en)}</span>
          {p.status === "active" && p.availability !== "available" ? <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px]">{t(...AVAIL[p.availability])}</span> : null}
          {p.has_pending_revision ? <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] text-amber-300">{t("Modifs en vérification", "Changes in review")}</span> : null}
          <span className="text-xs text-white/40">{p.reference}</span>
        </div>
        <div className="mt-1.5 truncate font-semibold">{p.title_fr}</div>
        <div className="mt-0.5 text-sm text-white/50 truncate">{p.category ? t(p.category.name_fr, p.category.name_en) : ""} · {p.location?.name || "—"}</div>
        <div className="mt-1.5 flex items-center gap-4 text-sm"><span className="font-semibold" style={{ color: PURPLE }}>{fmtPrice(p)}</span><span className="inline-flex items-center gap-1 text-white/40"><Eye size={13} />{p.view_count}</span></div>
        {p.status === "rejected" && p.rejection_reason ? <div className="mt-1.5 text-xs text-red-300 line-clamp-1">{p.rejection_reason}</div> : null}
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    immoApi.get("/immo/partner/dashboard").then((r) => setStats(r.data)).catch(() => {});
    immoApi.get("/immo/partner/properties", { params: { status: status || undefined } }).then((r) => setRows(r.data.items)).catch((e) => setErr(errMsg(e)));
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const s = stats?.by_status || {};
  return (
    <div className="space-y-10" data-testid="immo-dashboard">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em]" style={{ color: PURPLE }}>{t("Tableau de bord", "Dashboard")}</p>
          <h1 className="mt-2 text-4xl sm:text-5xl font-bold">{t("Mes annonces", "My listings")}</h1>
        </div>
        <Link to={`${BASE}/listings/new`} className="inline-flex items-center gap-2 rounded-full px-5 h-11 text-sm font-semibold text-white transition-transform active:scale-[0.97]" style={{ background: PURPLE }} data-testid="immo-new-listing"><Plus size={16} />{t("Nouvelle annonce", "New listing")}</Link>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={t("En ligne", "Live")} value={s.active} testid="immo-pstat-active" accent />
        <Stat label={t("En vérification", "In review")} value={(s.pending_review || 0) + (stats?.pending_revisions || 0)} testid="immo-pstat-review" />
        <Link to={`${BASE}/enquiries`}><Stat label={t("Nouveaux messages", "New enquiries")} value={stats?.new_enquiries} testid="immo-pstat-enquiries" accent={!!stats?.new_enquiries} /></Link>
        <Stat label={t("Brouillons", "Drafts")} value={s.draft} testid="immo-pstat-draft" />
        <Link to={`${BASE}/owner-leads`}><Stat label={t("Propriétaires confiés", "Owners assigned")} value={stats?.new_owner_leads} testid="immo-pstat-owner-leads" accent={!!stats?.new_owner_leads} /></Link>
        <Stat label={t("Appels / WhatsApp (30 j)", "Calls / WhatsApp (30d)")} value={`${stats?.contact_taps_30d?.call || 0} / ${stats?.contact_taps_30d?.whatsapp || 0}`} testid="immo-pstat-taps" />
        <Stat label={t("Note clients", "Customer rating")} value={stats?.rating ? `${stats.rating} ★ (${stats.review_count})` : "—"} testid="immo-pstat-rating" />
        <Stat label={t("Vues totales", "Total views")} value={stats?.views} testid="immo-pstat-views" />
      </div>
      <div>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [&>button]:shrink-0 [&>button]:whitespace-nowrap">{FILTERS.map((f) => (
          <Chip key={f || "all"} active={status === f} onClick={() => setStatus(f)} data-testid={`immo-filter-${f || "all"}`}>{f ? t(STATUS[f][0], STATUS[f][1]) : t("Toutes", "All")}</Chip>
        ))}</div>
        <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {err ? <p className="text-red-300">{err}</p> : !rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? (
            <div className="lg:col-span-2 rounded-3xl border border-dashed border-white/15 p-12 text-center" data-testid="immo-listings-empty">
              <p className="text-lg font-semibold">{t("Aucune annonce ici", "No listings here")}</p>
              <p className="mt-1 text-sm text-white/50">{t("Créez votre première annonce, ajoutez des photos et envoyez-la pour vérification.", "Create your first listing, add photos and send it for review.")}</p>
            </div>
          ) : rows.map((p) => <ListingRow key={p.id} p={p} />)}
        </div>
      </div>
    </div>
  );
}
