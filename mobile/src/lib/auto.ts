import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform, Share } from 'react-native';
import { useCallback, useEffect, useState } from 'react';

import { api } from './api';

export const AUTO_COLOR = '#FF4C52';
export const AUTO_CHIP = '#D92D33';

// Alert.alert is a no-op on web: fall back to the browser dialogs.
export function notify(title: string, body?: string, action?: { label: string; onPress: () => void }) {
  if (Platform.OS === 'web') {
    if (action) { if (window.confirm([title, body].filter(Boolean).join('\n\n'))) action.onPress(); } else window.alert([title, body].filter(Boolean).join('\n\n'));
    return;
  }
  Alert.alert(title, body, action ? [{ text: 'OK' }, { text: action.label, onPress: action.onPress }] : undefined);
}

export async function shareLink(message: string, url: string, copied: string) {
  if (Platform.OS === 'web') {
    try { if ((navigator as any).share) { await (navigator as any).share({ text: message, url }); return; } await navigator.clipboard.writeText(url); window.alert(copied); } catch { /* cancelled */ }
    return;
  }
  Share.share({ message: `${message}\n${url}` }).catch(() => {});
}
export const tr = (lang: string, fr: string, en: string) => (lang === 'en' ? en : fr);

export type AutoPartner = { slug: string; kind: 'dealer' | 'broker'; display_name: string; logo?: string | null; is_verified: boolean; is_sample: boolean; phone?: string | null; whatsapp?: string | null; address_text?: string | null;
  bio_fr?: string | null; bio_en?: string | null; cover?: string | null; email?: string | null; business_hours?: string | null; brands?: string[]; service_areas?: string[]; active_listings?: number };
export type AutoCard = { id: string; reference: string; slug: string; brand: string; brand_slug: string; model?: string | null; variant?: string | null; title: string;
  year_manufactured?: number | null; price?: number | null; price_type: 'fixed' | 'negotiable' | 'on_request'; mileage_km?: number | null; fuel_type?: string | null;
  transmission?: string | null; condition: string; body_type?: string | null; location?: string | null; image?: string | null; is_featured: boolean; is_certified: boolean;
  is_sample: boolean; status: string; partner?: AutoPartner | null };
export type Named = { slug: string; name_fr: string; name_en: string };
export type AutoDetail = AutoCard & { images: string[]; category?: (Named & { image?: string }) | null; colour?: string | null; engine_cc?: number | null; power_hp?: number | null;
  fuel_l_100km?: number | null; seats?: number | null; doors?: number | null; previous_owners?: number | null; warranty_months?: number | null; warranty_text?: string | null;
  service_history?: boolean | null; accident_history?: string | null; description_fr?: string | null; description_en?: string | null; features: Named[];
  inspection_source: string; vin_masked?: string | null; year_registered?: number | null; similar?: AutoCard[] };
export type AutoPage = { items: AutoCard[]; total: number; page: number; page_size: number };
export type AutoBrand = { slug: string; name: string; logo?: string | null; models?: { slug: string; name: string }[] };

const L: Record<string, Record<string, [string, string]>> = {
  condition: { new: ['Neuf', 'New'], used: ['Occasion', 'Used'], certified: ['Occasion certifiée', 'Certified pre-owned'] },
  fuel_type: { petrol: ['Essence', 'Petrol'], diesel: ['Diesel', 'Diesel'], hybrid: ['Hybride', 'Hybrid'], electric: ['Électrique', 'Electric'], lpg: ['GPL', 'LPG'] },
  transmission: { manual: ['Manuelle', 'Manual'], automatic: ['Automatique', 'Automatic'] },
  body_type: { sedan: ['Berline', 'Sedan'], hatchback: ['Citadine', 'Hatchback'], suv: ['SUV', 'SUV'], crossover: ['Crossover', 'Crossover'], coupe: ['Coupé', 'Coupe'], convertible: ['Cabriolet', 'Convertible'],
    wagon: ['Break', 'Estate'], pickup: ['Pick-up', 'Pickup'], van: ['Van', 'Van'], minivan: ['Monospace', 'MPV'], truck: ['Camion', 'Truck'] },
  kind: { dealer: ['Concessionnaire', 'Dealership'], broker: ['Courtier indépendant', 'Independent broker'] },
};
export const AUTO_OPTIONS = L;
export const lbl = (lang: string, group: string, key?: string | null) => (key && L[group]?.[key] ? L[group][key][lang === 'en' ? 1 : 0] : key || '');
export const nm = (o: Named | null | undefined, lang: string) => (o ? (lang === 'en' ? o.name_en : o.name_fr) : '');
const n = (v: number) => Math.round(v).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
export const fcfa = (v: number) => `${n(v)} FCFA`;
export const kmTxt = (v?: number | null) => (v == null ? '' : `${n(v)} km`);
export const priceTxt = (v: Pick<AutoCard, 'price' | 'price_type'>, lang: string) => (v.price_type === 'on_request' || v.price == null ? tr(lang, 'Prix sur demande', 'Price on request') : fcfa(v.price));
export const autoQuery = (f: Record<string, string | number | boolean | undefined | null>) => {
  const q = new URLSearchParams();
  Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q.set(k, String(v)); });
  return q.toString();
};
export const waUrl = (phone: string, v: Pick<AutoCard, 'title' | 'reference'>, lang: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(lang === 'en'
  ? `Hello, I'm interested in your ${v.title} listed on bAUTO (ref. ${v.reference}). Could you send me more information?`
  : `Bonjour, je suis intéressé par votre ${v.title} publiée sur bAUTO (réf. ${v.reference}). Pourriez-vous me communiquer plus d'informations ?`)}`;

export function emi(price: number, down: number, rate: number, months: number) {
  const principal = Math.max(0, price - down);
  const r = rate / 100 / 12;
  const monthly = !months ? 0 : r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
  return { principal, monthly, interest: monthly * months - principal, total: monthly * months };
}

// Local lists (compare, recently viewed) shared across screens.
const listeners = new Set<() => void>();
const KEY = { compare: 'bauto_compare', recent: 'bauto_recent' } as const;
const cache: Record<string, string[]> = { bauto_compare: [], bauto_recent: [] };
let loaded = false;
const load = async () => {
  if (loaded) return;
  loaded = true;
  for (const k of Object.values(KEY)) cache[k] = JSON.parse((await AsyncStorage.getItem(k)) || '[]');
  listeners.forEach((l) => l());
};
const save = (k: string, v: string[]) => { cache[k] = v; AsyncStorage.setItem(k, JSON.stringify(v)); listeners.forEach((l) => l()); };

export function useLocalList(k: 'compare' | 'recent') {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((x) => x + 1); listeners.add(l); load(); return () => { listeners.delete(l); }; }, []);
  return cache[KEY[k]];
}
export const toggleCompare = (slug: string): boolean => {
  const cur = cache[KEY.compare];
  if (cur.includes(slug)) { save(KEY.compare, cur.filter((x) => x !== slug)); return true; }
  if (cur.length >= 4) return false;
  save(KEY.compare, [...cur, slug]);
  return true;
};
export const clearCompare = () => save(KEY.compare, []);
export const pushRecent = (slug: string) => save(KEY.recent, [slug, ...cache[KEY.recent].filter((x) => x !== slug)].slice(0, 12));

// Favourites (server-side, signed-in customers).
let favIds: string[] | null = null;
let favLoading: Promise<void> | null = null;
const favListeners = new Set<() => void>();
export const favVersion = () => (favIds || []).join(',');
export function useFavourites(isAuthed: boolean) {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    favListeners.add(l);
    if (isAuthed && favIds === null && !favLoading) favLoading = api<{ ids: string[] }>('/auto/favourites').then((r) => { favIds = r.ids; favListeners.forEach((f) => f()); }).catch(() => {}).finally(() => { favLoading = null; });
    if (!isAuthed) favIds = null;
    return () => { favListeners.delete(l); };
  }, [isAuthed]);
  const toggle = useCallback(async (id: string) => {
    const on = (favIds || []).includes(id);
    favIds = on ? (favIds || []).filter((x) => x !== id) : [...(favIds || []), id];
    favListeners.forEach((f) => f());
    await api(`/auto/favourites/${id}`, { method: on ? 'DELETE' : 'POST' }).catch(() => {});
  }, []);
  return { has: (id: string) => (favIds || []).includes(id), toggle };
}
