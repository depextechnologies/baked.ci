import React, { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Car, Check, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";

import { adminApi } from "../../contexts/AdminContext";
import AdminAutoVehicle from "./AdminAutoVehicle";
import AdminAutoLeads from "./AdminAutoLeads";
import AdminAutoTestDrives from "./AdminAutoTestDrives";
import AdminAutoCatalog from "./AdminAutoCatalog";

export const RED = "#FF4C52";
const TABS = [["", "Dashboard"], ["applications", "Dealer applications"], ["approvals", "Pending vehicles"], ["changes", "Pending edits"], ["owner-leads", "Owner requests"], ["test-drives", "Test drives"], ["vehicles", "All vehicles"], ["partners", "Dealers & brokers"], ["catalog", "Brands & banners"]];
const DOC_NAMES = { id_document: "ID card / passport", rccm: "RCCM / business registration", tax_id: "Tax ID (DFE / NCC)", address_proof: "Proof of address", licence: "Professional licence", partner_agreement: "Signed BAKED partner agreement", other: "Other document" };
export const fmt = (v) => (v.price_type === "on_request" || v.price == null ? "Price on request" : `${Number(v.price).toLocaleString("fr-FR")} FCFA`);
export const abs = (u) => (u?.startsWith("/") ? `${process.env.REACT_APP_BACKEND_URL}${u}` : u);

export function useLoad(path, params) {
  const [data, setData] = useState(null);
  const key = JSON.stringify(params || {});
  const load = useCallback(() => adminApi.get(path, { params: JSON.parse(key) }).then((r) => setData(r.data)).catch((e) => toast.error(e?.response?.data?.detail || "Load failed")), [path, key]);
  useEffect(() => { load(); }, [load]);
  return [data, load];
}

export const act = async (fn, ok, reload) => {
  try { await fn(); toast.success(ok); reload(); } catch (e) { const d = e?.response?.data?.detail; toast.error(typeof d === "string" ? d : d?.message || "Action failed"); }
};

const Pill = ({ children, ...rest }) => <button {...rest} className={`inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs ${rest.className || ""}`}>{children}</button>;

function Stat({ label, value, testid }) {
  return <div className="rounded-2xl border border-border p-5" data-testid={testid}><div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div><div className="mt-2 text-3xl font-semibold">{value ?? 0}</div></div>;
}

function Dashboard() {
  const [d] = useLoad("/admin/auto/dashboard");
  if (!d) return <Loader2 className="animate-spin" />;
  const s = d.vehicles_by_status;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
      <Stat label="Live vehicles" value={(s.active || 0) + (s.reserved || 0)} testid="auto-stat-live" />
      <Stat label="Pending approval" value={s.pending_review} testid="auto-stat-pending" />
      <Stat label="Pending edits" value={d.pending_changes} testid="auto-stat-changes" />
      <Stat label="New applications" value={d.pending_applications} testid="auto-stat-applications" />
      <Stat label="Owner requests to assign" value={d.new_owner_leads} testid="auto-stat-owner-leads" />
      <Stat label="Test drives awaiting dealer" value={d.pending_test_drives} testid="auto-stat-test-drives" />
      <Stat label="Sold" value={s.sold} testid="auto-stat-sold" />
      <Stat label="Dealerships" value={d.dealers} testid="auto-stat-dealers" />
      <Stat label="Brokers" value={d.brokers} testid="auto-stat-brokers" />
      <Stat label="Brands" value={d.brands} testid="auto-stat-brands" />
    </div>
  );
}

async function viewDoc(appId, docId) {
  try { const { data } = await adminApi.get(`/admin/auto/applications/${appId}/documents/${docId}`, { responseType: "blob" }); window.open(URL.createObjectURL(data), "_blank"); } catch { toast.error("Could not open the document"); }
}

function DecisionDialog({ a, mode, onClose, onDone }) {
  const [docs, setDocs] = useState([]);
  const [reason, setReason] = useState("");
  const reject = mode === "reject";
  const send = () => act(() => adminApi.post(`/admin/auto/applications/${a.id}/${reject ? "reject" : "request-info"}`, { reason, documents: reject ? [] : docs }), reject ? "Application rejected" : "Request sent to the applicant", () => { onClose(); onDone(); });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" data-testid="auto-decision-dialog">
      <div className="w-full max-w-md rounded-2xl border border-border bg-background p-6">
        <div className="font-semibold">{reject ? "Reject application" : "Request documents"} — {a.business_name}</div>
        <p className="mt-1 text-xs text-muted-foreground">The applicant sees this when they sign in to the bAUTO portal with their sign-up email and password.</p>
        {reject ? null : <div className="mt-4 space-y-2">{Object.entries(DOC_NAMES).map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={docs.includes(k)} onChange={() => setDocs(docs.includes(k) ? docs.filter((x) => x !== k) : [...docs, k])} data-testid={`auto-request-doc-${k}`} />{l}</label>)}</div>}
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={reject ? "Reason for rejection (required)" : "Message to the applicant (required)"} className="mt-4 w-full rounded-xl border border-border bg-transparent p-3 text-sm" rows={3} data-testid="auto-decision-message" />
        <div className="mt-4 flex justify-end gap-2">
          <Pill onClick={onClose} data-testid="auto-decision-cancel">Cancel</Pill>
          <button disabled={!reason.trim()} onClick={send} className="rounded-full px-4 py-2 text-xs text-white disabled:opacity-50" style={{ background: reject ? "#dc2626" : RED }} data-testid="auto-decision-send">{reject ? "Reject" : "Send request"}</button>
        </div>
      </div>
    </div>
  );
}

function AppCard({ a, onApprove, onAsk }) {
  return (
    <div className="mb-3 rounded-2xl border border-border p-4" data-testid={`auto-app-${a.reference}`}>
      <div className="flex flex-wrap justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium">{a.business_name} <span className="text-xs text-muted-foreground">{a.reference} · {a.kind === "dealer" ? "Dealership" : "Independent broker"} · {a.specialization}</span></div>
          <div className="mt-1 text-xs text-muted-foreground">{a.contact_name} · {a.email} · {a.phone}{a.whatsapp ? ` · WA ${a.whatsapp}` : ""}</div>
          <div className="text-xs text-muted-foreground">{a.address_text}, {a.city}{a.registration_number ? ` · RCCM ${a.registration_number}` : ""}{a.tax_id ? ` · NCC ${a.tax_id}` : ""}{a.licence_number ? ` · Licence ${a.licence_number}` : ""}</div>
          {a.status === "additional_info_required" && a.additional_info_message ? <div className="mt-1 text-xs text-amber-500">Info requested: {a.additional_info_message}</div> : null}
          {a.rejection_reason ? <div className="mt-1 text-xs text-red-500">Rejected: {a.rejection_reason}</div> : null}
          <div className="mt-3 flex flex-wrap gap-2" data-testid={`auto-app-docs-${a.reference}`}>{a.documents.map((d) => <Pill key={d.id} onClick={() => viewDoc(a.id, d.id)} title={d.name} data-testid={`auto-app-doc-${d.id}`}>{DOC_NAMES[d.type] || d.type} ↗</Pill>)}</div>
          {a.missing_required.length ? <div className="mt-1 text-xs text-red-500">Missing required: {a.missing_required.map((k) => DOC_NAMES[k]).join(", ")}</div> : null}
          {a.applicant_note ? <div className="mt-1 text-xs text-muted-foreground">Applicant note: {a.applicant_note}</div> : null}
        </div>
        {["submitted", "additional_info_required"].includes(a.status) ? (
          <div className="space-x-2 whitespace-nowrap">
            <button onClick={() => onApprove(a)} className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs text-white" data-testid={`auto-app-approve-${a.reference}`}><Check size={14} />Approve</button>
            <Pill onClick={() => onAsk({ a, mode: "info" })} data-testid={`auto-app-info-${a.reference}`}>Request documents / info</Pill>
            <Pill onClick={() => onAsk({ a, mode: "reject" })} data-testid={`auto-app-reject-${a.reference}`}><X size={14} />Reject</Pill>
          </div>
        ) : <span className="h-fit rounded-full bg-muted px-2 py-1 text-xs">{a.status}</span>}
      </div>
    </div>
  );
}

function Applications() {
  const [status, setStatus] = useState("submitted");
  const [rows, reload] = useLoad("/admin/auto/applications", { status });
  const [asking, setAsking] = useState(null);
  const approve = (a) => {
    const force = a.missing_required.length > 0;
    if (!window.confirm(force ? `Required documents are missing: ${a.missing_required.map((k) => DOC_NAMES[k]).join(", ")}.\n\nApprove anyway?` : `Approve ${a.business_name}? They will be able to sign in and post vehicles.`)) return;
    act(() => adminApi.post(`/admin/auto/applications/${a.id}/approve`, null, { params: { force } }), "Partner approved — they can sign in now", reload);
  };
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">{[["submitted", "New"], ["additional_info_required", "Info requested"], ["approved", "Approved"], ["rejected", "Rejected"]].map(([k, l]) => (
        <button key={k} onClick={() => setStatus(k)} className={`rounded-full border px-3 py-1.5 text-xs ${status === k ? "border-transparent text-white" : "border-border"}`} style={status === k ? { background: RED } : undefined} data-testid={`auto-app-filter-${k}`}>{l}</button>))}</div>
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <p className="text-muted-foreground" data-testid="auto-app-empty">No applications.</p> : rows.map((a) => <AppCard key={a.id} a={a} onApprove={approve} onAsk={setAsking} />)}
      {asking ? <DecisionDialog a={asking.a} mode={asking.mode} onClose={() => setAsking(null)} onDone={reload} /> : null}
    </div>
  );
}

function VehicleRow({ v, reload }) {
  const decide = (decision, label) => { const reason = window.prompt(`${label} — reason (shown to the partner)`); if (reason) act(() => adminApi.post(`/admin/auto/vehicles/${v.id}/${decision}`, { reason }), "Done", reload); };
  const link = `/admin/auto/vehicles/${v.id}`;
  return (
    <tr className="border-t border-border" data-testid={`auto-veh-row-${v.reference}`}>
      <td className="py-3 pr-3"><Link to={link}><img src={abs(v.image)} alt="" className="h-12 w-16 rounded-lg bg-muted object-cover" /></Link></td>
      <td className="pr-3">
        <Link to={link} className="font-medium hover:underline" data-testid={`auto-veh-open-${v.reference}`}>{v.title} {v.year_manufactured}</Link>
        <div className="text-xs text-muted-foreground">{v.reference} · {v.condition} · {v.location} · {v.partner?.display_name}{v.is_sample ? " · SAMPLE" : ""}</div>
        {v.rejection_reason ? <div className="mt-1 text-xs text-red-500">{v.rejection_reason}</div> : null}
      </td>
      <td className="whitespace-nowrap pr-3">{fmt(v)}</td>
      <td className="pr-3"><span className="rounded-full bg-muted px-2 py-1 text-xs" data-testid={`auto-veh-status-${v.reference}`}>{v.status}{v.has_pending_changes ? " · edits pending" : ""}</span></td>
      <td className="space-x-2 whitespace-nowrap text-right">
        {["pending_review", "rejected", "suspended"].includes(v.status) ? <button onClick={() => act(() => adminApi.post(`/admin/auto/vehicles/${v.id}/approve`), "Vehicle approved", reload)} className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs text-white" data-testid={`auto-veh-approve-${v.reference}`}><Check size={14} />Approve</button> : null}
        {["pending_review", "active", "reserved"].includes(v.status) ? <Pill onClick={() => decide("reject", "Reject")} data-testid={`auto-veh-reject-${v.reference}`}><X size={14} />Reject</Pill> : null}
        {v.has_pending_changes ? <Link to={link} className="inline-flex rounded-full border border-amber-500 px-3 py-1.5 text-xs text-amber-600" data-testid={`auto-veh-review-edits-${v.reference}`}>Review edits</Link> : null}
        {v.status === "active" ? <Pill onClick={() => act(() => adminApi.patch(`/admin/auto/vehicles/${v.id}`, { is_featured: !v.is_featured }), v.is_featured ? "Removed from featured" : "Featured", reload)} style={v.is_featured ? { color: RED, borderColor: RED } : undefined} data-testid={`auto-veh-feature-${v.reference}`}><Star size={14} />{v.is_featured ? "Featured" : "Feature"}</Pill> : null}
        <Link to={link} className="inline-flex rounded-full border border-border px-3 py-1.5 text-xs" data-testid={`auto-veh-view-${v.reference}`}>View details</Link>
      </td>
    </tr>
  );
}

function Vehicles({ status, changes }) {
  const [q, setQ] = useState("");
  const [rows, reload] = useLoad("/admin/auto/vehicles", { status, changes, q: q || undefined });
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search brand, model or reference" className="mb-4 w-full rounded-xl border border-border bg-transparent px-3 py-2 text-sm md:w-80" data-testid="auto-veh-search" />
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <p className="text-muted-foreground" data-testid="auto-veh-empty">Nothing here.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="py-2">Photo</th><th>Vehicle</th><th>Price</th><th>Status</th><th className="text-right">Actions</th></tr></thead><tbody>{rows.map((v) => <VehicleRow key={v.id} v={v} reload={reload} />)}</tbody></table></div>
      )}
    </div>
  );
}

function Partners() {
  const [rows, reload] = useLoad("/admin/auto/partners");
  if (!rows) return <Loader2 className="animate-spin" />;
  return (
    <table className="w-full text-sm"><tbody>{rows.map((p) => (
      <tr key={p.id} className="border-t border-border" data-testid={`auto-partner-${p.id}`}>
        <td className="py-3"><div className="font-medium">{p.business_name}{p.is_sample ? <span className="ml-2 text-xs text-muted-foreground">SAMPLE</span> : null}</div><div className="text-xs text-muted-foreground">{p.owner_email} · {p.owner_phone}</div></td>
        <td>{p.kind === "dealer" ? "Dealership" : "Broker"}</td><td>{p.listings} vehicles</td>
        <td className="space-x-2 text-right">
          <Pill onClick={() => act(() => adminApi.patch(`/admin/auto/partners/${p.id}`, { is_verified: !p.is_verified }), "Updated", reload)} style={p.is_verified ? { color: RED, borderColor: RED } : undefined} data-testid={`auto-partner-verify-${p.id}`}>{p.is_verified ? "Verified ✓" : "Mark verified"}</Pill>
          <Pill onClick={() => act(() => adminApi.patch(`/admin/auto/partners/${p.id}`, { is_active: !p.is_active }), "Updated", reload)} data-testid={`auto-partner-active-${p.id}`}>{p.is_active ? "Suspend" : "Reactivate"}</Pill>
        </td>
      </tr>))}</tbody></table>
  );
}

export default function AdminAuto() {
  return (
    <div className="space-y-6" data-testid="admin-auto">
      <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: RED }}><Car size={20} color="#fff" /></div>
        <div><h1 className="text-2xl font-semibold">bAUTO</h1><p className="text-sm text-muted-foreground">Dealers, brokers, vehicle approvals</p></div></div>
      <nav className="flex flex-wrap gap-2">{TABS.map(([to, label]) => (
        <NavLink key={to} end to={`/admin/auto${to ? `/${to}` : ""}`} data-testid={`auto-tab-${to || "dashboard"}`} className={({ isActive }) => `rounded-full border px-4 py-2 text-sm ${isActive ? "border-transparent text-white" : "border-border"}`} style={({ isActive }) => (isActive ? { background: RED } : undefined)}>{label}</NavLink>))}</nav>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="applications" element={<Applications />} />
        <Route path="approvals" element={<Vehicles status="pending_review" />} />
        <Route path="changes" element={<Vehicles changes />} />
        <Route path="vehicles" element={<Vehicles />} />
        <Route path="vehicles/:vid" element={<AdminAutoVehicle />} />
        <Route path="partners" element={<Partners />} />
        <Route path="owner-leads" element={<AdminAutoLeads />} />
        <Route path="test-drives" element={<AdminAutoTestDrives />} />
        <Route path="catalog" element={<AdminAutoCatalog />} />
        <Route path="*" element={<Navigate to="/admin/auto" replace />} />
      </Routes>
    </div>
  );
}
