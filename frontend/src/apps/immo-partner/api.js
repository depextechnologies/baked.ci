import axios from "axios";

const TOKEN_KEY = "immo_partner_token";
const ORIGIN = process.env.REACT_APP_BACKEND_URL;

export const PURPLE = "#A659FF";
export const BASE = "/immo/partner";

export const immoApi = axios.create({ baseURL: `${ORIGIN}/api` });
immoApi.interceptors.request.use((c) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});

export const session = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const img = (u) => (!u ? "" : u.startsWith("/") ? `${ORIGIN}${u}` : u);

export const isFr = () => (localStorage.getItem("i18nextLng") || "fr").toLowerCase().startsWith("fr");
export const t = (fr, en) => (isFr() ? fr : en);

export function errMsg(e, fallback) {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (d?.message) return d.message;
  if (Array.isArray(d)) return d.map((x) => x.msg?.replace(/^Value error, /, "")).join(" · ");
  return fallback || t("Une erreur est survenue", "Something went wrong");
}

export const fmtPrice = (p) => {
  if (p.price == null) return "—";
  const per = p.transaction_type === "rent" ? t(p.rent_period === "year" ? " / an" : p.rent_period === "day" ? " / jour" : " / mois", p.rent_period === "year" ? " / year" : p.rent_period === "day" ? " / day" : " / month") : "";
  return `${Number(p.price).toLocaleString("fr-FR")} F CFA${per}`;
};

export const STATUS = {
  draft: ["Brouillon", "Draft", "bg-zinc-500/15 text-zinc-300"],
  pending_review: ["En vérification", "In review", "bg-amber-500/15 text-amber-300"],
  active: ["En ligne", "Live", "bg-emerald-500/15 text-emerald-300"],
  rejected: ["Refusée", "Rejected", "bg-red-500/15 text-red-300"],
  archived: ["Archivée", "Archived", "bg-zinc-500/15 text-zinc-400"],
};

export const AVAIL = {
  available: ["Disponible", "Available"],
  under_offer: ["Sous offre", "Under offer"],
  sold: ["Vendu", "Sold"],
  rented: ["Loué", "Rented"],
};
