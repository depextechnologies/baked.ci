import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Home, Loader2 } from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";
import { IMMO, img, pick, useT } from "./immo";

export const LEAD_STATUS = {
  new: ["Reçue", "Received", "bg-sky-500/15 text-sky-500"],
  assigned: ["Confiée à un partenaire", "Assigned to a partner", "bg-[#A659FF]/15 text-[#A659FF]"],
  in_progress: ["En cours", "In progress", "bg-amber-500/15 text-amber-500"],
  listed: ["Annonce publiée", "Listed", "bg-emerald-500/15 text-emerald-500"],
  closed: ["Clôturée", "Closed", "bg-zinc-500/15 text-zinc-500"],
  rejected: ["Non retenue", "Declined", "bg-red-500/15 text-red-500"],
};

export default function MyPropertyRequests() {
  const { fr, t } = useT();
  const { customer, openLogin } = useAuth() || {};
  const [rows, setRows] = useState(null);
  useEffect(() => { if (customer) api.get("/immo/owner-leads/mine").then((r) => setRows(r.data)).catch(() => setRows([])); }, [customer]);

  if (!customer) return <div className="p-10 text-center" data-testid="immo-requests-login"><button onClick={() => openLogin?.("/profile/property-requests")} className="rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: IMMO }}>{t("Se connecter", "Sign in")}</button></div>;
  return (
    <div className="space-y-5 p-4 sm:p-6" data-testid="immo-requests">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl font-extrabold">{t("Mes biens confiés", "My property requests")}</h1>
        <Link to="/immo/owner/submit" className="text-sm font-semibold" style={{ color: IMMO }} data-testid="immo-requests-new">{t("+ Nouvelle demande", "+ New request")}</Link>
      </div>
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground" data-testid="immo-requests-empty"><Home className="mx-auto mb-3" />{t("Aucune demande pour le moment.", "No requests yet.")}</div>
      ) : rows.map((x) => {
        const [sfr, sen, cls] = LEAD_STATUS[x.status] || LEAD_STATUS.new;
        return (
          <div key={x.id} className="flex gap-4 rounded-2xl border border-border p-4" data-testid={`immo-request-${x.reference}`}>
            <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-muted">{x.images[0] ? <img src={img(x.images[0])} alt="" className="h-full w-full object-cover" /> : null}</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{x.reference}</span><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${cls}`} data-testid={`immo-request-status-${x.reference}`}>{t(sfr, sen)}</span></div>
              <div className="mt-0.5 text-sm text-muted-foreground">{x.transaction_type === "rent" ? t("À louer", "For rent") : t("À vendre", "For sale")} · {pick(fr, x.category, "name")} · {x.location?.name}</div>
              {x.agency ? <div className="mt-2 text-sm">{t("Partenaire :", "Partner:")} <Link to={`/immo/agency/${x.agency.slug}`} className="font-semibold" style={{ color: IMMO }}>{x.agency.display_name}</Link>{x.agency.phone ? <a href={`tel:${x.agency.phone}`} className="ml-3 text-muted-foreground">{x.agency.phone}</a> : null}</div> : null}
              <div className="mt-1 text-xs text-muted-foreground">{new Date(x.created_at).toLocaleDateString(fr ? "fr-FR" : "en-GB", { dateStyle: "medium" })}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
