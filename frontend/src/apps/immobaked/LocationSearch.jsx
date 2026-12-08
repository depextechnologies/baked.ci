import React, { useEffect, useRef, useState } from "react";
import { Crosshair, Loader2, MapPin, X } from "lucide-react";

import { fetchAutocompleteSuggestions, fetchPlaceDetails, reverseGeocode } from "@/lib/googleMaps";
import { IMMO, useT } from "./immo";

export const RADII = [1, 3, 5, 10, 20];

function useSuggestions(text, enabled) {
  const [items, setItems] = useState([]);
  const token = useRef(null);
  useEffect(() => {
    if (!enabled || text.trim().length < 2) { setItems([]); return undefined; }
    const id = setTimeout(async () => {
      if (!token.current && window.google?.maps?.places?.AutocompleteSessionToken) token.current = new window.google.maps.places.AutocompleteSessionToken();
      setItems(await fetchAutocompleteSuggestions({ input: text, countryCode: "CI", sessionToken: token.current }));
    }, 250);
    return () => clearTimeout(id);
  }, [text, enabled]);
  return [items, () => { token.current = null; setItems([]); }];
}

/** Address / place search (Google) + "Near me". Calls onPick({ lat, lng, label }) or onPick(null) to clear. */
export function LocationSearch({ value, onPick, variant = "default" }) {
  const { t } = useT();
  const [text, setText] = useState(value?.label || "");
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [err, setErr] = useState("");
  const [items, reset] = useSuggestions(text, open);
  useEffect(() => { setText(value?.label || ""); }, [value?.label]);

  const choose = async (s) => {
    setOpen(false); setText(s.mainText || s.description); reset();
    try {
      const d = await fetchPlaceDetails({ suggestion: s });
      if (d.latitude == null) throw new Error("no location");
      onPick({ lat: d.latitude, lng: d.longitude, label: s.mainText || d.formatted_address || s.description });
    } catch { setErr(t("Lieu introuvable, essayez une autre adresse.", "Place not found, try another address.")); }
  };

  const nearMe = () => {
    setErr("");
    if (!navigator.geolocation) { setErr(t("La localisation n'est pas disponible sur cet appareil.", "Location is not available on this device.")); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      let label = t("Ma position", "My location");
      try { const r = await reverseGeocode({ lat: coords.latitude, lng: coords.longitude }); label = r?.formatted_address?.split(",")[0] || r?.city || label; } catch { /* keep default */ }
      setLocating(false);
      onPick({ lat: coords.latitude, lng: coords.longitude, label, nearMe: true });
    }, () => { setLocating(false); setErr(t("Autorisez la localisation pour utiliser « Près de moi ».", "Allow location access to use “Near me”.")); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  };

  const hero = variant === "hero";
  return (
    <div className="relative" data-testid="immo-location-search">
      <div className={`flex items-center gap-2 rounded-full ${hero ? "bg-white p-1.5 pl-5 shadow-2xl" : "border border-border bg-card p-1.5 pl-4"}`}>
        <MapPin size={18} className={`shrink-0 ${hero ? "text-neutral-400" : "text-muted-foreground"}`} />
        <input value={text} onChange={(e) => { setText(e.target.value); setOpen(true); setErr(""); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)}
          placeholder={t("Adresse, quartier, lieu…", "Address, neighbourhood, place…")} data-testid="immo-location-input"
          className={`min-w-0 flex-1 bg-transparent text-sm outline-none ${hero ? "text-neutral-900 placeholder:text-neutral-400" : ""}`} />
        {value ? <button type="button" onClick={() => { setText(""); onPick(null); }} className="p-1 text-neutral-400" data-testid="immo-location-clear"><X size={15} /></button> : null}
        <button type="button" onClick={nearMe} disabled={locating} data-testid="immo-near-me" aria-label={t("Près de moi", "Near me")} title={t("Près de moi", "Near me")}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-70" style={{ background: IMMO }}>
          {locating ? <Loader2 size={15} className="animate-spin" /> : <Crosshair size={15} />}<span className="hidden sm:inline">{t("Près de moi", "Near me")}</span>
        </button>
      </div>
      {open && items.length ? (
        <ul className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl" data-testid="immo-location-suggestions">
          {items.slice(0, 6).map((s, i) => (
            <li key={s.placeId || i}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(s)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted" data-testid={`immo-location-suggestion-${i}`}>
                <MapPin size={16} className="mt-0.5 shrink-0" color={IMMO} />
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{s.mainText}</span><span className="block truncate text-xs text-muted-foreground">{s.secondaryText}</span></span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {err ? <p className={`mt-2 text-xs ${hero ? "text-amber-200" : "text-red-500"}`} data-testid="immo-location-error">{err}</p> : null}
    </div>
  );
}

export function RadiusPicker({ value, onChange }) {
  const { t } = useT();
  return (
    <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0" data-testid="immo-radius">
      <span className="text-xs text-muted-foreground">{t("Dans un rayon de", "Within")}</span>
      {RADII.map((r) => (
        <button key={r} type="button" onClick={() => onChange(r)} data-testid={`immo-radius-${r}`}
          className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${value === r ? "border-transparent text-white" : "border-border hover:bg-muted"}`} style={value === r ? { background: IMMO } : undefined}>{r} km</button>
      ))}
    </div>
  );
}
