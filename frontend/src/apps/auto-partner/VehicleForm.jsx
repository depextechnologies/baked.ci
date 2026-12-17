import React from "react";

import { OPTIONS } from "@/apps/autobaked/auto";
import { RED, isFr, t } from "./api";
import { Chip, Field, inputCls } from "./ui";
import PhotoUploader from "./PhotoUploader";

const opts = (group) => Object.entries(OPTIONS[group]).map(([k, v]) => [k, v[isFr() ? 0 : 1]]);

function Select({ value, onChange, options, required, placeholder, testid }) {
  return (
    <select required={required} className={inputCls} value={value ?? ""} onChange={(e) => onChange(e.target.value)} data-testid={testid}>
      <option value="">{placeholder || t("Choisir…", "Choose…")}</option>
      {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

function LocationSelect({ locations, value, onChange }) {
  return (
    <select required className={inputCls} value={value || ""} onChange={(e) => onChange(e.target.value)} data-testid="auto-ed-location">
      <option value="">{t("Choisir…", "Choose…")}</option>
      {locations.filter((l) => l.level === "commune").map((c) => (
        <optgroup key={c.id} label={c.name}>
          <option value={c.id}>{c.name} — {t("toute la commune", "whole commune")}</option>
          {locations.filter((n) => n.parent_id === c.id).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function Section({ title, children }) {
  return <section className="space-y-4 border-t border-white/[0.06] pt-8"><h2 className="text-lg font-semibold">{title}</h2>{children}</section>;
}

const Num = ({ f, k, set, ...rest }) => <input type="number" inputMode="numeric" min={0} className={inputCls} value={f[k] ?? ""} onChange={set(k)} data-testid={`auto-ed-${k}`} {...rest} />;
const Text = ({ f, k, set, ...rest }) => <input className={inputCls} value={f[k] ?? ""} onChange={set(k)} data-testid={`auto-ed-${k}`} {...rest} />;

export default function VehicleForm({ f, setF, tax }) {
  const set = (k) => (e) => setF((cur) => ({ ...cur, [k]: e?.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e }));
  const brand = tax.brands.find((b) => b.id === f.brand_id);
  const fr = isFr();
  const toggleFeature = (s) => setF((cur) => ({ ...cur, features: cur.features.includes(s) ? cur.features.filter((x) => x !== s) : [...cur.features, s] }));
  return (
    <div className="space-y-8">
      <Section title={t("Le véhicule", "The vehicle")}>
        <div className="flex flex-wrap gap-2">{opts("condition").map(([k, l]) => <Chip key={k} active={f.condition === k} onClick={() => setF({ ...f, condition: k })} data-testid={`auto-ed-condition-${k}`}>{l}</Chip>)}</div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("Marque", "Brand")}><Select required value={f.brand_id} onChange={(v) => setF({ ...f, brand_id: v, model_id: "" })} options={tax.brands.map((b) => [b.id, b.name])} testid="auto-ed-brand" /></Field>
          <Field label={t("Modèle", "Model")}><Select value={f.model_id} onChange={set("model_id")} options={(brand?.models || []).map((m) => [m.id, m.name])} testid="auto-ed-model" /></Field>
          <Field label={t("Version / finition", "Variant / trim")}><Text f={f} k="variant" set={set} list="auto-variants" placeholder="2.5 Hybrid AWD" /><datalist id="auto-variants">{(brand?.models.find((m) => m.id === f.model_id)?.variants || []).map((v) => <option key={v} value={v} />)}</datalist></Field>
          <Field label={t("Catégorie", "Category")}><Select required value={f.category_id} onChange={set("category_id")} options={tax.categories.map((c) => [c.id, fr ? c.name_fr : c.name_en])} testid="auto-ed-category" /></Field>
          <Field label={t("Carrosserie", "Body type")}><Select value={f.body_type} onChange={set("body_type")} options={opts("body_type")} testid="auto-ed-body" /></Field>
          <Field label={t("Couleur", "Colour")}><Text f={f} k="colour" set={set} /></Field>
          <Field label={t("Année de fabrication", "Year made")}><Num f={f} k="year_manufactured" set={set} required min={1950} max={2030} /></Field>
          <Field label={t("1ʳᵉ immatriculation", "First registered")} hint={t("Facultatif", "Optional")}><Num f={f} k="year_registered" set={set} min={1950} max={2030} /></Field>
          <Field label={t("Kilométrage (km)", "Mileage (km)")} hint={f.condition === "new" ? t("0 pour un véhicule neuf", "0 for a new vehicle") : t("Obligatoire pour l'occasion", "Required for used")}><Num f={f} k="mileage_km" set={set} /></Field>
        </div>
      </Section>
      <Section title={t("Caractéristiques", "Specifications")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("Carburant", "Fuel")}><Select value={f.fuel_type} onChange={set("fuel_type")} options={opts("fuel_type")} testid="auto-ed-fuel" /></Field>
          <Field label={t("Boîte", "Gearbox")}><Select value={f.transmission} onChange={set("transmission")} options={opts("transmission")} testid="auto-ed-transmission" /></Field>
          <Field label={t("Cylindrée (cm³)", "Engine (cc)")}><Num f={f} k="engine_cc" set={set} /></Field>
          <Field label={t("Puissance (ch)", "Power (hp)")}><Num f={f} k="power_hp" set={set} /></Field>
          <Field label={t("Places", "Seats")}><Num f={f} k="seats" set={set} min={1} /></Field>
          <Field label={t("Portes", "Doors")}><Num f={f} k="doors" set={set} min={1} /></Field>
          <Field label={t("Propriétaires précédents", "Previous owners")}><Num f={f} k="previous_owners" set={set} /></Field>
          <Field label={t("N° de châssis (VIN)", "VIN")} hint={t("Privé, jamais affiché en entier", "Private, never shown in full")}><Text f={f} k="vin" set={set} /></Field>
        </div>
      </Section>
      <Section title={t("Prix et emplacement", "Price and location")}>
        <div className="flex flex-wrap gap-2">{[["fixed", t("Prix fixe", "Fixed price")], ["negotiable", t("Négociable", "Negotiable")], ["on_request", t("Prix sur demande", "Price on request")]].map(([k, l]) => <Chip key={k} active={f.price_type === k} onClick={() => setF({ ...f, price_type: k })} data-testid={`auto-ed-price-type-${k}`}>{l}</Chip>)}</div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {f.price_type !== "on_request" ? <Field label={t("Prix (FCFA)", "Price (FCFA)")}><Num f={f} k="price" set={set} required min={1} /></Field> : null}
          <Field label={t("Commune / quartier", "Commune / neighbourhood")}><LocationSelect locations={tax.locations} value={f.location_id} onChange={set("location_id")} /></Field>
          <Field label={t("Adresse du showroom", "Showroom address")} hint={t("Facultatif", "Optional")}><Text f={f} k="address_text" set={set} /></Field>
        </div>
      </Section>
      <Section title={t("Description", "Description")}>
        <Field label={t("Description (français)", "Description (French)")} hint={t("30 caractères minimum : état, entretien, options, raison de la vente…", "30+ characters: condition, servicing, options, reason for sale…")}><textarea rows={5} className={`${inputCls} h-auto py-3`} value={f.description_fr || ""} onChange={set("description_fr")} data-testid="auto-ed-description_fr" /></Field>
        <Field label={t("Description (anglais)", "Description (English)")} hint={t("Facultatif", "Optional")}><textarea rows={3} className={`${inputCls} h-auto py-3`} value={f.description_en || ""} onChange={set("description_en")} data-testid="auto-ed-description_en" /></Field>
        <div className="flex flex-wrap gap-2" data-testid="auto-ed-features">{tax.features.map((x) => (
          <button key={x.slug} type="button" onClick={() => toggleFeature(x.slug)} className={`h-8 rounded-full border px-3 text-xs transition-colors ${f.features.includes(x.slug) ? "border-transparent text-white" : "border-white/12 text-white/60 hover:text-white"}`} style={f.features.includes(x.slug) ? { background: RED } : undefined} data-testid={`auto-ed-feature-${x.slug}`}>{fr ? x.name_fr : x.name_en}</button>))}</div>
      </Section>
      <Section title={t("Historique et garantie", "History and warranty")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("Garantie (mois)", "Warranty (months)")}><Num f={f} k="warranty_months" set={set} /></Field>
          <Field label={t("Détails de la garantie", "Warranty details")}><Text f={f} k="warranty_text" set={set} /></Field>
          <Field label={t("Accidents déclarés", "Accident history")}><Text f={f} k="accident_history" set={set} placeholder={t("Aucun", "None")} /></Field>
        </div>
        <label className="flex items-center gap-3 text-sm text-white/80"><input type="checkbox" checked={!!f.service_history} onChange={set("service_history")} className="accent-[#FF4C52]" data-testid="auto-ed-service-history" />{t("Carnet d'entretien disponible", "Service history available")}</label>
        <label className="flex items-center gap-3 text-sm text-white/80"><input type="checkbox" checked={!!f.inspection_declared} onChange={set("inspection_declared")} className="accent-[#FF4C52]" data-testid="auto-ed-inspection" />{t("J'ai fait inspecter ce véhicule", "I had this vehicle inspected")}</label>
        {f.inspection_declared ? <Field label={t("Résumé de l'inspection", "Inspection summary")}><textarea rows={3} className={`${inputCls} h-auto py-3`} value={f.inspection_summary || ""} onChange={set("inspection_summary")} data-testid="auto-ed-inspection-summary" /></Field> : null}
      </Section>
      <Section title={t("Photos et vidéo", "Photos and video")}>
        <PhotoUploader images={f.images} onChange={(fn) => setF((cur) => ({ ...cur, images: typeof fn === "function" ? fn(cur.images) : fn }))} />
        <Field label={t("Lien vidéo (YouTube…)", "Video link (YouTube…)")} hint={t("Facultatif", "Optional")}><Text f={f} k="video_url" set={set} type="url" /></Field>
      </Section>
    </div>
  );
}
