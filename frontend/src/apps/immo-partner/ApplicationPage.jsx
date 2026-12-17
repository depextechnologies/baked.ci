import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock3, Eye, FileText, Loader2, LogOut, Paperclip, Trash2, XCircle } from "lucide-react";

import { BASE, PURPLE, applicantApi, applicantSession, errMsg, t } from "./api";
import { ACCEPT, DOC_LABELS, docLabel } from "./docs";
import { Btn } from "./ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";

const STATUS = {
  submitted: [Clock3, "text-amber-300", ["Demande en cours d'examen", "Application under review"], ["L'équipe BAKED vérifie votre dossier.", "The BAKED team is checking your file."]],
  under_review: [Clock3, "text-amber-300", ["Demande en cours d'examen", "Application under review"], ["L'équipe BAKED vérifie votre dossier.", "The BAKED team is checking your file."]],
  additional_info_required: [AlertTriangle, "text-orange-300", ["Documents demandés", "Documents requested"], ["Ajoutez les éléments demandés puis renvoyez votre dossier.", "Add what was requested, then send your file back."]],
  rejected: [XCircle, "text-red-300", ["Demande refusée", "Application declined"], ["Contactez BAKED pour plus d'informations.", "Contact BAKED for more information."]],
  approved: [CheckCircle2, "text-emerald-300", ["Demande approuvée", "Application approved"], ["Connectez-vous pour publier vos biens.", "Sign in to start listing properties."]],
};

async function openDoc(id) {
  const { data } = await applicantApi.get(`/immo/partner/application/documents/${id}`, { responseType: "blob" });
  window.open(URL.createObjectURL(data), "_blank");
}

function UploadRow({ onUploaded, requested }) {
  const ref = useRef(null);
  const [type, setType] = useState(requested[0] || "id_document");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (requested[0]) setType(requested[0]); }, [requested]);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("doc_type", type); fd.append("file", f);
      onUploaded((await applicantApi.post("/immo/partner/application/documents", fd)).data);
    } catch (e2) { alert(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Select value={type} onValueChange={setType}>
        <SelectTrigger className="h-10 flex-1 min-w-[220px] rounded-xl border-white/10 bg-white/[0.04] text-white" data-testid="immo-applicant-doc-type"><SelectValue /></SelectTrigger>
        <SelectContent className="border-white/10 bg-[#141019] text-white">
          {Object.keys(DOC_LABELS).map((k) => <SelectItem key={k} value={k} data-testid={`immo-applicant-doc-type-${k}`}>{docLabel(k)}</SelectItem>)}
        </SelectContent>
      </Select>
      <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white" style={{ background: PURPLE }} data-testid="immo-applicant-doc-upload">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />}{t("Ajouter un document", "Add a document")}
      </button>
      <input ref={ref} type="file" accept={ACCEPT} className="hidden" onChange={pick} data-testid="immo-applicant-doc-input" />
    </div>
  );
}

export default function ApplicationPage() {
  const nav = useNavigate();
  const [app, setApp] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => applicantApi.get("/immo/partner/application").then((r) => setApp(r.data)).catch(() => { applicantSession.clear(); nav(`${BASE}/login`, { replace: true }); }), [nav]);
  useEffect(() => { if (applicantSession.get()) load(); }, [load]);
  if (!applicantSession.get()) return <Navigate to={`${BASE}/login`} replace />;
  if (!app) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin" /></div>;

  const [Icon, color, title, sub] = STATUS[app.status] || STATUS.submitted;
  const editable = ["submitted", "under_review", "additional_info_required"].includes(app.status);
  const have = new Set(app.documents.map((d) => d.type));
  const todo = [...new Set([...app.requested_docs, ...app.missing_required])];
  const remove = async (id) => { try { setApp((await applicantApi.delete(`/immo/partner/application/documents/${id}`)).data); } catch (e) { setErr(errMsg(e)); } };
  const resubmit = async () => {
    setBusy(true); setErr("");
    try { setApp((await applicantApi.post("/immo/partner/application/resubmit", {})).data); } catch (e) {
      const miss = e?.response?.data?.detail?.missing;
      setErr(miss?.length ? `${t("Documents manquants", "Missing documents")} : ${miss.map(docLabel).join(", ")}` : errMsg(e));
    } finally { setBusy(false); }
  };
  const logout = () => { applicantSession.clear(); nav(`${BASE}/login`, { replace: true }); };

  return (
    <div className="mx-auto max-w-2xl px-6 py-10" data-testid="immo-applicant-page">
      <div className="flex items-center justify-between">
        <img src="/logos/v2/bimmo-dark.png" alt="bIMMO" className="h-9 w-auto" />
        <button onClick={logout} className="inline-flex items-center gap-1.5 text-xs text-white/60" data-testid="immo-applicant-logout"><LogOut size={14} />{t("Déconnexion", "Sign out")}</button>
      </div>
      <p className="mt-10 text-xs uppercase tracking-[0.2em]" style={{ color: PURPLE }}>{app.business_name} · {app.reference}</p>
      <div className="mt-3 flex items-start gap-3">
        <Icon size={30} className={`${color} mt-1 shrink-0`} />
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold" data-testid="immo-applicant-status" data-status={app.status}>{t(...title)}</h1>
          <p className="mt-2 text-white/60">{t(...sub)}</p>
        </div>
      </div>
      {app.message ? <div className="mt-6 rounded-2xl border border-orange-400/30 bg-orange-500/10 p-4 text-sm" data-testid="immo-applicant-message"><div className="font-semibold">{t("Message de BAKED", "Message from BAKED")}</div><div className="mt-1 text-white/80">{app.message}</div></div> : null}
      {app.rejection_reason ? <div className="mt-6 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm">{app.rejection_reason}</div> : null}
      {app.status === "approved" ? <Link to={`${BASE}/login`} onClick={() => applicantSession.clear()} className="mt-6 inline-block rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: PURPLE }} data-testid="immo-applicant-signin">{t("Se connecter au portail", "Sign in to the portal")}</Link> : null}

      {todo.length ? (
        <div className="mt-8" data-testid="immo-applicant-requested">
          <div className="text-xs font-semibold uppercase tracking-widest text-white/50">{t("Documents à fournir", "Documents to provide")}</div>
          <ul className="mt-3 space-y-2">{todo.map((k) => (
            <li key={k} className="flex items-center gap-2 text-sm" data-testid={`immo-applicant-todo-${k}`}>
              {have.has(k) ? <CheckCircle2 size={16} className="text-emerald-300" /> : <AlertTriangle size={16} className="text-orange-300" />}{docLabel(k)}
            </li>))}</ul>
        </div>) : null}

      <div className="mt-8">
        <div className="text-xs font-semibold uppercase tracking-widest text-white/50">{t("Mes documents", "My documents")}</div>
        <div className="mt-3 space-y-2">
          {app.documents.length === 0 ? <p className="text-sm text-white/50" data-testid="immo-applicant-no-docs">{t("Aucun document pour l'instant.", "No documents yet.")}</p> : app.documents.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3" data-testid={`immo-applicant-doc-${d.id}`}>
              <div className="flex min-w-0 items-center gap-3"><FileText size={18} className="shrink-0 text-white/50" /><div className="min-w-0"><div className="text-sm font-medium">{docLabel(d.type)}</div><div className="truncate text-xs text-white/50">{d.name}</div></div></div>
              <div className="flex shrink-0 gap-1">
                <button onClick={() => openDoc(d.id)} className="rounded-full p-2 text-white/60 hover:text-white" data-testid={`immo-applicant-doc-view-${d.id}`}><Eye size={16} /></button>
                {app.status === "additional_info_required" ? <button onClick={() => remove(d.id)} className="rounded-full p-2 text-white/60 hover:text-red-300" data-testid={`immo-applicant-doc-delete-${d.id}`}><Trash2 size={16} /></button> : null}
              </div>
            </div>))}
        </div>
        {editable ? <div className="mt-4"><UploadRow requested={app.requested_docs.filter((k) => !have.has(k))} onUploaded={(v) => { setErr(""); setApp(v); }} /></div> : null}
      </div>

      {err ? <p className="mt-6 text-sm text-red-300" data-testid="immo-applicant-error">{err}</p> : null}
      {app.status === "additional_info_required" ? <Btn busy={busy} onClick={resubmit} className="mt-8 w-full" data-testid="immo-applicant-resubmit">{t("Renvoyer mon dossier à BAKED", "Send my file back to BAKED")}</Btn> : null}
    </div>
  );
}
