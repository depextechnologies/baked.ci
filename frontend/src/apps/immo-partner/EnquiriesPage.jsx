import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, Loader2, Mail, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";

import { PURPLE, errMsg, immoApi, img, isFr, t } from "./api";
import { Chip } from "./ui";

const ST = { new: ["Nouveau", "New", "bg-[#A659FF]/20 text-[#CDA8FF]"], contacted: ["Contacté", "Contacted", "bg-emerald-500/15 text-emerald-300"], closed: ["Clôturé", "Closed", "bg-zinc-500/15 text-zinc-400"] };

function EnquiryRow({ e: raw, onStatus }) {
  const e = { ...raw, property: raw.property || { reference: t("Agence", "Agency"), title_fr: raw.wants_visit ? t("Demande de rendez-vous", "Appointment request") : t("Message direct", "Direct message"), image: null } };
  const digits = e.phone.replace(/\D/g, "");
  const wa = `https://wa.me/${digits.length === 10 ? `225${digits}` : digits}?text=${encodeURIComponent(t(`Bonjour ${e.name}, suite à votre demande sur bIMMO (${e.property.reference})…`, `Hello ${e.name}, following your bIMMO enquiry (${e.property.reference})…`))}`;
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5" data-testid={`immo-enq-${e.id}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-white/[0.05]">{e.property.image ? <img src={img(e.property.image)} alt="" className="h-full w-full object-cover" /> : null}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{e.name}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] ${ST[e.status][2]}`} data-testid={`immo-enq-status-${e.id}`}>{t(ST[e.status][0], ST[e.status][1])}</span>
            <span className="text-xs text-white/40">{new Date(e.created_at).toLocaleString(isFr() ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
          </div>
          <div className="mt-0.5 truncate text-xs text-white/50">{e.property.reference} · {e.property.title_fr}</div>
          <p className="mt-3 whitespace-pre-line text-sm text-white/80">{e.message}</p>
          {e.wants_visit ? <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-xs"><CalendarDays size={13} />{t("Souhaite visiter", "Wants a visit")}{e.preferred_date ? ` · ${e.preferred_date}` : ""}</div> : null}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a href={`tel:${e.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm" data-testid={`immo-enq-call-${e.id}`}><Phone size={14} />{e.phone}</a>
        <a href={wa} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white" data-testid={`immo-enq-wa-${e.id}`}><MessageCircle size={14} />WhatsApp</a>
        {e.email ? <a href={`mailto:${e.email}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm"><Mail size={14} />{e.email}</a> : null}
        <div className="ml-auto flex gap-1.5">{["new", "contacted", "closed"].filter((s) => s !== e.status).map((s) => (
          <button key={s} onClick={() => onStatus(e, s)} className="h-9 rounded-full border border-white/12 px-3.5 text-xs text-white/70 hover:bg-white/[0.06]" data-testid={`immo-enq-mark-${s}-${e.id}`}>{t(`Marquer ${ST[s][0].toLowerCase()}`, `Mark ${ST[s][1].toLowerCase()}`)}</button>
        ))}</div>
      </div>
    </div>
  );
}

export default function EnquiriesPage() {
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);
  const load = useCallback(() => {
    immoApi.get("/immo/partner/enquiries", { params: { status: status || undefined } }).then((r) => setRows(r.data)).catch((e) => toast.error(errMsg(e)));
  }, [status]);
  useEffect(() => { load(); }, [load]);
  const onStatus = async (e, s) => {
    try { await immoApi.post(`/immo/partner/enquiries/${e.id}/status`, { status: s }); load(); } catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <div className="space-y-8" data-testid="immo-enquiries">
      <div>
        <p className="text-xs uppercase tracking-[0.2em]" style={{ color: PURPLE }}>{t("Contacts clients", "Customer leads")}</p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-bold">{t("Messages", "Enquiries")}</h1>
      </div>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [&>button]:shrink-0">{["", "new", "contacted", "closed"].map((s) => (
        <Chip key={s || "all"} active={status === s} onClick={() => setStatus(s)} data-testid={`immo-enq-filter-${s || "all"}`}>{s ? t(ST[s][0], ST[s][1]) : t("Tous", "All")}</Chip>
      ))}</div>
      <div className="space-y-3">
        {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 p-12 text-center text-white/60" data-testid="immo-enq-empty">{t("Aucun message pour le moment. Les demandes envoyées depuis vos annonces apparaîtront ici.", "No enquiries yet. Messages sent from your listings will appear here.")}</div>
        ) : rows.map((e) => <EnquiryRow key={e.id} e={e} onStatus={onStatus} />)}
      </div>
    </div>
  );
}
