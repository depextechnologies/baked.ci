import React, { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { adminApi } from "../../contexts/AdminContext";
import { RED, abs, act, useLoad } from "./AdminAuto";

const STATUSES = [["", "All"], ["new", "New (to assign)"], ["assigned", "Assigned"], ["in_progress", "In progress"], ["offer_made", "Offer made"], ["listed", "Listed"], ["closed", "Closed"], ["rejected", "Rejected"], ["cancelled", "Cancelled by owner"]];
const money = (n) => `${Number(n).toLocaleString("fr-FR")} FCFA`;

async function openDoc(lid, id) {
  try { const { data } = await adminApi.get(`/admin/auto/owner-leads/${lid}/documents/${id}`, { responseType: "blob" }); window.open(URL.createObjectURL(data), "_blank"); } catch { toast.error("Could not open the document"); }
}

function matchScore(p, x, locSlug) {
  let s = 0;
  if (locSlug && p.service_areas.some((a) => locSlug.startsWith(a) || a.startsWith(locSlug))) s += 2;
  if (x.brand_slug && p.brands.includes(x.brand_slug)) s += 1;
  if (x.category && p.categories.includes(x.category.slug)) s += 1;
  return s;
}

function Assign({ x, partners, reload }) {
  const sorted = [...partners].sort((a, b) => matchScore(b, x, x.location?.slug) - matchScore(a, x, x.location?.slug));
  const [pid, setPid] = useState(x.assigned_partner_id || "");
  const [note, setNote] = useState(x.admin_note || "");
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <select value={pid} onChange={(e) => setPid(e.target.value)} className="h-9 rounded-full border border-border bg-background px-3 text-xs" data-testid={`auto-lead-assign-select-${x.reference}`}>
        <option value="">Choose a verified dealer / broker…</option>
        {sorted.map((p) => <option key={p.id} value={p.id}>{p.display_name} · {p.kind}{matchScore(p, x, x.location?.slug) ? " ★ match" : ""}</option>)}
      </select>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Admin note (internal)" className="h-9 min-w-0 flex-1 rounded-full border border-border bg-transparent px-3 text-xs" data-testid={`auto-lead-admin-note-${x.reference}`} />
      <button disabled={!pid} onClick={() => act(() => adminApi.post(`/admin/auto/owner-leads/${x.id}/assign`, { partner_id: pid, note }), "Assigned — owner notified by SMS", reload)} className="h-9 rounded-full px-4 text-xs text-white disabled:opacity-40" style={{ background: RED }} data-testid={`auto-lead-assign-${x.reference}`}>{x.assigned_partner_id ? "Reassign" : "Assign"}</button>
      {!["closed", "rejected", "cancelled"].includes(x.status) ? <>
        <button onClick={() => act(() => adminApi.post(`/admin/auto/owner-leads/${x.id}/status`, { status: "rejected", note }), "Request declined", reload)} className="h-9 rounded-full border border-border px-3 text-xs" data-testid={`auto-lead-reject-${x.reference}`}>Decline</button>
        <button onClick={() => act(() => adminApi.post(`/admin/auto/owner-leads/${x.id}/status`, { status: "closed", note }), "Request closed", reload)} className="h-9 rounded-full border border-border px-3 text-xs" data-testid={`auto-lead-close-${x.reference}`}>Close</button>
      </> : null}
    </div>
  );
}

function LeadRow({ x, partners, reload }) {
  return (
    <div className="rounded-2xl border border-border p-4" data-testid={`auto-admin-lead-${x.reference}`}>
      <div className="flex flex-wrap gap-4">
        <div className="flex gap-1.5">{x.images.slice(0, 3).map((u) => <a key={u} href={abs(u)} target="_blank" rel="noreferrer"><img src={abs(u)} alt="" className="h-16 w-16 rounded-lg object-cover" /></a>)}</div>
        <div className="min-w-0 flex-1 text-sm">
          <div className="flex flex-wrap items-center gap-2"><b>{x.reference}</b>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs" data-testid={`auto-admin-lead-status-${x.reference}`}>{x.status}</span>
            <span className="rounded-full px-2 py-0.5 text-xs text-white" style={{ background: x.route === "direct" ? "#64748b" : RED }} data-testid={`auto-admin-lead-route-${x.reference}`}>{x.route === "direct" ? "Direct to partner (monitoring)" : "Via BAKED"}</span>
            <span className="text-xs text-muted-foreground">{x.kind === "trade_in" ? "Trade-in" : "Sale"} · {new Date(x.created_at).toLocaleString("fr-FR")}</span></div>
          <div className="mt-1">{x.vehicle} · {x.year} · {Number(x.mileage_km).toLocaleString("fr-FR")} km · {x.location?.name}{x.asking_price ? ` · asks ${money(x.asking_price)}` : ""}</div>
          <div className="mt-1 text-muted-foreground">{x.description}</div>
          {x.kind === "trade_in" ? <div className="mt-1 text-xs">Wants: {x.trade_in_vehicle ? <a href={`/auto/vehicles/${x.trade_in_vehicle.slug}`} target="_blank" rel="noreferrer" className="underline">{x.trade_in_vehicle.reference}</a> : null} {x.trade_in_wish}</div> : null}
          <div className="mt-1 text-xs text-muted-foreground">{x.name} · {x.phone}{x.whatsapp ? ` · WA ${x.whatsapp}` : ""}{x.email ? ` · ${x.email}` : ""} · prefers {x.contact_method}{x.callback_time ? ` (${x.callback_time})` : ""}</div>
          {x.documents.map((d) => <button key={d.id} onClick={() => openDoc(x.id, d.id)} className="mt-2 inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs" data-testid={`auto-admin-lead-doc-${x.reference}`}><FileText size={12} />Registration card</button>)}
          {x.partner ? <div className="mt-2 text-xs">Partner: <b>{x.partner.display_name}</b>{x.offer_amount ? ` · offer ${money(x.offer_amount)}` : ""}{x.partner_note ? ` · note: ${x.partner_note}` : ""}</div> : null}
        </div>
      </div>
      <Assign x={x} partners={partners} reload={reload} />
    </div>
  );
}

export default function AdminAutoLeads() {
  const [status, setStatus] = useState("");
  const [route, setRoute] = useState("");
  const [rows, reload] = useLoad("/admin/auto/owner-leads", { status: status || undefined, route: route || undefined });
  const [partners, setPartners] = useState([]);
  const [brands, setBrands] = useState({});
  useEffect(() => {
    adminApi.get("/admin/auto/owner-leads-partners").then((r) => setPartners(r.data)).catch(() => {});
    adminApi.get("/auto/brands").then((r) => setBrands(Object.fromEntries(r.data.map((b) => [b.id, b.slug])))).catch(() => {});
  }, []);
  const chip = (on) => `rounded-full border px-3 py-1.5 text-xs ${on ? "border-transparent text-white" : "border-border"}`;
  return (
    <div className="space-y-4" data-testid="auto-admin-leads">
      <p className="text-sm text-muted-foreground">Owners who want to sell or trade in. "Via BAKED" requests wait for you to assign a verified partner; direct requests already went to the chosen partner and are shown for monitoring. SMS go to the owner when a request is passed on, an offer is made, or it is closed.</p>
      <div className="flex flex-wrap gap-2">{STATUSES.map(([k, l]) => <button key={k || "all"} onClick={() => setStatus(k)} className={chip(status === k)} style={status === k ? { background: RED } : undefined} data-testid={`auto-leads-filter-${k || "all"}`}>{l}</button>)}</div>
      <div className="flex gap-2">{[["", "All routes"], ["baked", "Via BAKED"], ["direct", "Direct"]].map(([k, l]) => <button key={k || "any"} onClick={() => setRoute(k)} className={chip(route === k)} style={route === k ? { background: RED } : undefined} data-testid={`auto-leads-route-${k || "all"}`}>{l}</button>)}</div>
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <p className="text-muted-foreground" data-testid="auto-leads-empty">No requests.</p>
        : rows.map((x) => <LeadRow key={x.id} x={{ ...x, brand_slug: brands[x.brand_id] }} partners={partners} reload={reload} />)}
    </div>
  );
}
