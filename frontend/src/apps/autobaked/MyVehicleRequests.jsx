import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Car, Loader2, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";
import { AUTO, fcfa, img, useT } from "./auto";
import { MyTestDrives } from "./TestDrive";

export const LEAD_STATUS = {
  new: ["Reçue par BAKED", "Received by BAKED", "bg-sky-500/15 text-sky-500"],
  assigned: ["Transmise à un professionnel", "Passed to a professional", "bg-[#FF4C52]/15 text-[#FF4C52]"],
  in_progress: ["En cours", "In progress", "bg-amber-500/15 text-amber-500"],
  offer_made: ["Offre reçue", "Offer received", "bg-emerald-500/15 text-emerald-600"],
  listed: ["Mise en vente", "Listed for sale", "bg-emerald-500/15 text-emerald-600"],
  closed: ["Clôturée", "Closed", "bg-zinc-500/15 text-zinc-500"],
  rejected: ["Non retenue", "Declined", "bg-red-500/15 text-red-500"],
  cancelled: ["Annulée", "Cancelled", "bg-zinc-500/15 text-zinc-500"],
};

function RequestCard({ x, reload }) {
  const { fr, t } = useT();
  const [sfr, sen, cls] = LEAD_STATUS[x.status] || LEAD_STATUS.new;
  const p = x.partner;
  const open = !["closed", "rejected", "listed", "cancelled"].includes(x.status);
  const cancel = async () => {
    if (!window.confirm(t("Annuler cette demande ?", "Cancel this request?"))) return;
    try { await api.post(`/auto/owner-leads/${x.id}/cancel`); reload(); } catch { toast.error(t("Impossible d'annuler", "Could not cancel")); }
  };
  return (
    <div className="flex gap-4 rounded-2xl border border-border p-4" data-testid={`auto-request-${x.reference}`}>
      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-muted">{x.images[0] ? <img src={img(x.images[0])} alt="" className="h-full w-full object-cover" /> : null}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{x.reference}</span><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${cls}`} data-testid={`auto-request-status-${x.reference}`}>{t(sfr, sen)}</span></div>
        <div className="mt-0.5 text-sm text-muted-foreground">{x.kind === "trade_in" ? t("Reprise", "Trade-in") : t("Vente", "Sale")} · {x.vehicle} {x.year} · {x.location?.name}{x.route === "direct" ? ` · ${t("envoi direct", "sent directly")}` : ""}</div>
        {x.offer_amount ? <div className="mt-1 text-sm font-semibold" style={{ color: AUTO }} data-testid={`auto-request-offer-${x.reference}`}>{t("Offre :", "Offer:")} {fcfa(x.offer_amount)}{x.offer_note ? <span className="font-normal text-muted-foreground"> — {x.offer_note}</span> : null}</div> : null}
        {x.trade_in_vehicle ? <div className="mt-1 text-xs text-muted-foreground">{t("En échange de", "In exchange for")} <Link to={`/auto/vehicles/${x.trade_in_vehicle.slug}`} className="font-semibold" style={{ color: AUTO }}>{x.trade_in_vehicle.reference}</Link></div> : null}
        {p ? <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">{t("Professionnel :", "Professional:")} <Link to={`/auto/dealers/${p.slug}`} className="font-semibold" style={{ color: AUTO }} data-testid={`auto-request-partner-${x.reference}`}>{p.display_name}</Link>
          {p.phone ? <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 text-muted-foreground"><Phone size={13} />{p.phone}</a> : null}
          {p.whatsapp ? <a href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#25D366]"><MessageCircle size={13} />WhatsApp</a> : null}</div> : null}
        <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">{new Date(x.created_at).toLocaleDateString(fr ? "fr-FR" : "en-GB", { dateStyle: "medium" })}
          {open ? <button onClick={cancel} className="underline" data-testid={`auto-request-cancel-${x.reference}`}>{t("Annuler", "Cancel")}</button> : null}</div>
      </div>
    </div>
  );
}

export default function MyVehicleRequests() {
  const { t } = useT();
  const { customer, openLogin } = useAuth() || {};
  const [rows, setRows] = useState(null);
  const load = () => api.get("/auto/owner-leads/mine").then((r) => setRows(r.data)).catch(() => setRows([]));
  useEffect(() => { if (customer) load(); }, [customer]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!customer) return <div className="p-10 text-center" data-testid="auto-requests-login"><button onClick={() => openLogin?.("/profile/activities?tab=vehicle")} className="rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: AUTO }}>{t("Se connecter", "Sign in")}</button></div>;
  return (
    <div className="space-y-4 p-4" data-testid="auto-requests">
      <MyTestDrives />
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-lg font-extrabold">{t("Mes véhicules à vendre / reprendre", "My sell & trade-in requests")}</h2>
        <Link to="/auto/sell" className="text-sm font-semibold" style={{ color: AUTO }} data-testid="auto-requests-new">{t("+ Nouvelle demande", "+ New request")}</Link>
      </div>
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="auto-requests-empty"><Car className="mx-auto mb-3" />{t("Aucune demande pour le moment.", "No requests yet.")}</div>
      ) : rows.map((x) => <RequestCard key={x.id} x={x} reload={load} />)}
    </div>
  );
}
