import React, { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Check, Home, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";

import { adminApi } from "../../contexts/AdminContext";
import AdminImmoProperty from "./AdminImmoProperty";

const PURPLE = "#A659FF";
const fmt = (n) => (n == null ? "—" : `${Number(n).toLocaleString("fr-FR")} F CFA`);
const TABS = [
  ["", "Dashboard"], ["approvals", "Pending approvals"], ["properties", "Properties"], ["revisions", "Pending revisions"],
  ["owner-leads", "Owner requests"], ["applications", "Broker applications"], ["reviews", "Reviews"], ["partners", "Brokers & agencies"], ["categories", "Categories"], ["amenities", "Amenities"], ["locations", "Locations"],
];

function useLoad(path, params) {
  const [data, setData] = useState(null);
  const key = JSON.stringify(params || {});
  const load = useCallback(() => adminApi.get(path, { params: JSON.parse(key) }).then((r) => setData(r.data)).catch((e) => toast.error(e?.response?.data?.detail || "Load failed")), [path, key]);
  useEffect(() => { load(); }, [load]);
  return [data, load];
}

const act = async (fn, ok, reload) => {
  try { await fn(); toast.success(ok); reload(); } catch (e) { const d = e?.response?.data?.detail; toast.error(typeof d === "string" ? d : d?.message || "Action failed"); }
};

function Stat({ label, value, testid }) {
  return (
    <div className="rounded-2xl border border-border p-5" data-testid={testid}>
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-3xl font-semibold mt-2">{value ?? 0}</div>
    </div>
  );
}

function Dashboard() {
  const [d] = useLoad("/admin/immo/dashboard");
  if (!d) return <Loader2 className="animate-spin" />;
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <Stat label="Active listings" value={d.properties.active} testid="immo-stat-active" />
      <Stat label="Pending approval" value={d.properties.pending_review} testid="immo-stat-pending" />
      <Stat label="Pending revisions" value={d.pending_revisions} testid="immo-stat-revisions" />
      <Stat label="Rejected" value={d.properties.rejected} testid="immo-stat-rejected" />
      <Stat label="Sold / rented" value={(d.active_availability.sold || 0) + (d.active_availability.rented || 0)} testid="immo-stat-closed" />
      <Stat label="New broker applications" value={d.pending_applications} testid="immo-stat-applications" />
      <Stat label="New owner requests" value={d.new_owner_leads} testid="immo-stat-owner-leads" />
      <Stat label="Brokers & agencies" value={d.partners} testid="immo-stat-partners" />
      <Stat label="Verified partners" value={d.verified_partners} testid="immo-stat-verified" />
      <SamplesToggle />
    </div>
  );
}

function SamplesToggle() {
  const [s, reload] = useLoad("/admin/immo/samples");
  if (!s || !s.total) return null;
  const on = s.visible > 0;
  return (
    <div className="col-span-2 md:col-span-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4" data-testid="immo-samples-toggle">
      <div><div className="font-medium">Sample properties</div><div className="text-xs text-muted-foreground">{on ? `${s.visible} labelled sample listings are visible to customers` : `${s.total} sample listings are hidden from customers`}</div></div>
      <button data-testid="immo-samples-toggle-btn" onClick={() => act(() => adminApi.post("/admin/immo/samples", { visible: !on }), on ? "Samples hidden" : "Samples visible", reload)} className="text-xs rounded-full px-4 py-2 text-white" style={{ background: on ? "#555" : PURPLE }}>{on ? "Hide samples" : "Show samples"}</button>
    </div>
  );
}

function PropertyRow({ p, reload }) {
  const reject = () => {
    const reason = window.prompt("Reason for rejection (shown to the broker)");
    if (reason) act(() => adminApi.post(`/admin/immo/properties/${p.id}/reject`, { reason }), "Listing rejected", reload);
  };
  return (
    <tr className="border-t border-border" data-testid={`immo-prop-row-${p.reference}`}>
      <td className="py-3 pr-3"><Link to={`/admin/immo/properties/${p.id}`}><img src={p.image?.startsWith("/") ? `${process.env.REACT_APP_BACKEND_URL}${p.image}` : p.image} alt="" className="w-16 h-12 object-cover rounded-lg bg-muted" /></Link></td>
      <td className="pr-3">
        <Link to={`/admin/immo/properties/${p.id}`} className="font-medium hover:underline" style={{ textDecorationColor: PURPLE }} data-testid={`immo-prop-open-${p.reference}`}>{p.title_fr}</Link>
        <div className="text-xs text-muted-foreground">{p.reference} · {p.category?.name_en} · {p.location?.name} · {p.agency?.display_name}</div>
        {p.rejection_reason ? <div className="text-xs text-red-500 mt-1">Rejected: {p.rejection_reason}</div> : null}
      </td>
      <td className="pr-3 whitespace-nowrap">{fmt(p.price)}{p.transaction_type === "rent" ? " / mo" : ""}</td>
      <td className="pr-3"><span className="text-xs rounded-full px-2 py-1 bg-muted" data-testid={`immo-prop-status-${p.reference}`}>{p.status} · {p.availability}</span></td>
      <td className="whitespace-nowrap space-x-2 text-right">
        {p.status !== "active" ? <button data-testid={`immo-approve-${p.reference}`} onClick={() => act(() => adminApi.post(`/admin/immo/properties/${p.id}/approve`), "Listing approved", reload)} className="inline-flex items-center gap-1 text-xs rounded-full px-3 py-1.5 bg-emerald-600 text-white"><Check size={14} />Approve</button> : null}
        {p.status !== "rejected" ? <button data-testid={`immo-reject-${p.reference}`} onClick={reject} className="inline-flex items-center gap-1 text-xs rounded-full px-3 py-1.5 border border-border"><X size={14} />Reject</button> : null}
        <Link to={`/admin/immo/properties/${p.id}`} data-testid={`immo-view-${p.reference}`} className="inline-flex items-center gap-1 text-xs rounded-full px-3 py-1.5 border border-border">View details</Link>
        {p.status === "active" ? <button data-testid={`immo-feature-${p.reference}`} onClick={() => act(() => adminApi.patch(`/admin/immo/properties/${p.id}`, { is_featured: !p.is_featured }), p.is_featured ? "Removed from featured" : "Featured", reload)} className="inline-flex items-center gap-1 text-xs rounded-full px-3 py-1.5 border border-border" style={p.is_featured ? { color: PURPLE, borderColor: PURPLE } : undefined}><Star size={14} />{p.is_featured ? "Featured" : "Feature"}</button> : null}
      </td>
    </tr>
  );
}

function Properties({ status }) {
  const [q, setQ] = useState("");
  const [data, reload] = useLoad("/admin/immo/properties", { status, q: q || undefined });
  return (
    <div>
      <input data-testid="immo-prop-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or reference" className="mb-4 w-full md:w-80 rounded-xl border border-border bg-transparent px-3 py-2 text-sm" />
      {!data ? <Loader2 className="animate-spin" /> : data.items.length === 0 ? <p className="text-muted-foreground" data-testid="immo-prop-empty">Nothing here.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="py-2">Photo</th><th>Listing</th><th>Price</th><th>Status</th><th className="text-right">Actions</th></tr></thead><tbody>{data.items.map((p) => <PropertyRow key={p.id} p={p} reload={reload} />)}</tbody></table></div>
      )}
    </div>
  );
}

function Revisions() {
  const [rows, reload] = useLoad("/admin/immo/revisions");
  if (!rows) return <Loader2 className="animate-spin" />;
  if (!rows.length) return <p className="text-muted-foreground" data-testid="immo-rev-empty">No pending revisions.</p>;
  return rows.map((r) => (
    <div key={r.id} className="rounded-2xl border border-border p-4 mb-3" data-testid={`immo-rev-${r.id}`}>
      <div className="font-medium">{r.title} <span className="text-xs text-muted-foreground">{r.reference}</span></div>
      <table className="text-sm mt-2">{Object.entries(r.changes).map(([k, v]) => (
        <tbody key={k}><tr><td className="pr-4 text-muted-foreground">{k}</td><td className="pr-4 line-through">{JSON.stringify(r.previous?.[k])}</td><td>{JSON.stringify(v)}</td></tr></tbody>
      ))}</table>
      <div className="mt-3 space-x-2">
        <button data-testid={`immo-rev-approve-${r.id}`} className="text-xs rounded-full px-3 py-1.5 bg-emerald-600 text-white" onClick={() => act(() => adminApi.post(`/admin/immo/revisions/${r.id}/approve`, {}), "Revision applied", reload)}>Approve changes</button>
        <button data-testid={`immo-rev-reject-${r.id}`} className="text-xs rounded-full px-3 py-1.5 border border-border" onClick={() => { const reason = window.prompt("Reason"); if (reason) act(() => adminApi.post(`/admin/immo/revisions/${r.id}/reject`, { reason }), "Revision rejected", reload); }}>Reject</button>
      </div>
    </div>
  ));
}

const LEAD_FILTERS = [["new", "New"], ["assigned", "Assigned"], ["in_progress", "In progress"], ["listed", "Listed"], ["closed", "Closed"], ["rejected", "Rejected"]];
const abs = (u) => (u?.startsWith("/") ? `${process.env.REACT_APP_BACKEND_URL}${u}` : u);

function OwnerLeads() {
  const [status, setStatus] = useState("new");
  const [rows, reload] = useLoad("/admin/immo/owner-leads", { status });
  const [partners] = useLoad("/admin/immo/partners");
  const [pick, setPick] = useState({});
  const eligible = (partners || []).filter((p) => p.profile?.is_verified && !p.profile?.is_sample && p.is_active !== false);
  const setStatusFor = (x, st) => { const note = st === "rejected" ? window.prompt("Reason (internal)") : null; if (st === "rejected" && note === null) return; act(() => adminApi.post(`/admin/immo/owner-leads/${x.id}/status`, { status: st, note }), "Updated", reload); };
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">{LEAD_FILTERS.map(([k, l]) => <button key={k} data-testid={`immo-lead-filter-${k}`} onClick={() => setStatus(k)} className={`text-xs rounded-full px-3 py-1.5 border ${status === k ? "text-white border-transparent" : "border-border"}`} style={status === k ? { background: PURPLE } : undefined}>{l}</button>)}</div>
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <p className="text-muted-foreground" data-testid="immo-leads-empty">No owner requests.</p> : rows.map((x) => (
        <div key={x.id} className="rounded-2xl border border-border p-4 mb-3" data-testid={`immo-admin-lead-${x.reference}`}>
          <div className="flex flex-wrap gap-4">
            <div className="flex gap-1">{x.images.slice(0, 3).map((u) => <img key={u} src={abs(u)} alt="" className="h-16 w-16 rounded-lg object-cover" />)}</div>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{x.reference} · {x.transaction_type === "rent" ? "Rent" : "Sell"} · {x.category?.name_en} · {x.location?.name} <span className="text-xs text-muted-foreground">({x.source})</span></div>
              <div className="text-xs text-muted-foreground mt-1">{x.name} · {x.phone}{x.whatsapp ? ` · WA ${x.whatsapp}` : ""}{x.email ? ` · ${x.email}` : ""} · prefers {x.contact_method} · {x.address_text}{x.price ? ` · ${Number(x.price).toLocaleString("fr-FR")} F CFA` : ""}</div>
              <p className="text-sm mt-2 whitespace-pre-line">{x.description}</p>
              {x.agency ? <div className="text-xs mt-2" style={{ color: PURPLE }}>Assigned to {x.agency.display_name}{x.partner_note ? ` — partner note: ${x.partner_note}` : ""}</div> : null}
              {x.admin_note ? <div className="text-xs text-muted-foreground mt-1">Note: {x.admin_note}</div> : null}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select value={pick[x.id] || ""} onChange={(e) => setPick({ ...pick, [x.id]: e.target.value })} className="h-8 rounded-full border border-border bg-background px-3 text-xs" data-testid={`immo-lead-assign-select-${x.reference}`}>
              <option value="">Choose a verified partner…</option>{eligible.map((p) => <option key={p.id} value={p.id}>{p.profile?.display_name || p.business_name}</option>)}
            </select>
            <button disabled={!pick[x.id]} data-testid={`immo-lead-assign-${x.reference}`} onClick={() => act(() => adminApi.post(`/admin/immo/owner-leads/${x.id}/assign`, { partner_id: pick[x.id] }), "Assigned — partner notified", reload)} className="text-xs rounded-full px-3 py-1.5 text-white disabled:opacity-40" style={{ background: PURPLE }}>{x.agency ? "Re-assign" : "Assign"}</button>
            {x.status !== "rejected" ? <button data-testid={`immo-lead-reject-${x.reference}`} onClick={() => setStatusFor(x, "rejected")} className="text-xs rounded-full px-3 py-1.5 border border-border">Decline</button> : null}
            {x.status !== "closed" ? <button data-testid={`immo-lead-close-${x.reference}`} onClick={() => setStatusFor(x, "closed")} className="text-xs rounded-full px-3 py-1.5 border border-border">Close</button> : null}
          </div>
          {eligible.length === 0 ? <div className="text-xs text-amber-500 mt-2">No verified (non-sample) partners yet — verify one under "Brokers & agencies".</div> : null}
        </div>
      ))}
    </div>
  );
}

function Reviews() {
  const [rows, reload] = useLoad("/admin/immo/reviews");
  if (!rows) return <Loader2 className="animate-spin" />;
  if (!rows.length) return <p className="text-muted-foreground" data-testid="immo-reviews-empty">No reviews yet.</p>;
  return rows.map((r) => (
    <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3" data-testid={`immo-admin-review-${r.id}`}>
      <div><div className="text-sm font-medium">{r.agency} · {"★".repeat(r.rating)} <span className="text-xs text-muted-foreground">by {r.customer_name}</span></div>{r.comment ? <div className="text-xs text-muted-foreground mt-1">{r.comment}</div> : null}</div>
      <button data-testid={`immo-review-toggle-${r.id}`} onClick={() => act(() => adminApi.post(`/admin/immo/reviews/${r.id}/${r.status === "published" ? "hide" : "publish"}`), "Updated", reload)} className="text-xs rounded-full px-3 py-1.5 border border-border">{r.status === "published" ? "Hide" : "Publish"}</button>
    </div>
  ));
}

function Partners() {
  const [rows, reload] = useLoad("/admin/immo/partners");
  if (!rows) return <Loader2 className="animate-spin" />;
  return (
    <table className="w-full text-sm"><tbody>{rows.map((p) => (
      <tr key={p.id} className="border-t border-border" data-testid={`immo-partner-${p.id}`}>
        <td className="py-3"><div className="font-medium">{p.business_name}</div><div className="text-xs text-muted-foreground">{p.owner_email} · {p.owner_phone}</div></td>
        <td>{p.profile?.kind || "—"}</td><td>{p.listings} listings</td>
        <td className="text-right">
          <button data-testid={`immo-verify-${p.id}`} onClick={() => act(() => adminApi.post(`/admin/immo/partners/${p.id}/verify`, { is_verified: !p.profile?.is_verified }), "Updated", reload)} className="text-xs rounded-full px-3 py-1.5 border" style={p.profile?.is_verified ? { color: PURPLE, borderColor: PURPLE } : undefined}>{p.profile?.is_verified ? "Verified ✓" : "Mark verified"}</button>
        </td>
      </tr>))}</tbody></table>
  );
}

const DOC_NAMES = { id_document: "ID card / passport", licence: "Agent licence (agrément)", address_proof: "Proof of address", rccm: "RCCM / trade registration", tax_id: "Tax ID (DFE / NCC)", other: "Other document" };

async function viewDoc(appId, docId) {
  try {
    const { data } = await adminApi.get(`/admin/immo/applications/${appId}/documents/${docId}`, { responseType: "blob" });
    window.open(URL.createObjectURL(data), "_blank");
  } catch { toast.error("Could not open the document"); }
}

function AppDocs({ a }) {
  return (
    <div className="mt-3" data-testid={`immo-app-docs-${a.reference}`}>
      <div className="text-xs font-medium">Documents ({a.documents.length})</div>
      <div className="mt-1 flex flex-wrap gap-2">
        {a.documents.length === 0 ? <span className="text-xs text-muted-foreground">None attached</span> : a.documents.map((d) => (
          <button key={d.id} onClick={() => viewDoc(a.id, d.id)} className="text-xs rounded-full border border-border px-3 py-1 hover:bg-muted" data-testid={`immo-app-doc-${d.id}`} title={d.name}>{DOC_NAMES[d.type] || d.type} ↗</button>))}
      </div>
      {a.missing_required.length ? <div className="text-xs text-red-500 mt-1">Missing required: {a.missing_required.map((k) => DOC_NAMES[k]).join(", ")}</div> : null}
      {a.requested_docs.length && a.status === "additional_info_required" ? <div className="text-xs text-amber-500 mt-1">Requested: {a.requested_docs.map((k) => DOC_NAMES[k]).join(", ")}</div> : null}
      {a.applicant_note ? <div className="text-xs text-muted-foreground mt-1">Applicant note: {a.applicant_note}</div> : null}
    </div>
  );
}

function RequestDocsDialog({ a, mode, onClose, onDone }) {
  const [docs, setDocs] = useState([]);
  const [reason, setReason] = useState("");
  const reject = mode === "reject";
  const toggle = (k) => setDocs(docs.includes(k) ? docs.filter((x) => x !== k) : [...docs, k]);
  const send = () => act(() => adminApi.post(`/admin/immo/applications/${a.id}/${reject ? "reject" : "request-info"}`, { reason, documents: reject ? [] : docs }),
    reject ? "Application rejected" : "Request sent to the applicant", () => { onClose(); onDone(); });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" data-testid="immo-request-docs-dialog">
      <div className="w-full max-w-md rounded-2xl border border-border bg-background p-6">
        <div className="font-semibold">{reject ? "Reject application" : "Request documents"} — {a.business_name}</div>
        <p className="text-xs text-muted-foreground mt-1">The applicant sees this when they sign in to the bIMMO portal with their sign-up email and password.</p>
        {reject ? null : <div className="mt-4 space-y-2">{Object.entries(DOC_NAMES).map(([k, l]) => (
          <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={docs.includes(k)} onChange={() => toggle(k)} data-testid={`immo-request-doc-${k}`} />{l}</label>))}</div>}
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={reject ? "Reason for rejection (required)" : "Message to the applicant (required)"} className="mt-4 w-full rounded-xl border border-border bg-transparent p-3 text-sm" rows={3} data-testid="immo-request-docs-message" />
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="text-xs rounded-full px-4 py-2 border border-border" data-testid="immo-request-docs-cancel">Cancel</button>
          <button disabled={!reason.trim()} onClick={send} className="text-xs rounded-full px-4 py-2 text-white disabled:opacity-50" style={{ background: reject ? "#dc2626" : PURPLE }} data-testid="immo-request-docs-send">{reject ? "Reject" : "Send request"}</button>
        </div>
      </div>
    </div>
  );
}

const APP_FILTERS = [["submitted", "New"], ["additional_info_required", "Info requested"], ["approved", "Approved"], ["rejected", "Rejected"]];

function Applications() {
  const [status, setStatus] = useState("submitted");
  const [rows, reload] = useLoad("/admin/immo/applications", { status });
  const [asking, setAsking] = useState(null);
  const approve = async (a) => {
    const warn = a.missing_required.length ? `Required documents are missing: ${a.missing_required.map((k) => DOC_NAMES[k]).join(", ")}.\n\nApprove anyway?` : `Approve ${a.business_name}? They will be able to sign in and post listings.`;
    if (!window.confirm(warn)) return;
    act(() => adminApi.post(`/admin/immo/applications/${a.id}/approve`, null, { params: { force: a.missing_required.length > 0 } }), "Partner approved — they can sign in now", reload);
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">{APP_FILTERS.map(([k, l]) => (
        <button key={k} data-testid={`immo-app-filter-${k}`} onClick={() => setStatus(k)} className={`text-xs rounded-full px-3 py-1.5 border ${status === k ? "text-white border-transparent" : "border-border"}`} style={status === k ? { background: PURPLE } : undefined}>{l}</button>))}</div>
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <p className="text-muted-foreground" data-testid="immo-app-empty">No applications.</p> : rows.map((a) => (
        <div key={a.id} className="rounded-2xl border border-border p-4 mb-3" data-testid={`immo-app-${a.reference}`}>
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <div className="font-medium">{a.business_name} <span className="text-xs text-muted-foreground">{a.reference} · {a.kind}</span></div>
              <div className="text-xs text-muted-foreground mt-1">{a.contact_name} · {a.email} · {a.phone}{a.whatsapp ? ` · WA ${a.whatsapp}` : ""}</div>
              <div className="text-xs text-muted-foreground">{a.address_text}, {a.city}{a.licence_number ? ` · Licence ${a.licence_number}` : ""}{a.registration_number ? ` · RCCM ${a.registration_number}` : ""}</div>
              {a.status === "additional_info_required" && a.additional_info_message ? <div className="text-xs text-amber-500 mt-1">Info requested: {a.additional_info_message}</div> : null}
              {a.rejection_reason ? <div className="text-xs text-red-500 mt-1">Rejected: {a.rejection_reason}</div> : null}
              <AppDocs a={a} />
            </div>
            {["submitted", "additional_info_required"].includes(a.status) ? (
              <div className="space-x-2 whitespace-nowrap">
                <button data-testid={`immo-app-approve-${a.reference}`} onClick={() => approve(a)} className="inline-flex items-center gap-1 text-xs rounded-full px-3 py-1.5 bg-emerald-600 text-white"><Check size={14} />Approve</button>
                <button data-testid={`immo-app-info-${a.reference}`} onClick={() => setAsking({ a, mode: "info" })} className="text-xs rounded-full px-3 py-1.5 border border-border">Request documents / info</button>
                <button data-testid={`immo-app-reject-${a.reference}`} onClick={() => setAsking({ a, mode: "reject" })} className="inline-flex items-center gap-1 text-xs rounded-full px-3 py-1.5 border border-border"><X size={14} />Reject</button>
              </div>
            ) : <span className="text-xs rounded-full px-2 py-1 bg-muted h-fit">{a.status}</span>}
          </div>
        </div>
      ))}
      {asking ? <RequestDocsDialog a={asking.a} mode={asking.mode} onClose={() => setAsking(null)} onDone={reload} /> : null}
    </div>
  );
}

function SimpleList({ path, fields, render, testid, blank, extra }) {
  const [rows, reload] = useLoad(path);
  const [form, setForm] = useState(blank);
  return (
    <div>
      <form className="flex flex-wrap gap-2 mb-5" onSubmit={(e) => { e.preventDefault(); act(() => adminApi.post(path, form), "Added", () => { setForm(blank); reload(); }); }}>
        {extra ? extra(form, setForm) : null}
        {fields.map(([k, label]) => <input key={k} data-testid={`${testid}-input-${k}`} required value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder={label} className="rounded-xl border border-border bg-transparent px-3 py-2 text-sm" />)}
        <button data-testid={`${testid}-add`} className="rounded-full px-4 py-2 text-sm text-white" style={{ background: PURPLE }}>Add</button>
      </form>
      {!rows ? <Loader2 className="animate-spin" /> : <ul className="divide-y divide-border">{rows.map((r) => (
        <li key={r.id} className={`py-2 text-sm flex items-center justify-between gap-4 ${r.is_active ? "" : "opacity-50"}`} data-testid={`${testid}-row-${r.slug}`}>
          <div className="flex-1 flex justify-between gap-4">{render(r)}</div>
          <button data-testid={`${testid}-toggle-${r.slug}`} onClick={() => act(() => adminApi.put(`${path}/${r.id}`, { ...r, is_active: !r.is_active }), r.is_active ? "Deactivated" : "Activated", reload)} className="text-xs rounded-full px-3 py-1 border border-border">{r.is_active ? "Deactivate" : "Activate"}</button>
        </li>))}</ul>}
    </div>
  );
}

const PARENT_LEVEL = { commune: "city", neighbourhood: "commune" };

function LocationParent({ form, setForm }) {
  const [all] = useLoad("/admin/immo/locations");
  const want = PARENT_LEVEL[form.level];
  return (
    <>
      <select data-testid="immo-loc-input-level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value, parent_id: "" })} className="rounded-xl border border-border bg-transparent px-3 py-2 text-sm">
        <option value="city">City</option><option value="commune">Commune</option><option value="neighbourhood">Neighbourhood</option>
      </select>
      {want ? (
        <select data-testid="immo-loc-input-parent" required value={form.parent_id || ""} onChange={(e) => setForm({ ...form, parent_id: e.target.value })} className="rounded-xl border border-border bg-transparent px-3 py-2 text-sm">
          <option value="">Choose a {want}…</option>
          {(all || []).filter((l) => l.level === want).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      ) : null}
    </>
  );
}

export default function AdminImmo() {
  return (
    <div className="space-y-6" data-testid="admin-immo">
      <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: PURPLE }}><Home size={20} color="#fff" /></div>
        <div><h1 className="text-2xl font-semibold">bIMMO</h1><p className="text-sm text-muted-foreground">Listings, brokers, approvals and taxonomy</p></div></div>
      <nav className="flex flex-wrap gap-2">{TABS.map(([to, label]) => (
        <NavLink key={to} end to={`/admin/immo${to ? `/${to}` : ""}`} data-testid={`immo-tab-${to || "dashboard"}`}
          className={({ isActive }) => `text-sm rounded-full px-4 py-2 border ${isActive ? "text-white border-transparent" : "border-border"}`}
          style={({ isActive }) => (isActive ? { background: PURPLE } : undefined)}>{label}</NavLink>))}</nav>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="approvals" element={<Properties status="pending_review" />} />
        <Route path="properties" element={<Properties />} />
        <Route path="properties/:pid" element={<AdminImmoProperty />} />
        <Route path="revisions" element={<Revisions />} />
        <Route path="owner-leads" element={<OwnerLeads />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="applications" element={<Applications />} />
        <Route path="partners" element={<Partners />} />
        <Route path="categories" element={<SimpleList path="/admin/immo/categories" testid="immo-cat" blank={{ name_fr: "", name_en: "", group: "residential" }} fields={[["name_fr", "Name (FR)"], ["name_en", "Name (EN)"]]} render={(c) => <><span>{c.name_fr} / {c.name_en}</span><span className="text-muted-foreground">{c.group} · {(c.attribute_keys || []).join(", ")}</span></>} />} />
        <Route path="amenities" element={<SimpleList path="/admin/immo/amenities" testid="immo-am" blank={{ name_fr: "", name_en: "" }} fields={[["name_fr", "Name (FR)"], ["name_en", "Name (EN)"]]} render={(a) => <span>{a.name_fr} / {a.name_en}</span>} />} />
        <Route path="locations" element={<SimpleList path="/admin/immo/locations" testid="immo-loc" blank={{ name: "", level: "neighbourhood", parent_id: "" }} fields={[["name", "Location name"]]} extra={(f, set) => <LocationParent form={f} setForm={set} />} render={(l) => <><span>{l.name}</span><span className="text-muted-foreground">{l.level}{l.is_popular ? " · popular" : ""} · {l.id}</span></>} />} />
        <Route path="*" element={<Navigate to="/admin/immo" replace />} />
      </Routes>
    </div>
  );
}
