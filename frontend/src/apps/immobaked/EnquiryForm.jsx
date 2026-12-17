import React, { useState } from "react";
import { CalendarDays, CheckCircle2, Loader2, Send } from "lucide-react";

import { IMMO, immoApi, useT } from "./immo";

const today = () => new Date().toISOString().slice(0, 10);

export default function EnquiryForm({ p }) {
  const { t } = useT();
  const [f, setF] = useState({ name: "", phone: "+225", email: "", message: t(`Bonjour, je suis intéressé(e) par votre annonce ${p.reference}. Est-elle toujours disponible ?`, `Hello, I'm interested in your listing ${p.reference}. Is it still available?`), wants_visit: false, preferred_date: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const inp = "h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:border-[#A659FF]";

  if (p.is_sample) return <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm" data-testid="immo-enquiry-sample">{t("Ceci est une annonce exemple : les demandes ne sont pas envoyées.", "This is a sample listing: enquiries are not sent.")}</div>;
  if (sent) return (
    <div className="rounded-2xl border border-border p-5 text-center" data-testid="immo-enquiry-success">
      <CheckCircle2 size={36} color={IMMO} className="mx-auto" />
      <div className="mt-3 font-semibold">{t("Message envoyé", "Message sent")}</div>
      <div className="mt-1 text-sm text-muted-foreground">{t(`${p.agency?.display_name || "L'agence"} vous recontactera rapidement.`, `${p.agency?.display_name || "The agency"} will get back to you soon.`)}</div>
    </div>
  );

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await immoApi.enquire(p.slug, { ...f, email: f.email || null, preferred_date: f.wants_visit && f.preferred_date ? f.preferred_date : null, source: "web" });
      setSent(true);
    } catch (e2) {
      const d = e2?.response?.data?.detail;
      setErr(e2?.response?.status === 429 ? t("Trop de demandes, réessayez plus tard.", "Too many requests, try again later.") : e2?.response?.status === 422 ? t("Vérifiez votre nom, téléphone et message (10 caractères min.).", "Check your name, phone and message (10+ characters).") : d?.message || t("Envoi impossible, réessayez.", "Could not send, please try again."));
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-3" data-testid="immo-enquiry-form">
      <div className="text-sm font-semibold">{t("Envoyer un message", "Send a message")}</div>
      <input required minLength={2} placeholder={t("Votre nom", "Your name")} className={inp} value={f.name} onChange={set("name")} data-testid="immo-enq-name" />
      <input required placeholder={t("Téléphone", "Phone")} className={inp} value={f.phone} onChange={set("phone")} data-testid="immo-enq-phone" />
      <input type="email" placeholder={t("Email (facultatif)", "Email (optional)")} className={inp} value={f.email} onChange={set("email")} data-testid="immo-enq-email" />
      <textarea required minLength={10} rows={4} className={`${inp} h-auto py-3`} value={f.message} onChange={set("message")} data-testid="immo-enq-message" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.wants_visit} onChange={set("wants_visit")} className="accent-[#A659FF]" data-testid="immo-enq-visit" /><CalendarDays size={15} />{t("Je souhaite visiter", "I'd like to visit")}</label>
      {f.wants_visit ? <input type="date" min={today()} className={inp} value={f.preferred_date} onChange={set("preferred_date")} data-testid="immo-enq-date" /> : null}
      {err ? <p className="text-sm text-red-500" data-testid="immo-enq-error">{err}</p> : null}
      <button type="submit" disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white disabled:opacity-60" style={{ background: IMMO }} data-testid="immo-enq-submit">{busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}{t("Envoyer", "Send")}</button>
    </form>
  );
}
