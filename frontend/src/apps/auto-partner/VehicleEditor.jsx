import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { BASE, RED, autoPartnerApi, errMsg, t } from "./api";
import { Btn, Card, Spinner } from "./ui";
import { StatusBadge } from "./Dashboard";
import VehicleForm from "./VehicleForm";

const BLANK = { condition: "used", category_id: "", brand_id: "", model_id: "", variant: "", body_type: "", fuel_type: "", transmission: "", year_manufactured: "",
  year_registered: "", mileage_km: "", colour: "", engine_cc: "", power_hp: "", seats: "", doors: "", previous_owners: "", warranty_months: "", warranty_text: "",
  service_history: false, accident_history: "", vin: "", description_fr: "", description_en: "", features: [], price_type: "fixed", price: "", location_id: "",
  address_text: "", images: [], video_url: "", inspection_declared: false, inspection_summary: "" };
const NUMS = ["year_manufactured", "year_registered", "mileage_km", "engine_cc", "power_hp", "seats", "doors", "previous_owners", "warranty_months", "price"];

function toForm(v) {
  const p = v.pending_changes || {};
  const src = { ...v, features: v.features_slugs, inspection: v.inspection_raw, ...p };
  const f = Object.fromEntries(Object.keys(BLANK).map((k) => [k, src[k] ?? BLANK[k]]));
  f.inspection_declared = ["declared", "report", "certified"].includes(src.inspection_source);
  f.inspection_summary = src.inspection?.summary || "";
  return f;
}

function toBody(f) {
  const b = { ...f };
  NUMS.forEach((k) => { b[k] = b[k] === "" || b[k] == null ? null : Number(b[k]); });
  ["model_id", "body_type", "fuel_type", "transmission"].forEach((k) => { b[k] = b[k] || null; });
  ["variant", "colour", "warranty_text", "accident_history", "vin", "description_en", "address_text", "video_url", "inspection_summary"].forEach((k) => { b[k] = (b[k] || "").trim() || null; });
  if (b.price_type === "on_request") b.price = null;
  return b;
}

function Actions({ v, act, busy }) {
  const btn = (label, body, id, variant = "ghost") => <Btn key={id} type="button" variant={variant} busy={busy === id} onClick={() => act(id, body)} data-testid={`auto-ed-${id}`}>{label}</Btn>;
  const s = v.status;
  return (
    <div className="flex flex-wrap gap-2">
      {["draft", "rejected"].includes(s) ? btn(t("Envoyer pour vérification", "Submit for review"), null, "submit", "primary") : null}
      {s === "active" ? btn(t("Marquer réservé", "Mark reserved"), "reserved", "reserve") : null}
      {["reserved", "unpublished"].includes(s) ? btn(t("Remettre en ligne", "Put back online"), "active", "activate") : null}
      {["active", "reserved", "unpublished"].includes(s) ? btn(t("Marquer vendu", "Mark sold"), "sold", "sold") : null}
      {["active", "reserved"].includes(s) ? btn(t("Mettre hors ligne", "Unpublish"), "unpublished", "unpublish") : null}
      {s === "draft" ? btn(t("Supprimer le brouillon", "Delete draft"), null, "delete", "danger") : null}
      {!["draft", "archived"].includes(s) ? btn(t("Archiver", "Archive"), null, "archive", "danger") : null}
    </div>
  );
}

function Banner({ v }) {
  if (v.pending_changes) return <div className="flex gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100" data-testid="auto-ed-pending-banner"><AlertTriangle size={18} className="shrink-0" />{t("Vos dernières modifications sont en cours de vérification par BAKED. L'annonce en ligne garde les anciennes informations jusqu'à validation.", "Your latest edits are being reviewed by BAKED. The live listing keeps the previous details until approved.")}</div>;
  if (["rejected", "suspended"].includes(v.status) && v.rejection_reason) return <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100" data-testid="auto-ed-rejection"><b>{t("Motif BAKED :", "BAKED's reason:")}</b> {v.rejection_reason}</div>;
  if (["active", "reserved", "unpublished"].includes(v.status) && v.rejection_reason) return <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100" data-testid="auto-ed-edits-refused"><b>{t("BAKED a refusé vos dernières modifications :", "BAKED declined your latest edits:")}</b> {v.rejection_reason}</div>;
  if (v.status === "pending_review") return <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70" data-testid="auto-ed-review-banner">{t("BAKED vérifie cette annonce. Elle sera visible dès son approbation.", "BAKED is reviewing this listing. It goes live once approved.")}</div>;
  return null;
}

export default function VehicleEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const [tax, setTax] = useState(null);
  const [v, setV] = useState(null);
  const [f, setF] = useState(BLANK);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    Promise.all([autoPartnerApi.get("/auto/partner/brands"), autoPartnerApi.get("/auto/categories"), autoPartnerApi.get("/auto/features"), autoPartnerApi.get("/immo/locations")])
      .then(([b, c, fe, l]) => setTax({ brands: b.data, categories: c.data, features: fe.data, locations: l.data }));
  }, []);
  useEffect(() => {
    if (!id) { setV(null); setF(BLANK); return; }
    autoPartnerApi.get(`/auto/partner/vehicles/${id}`).then((r) => { setV(r.data); setF(toForm(r.data)); }).catch(() => nav(BASE, { replace: true }));
  }, [id, nav]);
  if (!tax || (id && !v)) return <Spinner />;
  const locked = v && ["archived", "sold", "suspended"].includes(v.status);

  const save = async (e) => {
    e.preventDefault(); setBusy("save");
    try {
      const { data } = id ? await autoPartnerApi.put(`/auto/partner/vehicles/${id}`, toBody(f)) : await autoPartnerApi.post("/auto/partner/vehicles", toBody(f));
      toast.success(data.pending_changes ? t("Modifications envoyées à BAKED pour vérification", "Edits sent to BAKED for review") : t("Enregistré", "Saved"));
      if (!id) nav(`${BASE}/vehicles/${data.id}`, { replace: true }); else { setV(data); setF(toForm(data)); }
    } catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(""); }
  };
  const act = async (kind, body) => {
    if (["delete", "archive"].includes(kind) && !window.confirm(t("Confirmer ?", "Are you sure?"))) return;
    setBusy(kind);
    try {
      if (kind === "delete") { await autoPartnerApi.delete(`/auto/partner/vehicles/${id}`); nav(BASE, { replace: true }); return; }
      if (kind === "archive") { await autoPartnerApi.post(`/auto/partner/vehicles/${id}/archive`); nav(BASE, { replace: true }); return; }
      const { data } = kind === "submit" ? await autoPartnerApi.post(`/auto/partner/vehicles/${id}/submit`) : await autoPartnerApi.post(`/auto/partner/vehicles/${id}/status`, { status: body });
      setV(data); toast.success(t("Mis à jour", "Updated"));
    } catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(""); }
  };

  return (
    <form onSubmit={save} className="space-y-8" data-testid="auto-vehicle-editor">
      <Link to={BASE} className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white" data-testid="auto-ed-back"><ArrowLeft size={15} />{t("Mes véhicules", "My vehicles")}</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em]" style={{ color: RED }}>{v ? v.reference : t("Nouvelle annonce", "New listing")}</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl" data-testid="auto-ed-title">{v ? `${v.title} ${v.year_manufactured || ""}` : t("Ajouter un véhicule", "Add a vehicle")}</h1>
          {v ? <div className="mt-3 flex items-center gap-3"><StatusBadge s={v.status} />{["active", "reserved"].includes(v.status) ? <Link to={`/auto/vehicles/${v.slug}`} target="_blank" className="inline-flex items-center gap-1 text-xs text-white/60 hover:text-white" data-testid="auto-ed-view-public"><ExternalLink size={13} />{t("Voir l'annonce", "View listing")}</Link> : null}</div> : null}
        </div>
        {v ? <Actions v={v} act={act} busy={busy} /> : null}
      </div>
      {v ? <Banner v={v} /> : null}
      {v?.missing?.length && ["draft", "rejected"].includes(v.status) ? <Card className="p-4 text-sm text-white/70" data-testid="auto-ed-missing">{t("Avant l'envoi : ajoutez ", "Before submitting, add ")}{v.missing.map((m) => ({ description_fr: t("une description (30+ caractères)", "a description (30+ chars)"), images: t("au moins 3 photos", "at least 3 photos"), mileage_km: t("le kilométrage", "the mileage") }[m])).join(", ")}.</Card> : null}
      <fieldset disabled={locked} className="disabled:opacity-60"><VehicleForm f={f} setF={setF} tax={tax} /></fieldset>
      {!locked ? (
        <div className="sticky bottom-4 z-20 flex justify-end">
          <Btn type="submit" busy={busy === "save"} className="shadow-2xl shadow-black/50" data-testid="auto-ed-save">{v ? t("Enregistrer les modifications", "Save changes") : t("Enregistrer le brouillon", "Save draft")}</Btn>
        </div>
      ) : null}
    </form>
  );
}
