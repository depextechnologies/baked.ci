import React, { useRef, useState } from "react";
import { FileCheck2, Loader2, Paperclip, X } from "lucide-react";

import { PURPLE, errMsg, immoApi, t } from "./api";

export const DOC_LABELS = {
  id_document: ["Pièce d'identité ou passeport", "ID card or passport"],
  licence: ["Agrément d'agent immobilier", "Real-estate agent licence (agrément)"],
  address_proof: ["Justificatif de domicile", "Proof of address"],
  rccm: ["Extrait RCCM / registre de commerce", "RCCM / trade registration"],
  tax_id: ["Identifiant fiscal (DFE / NCC)", "Tax ID (DFE / NCC)"],
  other: ["Autre document", "Other document"],
};
export const docLabel = (k) => t(...(DOC_LABELS[k] || [k, k]));
export const REQUIRED_DOCS = { broker: ["id_document", "licence", "address_proof"], agency: [] };
export const OPTIONAL_DOCS = { broker: ["rccm"], agency: ["rccm", "licence", "id_document", "tax_id"] };
export const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";

export function DocSlot({ type, required, value, onChange }) {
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
      const { data } = await immoApi.post("/immo/partner/apply/documents", fd);
      onChange({ type, ref: data.ref, name: data.name });
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-white/10 px-4 py-3" data-testid={`immo-doc-slot-${type}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{docLabel(type)} {required ? <span style={{ color: PURPLE }}>*</span> : <span className="text-xs text-white/40">({t("facultatif", "optional")})</span>}</div>
          {value ? <div className="mt-0.5 flex items-center gap-1.5 text-xs text-emerald-300 truncate" data-testid={`immo-doc-attached-${type}`}><FileCheck2 size={13} />{value.name}</div> : null}
          {err ? <div className="mt-0.5 text-xs text-red-300">{err}</div> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {value ? <button type="button" onClick={() => onChange(null)} className="rounded-full p-1.5 text-white/50 hover:text-white" data-testid={`immo-doc-remove-${type}`}><X size={14} /></button> : null}
          <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs" data-testid={`immo-doc-pick-${type}`}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}{value ? t("Remplacer", "Replace") : t("Joindre", "Attach")}
          </button>
        </div>
      </div>
      <input ref={ref} type="file" accept={ACCEPT} className="hidden" onChange={pick} data-testid={`immo-doc-input-${type}`} />
    </div>
  );
}
