import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Loader2, Mail, MessageCircle, PhoneCall, Phone } from "lucide-react";
import { toast } from "sonner";

import { OPTIONS } from "@/apps/autobaked/auto";
import { RED, autoPartnerApi, errMsg, fcfa, img, isFr, t } from "./api";

const opt = (g, k) => (OPTIONS[g]?.[k] ? OPTIONS[g][k][isFr() ? 0 : 1] : k);

const ST = { new: ["Nouveau", "New"], assigned: ["Nouveau", "New"], in_progress: ["En cours", "In progress"], offer_made: ["Offre envoyée", "Offer sent"], listed: ["Mis en vente", "Listed"], closed: ["Clôturé", "Closed"], rejected: ["Non retenu", "Declined"], cancelled: ["Annulé par le propriétaire", "Cancelled by the owner"] };
const CONTACT = { phone: ["un appel", "a call"], whatsapp: ["WhatsApp", "WhatsApp"], email: ["un email", "email"], callback: ["être rappelé", "a callback"] };

async function openDoc(lid, id) {
  try { const { data } = await autoPartnerApi.get(`/auto/partner/owner-leads/${lid}/documents/${id}`, { responseType: "blob" }); window.open(URL.createObjectURL(data), "_blank"); } catch { toast.error(t("Document indisponible", "Document unavailable")); }
}

function Actions({ x, reload }) {
  const [note, setNote] = useState(x.partner_note || "");
  const [offer, setOffer] = useState(x.offer_amount ? String(x.offer_amount) : "");
  const [offerNote, setOfferNote] = useState(x.offer_note || "");
  const set = async (status) => {
    try { await autoPartnerApi.post(`/auto/partner/owner-leads/${x.id}/status`, { status, note, offer_amount: status === "offer_made" ? Number(offer) || null : undefined, offer_note: offerNote || null }); toast.success(t("Mis à jour", "Updated")); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  if (["closed", "rejected", "cancelled"].includes(x.status)) return null;
  const inp = "h-9 min-w-0 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm outline-none";
  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input type="number" min={1} value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={t("Votre offre (FCFA)", "Your offer (FCFA)")} className={`${inp} w-44`} data-testid={`auto-lead-offer-amount-${x.reference}`} />
        <input value={offerNote} onChange={(e) => setOfferNote(e.target.value)} placeholder={t("Conditions de l'offre (facultatif)", "Offer conditions (optional)")} className={`${inp} flex-1`} data-testid={`auto-lead-offer-note-${x.reference}`} />
        <button disabled={!Number(offer)} onClick={() => set("offer_made")} className="h-9 rounded-full px-4 text-xs font-semibold text-white disabled:opacity-40" style={{ background: RED }} data-testid={`auto-lead-offer-${x.reference}`}>{t("Envoyer l'offre", "Send offer")}</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Note interne (facultatif)", "Internal note (optional)")} className={`${inp} flex-1`} data-testid={`auto-lead-note-${x.reference}`} />
        {["in_progress", "listed", "closed"].filter((s) => s !== x.status).map((s) => <button key={s} onClick={() => set(s)} className="h-9 rounded-full border border-white/12 px-3.5 text-xs text-white/80 hover:bg-white/[0.06]" data-testid={`auto-lead-${s}-${x.reference}`}>{t(...ST[s])}</button>)}
      </div>
    </div>
  );
}

function LeadCard({ x, reload }) {
  const digits = (x.whatsapp || x.phone).replace(/\D/g, "");
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5" data-testid={`auto-lead-${x.reference}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex gap-1.5">{x.images.slice(0, 3).map((u) => <a key={u} href={img(u)} target="_blank" rel="noreferrer"><img src={img(u)} alt="" className="h-16 w-16 rounded-xl object-cover" /></a>)}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><b>{x.reference}</b>
            <span className="rounded-full bg-[#FF4C52]/20 px-2.5 py-0.5 text-[11px] text-[#FF9A9D]" data-testid={`auto-lead-status-${x.reference}`}>{t(...ST[x.status])}</span>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-white/70">{x.kind === "trade_in" ? t("Reprise", "Trade-in") : t("Vente", "Sale")} · {x.route === "direct" ? t("demande directe", "direct request") : t("confiée par BAKED", "assigned by BAKED")}</span></div>
          <div className="mt-1 text-sm text-white/80">{x.vehicle} · {x.year} · {Number(x.mileage_km).toLocaleString("fr-FR")} km{x.fuel_type ? ` · ${opt("fuel_type", x.fuel_type)}` : ""}{x.transmission ? ` · ${opt("transmission", x.transmission)}` : ""} · {x.location?.name}</div>
          {x.asking_price ? <div className="mt-1 text-sm font-semibold" style={{ color: RED }}>{t("Prix souhaité :", "Asking price:")} {fcfa(x.asking_price)}</div> : null}
          <p className="mt-2 whitespace-pre-line text-sm text-white/75">{x.description}</p>
          {x.kind === "trade_in" ? <div className="mt-2 rounded-2xl border border-white/10 p-3 text-sm" data-testid={`auto-lead-trade-${x.reference}`}><span className="text-white/50">{t("Souhaite en échange :", "Wants in exchange:")} </span>{x.trade_in_vehicle ? <Link to={`/auto/vehicles/${x.trade_in_vehicle.slug}`} target="_blank" className="font-semibold" style={{ color: RED }}>{x.trade_in_vehicle.reference}{x.trade_in_vehicle.price ? ` (${fcfa(x.trade_in_vehicle.price)})` : ""}</Link> : null} {x.trade_in_wish}</div> : null}
          {x.documents.map((d) => <button key={d.id} onClick={() => openDoc(x.id, d.id)} className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-xs" data-testid={`auto-lead-doc-${x.reference}`}><FileText size={13} />{t("Carte grise", "Registration card")}</button>)}
          <div className="mt-2 text-sm"><b>{x.name}</b> · {t("préfère", "prefers")} {t(...CONTACT[x.contact_method])}{x.callback_time ? <span className="text-amber-300" data-testid={`auto-lead-callback-${x.reference}`}> — {x.callback_time}</span> : null}</div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={`tel:${x.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm">{x.contact_method === "callback" ? <PhoneCall size={14} /> : <Phone size={14} />}{x.phone}</a>
        <a href={`https://wa.me/${digits.length === 10 ? `225${digits}` : digits}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white"><MessageCircle size={14} />WhatsApp</a>
        {x.email ? <a href={`mailto:${x.email}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm"><Mail size={14} />{x.email}</a> : null}
      </div>
      <Actions x={x} reload={reload} />
      <div className="mt-2 text-xs text-white/40">{t("Reçue le", "Received on")} {x.assigned_at ? new Date(x.assigned_at).toLocaleDateString(isFr() ? "fr-FR" : "en-GB") : "—"}</div>
    </div>
  );
}

export default function OwnerLeadsPage() {
  const [rows, setRows] = useState(null);
  const load = () => autoPartnerApi.get("/auto/partner/owner-leads").then((r) => setRows(r.data)).catch((e) => toast.error(errMsg(e)));
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-8" data-testid="auto-owner-leads">
      <div>
        <p className="text-xs uppercase tracking-[0.2em]" style={{ color: RED }}>{t("Vente & reprise", "Sell & trade-in")}</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">{t("Propriétaires", "Owners")}</h1>
        <p className="mt-2 text-sm text-white/55">{t("Contactez le propriétaire, organisez l'inspection et faites une offre. Pour revendre le véhicule, créez une annonce : elle sera vérifiée par BAKED avant mise en ligne. Paiement et transfert se font hors ligne.", "Contact the owner, arrange the inspection and make an offer. To resell the vehicle, create a listing: BAKED reviews it before it goes live. Payment and transfer happen offline.")}</p>
      </div>
      <div className="space-y-3">{!rows ? <Loader2 className="animate-spin" /> : rows.length === 0
        ? <div className="rounded-3xl border border-dashed border-white/15 p-12 text-center text-white/60" data-testid="auto-owner-leads-empty">{t("Aucune demande de propriétaire pour le moment.", "No owner requests yet.")}</div>
        : rows.map((x) => <LeadCard key={x.id} x={x} reload={load} />)}</div>
    </div>
  );
}
