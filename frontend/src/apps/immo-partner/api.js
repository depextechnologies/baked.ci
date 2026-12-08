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

export const isFr = () => (localStorage.getItem("baked_language") || "fr").toLowerCase().startsWith("fr");
export const t = (fr, en) => (isFr() ? fr : en);

const CODES = {
  invalid_credentials: ["Email ou mot de passe incorrect", "Invalid email or password"],
  email_taken: ["Un compte existe déjà pour cet email. Connectez-vous.", "An account already exists for this email. Please sign in."],
  application_pending: ["Une demande pour cet email est déjà en cours d'examen.", "An application for this email is already under review."],
  terms_required: ["Veuillez accepter les conditions", "Please accept the terms"],
  incomplete: ["Ajoutez une description (30 caractères min.) et au moins 3 photos", "Add a description (30+ characters) and at least 3 photos"],
  invalid_photo_type: ["Les photos doivent être en JPG, PNG ou WEBP", "Photos must be JPG, PNG or WEBP"],
  photo_too_large: ["Chaque photo doit faire 8 Mo maximum", "Each photo must be 8 MB or less"],
  invalid_category: ["Choisissez un type de bien", "Choose a property type"],
  invalid_location: ["Choisissez une commune ou un quartier", "Choose a commune or neighbourhood"],
  not_active: ["Seules les annonces en ligne peuvent changer de disponibilité", "Only live listings can change availability"],
  rate_limited: ["Trop de tentatives, réessayez plus tard", "Too many attempts, try again later"],
  archived: ["Les annonces archivées ne peuvent pas être modifiées", "Archived listings cannot be edited"],
  invalid_status: ["Cette annonce ne peut pas être envoyée dans son état actuel", "This listing cannot be submitted in its current state"],
  not_draft: ["Seuls les brouillons peuvent être supprimés ; archivez les annonces en ligne", "Only drafts can be deleted; archive live listings instead"],
  invalid_availability: ["Utilisez « Vendu » pour une vente et « Loué » pour une location", "Use sold for sales and rented for rentals"],
  invalid_amenity: ["Équipement inconnu", "Unknown amenity"],
  invalid_image: ["Les photos doivent être ajoutées depuis le portail", "Photos must be uploaded through the portal"],
  empty_photo: ["Fichier vide", "Empty file"],
  upload_failed: ["L'envoi de la photo a échoué, réessayez", "Photo upload failed, please try again"],
  suspended: ["Ce compte est suspendu. Contactez le support BAKED.", "This account is suspended. Contact BAKED support."],
};

export function errMsg(e, fallback) {
  const d = e?.response?.data?.detail;
  if (d?.code && CODES[d.code]) return t(...CODES[d.code]);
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
