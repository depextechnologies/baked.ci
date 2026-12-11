import React, { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { BadgeCheck, Building2, CheckCircle2, Clock3, ImagePlus, UserRound } from "lucide-react";

import { BASE, PURPLE, applicantSession, errMsg, immoApi, session, t } from "./api";
import { DocSlot, OPTIONAL_DOCS, REQUIRED_DOCS, docLabel } from "./docs";
import { useImmoPartner } from "./ImmoPartnerApp";
import { Btn, Chip, Field, inputCls } from "./ui";

function AuthLayout({ children }) {
  const { toggleLang } = useImmoPartner();
  const perks = [
    [ImagePlus, t("Publiez vos biens avec photos", "Publish properties with photos")],
    [BadgeCheck, t("Annonces vérifiées par BAKED", "Listings reviewed by BAKED")],
    [Clock3, t("Contacts directs par appel et WhatsApp", "Direct leads by call and WhatsApp")],
  ];
  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden p-12">
        <img src="https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1400&q=70&auto=format" alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0910] via-[#0B0910]/70 to-transparent" />
        <img src="/logos/v2/bimmo-dark.png" alt="bIMMO" className="relative h-12 w-auto self-start" />
        <div className="relative max-w-md space-y-6">
          <h2 className="text-4xl font-bold leading-tight">{t("Votre vitrine immobilière à Abidjan.", "Your real-estate storefront in Abidjan.")}</h2>
          <ul className="space-y-3">{perks.map(([I, label]) => (
            <li key={label} className="flex items-center gap-3 text-white/80"><span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${PURPLE}26` }}><I size={18} color={PURPLE} /></span>{label}</li>
          ))}</ul>
        </div>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <img src="/logos/v2/bimmo-dark.png" alt="bIMMO" className="h-9 w-auto lg:invisible" />
          <button onClick={toggleLang} data-testid="immo-auth-lang" className="text-xs rounded-full border border-white/15 px-3 py-1.5 text-white/70">{t("English", "Français")}</button>
        </div>
        <div className="mx-auto w-full max-w-md flex-1 flex flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { me, reload } = useImmoPartner();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (me) return <Navigate to={BASE} replace />;

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const { data } = await immoApi.post("/immo/partner/login", form);
      if (data.applicant_token) {
        applicantSession.set(data.applicant_token);
        nav(`${BASE}/application`, { replace: true });
        return;
      }
      session.set(data.access_token);
      await reload();
      nav(loc.state?.from || BASE, { replace: true });
    } catch (e2) {
      const d = e2?.response?.data?.detail;
      if (d?.code === "application_pending") setErr({ kind: "pending", d });
      else if (d?.code === "application_rejected") setErr({ kind: "rejected", d });
      else setErr({ kind: "error", msg: errMsg(e2) });
    } finally { setBusy(false); }
  };

  return (
    <AuthLayout>
      <p className="text-xs uppercase tracking-[0.2em]" style={{ color: PURPLE }}>{t("Espace agences & courtiers", "Agency & broker portal")}</p>
      <h1 className="mt-3 text-4xl sm:text-5xl font-bold">{t("Connexion", "Sign in")}</h1>
      <form onSubmit={submit} className="mt-8 space-y-4" data-testid="immo-login-form">
        <Field label="Email"><input type="email" required className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="immo-login-email" /></Field>
        <Field label={t("Mot de passe", "Password")}><input type="password" required className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="immo-login-password" /></Field>
        {err ? <LoginNotice err={err} /> : null}
        <Btn type="submit" busy={busy} className="w-full" data-testid="immo-login-submit">{t("Se connecter", "Sign in")}</Btn>
      </form>
      <p className="mt-6 text-sm text-white/60">{t("Pas encore partenaire ?", "Not a partner yet?")} <Link to={`${BASE}/register`} className="font-semibold" style={{ color: PURPLE }} data-testid="immo-goto-register">{t("Inscrire mon agence", "Register my agency")}</Link></p>
    </AuthLayout>
  );
}

function LoginNotice({ err }) {
  if (err.kind === "error") return <p className="text-sm text-red-300" data-testid="immo-login-error">{err.msg}</p>;
  const pending = err.kind === "pending";
  return (
    <div className={`rounded-2xl border p-4 text-sm ${pending ? "border-amber-400/30 bg-amber-500/10 text-amber-100" : "border-red-400/30 bg-red-500/10 text-red-100"}`} data-testid={`immo-login-${err.kind}`}>
      <div className="font-semibold">{pending ? t("Votre demande est en cours d'examen", "Your application is being reviewed") : t("Votre demande a été refusée", "Your application was declined")}</div>
      <div className="mt-1 opacity-80">{t("Référence", "Reference")} {err.d.reference}{err.d.reason ? ` — ${err.d.reason}` : ""}</div>
    </div>
  );
}

const digits = (v) => (v || "").replace(/\D/g, "");

function validate(form, docs, required) {
  const p = digits(form.phone);
  if (p.length < 8 || p === "225") return t("Téléphone : saisissez votre numéro complet (ex. +225 07 00 00 00 00)", "Phone: enter your full number (e.g. +225 07 00 00 00 00)");
  if (form.whatsapp.trim() && digits(form.whatsapp).length < 8) return t("WhatsApp : numéro invalide", "WhatsApp: invalid number");
  if (form.address_text.trim().length < 2) return t("Adresse / commune : au moins 2 caractères", "Address / commune: at least 2 characters");
  if (form.password.length < 8) return t("Mot de passe : au moins 8 caractères", "Password: at least 8 characters");
  const missing = required.filter((k) => !docs[k]);
  if (missing.length) return `${t("Documents manquants", "Missing documents")} : ${missing.map(docLabel).join(", ")}`;
  return null;
}

const BLANK = { kind: "agency", business_name: "", contact_name: "", email: "", phone: "+225", whatsapp: "", password: "", address_text: "", licence_number: "", registration_number: "", accept_terms: false };

export function RegisterPage() {
  const { me } = useImmoPartner();
  const loc = useLocation();
  const [form, setForm] = useState(() => ({ ...BLANK, kind: new URLSearchParams(loc.search).get("kind") === "broker" ? "broker" : "agency" }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);
  const [docs, setDocs] = useState({});
  if (me) return <Navigate to={BASE} replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const required = REQUIRED_DOCS[form.kind];

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    const problem = validate(form, docs, required);
    if (problem) { setErr(problem); return; }
    setBusy(true);
    try {
      const body = { ...form, whatsapp: form.whatsapp.trim() || null, licence_number: form.licence_number || null, registration_number: form.registration_number || null,
        documents: Object.values(docs).filter(Boolean).map(({ type, ref }) => ({ type, ref })) };
      const { data } = await immoApi.post("/immo/partner/apply", body);
      applicantSession.set(data.applicant_token);
      setDone(data);
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };

  if (done) return (
    <AuthLayout>
      <div data-testid="immo-register-success">
        <CheckCircle2 size={48} color={PURPLE} />
        <h1 className="mt-5 text-4xl font-bold">{t("Demande envoyée", "Application sent")}</h1>
        <p className="mt-3 text-white/70">{t("L'équipe BAKED vérifie votre profil. Connectez-vous à tout moment avec votre email et mot de passe pour suivre votre demande ou ajouter des documents ; vous pourrez publier dès l'approbation.", "The BAKED team is reviewing your profile. Sign in any time with your email and password to track your application or add documents; you can start listing once approved.")}</p>
        <div className="mt-6 rounded-2xl border border-white/10 p-4"><div className="text-xs uppercase tracking-widest text-white/50">{t("Référence", "Reference")}</div><div className="mt-1 text-xl font-semibold" data-testid="immo-register-reference">{done.reference}</div></div>
        <Link to={`${BASE}/application`} className="mt-8 inline-block text-sm font-semibold" style={{ color: PURPLE }} data-testid="immo-register-to-application">{t("Suivre ma demande →", "Track my application →")}</Link>
      </div>
    </AuthLayout>
  );

  return (
    <AuthLayout>
      <p className="text-xs uppercase tracking-[0.2em]" style={{ color: PURPLE }}>{t("Devenir partenaire bIMMO", "Become a bIMMO partner")}</p>
      <h1 className="mt-3 text-4xl sm:text-5xl font-bold">{t("Inscription", "Register")}</h1>
      <form onSubmit={submit} className="mt-8 space-y-4" data-testid="immo-register-form">
        <div className="flex gap-2">
          <Chip active={form.kind === "agency"} onClick={() => setForm({ ...form, kind: "agency" })} data-testid="immo-reg-kind-agency"><Building2 size={14} className="inline mr-1.5 -mt-0.5" />{t("Agence", "Agency")}</Chip>
          <Chip active={form.kind === "broker"} onClick={() => setForm({ ...form, kind: "broker" })} data-testid="immo-reg-kind-broker"><UserRound size={14} className="inline mr-1.5 -mt-0.5" />{t("Courtier indépendant", "Independent broker")}</Chip>
        </div>
        <Field label={form.kind === "agency" ? t("Nom de l'agence", "Agency name") : t("Nom commercial", "Trading name")}><input required minLength={2} className={inputCls} value={form.business_name} onChange={set("business_name")} data-testid="immo-reg-business" /></Field>
        <Field label={t("Nom du responsable", "Contact person")}><input required minLength={2} className={inputCls} value={form.contact_name} onChange={set("contact_name")} data-testid="immo-reg-contact" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Téléphone", "Phone")}><input required className={inputCls} value={form.phone} onChange={set("phone")} placeholder="+225 07 00 00 00 00" data-testid="immo-reg-phone" /></Field>
          <Field label="WhatsApp" hint={t("Facultatif", "Optional")}><input className={inputCls} value={form.whatsapp} onChange={set("whatsapp")} data-testid="immo-reg-whatsapp" /></Field>
        </div>
        <Field label={t("Adresse / commune", "Address / commune")}><input required minLength={2} className={inputCls} value={form.address_text} onChange={set("address_text")} placeholder="Cocody, Riviera 3" data-testid="immo-reg-address" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("N° d'agrément", "Licence no.")} hint={t("Facultatif", "Optional")}><input className={inputCls} value={form.licence_number} onChange={set("licence_number")} data-testid="immo-reg-licence" /></Field>
          <Field label="RCCM" hint={t("Facultatif", "Optional")}><input className={inputCls} value={form.registration_number} onChange={set("registration_number")} data-testid="immo-reg-rccm" /></Field>
        </div>
        <Field label="Email"><input type="email" required className={inputCls} value={form.email} onChange={set("email")} data-testid="immo-reg-email" /></Field>
        <Field label={t("Mot de passe", "Password")} hint={t("8 caractères minimum", "At least 8 characters")}><input type="password" required minLength={8} className={inputCls} value={form.password} onChange={set("password")} data-testid="immo-reg-password" /></Field>
        <div className="space-y-2" data-testid="immo-reg-documents">
          <div className="text-xs font-semibold uppercase tracking-widest text-white/50">{t("Documents justificatifs", "Supporting documents")}</div>
          <p className="text-xs text-white/50">{form.kind === "broker" ? t("PDF ou photo, 10 Mo max. Les documents marqués * sont obligatoires.", "PDF or photo, 10 MB max. Documents marked * are required.") : t("Facultatif maintenant : BAKED pourra vous demander des documents après examen.", "Optional now: BAKED may ask you for documents after review.")}</p>
          {[...required, ...OPTIONAL_DOCS[form.kind]].map((k) => <DocSlot key={`${form.kind}-${k}`} type={k} required={required.includes(k)} value={docs[k]} onChange={(v) => setDocs({ ...docs, [k]: v })} />)}
        </div>
        <label className="flex items-start gap-3 text-sm text-white/70"><input type="checkbox" required checked={form.accept_terms} onChange={set("accept_terms")} className="mt-1 accent-[#A659FF]" data-testid="immo-reg-terms" />{t("J'atteste que les biens publiés sont réels et que j'ai le mandat de les commercialiser.", "I confirm the properties I publish are real and that I am mandated to market them.")}</label>
        {err ? <p className="text-sm text-red-300" data-testid="immo-register-error">{err}</p> : null}
        <Btn type="submit" busy={busy} className="w-full" data-testid="immo-register-submit">{t("Envoyer ma demande", "Submit application")}</Btn>
      </form>
      <p className="mt-6 text-sm text-white/60">{t("Déjà partenaire ?", "Already a partner?")} <Link to={`${BASE}/login`} className="font-semibold" style={{ color: PURPLE }} data-testid="immo-goto-login">{t("Se connecter", "Sign in")}</Link></p>
    </AuthLayout>
  );
}
