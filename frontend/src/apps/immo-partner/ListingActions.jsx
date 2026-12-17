import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { AVAIL, BASE, errMsg, immoApi, t } from "./api";
import { Btn, Card, Chip } from "./ui";

export function ListingActions({ p, onChange, draftOnly }) {
  const nav = useNavigate();
  const [busy, setBusy] = useState("");
  const run = async (key, fn, ok, after) => {
    setBusy(key);
    try { const r = await fn(); toast.success(ok); after(r?.data); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };

  if (draftOnly) return (
    <div className="flex justify-end">
      <Btn type="button" variant="danger" busy={busy === "del"} data-testid="immo-ed-delete"
        onClick={() => window.confirm(t("Supprimer ce brouillon ?", "Delete this draft?")) && run("del", () => immoApi.delete(`/immo/partner/properties/${p.id}`), t("Brouillon supprimé", "Draft deleted"), () => nav(BASE))}>
        <Trash2 size={15} />{t("Supprimer le brouillon", "Delete draft")}
      </Btn>
    </div>
  );

  const avail = p.transaction_type === "sale" ? ["available", "under_offer", "sold"] : ["available", "under_offer", "rented"];
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 !p-4" data-testid="immo-ed-actions">
      {p.status === "active" ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-[0.14em] text-white/45 mr-1">{t("Disponibilité", "Availability")}</span>
          {avail.map((a) => (
            <Chip key={a} active={p.availability === a} data-testid={`immo-ed-avail-${a}`}
              onClick={() => p.availability !== a && run(a, () => immoApi.post(`/immo/partner/properties/${p.id}/availability`, { availability: a }), t("Disponibilité mise à jour", "Availability updated"), onChange)}>
              {t(...AVAIL[a])}
            </Chip>
          ))}
        </div>
      ) : <span className="text-sm text-white/50">{t("Visible par les clients après approbation.", "Visible to customers once approved.")}</span>}
      <div className="flex gap-2">
        <Btn type="button" variant="ghost" className="!h-9" busy={busy === "arch"} data-testid="immo-ed-archive"
          onClick={() => window.confirm(t("Archiver cette annonce ? Elle ne sera plus visible.", "Archive this listing? It will no longer be visible.")) && run("arch", () => immoApi.post(`/immo/partner/properties/${p.id}/archive`), t("Annonce archivée", "Listing archived"), () => nav(BASE))}>
          <Archive size={14} />{t("Archiver", "Archive")}
        </Btn>
      </div>
    </Card>
  );
}
