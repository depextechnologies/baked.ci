import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { RED, autoPartnerApi, errMsg, img, isFr, t } from "./api";
import { useAutoPartner } from "./AutoPartnerApp";
import { Btn, Field, Spinner, inputCls } from "./ui";
import { uploadPhoto } from "./PhotoUploader";

const KEYS = ["display_name", "bio_fr", "bio_en", "phone", "whatsapp", "email", "address_text", "location_id", "business_hours", "specialization", "brands", "categories", "service_areas", "website", "logo", "cover"];

function ImagePick({ label, value, onChange, testid, wide }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy(true);
    try { onChange(await uploadPhoto(file)); } catch (e2) { toast.error(e2.message); } finally { setBusy(false); }
  };
  return (
    <Field label={label}>
      <button type="button" onClick={() => ref.current?.click()} className={`relative flex items-center justify-center overflow-hidden rounded-2xl border border-dashed border-white/15 bg-white/[0.03] text-white/50 hover:border-[#FF4C52] ${wide ? "aspect-[3/1] w-full" : "h-28 w-28"}`} data-testid={testid}>
        {value ? <img src={img(value)} alt="" className="h-full w-full object-cover" /> : busy ? <Loader2 className="animate-spin" /> : <ImagePlus size={22} />}
      </button>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
    </Field>
  );
}

function Pills({ items, value, onChange, testid }) {
  const toggle = (k) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="flex flex-wrap gap-2" data-testid={testid}>{items.map(([k, l]) => (
      <button key={k} type="button" onClick={() => toggle(k)} className={`h-8 rounded-full border px-3 text-xs ${value.includes(k) ? "border-transparent text-white" : "border-white/12 text-white/60 hover:text-white"}`} style={value.includes(k) ? { background: RED } : undefined} data-testid={`${testid}-${k}`}>{l}</button>))}</div>
  );
}

export default function ProfilePage() {
  const { me, reload } = useAutoPartner();
  const [f, setF] = useState(() => Object.fromEntries(KEYS.map((k) => [k, me.profile[k] ?? (["brands", "categories", "service_areas"].includes(k) ? [] : "")])));
  const [tax, setTax] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([autoPartnerApi.get("/auto/brands"), autoPartnerApi.get("/auto/categories"), autoPartnerApi.get("/immo/locations")])
      .then(([b, c, l]) => setTax({ brands: b.data, categories: c.data, locations: l.data }));
  }, []);
  if (!tax) return <Spinner />;
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const communes = tax.locations.filter((l) => l.level === "commune");
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = { ...f };
      ["bio_fr", "bio_en", "whatsapp", "email", "address_text", "location_id", "business_hours", "website", "logo", "cover"].forEach((k) => { body[k] = (body[k] || "").trim() || null; });
      await autoPartnerApi.put("/auto/partner/profile", body);
      await reload(); toast.success(t("Profil enregistré", "Profile saved"));
    } catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="space-y-6" data-testid="auto-profile-page">
      <div><p className="text-xs uppercase tracking-[0.2em]" style={{ color: RED }}>{t("Vitrine publique", "Public showroom")}</p><h1 className="mt-2 text-4xl font-bold">{t("Profil", "Profile")}</h1></div>
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <ImagePick label="Logo" value={f.logo} onChange={set("logo")} testid="auto-prof-logo" />
        <ImagePick label={t("Image de couverture", "Cover image")} value={f.cover} onChange={set("cover")} testid="auto-prof-cover" wide />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Nom affiché", "Display name")}><input required minLength={2} className={inputCls} value={f.display_name} onChange={set("display_name")} data-testid="auto-prof-name" /></Field>
        <Field label={t("Spécialité", "Specialisation")}><select className={inputCls} value={f.specialization} onChange={set("specialization")} data-testid="auto-prof-specialization"><option value="both">{t("Neuf et occasion", "New and used")}</option><option value="new">{t("Neuf", "New")}</option><option value="used">{t("Occasion", "Used")}</option></select></Field>
        <Field label={t("Téléphone", "Phone")}><input required className={inputCls} value={f.phone} onChange={set("phone")} data-testid="auto-prof-phone" /></Field>
        <Field label="WhatsApp"><input className={inputCls} value={f.whatsapp || ""} onChange={set("whatsapp")} data-testid="auto-prof-whatsapp" /></Field>
        <Field label="Email"><input type="email" className={inputCls} value={f.email || ""} onChange={set("email")} data-testid="auto-prof-email" /></Field>
        <Field label={t("Site web", "Website")}><input className={inputCls} value={f.website || ""} onChange={set("website")} data-testid="auto-prof-website" /></Field>
        <Field label={t("Adresse", "Address")}><input className={inputCls} value={f.address_text || ""} onChange={set("address_text")} data-testid="auto-prof-address" /></Field>
        <Field label={t("Commune du showroom", "Showroom commune")}><select className={inputCls} value={f.location_id || ""} onChange={set("location_id")} data-testid="auto-prof-location"><option value="">{t("Choisir…", "Choose…")}</option>{communes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label={t("Horaires", "Opening hours")} className="sm:col-span-2"><input className={inputCls} value={f.business_hours || ""} onChange={set("business_hours")} placeholder={t("Lun–Sam 8h–18h", "Mon–Sat 8am–6pm")} data-testid="auto-prof-hours" /></Field>
      </div>
      <Field label={t("Présentation (français)", "About (French)")}><textarea rows={4} className={`${inputCls} h-auto py-3`} value={f.bio_fr || ""} onChange={set("bio_fr")} data-testid="auto-prof-bio-fr" /></Field>
      <Field label={t("Présentation (anglais)", "About (English)")}><textarea rows={3} className={`${inputCls} h-auto py-3`} value={f.bio_en || ""} onChange={set("bio_en")} data-testid="auto-prof-bio-en" /></Field>
      <Field label={t("Marques vendues", "Brands you sell")}><Pills items={tax.brands.map((b) => [b.slug, b.name])} value={f.brands} onChange={set("brands")} testid="auto-prof-brands" /></Field>
      <Field label={t("Catégories", "Categories")}><Pills items={tax.categories.map((c) => [c.slug, isFr() ? c.name_fr : c.name_en])} value={f.categories} onChange={set("categories")} testid="auto-prof-cats" /></Field>
      <Field label={t("Zones desservies", "Service areas")}><Pills items={communes.map((c) => [c.slug, c.name])} value={f.service_areas} onChange={set("service_areas")} testid="auto-prof-areas" /></Field>
      <div className="flex justify-end"><Btn type="submit" busy={busy} data-testid="auto-prof-save">{t("Enregistrer", "Save")}</Btn></div>
    </form>
  );
}
