import { useTranslation } from "react-i18next";

import { api } from "@/lib/api";

export const IMMO = "#A659FF";
const ORIGIN = process.env.REACT_APP_BACKEND_URL;

export const img = (u, w) => {
  if (!u) return "";
  if (u.startsWith("/")) return `${ORIGIN}${u}`;
  if (w && u.includes("images.unsplash.com")) return u.replace(/([?&])w=\d+/, `$1w=${w}`);
  return u;
};

export function useT() {
  const { i18n } = useTranslation();
  const fr = (i18n.language || "fr").startsWith("fr");
  return { fr, t: (a, b) => (fr ? a : b) };
}

export const pick = (fr, obj, key) => (fr ? obj?.[`${key}_fr`] : obj?.[`${key}_en`] || obj?.[`${key}_fr`]) || "";

export const priceLabel = (p, fr) => {
  const n = `${Number(p.price || 0).toLocaleString("fr-FR")} F CFA`;
  if (p.transaction_type !== "rent") return n;
  const per = { month: fr ? "mois" : "month", year: fr ? "an" : "year", day: fr ? "jour" : "day" }[p.rent_period || "month"];
  return `${n} / ${per}`;
};

export const immoApi = {
  taxonomy: () => Promise.all(["categories", "amenities", "locations"].map((k) => api.get(`/immo/${k}`).then((r) => r.data)))
    .then(([categories, amenities, locations]) => ({ categories, amenities, locations })),
  properties: (params) => api.get("/immo/properties", { params }).then((r) => r.data),
  property: (slug) => api.get(`/immo/properties/${slug}`).then((r) => r.data),
  agencies: () => api.get("/immo/agencies").then((r) => r.data),
  agency: (slug) => api.get(`/immo/agencies/${slug}`).then((r) => r.data),
  enquire: (slug, body) => api.post(`/immo/properties/${slug}/enquiries`, body).then((r) => r.data),
};

export const track = (kind, target) => { api.post("/immo/track", { kind, ...target, source: "web" }).catch(() => {}); };

export const waNumber = (phone) => { const d = String(phone || "").replace(/\D/g, ""); return d.length === 10 ? `225${d}` : d; };
export const waLink = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;
