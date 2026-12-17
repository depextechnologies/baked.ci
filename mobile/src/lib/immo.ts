import { api } from './api';
export type ImmoCategory = { id: string; slug: string; name_fr: string; name_en: string; icon?: string; group: string };
export type ImmoLocation = { id: string; slug: string; name: string; level: string; parent_id?: string | null; is_popular: boolean; lat?: number; lng?: number; image?: string | null };
export type ImmoAgency = { partner_id: string; slug: string; kind: string; display_name: string; logo?: string | null; phone?: string | null; whatsapp?: string | null; is_verified: boolean; bio_fr?: string; bio_en?: string; is_sample?: boolean; rating?: number | null; review_count?: number; active_listings?: number; service_areas?: { slug: string; name: string }[]; specializations?: string[] };
export type ImmoProperty = {
  id: string; reference: string; slug: string; transaction_type: 'sale' | 'rent'; title_fr: string; title_en?: string | null;
  price: number; currency: string; rent_period?: string | null; price_negotiable: boolean;
  bedrooms?: number | null; bathrooms?: number | null; area_m2?: number | null; land_area_m2?: number | null; furnished?: boolean | null;
  image?: string | null; images: string[]; availability: string; is_featured: boolean; is_sample: boolean;
  category?: ImmoCategory | null; location?: ImmoLocation | null; lat?: number | null; lng?: number | null; exact_location: boolean;
  agency?: ImmoAgency | null; distance_km?: number | null; description_fr?: string; description_en?: string; amenities?: string[]; address_text?: string | null;
};
export type ImmoPage = { items: ImmoProperty[]; total: number; limit: number; offset: number; nearest_fallback?: boolean };
export const trackTap = (kind: 'call' | 'whatsapp', target: { agency?: string; property?: string }) => { api('/immo/track', { method: 'POST', body: { kind, ...target, source: 'app' } }).catch(() => {}); };
export const fmtDistance = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${String(km).replace('.', ',')} km`);

export const IMMO_COLOR = '#A659FF';

export const pickTitle = (p: { title_fr: string; title_en?: string | null }, lang: string) => (lang === 'en' && p.title_en) || p.title_fr;
export const catName = (c: { name_fr: string; name_en: string } | null | undefined, lang: string) => (c ? (lang === 'en' ? c.name_en : c.name_fr) : '');

export function fmtPrice(p: Pick<ImmoProperty, 'price' | 'transaction_type' | 'rent_period'>, lang: string): string {
  const n = Math.round(p.price).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
  const per = p.transaction_type === 'rent' ? (lang === 'en' ? ` / ${p.rent_period === 'year' ? 'year' : 'month'}` : ` / ${p.rent_period === 'year' ? 'an' : 'mois'}`) : '';
  return `${n} F CFA${per}`;
}

export const tr = (lang: string, fr: string, en: string) => (lang === 'en' ? en : fr);

export function immoQuery(f: Record<string, string | number | boolean | undefined | null>): string {
  const q = new URLSearchParams();
  Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.set(k, String(v)); });
  return q.toString();
}
