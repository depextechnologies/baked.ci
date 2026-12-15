import React from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Check, ExternalLink, Loader2, Star, X } from "lucide-react";

import { adminApi } from "../../contexts/AdminContext";
import { RED, abs, act, fmt, useLoad } from "./AdminAuto";

const SPECS = [["condition", "Condition"], ["year_manufactured", "Year"], ["year_registered", "First registered"], ["mileage_km", "Mileage (km)"], ["fuel_type", "Fuel"],
  ["transmission", "Gearbox"], ["body_type", "Body"], ["colour", "Colour"], ["engine_cc", "Engine (cc)"], ["power_hp", "Power (hp)"], ["seats", "Seats"], ["doors", "Doors"],
  ["previous_owners", "Previous owners"], ["warranty_months", "Warranty (months)"], ["warranty_text", "Warranty"], ["accident_history", "Accidents"], ["vin", "VIN (private)"], ["inspection_source", "Inspection"]];

const show = (v) => (v == null || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

function Changes({ v, reload }) {
  const decide = (d) => {
    if (d === "approve-changes") return act(() => adminApi.post(`/admin/auto/vehicles/${v.id}/approve-changes`, {}), "Edits applied", reload);
    const reason = window.prompt("Reason (shown to the partner)");
    if (reason) act(() => adminApi.post(`/admin/auto/vehicles/${v.id}/reject-changes`, { reason }), "Edits rejected", reload);
  };
  return (
    <div className="rounded-2xl border border-amber-500/50 p-4" data-testid="auto-admin-changes">
      <div className="font-medium">Pending edits on the live listing</div>
      <table className="mt-2 text-sm"><tbody>{Object.entries(v.pending_changes).map(([k, val]) => (
        <tr key={k}><td className="pr-4 align-top text-muted-foreground">{k}</td>
          <td className="pr-4 align-top line-through opacity-60">{k === "images" ? `${(v.images || []).length} photos` : show(k === "inspection" ? v.inspection_raw : v[k])}</td>
          <td className="align-top">{k === "images" ? <div className="flex gap-1">{val.slice(0, 6).map((u) => <img key={u} src={abs(u)} alt="" className="h-10 w-14 rounded object-cover" />)}</div> : show(val)}</td></tr>))}</tbody></table>
      <div className="mt-3 space-x-2">
        <button onClick={() => decide("approve-changes")} className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs text-white" data-testid="auto-admin-approve-changes">Approve edits</button>
        <button onClick={() => decide("reject-changes")} className="rounded-full border border-border px-3 py-1.5 text-xs" data-testid="auto-admin-reject-changes">Reject edits</button>
      </div>
    </div>
  );
}

function Actions({ v, reload }) {
  const decide = (d, label) => { const reason = window.prompt(`${label} — reason (shown to the partner)`); if (reason) act(() => adminApi.post(`/admin/auto/vehicles/${v.id}/${d}`, { reason }), "Done", reload); };
  const cls = "inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs";
  const certified = v.inspection_source === "certified";
  return (
    <div className="flex flex-wrap gap-2">
      {["pending_review", "rejected", "suspended"].includes(v.status) ? <button onClick={() => act(() => adminApi.post(`/admin/auto/vehicles/${v.id}/approve`), "Vehicle approved", reload)} className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-4 py-2 text-xs text-white" data-testid="auto-admin-approve"><Check size={14} />Approve & publish</button> : null}
      {["pending_review", "active", "reserved"].includes(v.status) ? <button onClick={() => decide("reject", "Reject")} className={cls} data-testid="auto-admin-reject"><X size={14} />Reject</button> : null}
      {["active", "reserved"].includes(v.status) ? <button onClick={() => decide("suspend", "Suspend")} className={cls} data-testid="auto-admin-suspend">Suspend</button> : null}
      {["active", "reserved"].includes(v.status) ? <button onClick={() => act(() => adminApi.patch(`/admin/auto/vehicles/${v.id}`, { is_featured: !v.is_featured }), "Updated", reload)} className={cls} style={v.is_featured ? { color: RED, borderColor: RED } : undefined} data-testid="auto-admin-feature"><Star size={14} />{v.is_featured ? "Featured" : "Feature"}</button> : null}
      {v.condition !== "new" ? <button onClick={() => act(() => adminApi.patch(`/admin/auto/vehicles/${v.id}`, { certified: !certified }), "Updated", reload)} className={cls} style={certified ? { color: RED, borderColor: RED } : undefined} data-testid="auto-admin-certify"><BadgeCheck size={14} />{certified ? "BAKED certified" : "Mark BAKED certified"}</button> : null}
      {["active", "reserved"].includes(v.status) ? <a href={`/auto/vehicles/${v.slug}`} target="_blank" rel="noreferrer" className={cls} data-testid="auto-admin-public"><ExternalLink size={14} />Public page</a> : null}
    </div>
  );
}

export default function AdminAutoVehicle() {
  const { vid } = useParams();
  const [v, reload] = useLoad(`/admin/auto/vehicles/${vid}`);
  if (!v) return <Loader2 className="animate-spin" />;
  return (
    <div className="space-y-6" data-testid="auto-admin-vehicle">
      <Link to="/admin/auto/approvals" className="inline-flex items-center gap-1 text-sm text-muted-foreground" data-testid="auto-admin-back"><ArrowLeft size={15} />Back</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold" data-testid="auto-admin-title">{v.title} {v.year_manufactured}</h2>
          <div className="mt-1 text-sm text-muted-foreground">{v.reference} · {fmt(v)}{v.price_type === "negotiable" ? " (negotiable)" : ""} · {v.location}{v.is_sample ? " · SAMPLE" : ""}</div>
          <span className="mt-2 inline-block rounded-full bg-muted px-2 py-1 text-xs" data-testid="auto-admin-status">{v.status}</span>
          {v.rejection_reason ? <div className="mt-2 text-sm text-red-500">{["rejected", "suspended"].includes(v.status) ? "Reason" : "Last edits refused"}: {v.rejection_reason}</div> : null}
        </div>
        <Actions v={v} reload={reload} />
      </div>
      {v.pending_changes ? <Changes v={v} reload={reload} /> : null}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4" data-testid="auto-admin-photos">{(v.images || []).map((u) => <a key={u} href={abs(u)} target="_blank" rel="noreferrer"><img src={abs(u)} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" /></a>)}</div>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          <div><div className="text-xs uppercase tracking-wider text-muted-foreground">Description (FR)</div><p className="mt-1 whitespace-pre-line text-sm">{v.description_fr || "—"}</p></div>
          {v.description_en ? <div><div className="text-xs uppercase tracking-wider text-muted-foreground">Description (EN)</div><p className="mt-1 whitespace-pre-line text-sm">{v.description_en}</p></div> : null}
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">{SPECS.map(([k, l]) => <div key={k}><div className="text-xs text-muted-foreground">{l}</div><div>{show(v[k])}</div></div>)}</div>
          {v.inspection?.summary ? <div className="text-sm"><span className="text-muted-foreground">Inspection note: </span>{v.inspection.summary}</div> : null}
          <div className="flex flex-wrap gap-1.5">{(v.features || []).map((f) => <span key={f.slug} className="rounded-full bg-muted px-2.5 py-1 text-xs">{f.name_en}</span>)}</div>
        </div>
        <div className="h-fit rounded-2xl border border-border p-4 text-sm" data-testid="auto-admin-partner">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Seller</div>
          <div className="mt-1 font-medium">{v.partner?.display_name}</div>
          <div className="text-muted-foreground">{v.partner?.kind === "dealer" ? "Dealership" : "Independent broker"}{v.partner?.is_verified ? " · verified" : ""}</div>
          <div className="mt-2">{v.partner?.phone}{v.partner?.whatsapp ? ` · WA ${v.partner.whatsapp}` : ""}</div>
          <div className="text-muted-foreground">{v.partner?.email}</div>
          <div className="text-muted-foreground">{v.partner?.address_text}</div>
        </div>
      </div>
    </div>
  );
}
