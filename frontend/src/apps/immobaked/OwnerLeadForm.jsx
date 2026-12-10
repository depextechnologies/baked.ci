import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, ImagePlus, Loader2, X } from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/contexts/BakedContexts";
import { IMMO, immoApi, img, pick, useT } from "./immo";

const inp = "h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:border-[#A659FF]";
const Label = ({ children }) => <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{children}</span>;
const Pill = ({ on, children, ...r }) => <button type="button" {...r} className={`rounded-full border px-4 py-2 text-sm transition-colors ${on ? "border-transparent text-white" : "border-border hover:bg-muted"}`} style={on ? { background: IMMO } : undefined}>{children}</button>;

function Photos({ images, setImages, t }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState("");
  const pick = async (files) => {
    setErr("");
    for (const f of Array.from(files || []).slice(0, 12 - images.length)) {
      if (f.size > 8 * 1024 * 1024) { setErr(t("Chaque photo doit faire 8 Mo maximum", "Each photo must be 8 MB or less")); continue; }
      setBusy((n) => n + 1);
      const fd = new FormData(); fd.append("file", f);
      try { const { data } = await api.post("/immo/owner-leads/uploads", fd); setImages((c) => [...c, data.url]); } catch { setErr(t("Photo refusée (JPG, PNG ou WEBP)", "Photo rejected (JPG, PNG or WEBP)")); }
      setBusy((n) => n - 1);
    }
    if (ref.current) ref.current.value = "";
  };
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {images.map((u) => (
          <div key={u} className="relative aspect-square overflow-hidden rounded-xl bg-muted"><img src={img(u)} alt="" className="h-full w-full object-cover" />
            <button type="button" onClick={() => setImages((c) => c.filter((x) => x !== u))} className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white" data-testid="immo-owner-photo-remove"><X size={12} /></button></div>
        ))}
        {Array.from({ length: busy }).map((_, i) => <div key={i} className="flex aspect-square items-center justify-center rounded-xl bg-muted"><Loader2 className="animate-spin" size={18} /></div>)}
        {images.length + busy < 12 ? <button type="button" onClick={() => ref.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-xs text-muted-foreground hover:border-[#A659FF]" data-testid="immo-owner-photo-add"><ImagePlus size={20} />{t("Ajouter", "Add")}</button> : null}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => pick(e.target.files)} data-testid="immo-owner-photo-input" />
      <p className="mt-1.5 text-xs text-muted-foreground">{err || t("Jusqu'à 12 photos, 8 Mo max chacune. Elles ne seront pas publiées.", "Up to 12 photos, 8 MB each. They won't be published.")}</p>
    </div>
  );
}

export default function OwnerLeadForm() {
  const { fr, t } = useT();
  const { customer, openLogin } = useAuth() || {};
  const [tax, setTax] = useState(null);
  const [images, setImages] = useState([]);
  const [f, setF] = useState({ name: "", phone: "+225", whatsapp: "", email: "", category_id: "", transaction_type: "sale", location_id: "", address_text: "", price: "", description: "", contact_method: "phone" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);
  useEffect(() => { immoApi.taxonomy().then(setTax).catch(() => setTax({ categories: [], locations: [] })); }, []);
  useEffect(() => { if (customer) setF((c) => ({ ...c, name: c.name || customer.name || customer.full_name || "", email: c.email || customer.email || "", phone: c.phone !== "+225" ? c.phone : customer.phone || c.phone })); }, [customer]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!f.category_id || !f.location_id) { setErr(t("Choisissez le type de bien et la commune.", "Choose the property type and commune.")); return; }
    setBusy(true);
    try {
      const body = { ...f, images, whatsapp: f.whatsapp || null, email: f.email || null, price: f.price ? Number(f.price) : null, source: "web" };
      setDone((await api.post("/immo/owner-leads", body)).data);
    } catch (e2) {
      const d = e2?.response?.data?.detail;
      setErr(e2?.response?.status === 429 ? t("Trop de demandes, réessayez plus tard.", "Too many requests, try again later.") : Array.isArray(d) ? t("Vérifiez les champs : nom, téléphone valide, adresse et description (20 caractères min.).", "Check the fields: name, valid phone, address and description (20+ characters).") : d?.message || t("Envoi impossible, réessayez.", "Could not send, please try again."));
    } finally { setBusy(false); }
  };

  if (done) return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center" data-testid="immo-owner-success">
      <CheckCircle2 size={56} color={IMMO} className="mx-auto" />
      <h1 className="mt-5 text-3xl font-extrabold">{t("Demande envoyée", "Request sent")}</h1>
      <p className="mt-3 text-muted-foreground">{t("L'équipe BAKED étudie votre bien et le confie à une agence ou un courtier vérifié, qui vous contactera.", "The BAKED team reviews your property and passes it to a verified agency or broker, who will contact you.")}</p>
      <div className="mx-auto mt-6 w-fit rounded-2xl border border-border px-6 py-4"><div className="text-xs uppercase tracking-widest text-muted-foreground">{t("Référence", "Reference")}</div><div className="mt-1 text-2xl font-bold" data-testid="immo-owner-reference">{done.reference}</div></div>
      <p className="mt-4 text-sm text-muted-foreground" data-testid="immo-owner-sms-note">{t("Vous recevrez un SMS dès que votre bien est confié à un partenaire, puis quand il est en ligne.", "You'll get an SMS as soon as your property is assigned to a partner, and again when it goes live.")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {done.tracked ? <Link to="/profile/property-requests" className="rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: IMMO }} data-testid="immo-owner-track">{t("Suivre ma demande", "Track my request")}</Link>
          : <p className="text-sm text-muted-foreground">{t("Conservez cette référence : connectez-vous la prochaine fois pour suivre vos demandes dans votre profil.", "Keep this reference: sign in next time to track your requests from your profile.")}</p>}
        <Link to="/immo" className="rounded-full border border-border px-6 py-3 text-sm font-semibold" data-testid="immo-owner-home">bIMMO</Link>
      </div>
    </div>
  );

  const communes = tax?.locations.filter((l) => l.level === "commune") || [];
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-6" data-testid="immo-owner-form-page">
      <Link to="/immo/owner" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="immo-owner-form-back"><ArrowLeft size={15} />{t("Retour", "Back")}</Link>
      <h1 className="mt-4 text-4xl font-extrabold">{t("Confier mon bien", "Submit my property")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("Ces informations restent privées : seuls BAKED et le partenaire choisi les verront.", "This stays private: only BAKED and the chosen partner will see it.")}</p>
      {!customer ? <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/50 p-4 text-sm" data-testid="immo-owner-login-hint">{t("Connectez-vous pour suivre l'avancement depuis votre profil.", "Sign in to track progress from your profile.")}<button type="button" onClick={() => openLogin?.("/immo/owner/submit")} className="font-semibold" style={{ color: IMMO }} data-testid="immo-owner-login">{t("Se connecter", "Sign in")}</button></div> : null}
      {!tax ? <Loader2 className="mt-10 animate-spin" /> : (
        <form onSubmit={submit} className="mt-8 space-y-8" data-testid="immo-owner-form">
          <section className="space-y-4 rounded-3xl border border-border p-5 sm:p-6">
            <h2 className="font-bold">{t("Vos coordonnées", "Your details")}</h2>
            <label className="block"><Label>{t("Nom complet", "Full name")}</Label><input required minLength={2} className={inp} value={f.name} onChange={set("name")} data-testid="immo-owner-name" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block"><Label>{t("Téléphone", "Phone")}</Label><input required className={inp} value={f.phone} onChange={set("phone")} data-testid="immo-owner-phone" /></label>
              <label className="block"><Label>WhatsApp</Label><input className={inp} value={f.whatsapp} onChange={set("whatsapp")} placeholder={t("Si différent", "If different")} data-testid="immo-owner-whatsapp" /></label>
            </div>
            <label className="block"><Label>Email</Label><input type="email" className={inp} value={f.email} onChange={set("email")} data-testid="immo-owner-email" /></label>
            <div><Label>{t("Contact préféré", "Preferred contact")}</Label><div className="flex flex-wrap gap-2">{[["phone", t("Appel", "Call")], ["whatsapp", "WhatsApp"], ["email", "Email"]].map(([k, l]) => <Pill key={k} on={f.contact_method === k} onClick={() => setF({ ...f, contact_method: k })} data-testid={`immo-owner-contact-${k}`}>{l}</Pill>)}</div></div>
          </section>
          <section className="space-y-4 rounded-3xl border border-border p-5 sm:p-6">
            <h2 className="font-bold">{t("Votre bien", "Your property")}</h2>
            <div className="flex gap-2">{[["sale", t("Vendre", "Sell")], ["rent", t("Louer", "Rent")]].map(([k, l]) => <Pill key={k} on={f.transaction_type === k} onClick={() => setF({ ...f, transaction_type: k })} data-testid={`immo-owner-tx-${k}`}>{l}</Pill>)}</div>
            <div><Label>{t("Type de bien", "Property type")}</Label><div className="flex flex-wrap gap-2">{tax.categories.map((c) => <Pill key={c.id} on={f.category_id === c.id} onClick={() => setF({ ...f, category_id: c.id })} data-testid={`immo-owner-cat-${c.slug}`}>{pick(fr, c, "name")}</Pill>)}</div></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block"><Label>{t("Commune / quartier", "Commune / neighbourhood")}</Label>
                <select className={inp} value={f.location_id} onChange={set("location_id")} data-testid="immo-owner-location"><option value="">{t("Choisir…", "Choose…")}</option>
                  {communes.map((c) => <optgroup key={c.id} label={c.name}><option value={c.id}>{c.name}</option>{tax.locations.filter((n) => n.parent_id === c.id).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</optgroup>)}
                </select></label>
              <label className="block"><Label>{f.transaction_type === "rent" ? t("Loyer souhaité (F CFA / mois)", "Expected rent (F CFA / month)") : t("Prix souhaité (F CFA)", "Expected price (F CFA)")}</Label><input type="number" min={1} className={inp} value={f.price} onChange={set("price")} data-testid="immo-owner-price" /></label>
            </div>
            <label className="block"><Label>{t("Adresse", "Address")}</Label><input required minLength={3} className={inp} value={f.address_text} onChange={set("address_text")} placeholder="Riviera 3, près de…" data-testid="immo-owner-address" /></label>
            <label className="block"><Label>{t("Description", "Description")}</Label><textarea required minLength={20} rows={5} className={`${inp} h-auto py-3`} value={f.description} onChange={set("description")} placeholder={t("Pièces, surface, état, points forts…", "Rooms, size, condition, highlights…")} data-testid="immo-owner-description" /></label>
            <div><Label>{t("Photos", "Photos")}</Label><Photos images={images} setImages={setImages} t={t} /></div>
          </section>
          {err ? <p className="text-sm text-red-500" data-testid="immo-owner-error">{err}</p> : null}
          <button type="submit" disabled={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white disabled:opacity-60 sm:w-auto sm:px-10" style={{ background: IMMO }} data-testid="immo-owner-submit-btn">{busy ? <Loader2 size={16} className="animate-spin" /> : null}{t("Envoyer ma demande", "Send my request")}</button>
        </form>
      )}
    </div>
  );
}
