import axios from "axios";

const ORIGIN = process.env.REACT_APP_BACKEND_URL;
export const RED = "#FF4C52";
export const BASE = "/auto/partner";
export const LOGO = "/logos/v2/bauto-dark.png";

function store(key) {
  return { get: () => localStorage.getItem(key), set: (v) => localStorage.setItem(key, v), clear: () => localStorage.removeItem(key) };
}
export const session = store("auto_partner_token");
export const applicantSession = store("auto_applicant_token");

function client(s) {
  const c = axios.create({ baseURL: `${ORIGIN}/api` });
  c.interceptors.request.use((cfg) => { const tok = s.get(); if (tok) cfg.headers.Authorization = `Bearer ${tok}`; return cfg; });
  return c;
}
export const autoPartnerApi = client(session);
export const applicantApi = client(applicantSession);

export const img = (u) => (!u ? "" : u.startsWith("/") ? `${ORIGIN}${u}` : u);
export const isFr = () => (localStorage.getItem("baked_language") || "fr").toLowerCase().startsWith("fr");
export const t = (fr, en) => (isFr() ? fr : en);
export const fcfa = (n) => (n == null ? "—" : `${Math.round(Number(n)).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA`);

const CODES = {
  invalid_credentials: ["Email ou mot de passe incorrect", "Invalid email or password"],
  email_taken: ["Un compte existe déjà pour cet email. Connectez-vous.", "An account already exists for this email. Please sign in."],
  application_pending: ["Une demande pour cet email est déjà en cours. Connectez-vous pour la suivre.", "An application for this email is already in progress. Sign in to follow it."],
  terms_required: ["Veuillez accepter les conditions", "Please accept the terms"],
  docs_missing: ["Veuillez joindre tous les documents obligatoires", "Please attach every required document"],
  invalid_doc_type: ["Les documents doivent être en PDF, JPG, PNG ou WEBP", "Documents must be PDF, JPG, PNG or WEBP"],
  doc_too_large: ["Chaque document doit faire 10 Mo maximum", "Each document must be 10 MB or less"],
  invalid_doc_ref: ["Un document a expiré, joignez-le à nouveau", "A document upload expired, please attach it again"],
  application_closed: ["Cette demande est déjà clôturée", "This application is already closed"],
  not_requested: ["Aucun complément n'a été demandé", "Nothing has been requested for this application"],
  suspended: ["Ce compte est suspendu. Contactez le support BAKED.", "This account is suspended. Contact BAKED support."],
  rate_limited: ["Trop de tentatives, réessayez plus tard", "Too many attempts, try again later"],
  incomplete: ["Ajoutez une description (30 caractères min.), le kilométrage et au moins 3 photos", "Add a description (30+ characters), mileage and at least 3 photos"],
  invalid_photo_type: ["Les photos doivent être en JPG, PNG ou WEBP", "Photos must be JPG, PNG or WEBP"],
  photo_too_large: ["Chaque photo doit faire 8 Mo maximum", "Each photo must be 8 MB or less"],
  invalid_category: ["Choisissez une catégorie", "Choose a category"],
  invalid_brand: ["Choisissez une marque", "Choose a brand"],
  invalid_model: ["Choisissez un modèle de cette marque", "Choose a model of this brand"],
  invalid_location: ["Choisissez une commune ou un quartier", "Choose a commune or neighbourhood"],
  price_required: ["Indiquez un prix ou choisissez « Prix sur demande »", "Enter a price or choose 'Price on request'"],
  invalid_status: ["Action impossible dans l'état actuel de l'annonce", "This action isn't possible in the listing's current state"],
  not_draft: ["Seuls les brouillons peuvent être supprimés ; archivez les autres annonces", "Only drafts can be deleted; archive other listings instead"],
  locked: ["Cette annonce ne peut plus être modifiée", "This listing can no longer be edited"],
  invalid_image: ["Les photos doivent être ajoutées depuis le portail", "Photos must be uploaded through the portal"],
  invalid_area: ["Marque, catégorie ou zone inconnue", "Unknown brand, category or area"],
  upload_failed: ["L'envoi a échoué, réessayez", "Upload failed, please try again"],
};

export function errMsg(e, fallback) {
  const d = e?.response?.data?.detail;
  if (d?.code && CODES[d.code]) return t(...CODES[d.code]);
  if (typeof d === "string") return d;
  if (d?.message) return d.message;
  if (Array.isArray(d)) return d.map((x) => `${x.loc?.[x.loc.length - 1] || ""} : ${(x.msg || "").replace(/^Value error, /, "")}`).join(" · ");
  return fallback || t("Une erreur est survenue", "Something went wrong");
}

export const STATUS = {
  draft: ["Brouillon", "Draft", "bg-zinc-500/15 text-zinc-300"],
  pending_review: ["En vérification", "In review", "bg-amber-500/15 text-amber-300"],
  active: ["En ligne", "Live", "bg-emerald-500/15 text-emerald-300"],
  reserved: ["Réservé", "Reserved", "bg-sky-500/15 text-sky-300"],
  sold: ["Vendu", "Sold", "bg-violet-500/15 text-violet-300"],
  unpublished: ["Hors ligne", "Unpublished", "bg-zinc-500/15 text-zinc-400"],
  rejected: ["Refusée", "Rejected", "bg-red-500/15 text-red-300"],
  suspended: ["Suspendue", "Suspended", "bg-red-500/15 text-red-300"],
  archived: ["Archivée", "Archived", "bg-zinc-500/15 text-zinc-500"],
};
