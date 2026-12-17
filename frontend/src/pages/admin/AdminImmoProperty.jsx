import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Bath, BedDouble, Check, ExternalLink, FileText, Loader2, Mail, MapPin, Phone, Ruler, Star, X } from "lucide-react";
import { toast } from "sonner";

import { adminApi } from "../../contexts/AdminContext";

const PURPLE = "#A659FF";
const fmt = (n) => (n == null ? "—" : `${Number(n).toLocaleString("fr-FR")} F CFA`);
const abs = (u) => (u?.startsWith("/") ? `${process.env.REACT_APP_BACKEND_URL}${u}` : u);
const PERIOD = { month: "/ mo", year: "/ yr", day: "/ day" };
const STATUS_CLS = { pending_review: "bg-amber-100 text-amber-800", active: "bg-emerald-100 text-emerald-800", rejected: "bg-red-100 text-red-700", draft: "bg-muted" };

function Gallery({ images }) {
  const [i, setI] = useState(0);
  if (!images.length) return <div className="aspect-[16/9] rounded-2xl bg-muted flex items-center justify-center text-muted-foreground">No photos</div>;
  return (
    <div data-testid="immo-admin-prop-gallery">
      <a href={abs(images[i])} target="_blank" rel="noreferrer"><img src={abs(images[i])} alt="" className="aspect-[16/9] max-h-[460px] w-full rounded-2xl object-cover bg-muted" data-testid="immo-admin-prop-main-photo" /></a>
      <div className="mt-3 flex gap-2 overflow-x-auto">{images.map((u, k) => (
        <button key={u + k} onClick={() => setI(k)} className={`shrink-0 rounded-xl border-2 ${k === i ? "" : "border-transparent opacity-70"}`} style={k === i ? { borderColor: PURPLE } : undefined} data-testid={`immo-admin-prop-thumb-${k}`}>
          <img src={abs(u)} alt="" className="h-16 w-24 rounded-lg object-cover" />
        </button>))}</div>
      <div className="mt-1 text-xs text-muted-foreground">{images.length} photo{images.length > 1 ? "s" : ""}</div>
    </div>
  );
}

const Fact = ({ icon: I, label, value }) => value == null || value === "" ? null : (
  <div className="rounded-xl border border-border p-3"><div className="flex items-center gap-1.5 text-xs text-muted-foreground">{I ? <I size={13} /> : null}{label}</div><div className="mt-1 font-medium">{value}</div></div>
);

function Section({ title, children, testid }) {
  return <section className="rounded-2xl border border-border p-5" data-testid={testid}><h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2><div className="mt-3">{children}</div></section>;
}

function Actions({ p, reload }) {
  const nav = useNavigate();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const run = async (fn, ok, after) => {
    try { await fn(); toast.success(ok); after ? after() : reload(); } catch (e) { const d = e?.response?.data?.detail; toast.error(typeof d === "string" ? d : d?.message || "Action failed"); }
  };
  const back = () => nav("/admin/immo/approvals");
  return (
    <div className="rounded-2xl border border-border p-5 space-y-3" data-testid="immo-admin-prop-actions">
      {p.status !== "active" ? <button data-testid="immo-admin-prop-approve" onClick={() => run(() => adminApi.post(`/admin/immo/properties/${p.id}/approve`), "Listing approved — now live", back)} className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"><Check size={16} />Approve & publish</button> : null}
      {p.status !== "rejected" && !rejecting ? <button data-testid="immo-admin-prop-reject" onClick={() => setRejecting(true)} className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm"><X size={16} />Reject</button> : null}
      {rejecting ? (
        <div className="space-y-2">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Reason for rejection (shown to the broker)" className="w-full rounded-xl border border-border bg-transparent p-3 text-sm" data-testid="immo-admin-prop-reject-reason" />
          <div className="flex gap-2">
            <button onClick={() => setRejecting(false)} className="flex-1 rounded-full border border-border px-3 py-2 text-xs" data-testid="immo-admin-prop-reject-cancel">Cancel</button>
            <button disabled={!reason.trim()} onClick={() => run(() => adminApi.post(`/admin/immo/properties/${p.id}/reject`, { reason }), "Listing rejected", back)} className="flex-1 rounded-full bg-red-600 px-3 py-2 text-xs text-white disabled:opacity-50" data-testid="immo-admin-prop-reject-confirm">Confirm rejection</button>
          </div>
        </div>) : null}
      {p.status === "active" ? <>
        <button data-testid="immo-admin-prop-feature" onClick={() => run(() => adminApi.patch(`/admin/immo/properties/${p.id}`, { is_featured: !p.is_featured }), p.is_featured ? "Removed from featured" : "Featured")} className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm" style={p.is_featured ? { color: PURPLE, borderColor: PURPLE } : undefined}><Star size={16} />{p.is_featured ? "Featured" : "Feature on home"}</button>
        <a href={`/immo/property/${p.slug}`} target="_blank" rel="noreferrer" className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm" data-testid="immo-admin-prop-public"><ExternalLink size={16} />View public page</a>
      </> : null}
    </div>
  );
}

function AgencyCard({ a }) {
  if (!a) return null;
  return (
    <Section title={a.kind === "broker" ? "Independent broker" : "Agency"} testid="immo-admin-prop-agency">
      <div className="flex items-center gap-3">
        {a.logo ? <img src={abs(a.logo)} alt="" className="h-11 w-11 rounded-xl object-cover" /> : <div className="h-11 w-11 rounded-xl" style={{ background: PURPLE }} />}
        <div className="min-w-0"><div className="font-medium flex items-center gap-1">{a.display_name}{a.is_verified ? <BadgeCheck size={15} style={{ color: PURPLE }} /> : null}</div><div className="text-xs text-muted-foreground">{a.is_verified ? "Verified" : "Not verified"}{a.is_sample ? " · sample" : ""}</div></div>
      </div>
      <div className="mt-3 space-y-1.5 text-sm">
        {a.phone ? <a href={`tel:${a.phone}`} className="flex items-center gap-2"><Phone size={14} />{a.phone}</a> : null}
        {a.email ? <a href={`mailto:${a.email}`} className="flex items-center gap-2 break-all"><Mail size={14} />{a.email}</a> : null}
        {a.address_text ? <div className="flex items-center gap-2 text-muted-foreground"><MapPin size={14} />{a.address_text}</div> : null}
      </div>
    </Section>
  );
}

export default function AdminImmoProperty() {
  const { pid } = useParams();
  const [p, setP] = useState(null);
  const [amen, setAmen] = useState({});
  const [err, setErr] = useState("");
  const load = useCallback(() => adminApi.get(`/admin/immo/properties/${pid}`).then((r) => setP(r.data)).catch(() => setErr("Listing not found")), [pid]);
  useEffect(() => { load(); adminApi.get("/admin/immo/amenities").then((r) => setAmen(Object.fromEntries(r.data.map((a) => [a.slug, a.name_en])))).catch(() => {}); }, [load]);
  if (err) return <p className="text-muted-foreground" data-testid="immo-admin-prop-error">{err}</p>;
  if (!p) return <Loader2 className="animate-spin" />;
  const attrs = Object.entries(p.attributes || {}).filter(([, v]) => v !== null && v !== "");
  return (
    <div data-testid="immo-admin-prop-detail">
      <button onClick={() => (window.history.length > 1 ? window.history.back() : null)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="immo-admin-prop-back"><ArrowLeft size={15} />Back to list</button>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-full px-2.5 py-1 font-medium ${STATUS_CLS[p.status] || "bg-muted"}`} data-testid="immo-admin-prop-status">{p.status.replace("_", " ")}</span>
            <span className="rounded-full bg-muted px-2.5 py-1">{p.transaction_type === "rent" ? "For rent" : "For sale"}</span>
            <span className="text-muted-foreground">{p.reference}</span>
            {p.is_sample ? <span className="rounded-full bg-muted px-2.5 py-1">Sample</span> : null}
          </div>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold" data-testid="immo-admin-prop-title">{p.title_fr}</h1>
          {p.title_en ? <div className="text-muted-foreground">{p.title_en}</div> : null}
        </div>
        <div className="text-right"><div className="text-2xl font-semibold" style={{ color: PURPLE }} data-testid="immo-admin-prop-price">{fmt(p.price)} {p.transaction_type === "rent" ? PERIOD[p.rent_period] || "" : ""}</div>{p.price_negotiable ? <div className="text-xs text-muted-foreground">Negotiable</div> : null}</div>
      </div>
      {p.rejection_reason ? <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">Rejected: {p.rejection_reason}</div> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6 min-w-0">
          <Gallery images={p.images || []} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="immo-admin-prop-facts">
            <Fact label="Category" value={p.category?.name_en} />
            <Fact icon={BedDouble} label="Bedrooms" value={p.bedrooms} />
            <Fact icon={Bath} label="Bathrooms" value={p.bathrooms} />
            <Fact icon={Ruler} label="Area" value={p.area_m2 ? `${p.area_m2} m²` : null} />
            <Fact icon={Ruler} label="Land" value={p.land_area_m2 ? `${p.land_area_m2} m²` : null} />
            <Fact label="Furnished" value={p.furnished == null ? null : p.furnished ? "Yes" : "No"} />
            <Fact label="Availability" value={p.availability} />
            <Fact label="Views" value={p.view_count} />
          </div>
          <Section title="Description" testid="immo-admin-prop-description">
            <p className="whitespace-pre-line text-sm leading-relaxed">{p.description_fr || "—"}</p>
            {p.description_en ? <><div className="mt-4 text-xs font-medium text-muted-foreground">English</div><p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{p.description_en}</p></> : null}
          </Section>
          {(p.amenities || []).length || attrs.length ? (
            <Section title="Amenities & details" testid="immo-admin-prop-amenities">
              <div className="flex flex-wrap gap-2">{(p.amenities || []).map((a) => <span key={a} className="rounded-full border border-border px-3 py-1 text-xs">{amen[a] || a}</span>)}</div>
              {attrs.length ? <div className="mt-3 grid grid-cols-2 gap-2 text-sm">{attrs.map(([k, v]) => <div key={k}><span className="text-muted-foreground">{k.replace(/_/g, " ")}: </span>{String(v)}</div>)}</div> : null}
            </Section>) : null}
          <Section title="Location" testid="immo-admin-prop-location">
            <div className="text-sm"><div className="font-medium">{p.location?.name || "—"} <span className="text-xs text-muted-foreground">({p.location?.level})</span></div>
              <div className="mt-1 text-muted-foreground">{p.address_text || "No street address"} · {p.show_exact_location ? "exact location shown to customers" : "approximate location shown to customers"}</div>
              {p.lat != null ? <a href={`https://www.google.com/maps?q=${p.lat},${p.lng}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs" style={{ color: PURPLE }} data-testid="immo-admin-prop-map"><MapPin size={13} />Open pin in Google Maps ({p.lat}, {p.lng})</a> : null}
            </div>
          </Section>
          {(p.documents || []).length ? (
            <Section title="Documents" testid="immo-admin-prop-documents">
              <div className="flex flex-wrap gap-2">{p.documents.map((d, k) => { const u = typeof d === "string" ? d : d.url; return <a key={k} href={abs(u)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs"><FileText size={13} />{d.name || `Document ${k + 1}`}</a>; })}</div>
            </Section>) : null}
        </div>
        <div className="space-y-4 lg:sticky lg:top-4 self-start">
          <Actions p={p} reload={load} />
          <AgencyCard a={p.agency} />
          <div className="text-xs text-muted-foreground space-y-0.5 px-1">
            {p.submitted_at ? <div>Submitted {new Date(p.submitted_at).toLocaleString("fr-FR")}</div> : null}
            {p.updated_at ? <div>Updated {new Date(p.updated_at).toLocaleString("fr-FR")}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
