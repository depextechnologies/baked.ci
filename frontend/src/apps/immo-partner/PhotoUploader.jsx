import React, { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";

import { PURPLE, errMsg, immoApi, img, t } from "./api";

const MAX = 20;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function PhotoUploader({ images, onChange, disabled }) {
  const input = useRef(null);
  const [uploading, setUploading] = useState(0);

  const pick = async (files) => {
    const list = Array.from(files || []).slice(0, MAX - images.length);
    if (!list.length) return;
    let next = [...images];
    setUploading(list.length);
    for (const f of list) {
      if (!TYPES.includes(f.type)) { toast.error(t(`${f.name} : format non accepté (JPG, PNG, WEBP)`, `${f.name}: unsupported format (JPG, PNG, WEBP)`)); setUploading((n) => n - 1); continue; }
      if (f.size > 8 * 1024 * 1024) { toast.error(t(`${f.name} dépasse 8 Mo`, `${f.name} is over 8 MB`)); setUploading((n) => n - 1); continue; }
      const fd = new FormData(); fd.append("file", f);
      try {
        const { data } = await immoApi.post("/immo/partner/uploads", fd);
        next = [...next, data.url]; onChange(next);
      } catch (e) { toast.error(errMsg(e)); }
      setUploading((n) => n - 1);
    }
    if (input.current) input.current.value = "";
  };

  const move = (i, d) => { const n = [...images]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };

  return (
    <div data-testid="immo-photos">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {images.map((u, i) => (
          <div key={u} className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-white/[0.05]" data-testid={`immo-photo-${i}`}>
            <img src={img(u)} alt="" className="h-full w-full object-cover" />
            {i === 0 ? <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: PURPLE }}><Star size={11} />{t("Couverture", "Cover")}</span> : null}
            {!disabled ? (
              <div className="absolute inset-x-2 bottom-2 flex justify-between opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <div className="flex gap-1">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="h-7 w-7 rounded-full bg-black/60 flex items-center justify-center disabled:opacity-30" data-testid={`immo-photo-left-${i}`}><ChevronLeft size={14} /></button>
                  <button type="button" disabled={i === images.length - 1} onClick={() => move(i, 1)} className="h-7 w-7 rounded-full bg-black/60 flex items-center justify-center disabled:opacity-30" data-testid={`immo-photo-right-${i}`}><ChevronRight size={14} /></button>
                </div>
                <button type="button" onClick={() => onChange(images.filter((x) => x !== u))} className="h-7 w-7 rounded-full bg-black/60 flex items-center justify-center hover:bg-red-500" data-testid={`immo-photo-remove-${i}`}><X size={14} /></button>
              </div>
            ) : null}
          </div>
        ))}
        {Array.from({ length: uploading }).map((_, i) => <div key={`u${i}`} className="aspect-[4/3] rounded-2xl bg-white/[0.05] flex items-center justify-center"><Loader2 className="animate-spin text-white/50" /></div>)}
        {!disabled && images.length + uploading < MAX ? (
          <button type="button" onClick={() => input.current?.click()} className="aspect-[4/3] rounded-2xl border-2 border-dashed border-white/15 flex flex-col items-center justify-center gap-2 text-sm text-white/60 transition-colors hover:border-[#A659FF] hover:text-white" data-testid="immo-photo-add">
            <ImagePlus size={22} />{t("Ajouter des photos", "Add photos")}
          </button>
        ) : null}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => pick(e.target.files)} data-testid="immo-photo-input" />
      <p className="mt-2 text-xs text-white/40">{t(`${images.length}/${MAX} photos · minimum 3 pour l'envoi · la première est la couverture · 8 Mo max`, `${images.length}/${MAX} photos · at least 3 to submit · the first is the cover · 8 MB max`)}</p>
    </div>
  );
}
