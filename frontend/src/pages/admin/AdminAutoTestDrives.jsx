import React, { useState } from "react";
import { Loader2 } from "lucide-react";

import { adminApi } from "../../contexts/AdminContext";
import { RED, abs, act, useLoad } from "./AdminAuto";

const STATUSES = [["", "All"], ["requested", "Awaiting dealer"], ["confirmed", "Confirmed"], ["completed", "Completed"], ["declined", "Declined"], ["cancelled", "Cancelled by buyer"]];

function Row({ x, reload }) {
  const [note, setNote] = useState(x.admin_note || "");
  const when = `${x.scheduled_date || x.requested_date} ${x.scheduled_time || x.requested_time}`;
  const post = (status, ok) => act(() => adminApi.post(`/admin/auto/test-drives/${x.id}/status`, { status, note }), ok, reload);
  return (
    <div className="rounded-2xl border border-border p-4" data-testid={`td-admin-${x.reference}`}>
      <div className="flex flex-wrap gap-4">
        {x.vehicle?.image ? <img src={abs(x.vehicle.image)} alt="" className="h-16 w-24 rounded-lg object-cover" /> : null}
        <div className="min-w-0 flex-1 text-sm">
          <div className="flex flex-wrap items-center gap-2"><b>{x.reference}</b><span className="rounded-full bg-muted px-2 py-0.5 text-xs" data-testid={`td-admin-status-${x.reference}`}>{x.status}</span>
            <span className="text-xs text-muted-foreground">booked {new Date(x.created_at).toLocaleString("fr-FR")} · {x.source}</span></div>
          <div className="mt-1">{x.vehicle ? <a href={`/auto/vehicles/${x.vehicle.slug}`} target="_blank" rel="noreferrer" className="underline">{x.vehicle.title} · {x.vehicle.reference}</a> : "—"} · dealer <b>{x.partner?.display_name}</b></div>
          <div className="mt-1 font-semibold" style={{ color: RED }}>{x.status === "requested" ? "Requested" : "Slot"}: {when}{x.scheduled_date && (x.scheduled_date !== x.requested_date || x.scheduled_time !== x.requested_time) ? <span className="font-normal text-muted-foreground"> (asked {x.requested_date} {x.requested_time})</span> : null}</div>
          <div className="mt-1 text-xs text-muted-foreground">{x.name} · {x.phone}{x.email ? ` · ${x.email}` : ""}{x.note ? ` · “${x.note}”` : ""}{x.partner_note ? ` · dealer note: ${x.partner_note}` : ""}</div>
          {x.admin_note ? <div className="mt-1 text-xs" data-testid={`td-admin-note-view-${x.reference}`}>Admin note: {x.admin_note}</div> : null}
        </div>
      </div>
      {["requested", "confirmed"].includes(x.status) ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Admin note (internal)" className="h-9 min-w-0 flex-1 rounded-full border border-border bg-transparent px-3 text-xs" data-testid={`td-admin-note-${x.reference}`} />
          {x.status === "requested" ? <button onClick={() => post("confirmed", "Confirmed — buyer notified by SMS")} className="h-9 rounded-full px-4 text-xs text-white" style={{ background: RED }} data-testid={`td-admin-confirm-${x.reference}`}>Confirm requested slot</button> : null}
          {x.status === "confirmed" ? <button onClick={() => post("completed", "Marked completed")} className="h-9 rounded-full border border-border px-3 text-xs" data-testid={`td-admin-complete-${x.reference}`}>Mark completed</button> : null}
          <button onClick={() => post("declined", "Declined — buyer notified by SMS")} className="h-9 rounded-full border border-border px-3 text-xs" data-testid={`td-admin-decline-${x.reference}`}>Decline</button>
        </div>) : null}
    </div>
  );
}

export default function AdminAutoTestDrives() {
  const [status, setStatus] = useState("");
  const [rows, reload] = useLoad("/admin/auto/test-drives", { status: status || undefined });
  return (
    <div className="space-y-4" data-testid="auto-admin-test-drives">
      <p className="text-sm text-muted-foreground">Test drives booked by buyers from vehicle pages. They go straight to the listing dealer, who confirms or reschedules; you can step in when a dealer does not respond. The buyer gets an SMS on confirmation or decline.</p>
      <div className="flex flex-wrap gap-2">{STATUSES.map(([k, l]) => <button key={k || "all"} onClick={() => setStatus(k)} className={`rounded-full border px-3 py-1.5 text-xs ${status === k ? "border-transparent text-white" : "border-border"}`} style={status === k ? { background: RED } : undefined} data-testid={`td-admin-filter-${k || "all"}`}>{l}</button>)}</div>
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <p className="text-muted-foreground" data-testid="td-admin-empty">No test drives.</p> : rows.map((x) => <Row key={x.id} x={x} reload={reload} />)}
    </div>
  );
}
