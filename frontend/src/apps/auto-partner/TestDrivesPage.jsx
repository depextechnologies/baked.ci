import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Loader2, Mail, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";

import { SLOTS } from "@/apps/autobaked/TestDrive";
import { RED, autoPartnerApi, errMsg, img, isFr, t } from "./api";

const ST = { requested: ["À confirmer", "To confirm"], confirmed: ["Confirmé", "Confirmed"], completed: ["Effectué", "Completed"], declined: ["Refusé", "Declined"], cancelled: ["Annulé par l'acheteur", "Cancelled by the buyer"] };
const day = (s) => new Date(`${s}T12:00:00`).toLocaleDateString(isFr() ? "fr-FR" : "en-GB", { weekday: "long", day: "numeric", month: "long" });

function Actions({ x, reload }) {
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const [date, setDate] = useState(x.scheduled_date || (x.requested_date < new Date().toISOString().slice(0, 10) ? tomorrow : x.requested_date));
  const [time, setTime] = useState(x.scheduled_time || x.requested_time);
  const [note, setNote] = useState(x.partner_note || "");
  const set = async (status) => {
    try { await autoPartnerApi.post(`/auto/partner/test-drives/${x.id}/status`, { status, date: status === "confirmed" ? date : undefined, time: status === "confirmed" ? time : undefined, note }); toast.success(t("Mis à jour — l'acheteur est prévenu", "Updated — the buyer is notified")); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  if (!["requested", "confirmed"].includes(x.status)) return null;
  const inp = "h-9 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm outline-none";
  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inp} data-testid={`td-p-date-${x.reference}`} />
        <select value={time} onChange={(e) => setTime(e.target.value)} className={inp} data-testid={`td-p-time-${x.reference}`}>{SLOTS.map((s) => <option key={s}>{s}</option>)}</select>
        <button onClick={() => set("confirmed")} className="h-9 rounded-full px-4 text-xs font-semibold text-white" style={{ background: RED }} data-testid={`td-p-confirm-${x.reference}`}>{x.status === "confirmed" ? t("Changer le créneau", "Reschedule") : t("Confirmer", "Confirm")}</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Note interne (facultatif)", "Internal note (optional)")} className={`${inp} min-w-0 flex-1`} data-testid={`td-p-note-${x.reference}`} />
        {x.status === "confirmed" ? <button onClick={() => set("completed")} className="h-9 rounded-full border border-white/12 px-3.5 text-xs text-white/80 hover:bg-white/[0.06]" data-testid={`td-p-completed-${x.reference}`}>{t("Essai effectué", "Mark completed")}</button> : null}
        <button onClick={() => set("declined")} className="h-9 rounded-full border border-white/12 px-3.5 text-xs text-white/80 hover:bg-white/[0.06]" data-testid={`td-p-decline-${x.reference}`}>{t("Refuser", "Decline")}</button>
      </div>
    </div>
  );
}

function DriveCard({ x, reload }) {
  const digits = (x.whatsapp || x.phone).replace(/\D/g, "");
  const resched = x.scheduled_date && (x.scheduled_date !== x.requested_date || x.scheduled_time !== x.requested_time);
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5" data-testid={`td-p-${x.reference}`}>
      <div className="flex flex-wrap items-start gap-4">
        {x.vehicle?.image ? <img src={img(x.vehicle.image)} alt="" className="h-16 w-24 rounded-xl object-cover" /> : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><b>{x.reference}</b>
            <span className="rounded-full bg-[#FF4C52]/20 px-2.5 py-0.5 text-[11px] text-[#FF9A9D]" data-testid={`td-p-status-${x.reference}`}>{t(...ST[x.status])}</span></div>
          {x.vehicle ? <Link to={`/auto/vehicles/${x.vehicle.slug}`} target="_blank" className="mt-1 block text-sm text-white/80 hover:underline">{x.vehicle.title} · {x.vehicle.reference}</Link> : null}
          <div className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: RED }}><CalendarClock size={15} />{day(x.scheduled_date || x.requested_date)} · {x.scheduled_time || x.requested_time}</div>
          {resched ? <div className="text-xs text-white/50">{t("Demandé :", "Requested:")} {day(x.requested_date)} · {x.requested_time}</div> : null}
          {x.note ? <p className="mt-2 text-sm text-white/75">“{x.note}”</p> : null}
          <div className="mt-2 text-sm"><b>{x.name}</b> · {t("permis confirmé", "licence confirmed")}</div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={`tel:${x.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm"><Phone size={14} />{x.phone}</a>
        <a href={`https://wa.me/${digits.length === 10 ? `225${digits}` : digits}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white"><MessageCircle size={14} />WhatsApp</a>
        {x.email ? <a href={`mailto:${x.email}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm"><Mail size={14} />{x.email}</a> : null}
      </div>
      <Actions x={x} reload={reload} />
    </div>
  );
}

export default function TestDrivesPage() {
  const [rows, setRows] = useState(null);
  const load = () => autoPartnerApi.get("/auto/partner/test-drives").then((r) => setRows(r.data)).catch((e) => toast.error(errMsg(e)));
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-8" data-testid="auto-test-drives">
      <div>
        <p className="text-xs uppercase tracking-[0.2em]" style={{ color: RED }}>{t("Acheteurs", "Buyers")}</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">{t("Essais routiers", "Test drives")}</h1>
        <p className="mt-2 text-sm text-white/55">{t("Confirmez le créneau demandé ou proposez-en un autre : l'acheteur reçoit un SMS. Vérifiez son permis sur place.", "Confirm the requested slot or suggest another: the buyer gets an SMS. Check their licence on site.")}</p>
      </div>
      <div className="space-y-3">{!rows ? <Loader2 className="animate-spin" /> : rows.length === 0
        ? <div className="rounded-3xl border border-dashed border-white/15 p-12 text-center text-white/60" data-testid="auto-test-drives-empty">{t("Aucune demande d'essai pour le moment.", "No test-drive requests yet.")}</div>
        : rows.map((x) => <DriveCard key={x.id} x={x} reload={load} />)}</div>
    </div>
  );
}
