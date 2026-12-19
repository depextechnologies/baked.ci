import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, CalendarClock, Loader2, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";
import { AUTO, img, useT } from "./auto";

export const SLOTS = Array.from({ length: 22 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
export const fmtDay = (s, fr) => new Date(`${s}T12:00:00`).toLocaleDateString(fr ? "fr-FR" : "en-GB", { weekday: "short", day: "numeric", month: "short" });

export const TD_STATUS = {
  requested: ["Demande envoyée", "Requested", "bg-sky-500/15 text-sky-500"],
  confirmed: ["Confirmé", "Confirmed", "bg-emerald-500/15 text-emerald-600"],
  completed: ["Effectué", "Completed", "bg-zinc-500/15 text-zinc-500"],
  declined: ["Indisponible", "Declined", "bg-red-500/15 text-red-500"],
  cancelled: ["Annulé", "Cancelled", "bg-zinc-500/15 text-zinc-500"],
};

const errText = (e, t) => e?.response?.data?.detail?.message || t("Impossible d'envoyer la demande", "Could not send the request");

function BookForm({ v, onDone }) {
  const { t } = useT();
  const { customer } = useAuth() || {};
  const [f, setF] = useState({ date: addDays(1), time: "10:00", name: "", phone: "", note: "", has_licence: false });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (customer) setF((c) => ({ ...c, name: customer.name || "", phone: customer.phone || "" })); }, [customer]);
  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/auto/test-drives", { vehicle_slug: v.slug, ...f, note: f.note || null, source: "web" });
      onDone(data.reference);
    } catch (err) { toast.error(errText(err, t)); } finally { setBusy(false); }
  };
  const inp = "h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-[#FF4C52]";
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="td-form">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-medium text-muted-foreground">{t("Date", "Date")}<input type="date" required min={addDays(0)} max={addDays(60)} value={f.date} onChange={set("date")} className={`${inp} mt-1`} data-testid="td-date" /></label>
        <label className="text-xs font-medium text-muted-foreground">{t("Heure", "Time")}<select value={f.time} onChange={set("time")} className={`${inp} mt-1`} data-testid="td-time">{SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
      </div>
      <input required minLength={2} value={f.name} onChange={set("name")} placeholder={t("Nom complet", "Full name")} className={inp} data-testid="td-name" />
      <input required minLength={8} value={f.phone} onChange={set("phone")} placeholder={t("Téléphone", "Phone")} className={inp} data-testid="td-phone" />
      <textarea value={f.note} onChange={set("note")} maxLength={1000} rows={2} placeholder={t("Message au vendeur (facultatif)", "Message to the seller (optional)")} className="w-full rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-[#FF4C52]" data-testid="td-note" />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={f.has_licence} onChange={set("has_licence")} className="mt-1 accent-[#FF4C52]" data-testid="td-licence" />{t("J'ai un permis de conduire valide et je l'apporterai.", "I hold a valid driving licence and will bring it.")}</label>
      <button disabled={busy || !f.has_licence} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white transition-opacity disabled:opacity-40" style={{ background: AUTO }} data-testid="td-submit">{busy ? <Loader2 size={16} className="animate-spin" /> : <CalendarCheck size={16} />}{t("Demander l'essai", "Request test drive")}</button>
      <p className="text-xs text-muted-foreground">{t("Le vendeur confirme le créneau ou en propose un autre. Vous recevez un SMS et suivez l'essai dans votre Activité.", "The seller confirms the slot or suggests another. You get an SMS and can follow it in your Activity.")}</p>
    </form>
  );
}

export function TestDriveButton({ v, compact = false }) {
  const { t } = useT();
  const { customer, openLogin } = useAuth() || {};
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(null);
  if (!["active", "changes_pending"].includes(v.status)) return null;
  const start = () => (customer ? (setDone(null), setOpen(true)) : openLogin?.(`/auto/vehicles/${v.slug}`));
  return (
    <>
      {compact
        ? <button onClick={start} className="rounded-full border border-border p-3" style={{ color: AUTO }} aria-label={t("Essai", "Test drive")} data-testid="auto-mobile-testdrive"><CalendarClock size={18} /></button>
        : <button onClick={start} className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 px-4 py-3 text-sm font-semibold transition-colors hover:bg-[#FF4C52]/10" style={{ borderColor: AUTO, color: AUTO }} data-testid="auto-testdrive-btn"><CalendarClock size={16} />{t("Réserver un essai", "Book a test drive")}</button>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md" data-testid="td-dialog">
          <DialogHeader><DialogTitle>{t("Essai routier", "Test drive")} · {v.title}</DialogTitle>
            <DialogDescription>{v.partner?.display_name}{v.partner?.address_text ? ` · ${v.partner.address_text}` : ""}</DialogDescription></DialogHeader>
          {done ? (
            <div className="space-y-4 py-2 text-center" data-testid="td-success">
              <CalendarCheck size={36} className="mx-auto" style={{ color: AUTO }} />
              <div className="text-lg font-bold">{t("Demande envoyée", "Request sent")} · {done}</div>
              <p className="text-sm text-muted-foreground">{t("Le vendeur va confirmer votre créneau.", "The seller will confirm your slot.")}</p>
              <Link to="/profile/activities?tab=vehicle" className="inline-block rounded-full px-5 py-2.5 text-sm font-semibold text-white" style={{ background: AUTO }} data-testid="td-success-activity">{t("Voir dans mon Activité", "See in my Activity")}</Link>
            </div>
          ) : <BookForm v={v} onDone={setDone} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DriveCard({ x, reload }) {
  const { fr, t } = useT();
  const [sfr, sen, cls] = TD_STATUS[x.status] || TD_STATUS.requested;
  const p = x.partner;
  const day = x.scheduled_date || x.requested_date;
  const time = x.scheduled_time || x.requested_time;
  const cancel = async () => {
    if (!window.confirm(t("Annuler cet essai ?", "Cancel this test drive?"))) return;
    try { await api.post(`/auto/test-drives/${x.id}/cancel`); reload(); } catch { toast.error(t("Impossible d'annuler", "Could not cancel")); }
  };
  return (
    <div className="flex gap-4 rounded-2xl border border-border p-4" data-testid={`td-card-${x.reference}`}>
      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-muted">{x.vehicle?.image ? <img src={img(x.vehicle.image, 300)} alt="" className="h-full w-full object-cover" /> : null}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{x.reference}</span><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${cls}`} data-testid={`td-status-${x.reference}`}>{t(sfr, sen)}</span></div>
        {x.vehicle ? <Link to={`/auto/vehicles/${x.vehicle.slug}`} className="mt-0.5 block truncate text-sm font-medium hover:underline">{x.vehicle.title}</Link> : null}
        <div className="mt-1 inline-flex items-center gap-1.5 text-sm" style={{ color: x.status === "confirmed" ? AUTO : undefined }} data-testid={`td-when-${x.reference}`}><CalendarClock size={14} />{fmtDay(day, fr)} · {time}
          {x.status === "confirmed" && x.scheduled_date && (x.scheduled_date !== x.requested_date || x.scheduled_time !== x.requested_time) ? <span className="text-xs text-muted-foreground">({t("nouveau créneau", "new slot")})</span> : null}</div>
        {p ? <div className="mt-2 flex flex-wrap items-center gap-3 text-sm"><Link to={`/auto/dealers/${p.slug}`} className="font-semibold" style={{ color: AUTO }}>{p.display_name}</Link>
          {p.phone ? <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 text-muted-foreground" data-testid={`td-call-${x.reference}`}><Phone size={13} />{p.phone}</a> : null}
          {p.whatsapp ? <a href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#25D366]"><MessageCircle size={13} />WhatsApp</a> : null}</div> : null}
        {["requested", "confirmed"].includes(x.status) ? <button onClick={cancel} className="mt-1 text-xs text-muted-foreground underline" data-testid={`td-cancel-${x.reference}`}>{t("Annuler", "Cancel")}</button> : null}
      </div>
    </div>
  );
}

export function MyTestDrives() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  const load = () => api.get("/auto/test-drives/mine").then((r) => setRows(r.data)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  if (!rows) return <Loader2 className="animate-spin" />;
  return (
    <section className="space-y-3" data-testid="my-test-drives">
      <h2 className="text-lg font-extrabold">{t("Mes essais", "My test drives")}</h2>
      {rows.length === 0
        ? <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground" data-testid="td-empty">{t("Aucun essai réservé. Réservez-en un depuis la fiche d'un véhicule.", "No test drives booked. Book one from any vehicle page.")} <Link to="/auto/vehicles" className="font-semibold" style={{ color: AUTO }}>{t("Voir les véhicules", "Browse vehicles")}</Link></div>
        : rows.map((x) => <DriveCard key={x.id} x={x} reload={load} />)}
    </section>
  );
}
