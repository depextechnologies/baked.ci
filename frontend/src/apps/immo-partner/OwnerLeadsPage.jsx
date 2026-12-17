import React, { useEffect, useState } from "react";
import { Loader2, Mail, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";

import { PURPLE, errMsg, fmtPrice, immoApi, img, isFr, t } from "./api";

const ST = { assigned: ["Nouveau", "New"], in_progress: ["En cours", "In progress"], listed: ["Annonce publiée", "Listed"], closed: ["Clôturé", "Closed"], rejected: ["Non retenu", "Declined"], new: ["Nouveau", "New"] };

function LeadCard({ x, reload }) {
  const [note, setNote] = useState(x.partner_note || "");
  const digits = (x.whatsapp || x.phone).replace(/\D/g, "");
  const set = async (status) => {
    try { await immoApi.post(`/immo/partner/owner-leads/${x.id}/status`, { status, note }); toast.success(t("Mis à jour", "Updated")); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5" data-testid={`immo-lead-${x.reference}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex gap-1.5">{x.images.slice(0, 3).map((u) => <img key={u} src={img(u)} alt="" className="h-16 w-16 rounded-xl object-cover" />)}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><b>{x.reference}</b><span className="rounded-full bg-[#A659FF]/20 px-2.5 py-0.5 text-[11px] text-[#CDA8FF]" data-testid={`immo-lead-status-${x.reference}`}>{t(...ST[x.status])}</span></div>
          <div className="mt-1 text-sm text-white/70">{x.transaction_type === "rent" ? t("À louer", "To rent") : t("À vendre", "To sell")} · {x.category ? t(x.category.name_fr, x.category.name_en) : ""} · {x.location?.name} · {x.address_text}</div>
          {x.price ? <div className="mt-1 text-sm font-semibold" style={{ color: PURPLE }}>{fmtPrice({ price: x.price, transaction_type: x.transaction_type, rent_period: "month" })}</div> : null}
          <p className="mt-2 whitespace-pre-line text-sm text-white/80">{x.description}</p>
          <div className="mt-2 text-sm"><b>{x.name}</b> · {t("préfère", "prefers")} {x.contact_method === "whatsapp" ? "WhatsApp" : x.contact_method === "email" ? "email" : t("un appel", "a call")}</div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={`tel:${x.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm"><Phone size={14} />{x.phone}</a>
        <a href={`https://wa.me/${digits.length === 10 ? `225${digits}` : digits}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white"><MessageCircle size={14} />WhatsApp</a>
        {x.email ? <a href={`mailto:${x.email}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm"><Mail size={14} />{x.email}</a> : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Note interne (facultatif)", "Internal note (optional)")} className="h-9 min-w-0 flex-1 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm outline-none" data-testid={`immo-lead-note-${x.reference}`} />
        {["in_progress", "listed", "closed"].filter((s) => s !== x.status).map((s) => <button key={s} onClick={() => set(s)} className="h-9 rounded-full border border-white/12 px-3.5 text-xs text-white/80 hover:bg-white/[0.06]" data-testid={`immo-lead-${s}-${x.reference}`}>{t(...ST[s])}</button>)}
      </div>
      <div className="mt-2 text-xs text-white/40">{t("Confiée le", "Assigned on")} {x.assigned_at ? new Date(x.assigned_at).toLocaleDateString(isFr() ? "fr-FR" : "en-GB") : "—"}</div>
    </div>
  );
}

export default function OwnerLeadsPage() {
  const [rows, setRows] = useState(null);
  const load = () => immoApi.get("/immo/partner/owner-leads").then((r) => setRows(r.data)).catch((e) => toast.error(errMsg(e)));
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-8" data-testid="immo-owner-leads">
      <div>
        <p className="text-xs uppercase tracking-[0.2em]" style={{ color: PURPLE }}>{t("Confiés par BAKED", "Assigned by BAKED")}</p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-bold">{t("Propriétaires", "Owners")}</h1>
        <p className="mt-2 text-sm text-white/55">{t("Contactez le propriétaire, puis publiez l'annonce depuis « Nouvelle annonce ». Elle sera vérifiée avant mise en ligne.", "Contact the owner, then publish the listing from “New listing”. It will be reviewed before going live.")}</p>
      </div>
      <div className="space-y-3">{!rows ? <Loader2 className="animate-spin" /> : rows.length === 0
        ? <div className="rounded-3xl border border-dashed border-white/15 p-12 text-center text-white/60" data-testid="immo-owner-leads-empty">{t("Aucun propriétaire ne vous a encore été confié.", "No owners have been assigned to you yet.")}</div>
        : rows.map((x) => <LeadCard key={x.id} x={x} reload={load} />)}</div>
    </div>
  );
}
