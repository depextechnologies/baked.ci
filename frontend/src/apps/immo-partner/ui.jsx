import React from "react";
import { Loader2 } from "lucide-react";

import { PURPLE } from "./api";

export const inputCls = "h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-sm text-white placeholder:text-white/30 outline-none transition-colors focus:border-[#A659FF] focus:bg-white/[0.06]";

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
    <button {...rest} disabled={busy || rest.disabled} className={`${base} ${look} ${className}`} style={variant === "primary" ? { background: PURPLE } : undefined}>
      {busy ? <Loader2 size={16} className="animate-spin" /> : null}{children}
    </button>
  );
}

export function Chip({ active, children, ...rest }) {
  return (
    <button type="button" {...rest} className={`rounded-full px-4 h-9 text-sm border transition-colors ${active ? "text-white border-transparent" : "border-white/12 text-white/70 hover:bg-white/[0.06]"}`} style={active ? { background: PURPLE } : undefined}>
      {children}
    </button>
  );
}

export function Card({ children, className = "", ...rest }) {
  return <div {...rest} className={`rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6 ${className}`}>{children}</div>;
}
