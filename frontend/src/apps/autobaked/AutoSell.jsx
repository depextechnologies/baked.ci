import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Building2, CheckCircle2, FileCheck2, ImagePlus, Loader2, Paperclip, Repeat, Search, ShieldCheck, X } from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";
import { AUTO, OPTIONS, autoApi, fcfa, img, pick, useT, useTop } from "./auto";

const inp = "h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:border-[#FF4C52]";
const Label = ({ children }) => <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{children}</span>;
const Pill = ({ on, children, ...r }) => <button type="button" {...r} className={`rounded-full border px-4 py-2 text-sm transition-colors ${on ? "border-transparent text-white" : "border-border hover:bg-muted"}`} style={on ? { background: AUTO } : undefined}>{children}</button>;

function Photos({ images, setImages, t }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState("");
  const add = async (files) => {
    setErr("");
    for (const f of Array.from(files || []).slice(0, 10 - images.length)) {
      if (f.size > 8 * 1024 * 1024) { setErr(t("Chaque photo doit faire 8 Mo maximum", "Each photo must be 8 MB or less")); continue; }
      setBusy((n) => n + 1);
      const fd = new FormData(); fd.append("file", f);
      try { const { data } = await api.post("/auto/owner-leads/uploads", fd); setImages((c) => [...c, data.url]); } catch { setErr(t("Photo refusée (JPG, PNG ou WEBP)", "Photo rejected (JPG, PNG or WEBP)")); }
      setBusy((n) => n - 1);
    }
    if (ref.current) ref.current.value = "";
  };
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {images.map((u) => (
          <div key={u} className="relative aspect-square overflow-hidden rounded-xl bg-muted"><img src={img(u)} alt="" className="h-full w-full object-cover" />
            <button type="button" onClick={() => setImages((c) => c.filter((x) => x !== u))} className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white" data-testid="auto-sell-photo-remove"><X size={12} /></button></div>))}
        {Array.from({ length: busy }).map((_, i) => <div key={i} className="flex aspect-square items-center justify-center rounded-xl bg-muted"><Loader2 className="animate-spin" size={18} /></div>)}
        {images.length + busy < 10 ? <button type="button" onClick={() => ref.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-xs text-muted-foreground hover:border-[#FF4C52]" data-testid="auto-sell-photo-add"><ImagePlus size={20} />{t("Ajouter", "Add")}</button> : null}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => add(e.target.files)} data-testid="auto-sell-photo-input" />
      <p className="mt-1.5 text-xs text-muted-foreground">{err || t("1 à 10 photos : extérieur, intérieur, compteur. Elles ne sont pas publiées.", "1 to 10 photos: exterior, interior, odometer. They are not published.")}</p>
    </div>
  );
}

function RegistrationCard({ value, onChange, t }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pickFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setErr(t("10 Mo maximum", "10 MB maximum")); return; }
    setBusy(true); setErr("");
    try { const fd = new FormData(); fd.append("file", f); onChange((await api.post("/auto/owner-leads/documents", fd)).data); } catch { setErr(t("Fichier refusé (PDF, JPG, PNG, WEBP)", "File rejected (PDF, JPG, PNG, WEBP)")); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3" data-testid="auto-sell-regcard">
      <div className="min-w-0 text-sm"><div className="font-medium">{t("Carte grise (facultatif)", "Registration card (optional)")}</div>
        {value ? <div className="mt-0.5 flex items-center gap-1.5 text-xs text-emerald-600" data-testid="auto-sell-regcard-attached"><FileCheck2 size={13} />{value.name}</div> : <div className="text-xs text-muted-foreground">{err || t("Privée : seuls BAKED et le professionnel la voient.", "Private: only BAKED and the professional see it.")}</div>}</div>
      <div className="flex gap-2">
        {value ? <button type="button" onClick={() => onChange(null)} className="rounded-full p-1.5 text-muted-foreground" data-testid="auto-sell-regcard-remove"><X size={14} /></button> : null}
        <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs" data-testid="auto-sell-regcard-pick">{busy ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}{value ? t("Remplacer", "Replace") : t("Joindre", "Attach")}</button>
      </div>
      <input ref={ref} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" hidden onChange={pickFile} data-testid="auto-sell-regcard-input" />
    </div>
  );
}

function Success({ done, partner, t }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center" data-testid="auto-sell-success">
      <CheckCircle2 size={56} color={AUTO} className="mx-auto" />
      <h1 className="mt-5 text-3xl font-extrabold">{t("Demande envoyée", "Request sent")}</h1>
      <p className="mt-3 text-muted-foreground">{done.route === "direct" ? t(`${partner?.display_name || "Le professionnel"} a reçu votre demande et va vous contacter.`, `${partner?.display_name || "The professional"} has received your request and will contact you.`) : t("L'équipe BAKED étudie votre véhicule et le confie à un concessionnaire ou courtier vérifié, qui vous contactera.", "The BAKED team reviews your vehicle and passes it to a verified dealer or broker, who will contact you.")}</p>
      <div className="mx-auto mt-6 w-fit rounded-2xl border border-border px-6 py-4"><div className="text-xs uppercase tracking-widest text-muted-foreground">{t("Référence", "Reference")}</div><div className="mt-1 text-2xl font-bold" data-testid="auto-sell-reference">{done.reference}</div></div>
      <p className="mt-4 text-sm text-muted-foreground">{t("Vous recevrez un SMS quand la demande est transmise, quand une offre est faite et à la clôture.", "You'll get an SMS when it's passed on, when an offer is made and when it's closed.")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/profile/activities?tab=vehicle" className="rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: AUTO }} data-testid="auto-sell-track">{t("Suivre ma demande", "Track my request")}</Link>
        <Link to="/auto" className="rounded-full border border-border px-6 py-3 text-sm font-semibold" data-testid="auto-sell-home">bAUTO</Link>
      </div>
    </div>
  );
}

const BLANK = { name: "", phone: "+225", whatsapp: "", email: "", contact_method: "phone", callback_time: "", brand_id: "", model_id: "", model_text: "", category_id: "", year: "", mileage_km: "", fuel_type: "", transmission: "", location_id: "", asking_price: "", description: "", trade_in_wish: "" };

export function AutoSellForm({ kind: initialKind, partnerSlug, vehicleSlug, contact }) {
  const { fr, t } = useT();
  const { customer, openLogin } = useAuth() || {};
  const [kind, setKind] = useState(initialKind);
  const [tax, setTax] = useState(null);
  const [partner, setPartner] = useState(null);
  const [wanted, setWanted] = useState(null);
  const [images, setImages] = useState([]);
  const [card, setCard] = useState(null);
  const [f, setF] = useState({ ...BLANK, contact_method: contact === "callback" ? "callback" : "phone" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);
  useEffect(() => { Promise.all([autoApi.brands(), autoApi.categories(), autoApi.locations()]).then(([brands, categories, locations]) => setTax({ brands, categories, locations })).catch(() => setTax({ brands: [], categories: [], locations: [] })); }, []);
  useEffect(() => { if (partnerSlug) autoApi.dealer(partnerSlug).then(setPartner).catch(() => setPartner(null)); }, [partnerSlug]);
  useEffect(() => { if (vehicleSlug) autoApi.vehicle(vehicleSlug).then(setWanted).catch(() => setWanted(null)); }, [vehicleSlug]);
  useEffect(() => { if (customer) setF((c) => ({ ...c, name: c.name || customer.name || [customer.first_name, customer.last_name].filter(Boolean).join(" ") || "", email: c.email || customer.email || "", phone: c.phone !== "+225" ? c.phone : customer.phone || c.phone })); }, [customer]);
  const models = tax?.brands.find((x) => x.id === f.brand_id)?.models || [];
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const here = `${window.location.pathname}${window.location.search}`;
  const direct = !!(partnerSlug && partner?.accepts_requests);

  if (!customer) return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center" data-testid="auto-sell-login">
      <ShieldCheck size={44} color={AUTO} className="mx-auto" />
      <h1 className="mt-4 text-2xl font-extrabold">{t("Connectez-vous pour continuer", "Sign in to continue")}</h1>
      <p className="mt-2 text-muted-foreground">{t("Votre demande est liée à votre compte BAKED pour la suivre dans vos Activités.", "Your request is linked to your BAKED account so you can follow it in your Activity.")}</p>
      <button onClick={() => openLogin?.(here)} className="mt-6 rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: AUTO }} data-testid="auto-sell-login-btn">{t("Se connecter", "Sign in")}</button>
    </div>
  );
  if (done) return <Success done={done} partner={partner} t={t} />;

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!f.brand_id || !f.location_id) { setErr(t("Choisissez la marque et la commune.", "Choose the brand and commune.")); return; }
    if (!images.length) { setErr(t("Ajoutez au moins une photo du véhicule.", "Add at least one photo of the vehicle.")); return; }
    if (kind === "trade_in" && !wanted && !f.trade_in_wish.trim()) { setErr(t("Indiquez le véhicule souhaité en échange.", "Tell us the vehicle you want in exchange.")); return; }
    setBusy(true);
    try {
      const body = { ...f, kind, route: direct ? "direct" : "baked", partner_slug: direct ? partnerSlug : null, images, registration_card_ref: card?.ref || null,
        trade_in_vehicle_slug: kind === "trade_in" && wanted ? wanted.slug : null, model_id: f.model_id || null, category_id: f.category_id || null,
        fuel_type: f.fuel_type || null, transmission: f.transmission || null, whatsapp: f.whatsapp || null, email: f.email || null,
        year: Number(f.year), mileage_km: Number(f.mileage_km), asking_price: f.asking_price ? Number(f.asking_price) : null, source: "web" };
      setDone((await api.post("/auto/owner-leads", body)).data);
    } catch (e2) {
      const d = e2?.response?.data?.detail;
      setErr(e2?.response?.status === 429 ? t("Trop de demandes, réessayez plus tard.", "Too many requests, try again later.") : Array.isArray(d) ? t("Vérifiez les champs : téléphone valide, année, kilométrage et description (20 caractères min.).", "Check the fields: valid phone, year, mileage and description (20+ characters).") : d?.message || t("Envoi impossible, réessayez.", "Could not send, please try again."));
    } finally { setBusy(false); }
  };

  const communes = tax?.locations.filter((l) => l.level === "commune") || [];
  const opt = (g) => Object.entries(OPTIONS[g]).map(([k, v]) => <option key={k} value={k}>{v[fr ? 0 : 1]}</option>);
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-6" data-testid="auto-sell-form-page">
      <Link to={partnerSlug ? `/auto/dealers/${partnerSlug}` : "/auto/sell"} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="auto-sell-back"><ArrowLeft size={15} />{t("Retour", "Back")}</Link>
      <h1 className="mt-4 text-4xl font-extrabold">{kind === "trade_in" ? t("Reprise de mon véhicule", "Trade in my vehicle") : t("Vendre mon véhicule", "Sell my vehicle")}</h1>
      <p className="mt-2 text-sm text-muted-foreground" data-testid="auto-sell-recipient">{direct ? t(`Envoyé directement à ${partner?.display_name || "ce professionnel"}. BAKED suit la demande.`, `Sent straight to ${partner?.display_name || "this professional"}. BAKED monitors the request.`) : t("BAKED choisit pour vous un concessionnaire ou courtier vérifié près de chez vous.", "BAKED picks a verified dealer or broker near you.")}</p>
      {!tax ? <Loader2 className="mt-10 animate-spin" /> : (
        <form onSubmit={submit} className="mt-8 space-y-8" data-testid="auto-sell-form">
          <div className="flex gap-2">{[["sell", t("Vendre", "Sell")], ["trade_in", t("Reprise / échange", "Trade-in")]].map(([k, l]) => <Pill key={k} on={kind === k} onClick={() => setKind(k)} data-testid={`auto-sell-kind-${k}`}>{l}</Pill>)}</div>
          <section className="space-y-4 rounded-3xl border border-border p-5 sm:p-6">
            <h2 className="font-bold">{t("Votre véhicule", "Your vehicle")}</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block"><Label>{t("Marque", "Brand")}</Label><select required className={inp} value={f.brand_id} onChange={(e) => setF({ ...f, brand_id: e.target.value, model_id: "" })} data-testid="auto-sell-brand"><option value="">{t("Choisir…", "Choose…")}</option>{tax.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
              <label className="block"><Label>{t("Modèle", "Model")}</Label>{models.length ? <select className={inp} value={f.model_id} onChange={set("model_id")} data-testid="auto-sell-model"><option value="">{t("Autre…", "Other…")}</option>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select> : <input className={inp} value={f.model_text} onChange={set("model_text")} data-testid="auto-sell-model-text" />}</label>
              <label className="block"><Label>{t("Catégorie", "Category")}</Label><select className={inp} value={f.category_id} onChange={set("category_id")} data-testid="auto-sell-category"><option value="">—</option>{tax.categories.map((c) => <option key={c.id} value={c.id}>{pick(fr, c, "name")}</option>)}</select></label>
              {models.length && !f.model_id ? <label className="block sm:col-span-3"><Label>{t("Modèle (si absent de la liste)", "Model (if not listed)")}</Label><input className={inp} value={f.model_text} onChange={set("model_text")} data-testid="auto-sell-model-other" /></label> : null}
              <label className="block"><Label>{t("Année", "Year")}</Label><input required type="number" min={1950} max={2030} className={inp} value={f.year} onChange={set("year")} data-testid="auto-sell-year" /></label>
              <label className="block"><Label>{t("Kilométrage (km)", "Mileage (km)")}</Label><input required type="number" min={0} className={inp} value={f.mileage_km} onChange={set("mileage_km")} data-testid="auto-sell-mileage" /></label>
              <label className="block"><Label>{t("Prix souhaité (FCFA)", "Asking price (FCFA)")}</Label><input type="number" min={1} className={inp} value={f.asking_price} onChange={set("asking_price")} data-testid="auto-sell-price" /></label>
              <label className="block"><Label>{t("Carburant", "Fuel")}</Label><select className={inp} value={f.fuel_type} onChange={set("fuel_type")} data-testid="auto-sell-fuel"><option value="">—</option>{opt("fuel_type")}</select></label>
              <label className="block"><Label>{t("Boîte", "Gearbox")}</Label><select className={inp} value={f.transmission} onChange={set("transmission")} data-testid="auto-sell-transmission"><option value="">—</option>{opt("transmission")}</select></label>
              <label className="block"><Label>{t("Commune / quartier", "Commune / neighbourhood")}</Label><select required className={inp} value={f.location_id} onChange={set("location_id")} data-testid="auto-sell-location"><option value="">{t("Choisir…", "Choose…")}</option>
                {communes.map((c) => <optgroup key={c.id} label={c.name}><option value={c.id}>{c.name}</option>{tax.locations.filter((n) => n.parent_id === c.id).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</optgroup>)}</select></label>
            </div>
            <label className="block"><Label>{t("Description", "Description")}</Label><textarea required minLength={20} rows={4} className={`${inp} h-auto py-3`} value={f.description} onChange={set("description")} placeholder={t("État, entretien, options, accidents éventuels…", "Condition, servicing, options, any accidents…")} data-testid="auto-sell-description" /></label>
            <div><Label>{t("Photos", "Photos")}</Label><Photos images={images} setImages={setImages} t={t} /></div>
            <RegistrationCard value={card} onChange={setCard} t={t} />
          </section>
          {kind === "trade_in" ? (
            <section className="space-y-3 rounded-3xl border border-border p-5 sm:p-6" data-testid="auto-sell-trade">
              <h2 className="flex items-center gap-2 font-bold"><Repeat size={17} />{t("Véhicule souhaité en échange", "Vehicle you want in exchange")}</h2>
              {wanted ? (
                <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3" data-testid="auto-sell-wanted">
                  <img src={img(wanted.images?.[0])} alt="" className="h-14 w-20 rounded-lg object-cover" />
                  <div className="min-w-0"><div className="truncate font-semibold">{wanted.title} {wanted.year_manufactured}</div><div className="text-xs text-muted-foreground">{wanted.price ? fcfa(wanted.price) : ""} · {wanted.reference}</div></div>
                </div>
              ) : null}
              <textarea rows={2} className={`${inp} h-auto py-3`} value={f.trade_in_wish} onChange={set("trade_in_wish")} placeholder={wanted ? t("Précisions (facultatif)", "Details (optional)") : t("Ex. SUV automatique récent, budget complémentaire 5 M FCFA", "E.g. recent automatic SUV, extra budget 5M FCFA")} data-testid="auto-sell-trade-wish" />
              {!wanted ? <Link to="/auto/vehicles" className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: AUTO }} data-testid="auto-sell-browse"><Search size={14} />{t("Choisir un véhicule dans le catalogue", "Pick a vehicle from the catalogue")}</Link> : null}
            </section>
          ) : null}
          <section className="space-y-4 rounded-3xl border border-border p-5 sm:p-6">
            <h2 className="font-bold">{t("Vos coordonnées", "Your details")}</h2>
            <label className="block"><Label>{t("Nom complet", "Full name")}</Label><input required minLength={2} className={inp} value={f.name} onChange={set("name")} data-testid="auto-sell-name" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block"><Label>{t("Téléphone", "Phone")}</Label><input required className={inp} value={f.phone} onChange={set("phone")} data-testid="auto-sell-phone" /></label>
              <label className="block"><Label>WhatsApp</Label><input className={inp} value={f.whatsapp} onChange={set("whatsapp")} placeholder={t("Si différent", "If different")} data-testid="auto-sell-whatsapp" /></label>
            </div>
            <label className="block"><Label>Email</Label><input type="email" className={inp} value={f.email} onChange={set("email")} data-testid="auto-sell-email" /></label>
            <div><Label>{t("Contact préféré", "Preferred contact")}</Label><div className="flex flex-wrap gap-2">{[["phone", t("Appel", "Call")], ["whatsapp", "WhatsApp"], ["email", "Email"], ["callback", t("Être rappelé", "Callback")]].map(([k, l]) => <Pill key={k} on={f.contact_method === k} onClick={() => setF({ ...f, contact_method: k })} data-testid={`auto-sell-contact-${k}`}>{l}</Pill>)}</div></div>
            {f.contact_method === "callback" ? <label className="block"><Label>{t("Quand vous rappeler ?", "When should we call you back?")}</Label><input required className={inp} value={f.callback_time} onChange={set("callback_time")} placeholder={t("Ex. demain entre 10h et 12h", "E.g. tomorrow 10am–12pm")} data-testid="auto-sell-callback-time" /></label> : null}
          </section>
          {err ? <p className="text-sm text-red-500" data-testid="auto-sell-error">{err}</p> : null}
          <button type="submit" disabled={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white disabled:opacity-60 sm:w-auto sm:px-10" style={{ background: AUTO }} data-testid="auto-sell-submit">{busy ? <Loader2 size={16} className="animate-spin" /> : null}{t("Envoyer ma demande", "Send my request")}</button>
          <p className="text-xs text-muted-foreground">{t("BAKED ne prend aucun paiement : la négociation, le paiement et le transfert de propriété se font directement avec le professionnel.", "BAKED takes no payment: negotiation, payment and ownership transfer happen directly with the professional.")}</p>
        </form>
      )}
    </div>
  );
}

export default function AutoSell({ kind }) {
  const { t } = useT();
  const [sp] = useSearchParams();
  const k = kind === "tradein" ? "trade_in" : "sell";
  const [picked, setPicked] = useState(false);
  const form = picked || !!(sp.get("partner") || sp.get("vehicle") || sp.get("start"));
  useTop(form);
  if (form) return <AutoSellForm kind={k} partnerSlug={sp.get("partner")} vehicleSlug={sp.get("vehicle")} contact={sp.get("contact")} />;
  const cards = [
    [ShieldCheck, t("BAKED trouve un professionnel pour moi", "Let BAKED find a dealer or broker"), t("Décrivez votre véhicule : l'équipe BAKED le confie au concessionnaire ou courtier vérifié le mieux placé (commune, marque, spécialité).", "Describe your vehicle: the BAKED team passes it to the best-placed verified dealer or broker (area, brand, specialty)."), () => setPicked(true), "auto-sell-option-baked"],
    [Building2, t("Je choisis moi-même", "Choose a dealer myself"), t("Parcourez les professionnels vérifiés, filtrez par commune et spécialité, puis contactez-les par formulaire, WhatsApp, appel ou demande de rappel.", "Browse verified professionals, filter by area and specialty, then contact them by form, WhatsApp, call or callback request."), null, "auto-sell-option-direct"],
  ];
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6" data-testid={`auto-${kind}-page`}>
      <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: AUTO }}>bAUTO</p>
      <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">{k === "trade_in" ? t("Faire reprendre mon véhicule", "Trade in my vehicle") : t("Vendre mon véhicule", "Sell my vehicle")}</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">{t("Gratuit et sans engagement. Seuls des professionnels vérifiés par BAKED vous contactent ; la vente se conclut hors ligne.", "Free, no commitment. Only BAKED-verified professionals contact you; the sale is completed offline.")}</p>
      <div className="mt-10 grid gap-5 md:grid-cols-2">{cards.map(([I, title, desc, onClick, id]) => {
        const body = (<><span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: AUTO }}><I size={22} /></span><div className="mt-5 text-xl font-bold">{title}</div><p className="mt-2 text-sm text-muted-foreground">{desc}</p><span className="mt-6 inline-block text-sm font-semibold" style={{ color: AUTO }}>{t("Commencer →", "Start →")}</span></>);
        const cls = "block rounded-3xl border border-border p-7 text-left transition-[transform,border-color] hover:-translate-y-0.5 hover:border-[#FF4C52]";
        return onClick ? <button key={id} onClick={onClick} className={cls} data-testid={id}>{body}</button> : <Link key={id} to={`/auto/dealers?verified=1&for=${k}`} className={cls} data-testid={id}>{body}</Link>;
      })}</div>
      <p className="mt-12 text-sm text-muted-foreground">{t("Vous êtes concessionnaire ou courtier ?", "Are you a dealership or broker?")} <Link to="/auto/partner/register" className="font-semibold" style={{ color: AUTO }} data-testid={`auto-${kind}-become-partner`}>{t("Devenir partenaire bAUTO", "Become a bAUTO partner")}</Link></p>
    </div>
  );
}
