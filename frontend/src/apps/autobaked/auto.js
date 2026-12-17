import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/api";
import { useT } from "@/apps/immobaked/immo";

export { useT };
export const AUTO = "#FF4C52";
const ORIGIN = process.env.REACT_APP_BACKEND_URL;

export const img = (u, w) => {
  if (!u) return "";
  if (u.startsWith("/")) return `${ORIGIN}${u}`;
  if (w && u.includes("images.unsplash.com")) return u.replace(/([?&])w=\d+/, `$1w=${w}`);
  if (w && u.includes("images.pexels.com")) return u.replace(/([?&])w=\d+/, `$1w=${w}`);
  return u;
};

export const pick = (fr, obj, key) => (fr ? obj?.[`${key}_fr`] : obj?.[`${key}_en`] || obj?.[`${key}_fr`]) || "";
export const fcfa = (n) => `${Math.round(Number(n)).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA`;
export const priceLabel = (v, t) => (v.price_type === "on_request" || v.price == null ? t("Prix sur demande", "Price on request") : fcfa(v.price));
export const km = (n) => (n == null ? null : `${Number(n).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} km`);
export const useTop = (dep) => useEffect(() => { window.scrollTo(0, 0); }, [dep]);

const L = {
  condition: { new: ["Neuf", "New"], used: ["Occasion", "Used"], certified: ["Occasion certifiée", "Certified pre-owned"] },
  fuel_type: { petrol: ["Essence", "Petrol"], diesel: ["Diesel", "Diesel"], hybrid: ["Hybride", "Hybrid"], electric: ["Électrique", "Electric"], lpg: ["GPL", "LPG"] },
  transmission: { manual: ["Manuelle", "Manual"], automatic: ["Automatique", "Automatic"] },
  body_type: { sedan: ["Berline", "Sedan"], hatchback: ["Citadine", "Hatchback"], suv: ["SUV", "SUV"], crossover: ["Crossover", "Crossover"], coupe: ["Coupé", "Coupe"],
    convertible: ["Cabriolet", "Convertible"], wagon: ["Break", "Estate"], pickup: ["Pick-up", "Pickup"], van: ["Van", "Van"], minivan: ["Monospace", "MPV"], truck: ["Camion", "Truck"] },
  kind: { dealer: ["Concessionnaire", "Dealership"], broker: ["Courtier indépendant", "Independent broker"] },
};
export const OPTIONS = L;
export const label = (fr, group, key) => (L[group]?.[key] ? L[group][key][fr ? 0 : 1] : key || "");

export const autoApi = {
  home: () => api.get("/auto/home").then((r) => r.data),
  brands: () => api.get("/auto/brands").then((r) => r.data),
  categories: () => api.get("/auto/categories").then((r) => r.data),
  vehicles: (params) => api.get("/auto/vehicles", { params }).then((r) => r.data),
  vehicle: (slug) => api.get(`/auto/vehicles/${slug}`).then((r) => r.data),
  compare: (ids) => api.get("/auto/vehicles/compare", { params: { ids: ids.join(",") } }).then((r) => r.data),
  dealers: (params) => api.get("/auto/dealers", { params }).then((r) => r.data),
  dealer: (slug) => api.get(`/auto/dealers/${slug}`).then((r) => r.data),
  locations: () => api.get("/immo/locations").then((r) => r.data),
};

export const waLink = (phone, v, fr) => {
  const msg = fr
    ? `Bonjour, je suis intéressé par votre ${v.title} publiée sur bAUTO (réf. ${v.reference}). Pourriez-vous me communiquer plus d'informations ?`
    : `Hello, I'm interested in your ${v.title} listed on bAUTO (ref. ${v.reference}). Could you send me more information?`;
  return `https://wa.me/${(phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`;
};

const CMP = "bauto_compare";
const RECENT = "bauto_recent";
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };

export function useCompare() {
  const [ids, setIds] = useState(() => read(CMP));
  useEffect(() => {
    const on = () => setIds(read(CMP));
    window.addEventListener("bauto-compare", on);
    return () => window.removeEventListener("bauto-compare", on);
  }, []);
  const save = (next) => { localStorage.setItem(CMP, JSON.stringify(next)); window.dispatchEvent(new Event("bauto-compare")); };
  const toggle = useCallback((slug) => {
    const cur = read(CMP);
    if (cur.includes(slug)) return save(cur.filter((x) => x !== slug)), true;
    if (cur.length >= 4) return false;
    save([...cur, slug]);
    return true;
  }, []);
  return { ids, toggle, has: (s) => ids.includes(s), clear: () => save([]) };
}

export const pushRecent = (slug) => localStorage.setItem(RECENT, JSON.stringify([slug, ...read(RECENT).filter((x) => x !== slug)].slice(0, 12)));
export const recentSlugs = () => read(RECENT);
