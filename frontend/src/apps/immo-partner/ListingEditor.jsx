import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Clock3, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AVAIL, BASE, STATUS, errMsg, immoApi, t } from "./api";
import PhotoUploader from "./PhotoUploader";
import { Btn, Card, Chip, Field, inputCls } from "./ui";
import { ListingActions } from "./ListingActions";

const BLANK = { transaction_type: "rent", category_id: "", title_fr: "", title_en: "", description_fr: "", description_en: "", price: "", rent_period: "month",
  price_negotiable: false, location_id: "", address_text: "", show_exact_location: false, bedrooms: "", bathrooms: "", area_m2: "", land_area_m2: "",
  furnished: null, amenities: [], images: [] };
const NUMS = ["price", "bedrooms", "bathrooms", "area_m2", "land_area_m2"];
const ATTR_LABEL = { bedrooms: ["Chambres", "Bedrooms"], bathrooms: ["Salles de bain", "Bathrooms"], area_m2: ["Surface (m²)", "Floor area (m²)"], land_area_m2: ["Terrain (m²)", "Land area (m²)"] };

const fromProperty = (p) => {
  const src = { ...p, ...(p.pending_revision?.changes || {}) };
  return Object.fromEntries(Object.keys(BLANK).map((k) => [k, src[k] == null ? BLANK[k] : NUMS.includes(k) ? String(src[k]) : src[k]]));
};

function toBody(f, keys) {
  const b = { ...f, title_en: f.title_en || null, description_en: f.description_en || null, address_text: f.address_text || null };
  NUMS.forEach((k) => { b[k] = f[k] === "" ? null : Number(f[k]); });
  ["bedrooms", "bathrooms", "area_m2", "land_area_m2"].forEach((k) => { if (!keys.includes(k)) b[k] = null; });
  if (!keys.includes("furnished")) b.furnished = null;
  if (f.transaction_type !== "rent") b.rent_period = null;
  return b;
}

function useTaxonomy() {
  const [tax, setTax] = useState(null);
  useEffect(() => {
    Promise.all(["categories", "amenities", "locations"].map((k) => immoApi.get(`/immo/${k}`).then((r) => r.data)))
      .then(([categories, amenities, locations]) => setTax({ categories, amenities, locations }))
      .catch((e) => toast.error(errMsg(e)));
  }, []);
  return tax;
}

function LocationSelect({ locations, value, onChange }) {
  const communes = locations.filter((l) => l.level === "commune");
  return (
    <select required className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} data-testid="immo-ed-location">
      <option value="">{t("Choisir…", "Choose…")}</option>
      {communes.map((c) => (
        <optgroup key={c.id} label={c.name}>
          <option value={c.id}>{c.name} — {t("toute la commune", "whole commune")}</option>
          {locations.filter((n) => n.parent_id === c.id).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function StatusBanner({ p }) {
  if (!p) return null;
  if (p.status === "rejected") return <Banner tone="red" icon={AlertTriangle} testid="immo-ed-rejected" title={t("Annonce refusée", "Listing rejected")} text={`${p.rejection_reason || ""} — ${t("corrigez puis renvoyez-la.", "fix it and send it again.")}`} />;
  if (p.status === "pending_review") return <Banner tone="amber" icon={Clock3} testid="immo-ed-pending" title={t("En cours de vérification", "Under review")} text={t("L'équipe BAKED vérifie votre annonce. Vous pouvez encore la corriger.", "The BAKED team is checking your listing. You can still make corrections.")} />;
  if (p.status === "active" && p.pending_revision) return <Banner tone="amber" icon={Clock3} testid="immo-ed-revision" title={t("Modifications en vérification", "Changes under review")} text={t("L'annonce en ligne reste inchangée jusqu'à l'approbation de vos modifications.", "The live listing stays unchanged until your changes are approved.")} />;
  if (p.status === "active" && p.last_revision?.status === "rejected") return <Banner tone="red" icon={AlertTriangle} testid="immo-ed-revision-rejected" title={t("Dernières modifications refusées", "Last changes were declined")} text={p.last_revision.note || ""} />;
  if (p.status === "active") return <Banner tone="purple" icon={Clock3} testid="immo-ed-live" title={t("Annonce en ligne", "Listing is live")} text={t("Les changements de texte, prix ou photos repassent en vérification. La disponibilité change immédiatement.", "Text, price or photo changes go back to review. Availability changes apply instantly.")} />;
  return null;
}

function Banner({ tone, icon: I, title, text, testid }) {
  const cls = { red: "border-red-400/30 bg-red-500/10", amber: "border-amber-400/30 bg-amber-500/10", purple: "border-[#A659FF]/30 bg-[#A659FF]/10" }[tone];
  return <div className={`flex gap-3 rounded-2xl border p-4 text-sm ${cls}`} data-testid={testid}><I size={18} className="mt-0.5 shrink-0" /><div><div className="font-semibold">{title}</div><div className="mt-0.5 text-white/70">{text}</div></div></div>;
}

export default function ListingEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const tax = useTaxonomy();
  const [p, setP] = useState(null);
  const [f, setF] = useState(BLANK);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!id) { setP(null); setF(BLANK); return; }
    immoApi.get(`/immo/partner/properties/${id}`).then((r) => { setP(r.data); setF(fromProperty(r.data)); }).catch((e) => { toast.error(errMsg(e)); nav(BASE); });
  }, [id, nav]);

  const cat = useMemo(() => tax?.categories.find((c) => c.id === f.category_id), [tax, f.category_id]);
  const keys = cat?.attribute_keys || [];
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const locked = p?.status === "archived";

  const save = async (andSubmit) => {
    setBusy(andSubmit ? "submit" : "save");
    let row = null;
    try {
      const body = toBody(f, keys);
      row = id ? (await immoApi.put(`/immo/partner/properties/${id}`, body)).data : (await immoApi.post("/immo/partner/properties", body)).data;
      if (andSubmit) {
        try {
          row = (await immoApi.post(`/immo/partner/properties/${row.id}/submit`)).data;
          toast.success(t("Annonce envoyée pour vérification", "Listing sent for review"));
        } catch (e) { toast.error(errMsg(e)); }
      } else toast.success(row.pending_revision ? t("Modifications envoyées pour vérification", "Changes sent for review") : t("Enregistré", "Saved"));
    } catch (e) { toast.error(errMsg(e)); }
    setBusy("");
    if (!row) return;
    if (!id) nav(`${BASE}/listings/${row.id}`, { replace: true });
    else { setP(row); setF(fromProperty(row)); }
  };

  if (!tax || (id && !p)) return <Loader2 className="animate-spin" />;
  const canSubmit = !p || ["draft", "rejected"].includes(p.status);

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-6" data-testid="immo-editor">
      <Link to={BASE} className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white" data-testid="immo-ed-back"><ArrowLeft size={15} />{t("Mes annonces", "My listings")}</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl sm:text-5xl font-bold">{id ? t("Modifier l'annonce", "Edit listing") : t("Nouvelle annonce", "New listing")}</h1>
        {p ? <div className="text-sm text-white/50" data-testid="immo-ed-status">{p.reference} · {t(...STATUS[p.status].slice(0, 2))}{p.status === "active" ? ` · ${t(...AVAIL[p.availability])}` : ""}</div> : null}
      </div>
      <StatusBanner p={p} />
      {p && !["archived", "draft"].includes(p.status) ? <ListingActions p={p} onChange={(row) => { setP(row); setF(fromProperty(row)); }} /> : null}

      <Card className="space-y-5">
        <h2 className="text-lg font-semibold">{t("Le bien", "The property")}</h2>
        <div className="flex flex-wrap gap-2">
          <Chip active={f.transaction_type === "rent"} onClick={() => setF({ ...f, transaction_type: "rent" })} data-testid="immo-ed-tx-rent">{t("À louer", "For rent")}</Chip>
          <Chip active={f.transaction_type === "sale"} onClick={() => setF({ ...f, transaction_type: "sale" })} data-testid="immo-ed-tx-sale">{t("À vendre", "For sale")}</Chip>
        </div>
        <div className="flex flex-wrap gap-2">{tax.categories.map((c) => (
          <Chip key={c.id} active={f.category_id === c.id} onClick={() => setF({ ...f, category_id: c.id })} data-testid={`immo-ed-cat-${c.slug}`}>{t(c.name_fr, c.name_en)}</Chip>
        ))}</div>
        <Field label={t("Titre (FR)", "Title (FR)")}><input required minLength={5} maxLength={200} className={inputCls} value={f.title_fr} onChange={set("title_fr")} placeholder={t("Ex. Appartement 3 pièces meublé à Cocody", "e.g. Furnished 3-room apartment in Cocody")} data-testid="immo-ed-title-fr" /></Field>
        <Field label={t("Titre (EN)", "Title (EN)")} hint={t("Facultatif", "Optional")}><input maxLength={200} className={inputCls} value={f.title_en} onChange={set("title_en")} data-testid="immo-ed-title-en" /></Field>
        <Field label={t("Description (FR)", "Description (FR)")} hint={t("30 caractères minimum pour l'envoi", "At least 30 characters to submit")}><textarea rows={5} maxLength={5000} className={`${inputCls} h-auto py-3`} value={f.description_fr} onChange={set("description_fr")} data-testid="immo-ed-desc-fr" /></Field>
        <Field label={t("Description (EN)", "Description (EN)")} hint={t("Facultatif", "Optional")}><textarea rows={3} maxLength={5000} className={`${inputCls} h-auto py-3`} value={f.description_en} onChange={set("description_en")} data-testid="immo-ed-desc-en" /></Field>
      </Card>

      <Card className="space-y-5">
        <h2 className="text-lg font-semibold">{t("Prix & caractéristiques", "Price & details")}</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label={t("Prix (F CFA)", "Price (F CFA)")} className="sm:col-span-2"><input required type="number" min={1} className={inputCls} value={f.price} onChange={set("price")} data-testid="immo-ed-price" /></Field>
          {f.transaction_type === "rent" ? (
            <Field label={t("Période", "Period")}><select className={inputCls} value={f.rent_period} onChange={set("rent_period")} data-testid="immo-ed-period"><option value="month">{t("Par mois", "Per month")}</option><option value="year">{t("Par an", "Per year")}</option><option value="day">{t("Par jour", "Per day")}</option></select></Field>
          ) : null}
        </div>
        <label className="flex items-center gap-2 text-sm text-white/70"><input type="checkbox" checked={f.price_negotiable} onChange={set("price_negotiable")} className="accent-[#A659FF]" data-testid="immo-ed-negotiable" />{t("Prix négociable", "Price negotiable")}</label>
        {keys.length ? <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">{keys.filter((k) => ATTR_LABEL[k]).map((k) => (
          <Field key={k} label={t(...ATTR_LABEL[k])}><input type="number" min={0} className={inputCls} value={f[k]} onChange={set(k)} data-testid={`immo-ed-${k}`} /></Field>
        ))}</div> : null}
        {keys.includes("furnished") ? <div className="flex gap-2">{[[true, "Meublé", "Furnished"], [false, "Non meublé", "Unfurnished"]].map(([v, fr, en]) => (
          <Chip key={String(v)} active={f.furnished === v} onClick={() => setF({ ...f, furnished: f.furnished === v ? null : v })} data-testid={`immo-ed-furnished-${v}`}>{t(fr, en)}</Chip>
        ))}</div> : null}
        <div>
          <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-white/50">{t("Équipements", "Amenities")}</div>
          <div className="flex flex-wrap gap-2">{tax.amenities.map((a) => {
            const on = f.amenities.includes(a.slug);
            return <Chip key={a.slug} active={on} onClick={() => setF({ ...f, amenities: on ? f.amenities.filter((x) => x !== a.slug) : [...f.amenities, a.slug] })} data-testid={`immo-ed-am-${a.slug}`}>{t(a.name_fr, a.name_en)}</Chip>;
          })}</div>
        </div>
      </Card>

      <Card className="space-y-5">
        <h2 className="text-lg font-semibold">{t("Emplacement", "Location")}</h2>
        <Field label={t("Commune / quartier", "Commune / neighbourhood")}><LocationSelect locations={tax.locations} value={f.location_id} onChange={(v) => setF({ ...f, location_id: v })} /></Field>
        <Field label={t("Adresse", "Address")} hint={t("Visible par les clients seulement si vous l'autorisez", "Only shown to customers if you allow it")}><input maxLength={300} className={inputCls} value={f.address_text} onChange={set("address_text")} data-testid="immo-ed-address" /></Field>
        <label className="flex items-center gap-2 text-sm text-white/70"><input type="checkbox" checked={f.show_exact_location} onChange={set("show_exact_location")} className="accent-[#A659FF]" data-testid="immo-ed-exact" />{t("Afficher l'adresse exacte (sinon zone approximative)", "Show the exact address (otherwise an approximate area)")}</label>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">{t("Photos", "Photos")}</h2>
        <PhotoUploader images={f.images} onChange={(upd) => setF((cur) => ({ ...cur, images: typeof upd === "function" ? upd(cur.images) : upd }))} disabled={locked} />
      </Card>

      {!locked ? (
        <div className="sticky bottom-4 z-20 ml-auto flex w-full sm:w-fit flex-nowrap justify-end gap-2 rounded-full border border-white/10 bg-[#0B0910]/85 p-1.5 backdrop-blur-xl">
          <Btn type="submit" variant="ghost" className="flex-1 sm:flex-none !px-4 whitespace-nowrap text-xs sm:text-sm" busy={busy === "save"} data-testid="immo-ed-save">{!p || p.status === "draft" ? t("Enregistrer le brouillon", "Save draft") : t("Enregistrer", "Save changes")}</Btn>
          {canSubmit ? <Btn type="button" className="flex-1 sm:flex-none !px-4 whitespace-nowrap text-xs sm:text-sm" busy={busy === "submit"} onClick={() => save(true)} data-testid="immo-ed-submit">{t("Envoyer pour vérification", "Submit for review")}</Btn> : null}
        </div>
      ) : null}
      {p?.status === "draft" ? <ListingActions p={p} draftOnly onChange={() => {}} /> : null}
    </form>
  );
}
