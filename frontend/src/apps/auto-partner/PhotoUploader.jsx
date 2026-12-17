import React, { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";

import { RED, autoPartnerApi, errMsg, img, t } from "./api";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function uploadPhoto(f) {
  if (!TYPES.includes(f.type)) throw new Error(t(`${f.name} : format non accepté (JPG, PNG, WEBP)`, `${f.name}: unsupported format (JPG, PNG, WEBP)`));
  if (f.size > 8 * 1024 * 1024) throw new Error(t(`${f.name} dépasse 8 Mo`, `${f.name} is over 8 MB`));
  const fd = new FormData(); fd.append("file", f);
  try { return (await autoPartnerApi.post("/auto/partner/uploads", fd)).data.url; } catch (e) { throw new Error(errMsg(e)); }
}

export default function PhotoUploader({ images, onChange, max = 25 }) {
  const input = useRef(null);
  const [uploading, setUploading] = useState(0);
  const pick = async (files) => {
    const list = Array.from(files || []).slice(0, max - images.length);
    setUploading(list.length);
    for (const f of list) {
      try { const url = await uploadPhoto(f); onChange((cur) => [...cur, url]); } catch (e) { toast.error(e.message); }
      setUploading((n) => n - 1);
    }
    if (input.current) input.current.value = "";
  };
  const move = (i, d) => { const n = [...images]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <div data-testid="auto-photos">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {images.map((u, i) => (
          <div key={u} className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-white/[0.05]" data-testid={`auto-photo-${i}`}>
            <img src={img(u)} alt="" className="h-full w-full object-cover" />
            {i === 0 ? <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: RED }}><Star size={11} />{t("Couverture", "Cover")}</span> : null}
            <div className="absolute inset-x-2 bottom-2 flex justify-between opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
              <div className="flex gap-1">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 disabled:opacity-30" data-testid={`auto-photo-left-${i}`}><ChevronLeft size={14} /></button>
                <button type="button" disabled={i === images.length - 1} onClick={() => move(i, 1)} className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 disabled:opacity-30" data-testid={`auto-photo-right-${i}`}><ChevronRight size={14} /></button>
              </div>
              <button type="button" onClick={() => onChange(images.filter((x) => x !== u))} className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 hover:bg-red-500" data-testid={`auto-photo-remove-${i}`}><X size={14} /></button>
            </div>
          </div>
        ))}
        {Array.from({ length: uploading }).map((_, i) => <div key={`u${i}`} className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-white/[0.05]"><Loader2 className="animate-spin text-white/50" /></div>)}
        {images.length + uploading < max ? (
          <button type="button" onClick={() => input.current?.click()} className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 text-sm text-white/60 transition-colors hover:border-[#FF4C52] hover:text-white" data-testid="auto-photo-add">
            <ImagePlus size={22} />{t("Ajouter des photos", "Add photos")}
          </button>
        ) : null}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => pick(e.target.files)} data-testid="auto-photo-input" />
      <p className="mt-2 text-xs text-white/40">{t(`${images.length}/${max} photos · minimum 3 · extérieur, intérieur, tableau de bord, compteur · 8 Mo max`, `${images.length}/${max} photos · at least 3 · exterior, interior, dashboard, odometer · 8 MB max`)}</p>
    </div>
  );
}
