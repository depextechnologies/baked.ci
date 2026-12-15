import React, { useRef, useState } from "react";
import { FileCheck2, Loader2, Paperclip, X } from "lucide-react";

import { RED, autoPartnerApi, errMsg, t } from "./api";

export const inputCls = "h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-sm text-white placeholder:text-white/30 outline-none transition-colors focus:border-[#FF4C52] focus:bg-white/[0.06]";

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/50">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-white/40">{hint}</span> : null}
    </label>
  );
}

export function Btn({ children, busy, variant = "primary", className = "", ...rest }) {
  const base = "inline-flex items-center justify-center gap-2 rounded-full px-5 h-11 text-sm font-semibold transition-[transform,background-color,opacity] active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none";
  const look = variant === "primary" ? "text-white hover:brightness-110" : variant === "danger" ? "border border-red-400/30 text-red-300 hover:bg-red-500/10" : "border border-white/15 text-white hover:bg-white/[0.06]";
  return (
    <button {...rest} disabled={busy || rest.disabled} className={`${base} ${look} ${className}`} style={variant === "primary" ? { background: RED } : undefined}>
      {busy ? <Loader2 size={16} className="animate-spin" /> : null}{children}
    </button>
  );
}

export function Chip({ active, children, ...rest }) {
  return (
    <button type="button" {...rest} className={`shrink-0 whitespace-nowrap rounded-full px-4 h-9 text-sm border transition-colors ${active ? "text-white border-transparent" : "border-white/12 text-white/70 hover:bg-white/[0.06]"}`} style={active ? { background: RED } : undefined}>
      {children}
    </button>
  );
}

export function Card({ children, className = "", ...rest }) {
  return <div {...rest} className={`rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6 ${className}`}>{children}</div>;
}

export const Spinner = () => <div className="flex min-h-[40vh] items-center justify-center"><Loader2 className="animate-spin text-white/60" /></div>;

export const DOC_LABELS = {
  id_document: ["Pièce d'identité ou passeport", "ID card or passport"],
  rccm: ["RCCM / registre de commerce", "RCCM / business registration"],
  tax_id: ["Identifiant fiscal (DFE / NCC)", "Tax ID (DFE / NCC)"],
  address_proof: ["Justificatif de domicile", "Proof of address"],
  licence: ["Licence professionnelle", "Professional licence"],
  partner_agreement: ["Contrat partenaire BAKED signé", "Signed BAKED partner agreement"],
  other: ["Autre document", "Other document"],
};
export const docLabel = (k) => t(...(DOC_LABELS[k] || [k, k]));
export const REQUIRED_DOCS = {
  dealer: ["id_document", "rccm", "tax_id", "address_proof", "partner_agreement"],
  broker: ["id_document", "address_proof", "rccm", "licence", "partner_agreement"],
};
export const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";

export function DocSlot({ type, value, onChange }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setErr(t("10 Mo maximum", "10 MB maximum")); return; }
    setBusy(true); setErr("");
    try {
      const fd = new FormData(); fd.append("file", f);
      const { data } = await autoPartnerApi.post("/auto/partner/apply/documents", fd);
      onChange({ type, ref: data.ref, name: data.name });
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-white/10 px-4 py-3" data-testid={`auto-doc-slot-${type}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{docLabel(type)} <span style={{ color: RED }}>*</span></div>
          {value ? <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-emerald-300" data-testid={`auto-doc-attached-${type}`}><FileCheck2 size={13} />{value.name}</div> : null}
          {err ? <div className="mt-0.5 text-xs text-red-300">{err}</div> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {value ? <button type="button" onClick={() => onChange(null)} className="rounded-full p-1.5 text-white/50 hover:text-white" data-testid={`auto-doc-remove-${type}`}><X size={14} /></button> : null}
          <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs" data-testid={`auto-doc-pick-${type}`}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}{value ? t("Remplacer", "Replace") : t("Joindre", "Attach")}
          </button>
        </div>
      </div>
      <input ref={ref} type="file" accept={ACCEPT} className="hidden" onChange={pick} data-testid={`auto-doc-input-${type}`} />
    </div>
  );
}
