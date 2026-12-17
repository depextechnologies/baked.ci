import React, { useRef, useState } from "react";
import { ChevronDown, ChevronRight, ImagePlus, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { adminApi } from "../../contexts/AdminContext";
import { RED, abs, useLoad } from "./AdminAuto";

const err = (e) => { const d = e?.response?.data?.detail; toast.error(typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => `${x.loc?.at(-1)}: ${x.msg}`).join(" · ") : "Action failed"); };
const inp = "h-9 w-full rounded-lg border border-border bg-background px-3 text-sm";

const RES = {
  brands: { title: "Brands", fields: [["name", "Name", "text", true], ["logo", "Logo", "image"], ["is_popular", "Popular (home page)", "bool"], ["sort_order", "Order", "number"], ["is_active", "Active", "bool"]] },
  models: { title: "Models", fields: [["name", "Model name", "text", true], ["variants", "Variants / trims (comma separated)", "tags"], ["sort_order", "Order", "number"], ["is_active", "Active", "bool"]] },
  categories: { title: "Categories", fields: [["name_fr", "Name (FR)", "text", true], ["name_en", "Name (EN)", "text", true], ["image", "Image", "image"], ["sort_order", "Order", "number"], ["is_active", "Active", "bool"]] },
  features: { title: "Equipment / features", fields: [["name_fr", "Name (FR)", "text", true], ["name_en", "Name (EN)", "text", true], ["sort_order", "Order", "number"], ["is_active", "Active", "bool"]] },
  banners: { title: "Home page banners", fields: [["title_fr", "Title (FR)", "text", true], ["title_en", "Title (EN)", "text"], ["subtitle_fr", "Subtitle (FR)", "text"], ["subtitle_en", "Subtitle (EN)", "text"], ["image", "Image (wide, 1600×700 or more)", "image", true], ["cta_fr", "Button (FR)", "text"], ["cta_en", "Button (EN)", "text"], ["cta_url", "Button link (e.g. /auto/vehicles?condition=new)", "text"], ["sort_order", "Order", "number"], ["is_active", "Active", "bool"]] },
};
const blank = (fields) => Object.fromEntries(fields.map(([k, , type]) => [k, type === "bool" ? k === "is_active" : type === "number" ? 0 : type === "tags" ? [] : ""]));

function ImageField({ value, onChange, testid, wide }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setBusy(true);
    try { const fd = new FormData(); fd.append("file", f); onChange((await adminApi.post("/admin/auto/uploads", fd)).data.url); } catch (e2) { err(e2); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => ref.current?.click()} className={`flex items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/40 ${wide ? "h-20 w-44" : "h-16 w-16"}`} data-testid={testid}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : value ? <img src={abs(value)} alt="" className="h-full w-full object-contain" /> : <ImagePlus size={18} className="text-muted-foreground" />}
      </button>
      {value ? <button type="button" onClick={() => onChange("")} className="text-xs text-muted-foreground underline" data-testid={`${testid}-clear`}>Remove</button> : null}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} data-testid={`${testid}-input`} />
    </div>
  );
}

function Editor({ res, initial, extra, onSaved, onCancel }) {
  const { fields } = RES[res];
  const [f, setF] = useState(() => { const v = initial || blank(fields); return { ...v, variants_raw: (v.variants || []).join(", ") }; });
  const [busy, setBusy] = useState(false);
  const id = initial?.id;
  const save = async (e) => {
    e.preventDefault();
    const missingImg = fields.find(([k, , type, req]) => type === "image" && req && !f[k]);
    if (missingImg) { toast.error("Please upload an image"); return; }
    setBusy(true);
    const body = { ...Object.fromEntries(fields.map(([k, , type]) => [k, type === "number" ? Number(f[k]) || 0 : type === "text" || type === "image" ? (f[k] || "").trim() || null : type === "tags" ? f.variants_raw.split(",").map((x) => x.trim()).filter(Boolean) : f[k]])), ...extra };
    fields.filter(([, , , req]) => req).forEach(([k]) => { if (body[k] === null) body[k] = ""; });
    try { id ? await adminApi.patch(`/admin/auto/${res}/${id}`, body) : await adminApi.post(`/admin/auto/${res}`, body); toast.success("Saved"); onSaved(); } catch (e2) { err(e2); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="grid gap-3 rounded-2xl border border-border bg-muted/20 p-4 sm:grid-cols-2" data-testid={`auto-cat-editor-${res}`}>
      {fields.map(([k, label, type, req]) => (
        <label key={k} className={`block text-xs ${type === "image" || type === "tags" ? "sm:col-span-2" : ""}`}>
          <span className="mb-1 block font-medium text-muted-foreground">{label}{req ? " *" : ""}</span>
          {type === "bool" ? <input type="checkbox" checked={!!f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} data-testid={`auto-cat-field-${k}`} />
            : type === "image" ? <ImageField value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} testid={`auto-cat-field-${k}`} wide={res === "banners"} />
            : type === "tags" ? <input className={inp} value={f.variants_raw} onChange={(e) => setF({ ...f, variants_raw: e.target.value })} placeholder="LX, GX, VX" data-testid={`auto-cat-field-${k}`} />
            : <input className={inp} type={type === "number" ? "number" : "text"} required={req} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`auto-cat-field-${k}`} />}
        </label>
      ))}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className="rounded-full px-4 py-2 text-xs font-semibold text-white disabled:opacity-50" style={{ background: RED }} data-testid={`auto-cat-save-${res}`}>{busy ? "Saving…" : id ? "Save changes" : "Add"}</button>
        <button type="button" onClick={onCancel} className="rounded-full border border-border px-4 py-2 text-xs" data-testid={`auto-cat-cancel-${res}`}>Cancel</button>
      </div>
    </form>
  );
}

function Row({ res, o, reload, children, expand }) {
  const [edit, setEdit] = useState(false);
  const label = o.name || o.name_en || o.title_fr;
  const img = o.logo || o.image;
  const del = async () => { if (!window.confirm(`Delete “${label}”?`)) return; try { await adminApi.delete(`/admin/auto/${res}/${o.id}`); toast.success("Deleted"); reload(); } catch (e) { err(e); } };
  const toggle = async () => { try { const { id, slug, brand_id, ...rest } = o; await adminApi.patch(`/admin/auto/${res}/${o.id}`, { ...Object.fromEntries(RES[res].fields.map(([k]) => [k, rest[k]])), ...(res === "models" ? { brand_id } : {}), is_active: !o.is_active }); reload(); } catch (e) { err(e); } };
  if (edit) return <Editor res={res} initial={o} extra={res === "models" ? { brand_id: o.brand_id } : undefined} onSaved={() => { setEdit(false); reload(); }} onCancel={() => setEdit(false)} />;
  return (
    <div className="rounded-xl border border-border" data-testid={`auto-cat-row-${res}-${o.slug || o.id}`}>
      <div className="flex items-center gap-3 p-3">
        {expand}
        {res !== "features" && res !== "models" ? <div className={`shrink-0 overflow-hidden rounded-lg bg-muted ${res === "banners" ? "h-12 w-24" : "h-10 w-10"}`}>{img ? <img src={abs(img)} alt="" className={`h-full w-full ${res === "brands" ? "object-contain p-1" : "object-cover"}`} /> : <div className="flex h-full w-full items-center justify-center text-xs font-bold text-muted-foreground">{(label || "?").slice(0, 2).toUpperCase()}</div>}</div> : null}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{label}{o.is_popular ? <span className="ml-2 text-xs" style={{ color: RED }}>★ popular</span> : null}</div>
          <div className="truncate text-xs text-muted-foreground">{o.slug ? `${o.slug} · ` : ""}order {o.sort_order}{o.name_fr && o.name_en ? ` · ${o.name_fr}` : ""}{o.variants?.length ? ` · ${o.variants.join(", ")}` : ""}{o.cta_url ? ` · → ${o.cta_url}` : ""}</div>
        </div>
        <button onClick={toggle} className={`rounded-full px-2.5 py-1 text-xs ${o.is_active ? "bg-emerald-500/15 text-emerald-600" : "bg-muted text-muted-foreground"}`} data-testid={`auto-cat-toggle-${res}-${o.slug || o.id}`}>{o.is_active ? "Active" : "Hidden"}</button>
        <button onClick={() => setEdit(true)} className="rounded-full p-2 hover:bg-muted" data-testid={`auto-cat-edit-${res}-${o.slug || o.id}`}><Pencil size={14} /></button>
        <button onClick={del} className="rounded-full p-2 text-red-500 hover:bg-muted" data-testid={`auto-cat-delete-${res}-${o.slug || o.id}`}><Trash2 size={14} /></button>
      </div>
      {children}
    </div>
  );
}

function AddButton({ res, extra, reload, label }) {
  const [open, setOpen] = useState(false);
  if (open) return <Editor res={res} extra={extra} onSaved={() => { setOpen(false); reload(); }} onCancel={() => setOpen(false)} />;
  return <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs" data-testid={`auto-cat-add-${res}`}><Plus size={13} />{label || `Add ${RES[res].title.toLowerCase()}`}</button>;
}

function Simple({ res }) {
  const [rows, reload] = useLoad(`/admin/auto/${res}`);
  return (
    <div className="space-y-3">
      <AddButton res={res} reload={reload} />
      {!rows ? <Loader2 className="animate-spin" /> : rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : rows.map((o) => <Row key={o.id} res={res} o={o} reload={reload} />)}
    </div>
  );
}

function Brands() {
  const [brands, reloadBrands] = useLoad("/admin/auto/brands");
  const [models, reloadModels] = useLoad("/admin/auto/models");
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState("");
  const list = (brands || []).filter((b) => b.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2"><AddButton res="brands" reload={reloadBrands} label="Add brand" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search brands" className={`${inp} max-w-xs`} data-testid="auto-cat-brand-search" /></div>
      {!brands || !models ? <Loader2 className="animate-spin" /> : list.map((b) => {
        const ms = models.filter((m) => m.brand_id === b.id);
        const isOpen = open === b.id;
        return (
          <Row key={b.id} res="brands" o={b} reload={reloadBrands}
            expand={<button onClick={() => setOpen(isOpen ? null : b.id)} className="flex items-center gap-1 text-xs text-muted-foreground" data-testid={`auto-cat-models-toggle-${b.slug}`}>{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}{ms.length}</button>}>
            {isOpen ? <div className="space-y-2 border-t border-border p-3 pl-10" data-testid={`auto-cat-models-${b.slug}`}>
              {ms.map((m) => <Row key={m.id} res="models" o={m} reload={reloadModels} />)}
              <AddButton res="models" extra={{ brand_id: b.id }} reload={reloadModels} label={`Add ${b.name} model`} />
            </div> : null}
          </Row>
        );
      })}
    </div>
  );
}

const TABS = [["brands", "Brands & models"], ["categories", "Categories"], ["features", "Equipment"], ["banners", "Home banners"]];

export default function AdminAutoCatalog() {
  const [tab, setTab] = useState("brands");
  return (
    <div className="space-y-4" data-testid="auto-admin-catalog">
      <p className="text-sm text-muted-foreground">Changes appear immediately on the bAUTO website and app. Items used by vehicles can't be deleted — hide them instead. Slugs (used in links) are set when an item is created.</p>
      <div className="flex flex-wrap gap-2">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-full border px-3 py-1.5 text-xs ${tab === k ? "border-transparent text-white" : "border-border"}`} style={tab === k ? { background: RED } : undefined} data-testid={`auto-cat-tab-${k}`}>{l}</button>)}</div>
      {tab === "brands" ? <Brands /> : <Simple key={tab} res={tab} />}
    </div>
  );
}
