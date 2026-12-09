import React, { useEffect, useRef, useState } from "react";
import { BadgeCheck, Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { PURPLE, errMsg, immoApi, img, t } from "./api";
import { useImmoPartner } from "./ImmoPartnerApp";
import { Btn, Card, Chip, Field, inputCls } from "./ui";

const KEYS = ["display_name", "phone", "whatsapp", "email", "address_text", "licence_number", "bio_fr", "bio_en", "logo"];

export default function ProfilePage() {
  const { me, reload } = useImmoPartner();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const file = useRef(null);
  useEffect(() => { if (me) setF({ ...Object.fromEntries(KEYS.map((k) => [k, me.profile[k] || ""])), service_areas: me.profile.service_areas || [], specializations: me.profile.specializations || [] }); }, [me]);
  const [tax, setTax] = useState(null);
  useEffect(() => { Promise.all([immoApi.get("/immo/locations"), immoApi.get("/immo/categories")]).then(([l, c]) => setTax({ communes: l.data.filter((x) => x.level === "commune"), categories: c.data })).catch(() => {}); }, []);
  const toggle = (k, v) => setF((c) => ({ ...c, [k]: c[k].includes(v) ? c[k].filter((x) => x !== v) : [...c[k], v] }));
  if (!f) return <Loader2 className="animate-spin" />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const uploadLogo = async (fl) => {
    if (!fl) return;
    setUploading(true);
    const fd = new FormData(); fd.append("file", fl);
    try { const { data } = await immoApi.post("/immo/partner/uploads", fd); setF((c) => ({ ...c, logo: data.url })); } catch (e) { toast.error(errMsg(e)); }
    setUploading(false);
  };

  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      await immoApi.put("/immo/partner/profile", { ...Object.fromEntries(KEYS.map((k) => [k, f[k] || null])), service_areas: f.service_areas, specializations: f.specializations });
      await reload(); toast.success(t("Profil enregistré", "Profile saved"));
    } catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={save} className="space-y-6 max-w-3xl" data-testid="immo-profile">
      <div>
        <p className="text-xs uppercase tracking-[0.2em]" style={{ color: PURPLE }}>{me.profile.kind === "broker" ? t("Courtier", "Broker") : t("Agence", "Agency")}</p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-bold">{t("Profil public", "Public profile")}</h1>
        <p className="mt-2 text-sm text-white/55">{t("Ces informations apparaissent sur vos annonces et servent aux clients pour vous contacter.", "Shown on your listings and used by customers to contact you.")}</p>
      </div>
      <Card className="flex items-center gap-5">
        <button type="button" onClick={() => file.current?.click()} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-white/[0.06] flex items-center justify-center" data-testid="immo-profile-logo">
          {uploading ? <Loader2 className="animate-spin" /> : f.logo ? <img src={img(f.logo)} alt="" className="h-full w-full object-cover" /> : <Camera size={22} className="text-white/40" />}
        </button>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => uploadLogo(e.target.files?.[0])} data-testid="immo-profile-logo-input" />
        <div>
          <div className="flex items-center gap-2 text-lg font-semibold">{me.profile.display_name}{me.profile.is_verified ? <BadgeCheck size={18} color={PURPLE} /> : null}</div>
          <div className="text-sm text-white/50" data-testid="immo-profile-verified">{me.profile.is_verified ? t("Partenaire vérifié par BAKED", "Verified by BAKED") : t("Vérification du profil en attente", "Profile verification pending")}</div>
        </div>
      </Card>
      <Card className="grid sm:grid-cols-2 gap-4">
        <Field label={t("Nom affiché", "Display name")} className="sm:col-span-2"><input required minLength={2} className={inputCls} value={f.display_name} onChange={set("display_name")} data-testid="immo-profile-name" /></Field>
        <Field label={t("Téléphone", "Phone")}><input required className={inputCls} value={f.phone} onChange={set("phone")} data-testid="immo-profile-phone" /></Field>
        <Field label="WhatsApp"><input className={inputCls} value={f.whatsapp} onChange={set("whatsapp")} data-testid="immo-profile-whatsapp" /></Field>
        <Field label={t("Email de contact", "Contact email")}><input type="email" className={inputCls} value={f.email} onChange={set("email")} data-testid="immo-profile-email" /></Field>
        <Field label={t("N° d'agrément", "Licence no.")}><input className={inputCls} value={f.licence_number} onChange={set("licence_number")} data-testid="immo-profile-licence" /></Field>
        <Field label={t("Adresse", "Address")} className="sm:col-span-2"><input className={inputCls} value={f.address_text} onChange={set("address_text")} data-testid="immo-profile-address" /></Field>
        <Field label={t("Présentation (FR)", "About (FR)")} className="sm:col-span-2"><textarea rows={4} maxLength={2000} className={`${inputCls} h-auto py-3`} value={f.bio_fr} onChange={set("bio_fr")} data-testid="immo-profile-bio-fr" /></Field>
        <Field label={t("Présentation (EN)", "About (EN)")} className="sm:col-span-2"><textarea rows={3} maxLength={2000} className={`${inputCls} h-auto py-3`} value={f.bio_en} onChange={set("bio_en")} data-testid="immo-profile-bio-en" /></Field>
      </Card>
      {tax ? <Card className="space-y-5" data-testid="immo-profile-areas">
        <div><div className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-white/50">{t("Zones couvertes", "Service areas")}</div>
          <div className="flex flex-wrap gap-2">{tax.communes.map((c) => <Chip key={c.slug} active={f.service_areas.includes(c.slug)} onClick={() => toggle("service_areas", c.slug)} data-testid={`immo-profile-area-${c.slug}`}>{c.name}</Chip>)}</div></div>
        <div><div className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-white/50">{t("Spécialités", "Specialities")}</div>
          <div className="flex flex-wrap gap-2">{tax.categories.map((c) => <Chip key={c.slug} active={f.specializations.includes(c.slug)} onClick={() => toggle("specializations", c.slug)} data-testid={`immo-profile-spec-${c.slug}`}>{t(c.name_fr, c.name_en)}</Chip>)}</div></div>
        <p className="text-xs text-white/40">{t("Aide les propriétaires à vous trouver dans l'annuaire des agences.", "Helps owners find you in the agency directory.")}</p>
      </Card> : null}
      <div className="flex justify-end"><Btn type="submit" busy={busy} data-testid="immo-profile-save">{t("Enregistrer", "Save")}</Btn></div>
    </form>
  );
}
