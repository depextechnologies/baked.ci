import React, { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { BadgeCheck, Building2, CarFront, CheckCircle2, FileText, MessageCircle, UserRound } from "lucide-react";

import { BASE, LOGO, RED, applicantSession, autoPartnerApi, errMsg, session, t } from "./api";
import { useAutoPartner } from "./AutoPartnerApp";
import { Btn, Chip, DocSlot, Field, REQUIRED_DOCS, docLabel, inputCls } from "./ui";

function AuthLayout({ children }) {
  const { toggleLang } = useAutoPartner();
  const perks = [
    [CarFront, t("Publiez votre stock avec photos et fiche complète", "Publish your stock with photos and full specs")],
    [BadgeCheck, t("Badge « Professionnel vérifié » BAKED", "BAKED “Verified professional” badge")],
    [MessageCircle, t("Contacts acheteurs directs par appel et WhatsApp", "Direct buyer leads by call and WhatsApp")],
  ];
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
        <img src="https://images.unsplash.com/photo-1777175013302-eaf4b3ef785a?w=1400&q=70&auto=format&fit=crop" alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0A0B] via-[#0D0A0B]/70 to-transparent" />
        <img src={LOGO} alt="bAUTO" className="relative h-12 w-auto self-start" />
        <div className="relative max-w-md space-y-6">
          <h2 className="text-4xl font-bold leading-tight">{t("Votre showroom en ligne à Abidjan.", "Your online showroom in Abidjan.")}</h2>
          <ul className="space-y-3">{perks.map(([I, label]) => (
            <li key={label} className="flex items-center gap-3 text-white/80"><span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${RED}26` }}><I size={18} color={RED} /></span>{label}</li>
          ))}</ul>
        </div>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link to="/auto"><img src={LOGO} alt="bAUTO" className="h-9 w-auto lg:invisible" /></Link>
          <button onClick={toggleLang} data-testid="auto-auth-lang" className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/70">{t("English", "Français")}</button>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { me, reload } = useAutoPartner();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (me) return <Navigate to={BASE} replace />;

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const { data } = await autoPartnerApi.post("/auto/partner/login", form);
      if (data.applicant_token) { applicantSession.set(data.applicant_token); nav(`${BASE}/application`, { replace: true }); return; }
      session.set(data.access_token);
      await reload();
      nav(loc.state?.from || BASE, { replace: true });
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };

  return (
    <AuthLayout>
      <p className="text-xs uppercase tracking-[0.2em]" style={{ color: RED }}>{t("Espace concessionnaires & courtiers", "Dealer & broker portal")}</p>
      <h1 className="mt-3 text-4xl font-bold sm:text-5xl">{t("Connexion", "Sign in")}</h1>
      <form onSubmit={submit} className="mt-8 space-y-4" data-testid="auto-login-form">
        <Field label="Email"><input type="email" required className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="auto-login-email" /></Field>
        <Field label={t("Mot de passe", "Password")}><input type="password" required className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="auto-login-password" /></Field>
        {err ? <p className="text-sm text-red-300" data-testid="auto-login-error">{err}</p> : null}
        <Btn type="submit" busy={busy} className="w-full" data-testid="auto-login-submit">{t("Se connecter", "Sign in")}</Btn>
      </form>
      <p className="mt-4 text-xs text-white/50">{t("Demande en cours ? Connectez-vous avec l'email et le mot de passe choisis à l'inscription pour la suivre.", "Application in progress? Sign in with the email and password you chose when registering to follow it.")}</p>
      <p className="mt-6 text-sm text-white/60">{t("Pas encore partenaire ?", "Not a partner yet?")} <Link to={`${BASE}/register`} className="font-semibold" style={{ color: RED }} data-testid="auto-goto-register">{t("Inscrire mon entreprise", "Register my business")}</Link></p>
    </AuthLayout>
  );
}

const digits = (v) => (v || "").replace(/\D/g, "");

function validate(form, docs) {
  const p = digits(form.phone);
  if (p.length < 8 || p === "225") return t("Téléphone : saisissez votre numéro complet (ex. +225 07 00 00 00 00)", "Phone: enter your full number (e.g. +225 07 00 00 00 00)");
  if (form.whatsapp.trim() && digits(form.whatsapp).length < 8) return t("WhatsApp : numéro invalide", "WhatsApp: invalid number");
  if (form.password.length < 8) return t("Mot de passe : au moins 8 caractères", "Password: at least 8 characters");
  const missing = REQUIRED_DOCS[form.kind].filter((k) => !docs[k]);
  if (missing.length) return `${t("Documents manquants :", "Missing documents:")} ${missing.map(docLabel).join(", ")}`;
  return null;
}

const BLANK = { kind: "dealer", business_name: "", contact_name: "", email: "", phone: "+225", whatsapp: "", password: "", address_text: "", registration_number: "", tax_id: "", licence_number: "", specialization: "both", accept_terms: false };

function Success({ done }) {
  return (
    <AuthLayout>
      <div data-testid="auto-register-success">
        <CheckCircle2 size={48} color={RED} />
        <h1 className="mt-5 text-4xl font-bold">{t("Demande envoyée", "Application sent")}</h1>
        <p className="mt-3 text-white/70">{t("L'équipe BAKED vérifie votre dossier. Connectez-vous à tout moment avec votre email et mot de passe pour suivre la demande ou ajouter des documents ; vous pourrez publier vos véhicules dès l'approbation.", "The BAKED team is reviewing your file. Sign in any time with your email and password to follow it or add documents; you can publish vehicles as soon as you're approved.")}</p>
        <div className="mt-6 rounded-2xl border border-white/10 p-4"><div className="text-xs uppercase tracking-widest text-white/50">{t("Référence", "Reference")}</div><div className="mt-1 text-xl font-semibold" data-testid="auto-register-reference">{done.reference}</div></div>
        <Link to={`${BASE}/application`} className="mt-8 inline-block text-sm font-semibold" style={{ color: RED }} data-testid="auto-register-to-application">{t("Suivre ma demande →", "Track my application →")}</Link>
      </div>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { me } = useAutoPartner();
  const loc = useLocation();
  const [form, setForm] = useState(() => ({ ...BLANK, kind: new URLSearchParams(loc.search).get("kind") === "broker" ? "broker" : "dealer" }));
  const [docs, setDocs] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);
  if (me) return <Navigate to={BASE} replace />;
  if (done) return <Success done={done} />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const dealer = form.kind === "dealer";

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    const problem = validate(form, docs);
    if (problem) { setErr(problem); return; }
    setBusy(true);
    try {
      const body = { ...form, whatsapp: form.whatsapp.trim() || null, registration_number: form.registration_number || null, tax_id: form.tax_id || null,
        licence_number: form.licence_number || null, documents: REQUIRED_DOCS[form.kind].map((k) => ({ type: k, ref: docs[k].ref })) };
      const { data } = await autoPartnerApi.post("/auto/partner/apply", body);
      applicantSession.set(data.applicant_token);
      setDone(data);
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };

  return (
    <AuthLayout>
      <p className="text-xs uppercase tracking-[0.2em]" style={{ color: RED }}>{t("Devenir partenaire bAUTO", "Become a bAUTO partner")}</p>
      <h1 className="mt-3 text-4xl font-bold sm:text-5xl">{t("Inscription", "Register")}</h1>
      <form onSubmit={submit} className="mt-8 space-y-4" data-testid="auto-register-form">
        <div className="flex flex-wrap gap-2">
          <Chip active={dealer} onClick={() => setForm({ ...form, kind: "dealer" })} data-testid="auto-reg-kind-dealer"><Building2 size={14} className="-mt-0.5 mr-1.5 inline" />{t("Concessionnaire", "Dealership")}</Chip>
          <Chip active={!dealer} onClick={() => setForm({ ...form, kind: "broker" })} data-testid="auto-reg-kind-broker"><UserRound size={14} className="-mt-0.5 mr-1.5 inline" />{t("Courtier indépendant", "Independent broker")}</Chip>
        </div>
        <Field label={dealer ? t("Nom de la concession", "Dealership name") : t("Nom commercial", "Trading name")}><input required minLength={2} className={inputCls} value={form.business_name} onChange={set("business_name")} data-testid="auto-reg-business" /></Field>
        <Field label={t("Nom du responsable", "Contact person")}><input required minLength={2} className={inputCls} value={form.contact_name} onChange={set("contact_name")} data-testid="auto-reg-contact" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Téléphone", "Phone")}><input required className={inputCls} value={form.phone} onChange={set("phone")} placeholder="+225 07 00 00 00 00" data-testid="auto-reg-phone" /></Field>
          <Field label="WhatsApp" hint={t("Facultatif", "Optional")}><input className={inputCls} value={form.whatsapp} onChange={set("whatsapp")} data-testid="auto-reg-whatsapp" /></Field>
        </div>
        <Field label={t("Adresse / commune", "Address / commune")}><input required minLength={2} className={inputCls} value={form.address_text} onChange={set("address_text")} placeholder="Marcory, Bd VGE" data-testid="auto-reg-address" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="RCCM" hint={t("Facultatif", "Optional")}><input className={inputCls} value={form.registration_number} onChange={set("registration_number")} data-testid="auto-reg-rccm" /></Field>
          {dealer
            ? <Field label={t("N° fiscal (NCC)", "Tax no. (NCC)")} hint={t("Facultatif", "Optional")}><input className={inputCls} value={form.tax_id} onChange={set("tax_id")} data-testid="auto-reg-taxid" /></Field>
            : <Field label={t("N° de licence", "Licence no.")} hint={t("Facultatif", "Optional")}><input className={inputCls} value={form.licence_number} onChange={set("licence_number")} data-testid="auto-reg-licence" /></Field>}
        </div>
        <Field label={t("Spécialité", "Specialisation")}>
          <select className={inputCls} value={form.specialization} onChange={set("specialization")} data-testid="auto-reg-specialization">
            <option value="both">{t("Neuf et occasion", "New and used")}</option><option value="new">{t("Véhicules neufs", "New vehicles")}</option><option value="used">{t("Véhicules d'occasion", "Used vehicles")}</option>
          </select>
        </Field>
        <Field label="Email"><input type="email" required className={inputCls} value={form.email} onChange={set("email")} data-testid="auto-reg-email" /></Field>
        <Field label={t("Mot de passe", "Password")} hint={t("8 caractères minimum", "At least 8 characters")}><input type="password" required minLength={8} className={inputCls} value={form.password} onChange={set("password")} data-testid="auto-reg-password" /></Field>
        <div className="space-y-2" data-testid="auto-reg-documents">
          <div className="text-xs font-semibold uppercase tracking-widest text-white/50">{t("Documents obligatoires", "Required documents")}</div>
          <p className="text-xs text-white/50">{t("PDF ou photo, 10 Mo max. ", "PDF or photo, 10 MB max. ")}
            <Link to={`${BASE}/agreement`} target="_blank" className="inline-flex items-center gap-1 font-semibold" style={{ color: RED }} data-testid="auto-reg-agreement-link"><FileText size={12} />{t("Télécharger le contrat partenaire à signer", "Download the partner agreement to sign")}</Link>
          </p>
          {REQUIRED_DOCS[form.kind].map((k) => <DocSlot key={`${form.kind}-${k}`} type={k} value={docs[k]} onChange={(v) => { setDocs({ ...docs, [k]: v }); setErr(""); }} />)}
        </div>
        <label className="flex items-start gap-3 text-sm text-white/70"><input type="checkbox" required checked={form.accept_terms} onChange={set("accept_terms")} className="mt-1 accent-[#FF4C52]" data-testid="auto-reg-terms" />{t("J'atteste que les véhicules publiés sont réels, disponibles et que je suis autorisé à les vendre.", "I confirm the vehicles I publish are real, available and that I am authorised to sell them.")}</label>
        {err ? <p className="text-sm text-red-300" data-testid="auto-register-error">{err}</p> : null}
        <Btn type="submit" busy={busy} className="w-full" data-testid="auto-register-submit">{t("Envoyer ma demande", "Submit application")}</Btn>
      </form>
      <p className="mt-6 text-sm text-white/60">{t("Déjà inscrit ?", "Already registered?")} <Link to={`${BASE}/login`} className="font-semibold" style={{ color: RED }} data-testid="auto-goto-login">{t("Se connecter", "Sign in")}</Link></p>
    </AuthLayout>
  );
}
