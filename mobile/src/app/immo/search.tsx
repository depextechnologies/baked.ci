import { router, useLocalSearchParams } from 'expo-router';
import { List, Map as MapIcon, Search, SlidersHorizontal, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Modal, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ImmoMap } from '@/components/immo/ImmoMap';
import { NearbyPicker, RadiusChips, type NearPlace } from '@/components/immo/NearbyPicker';
import { PropertyCard } from '@/components/immo/PropertyCard';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ErrorView, Skeleton, StateView } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/lib/api';
import { LIST_PERF } from '@/lib/img';
import { IMMO_COLOR, catName, immoQuery, tr, type ImmoCategory, type ImmoLocation, type ImmoPage, type ImmoProperty } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors, fonts, radius, themed } from '@/theme';

type Filters = { transaction?: string; category?: string; location?: string; min_price?: string; max_price?: string; bedrooms?: string; furnished?: string; sort?: string; featured?: string };
type Params = Filters & { lat?: string; lng?: string; place?: string; radius_km?: string };
const SORTS = [['distance', 'Plus proches', 'Nearest'], ['newest', 'Plus récents', 'Newest'], ['price_asc', 'Prix croissant', 'Price: low to high'], ['price_desc', 'Prix décroissant', 'Price: high to low']] as const;
const PAGE = 20;

function FilterSheet({ open, value, hasPlace, onClose, onApply }: { open: boolean; value: Filters; hasPlace: boolean; onClose: () => void; onApply: (f: Filters) => void }) {
  const { lang, country } = useApp();
  const [f, setF] = useState<Filters>(value);
  useEffect(() => { if (open) setF(value); }, [open, value]);
  const cats = useFetch<ImmoCategory[]>(open ? '/immo/categories' : null, [open]);
  const locs = useFetch<ImmoLocation[]>(open ? `/immo/locations?country=${country?.code || 'CI'}` : null, [open]);
  const set = (k: keyof Filters, v?: string) => setF((o) => ({ ...o, [k]: o[k] === v ? undefined : v }));
  const Label = ({ children }: { children: string }) => <AppText weight="bold" size={14} style={{ marginTop: 18, marginBottom: 8 }}>{children}</AppText>;
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.sheet} testID="immo-filter-sheet">
        <View style={styles.sheetHead}>
          <AppText weight="black" size={20}>{tr(lang, 'Filtres', 'Filters')}</AppText>
          <Touchable onPress={onClose} testID="immo-filter-close" hitSlop={10}><X color={colors.text} /></Touchable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 30 }}>
          <Label>{tr(lang, 'Transaction', 'Transaction')}</Label>
          <View style={styles.wrap}>{[['rent', 'Louer', 'Rent'], ['sale', 'Acheter', 'Buy']].map(([k, fr, en]) => <Chip key={k} label={tr(lang, fr, en)} on={f.transaction === k} onPress={() => set('transaction', k)} testID={`immo-f-tx-${k}`} color={IMMO_COLOR} />)}</View>
          <Label>{tr(lang, 'Type de bien', 'Property type')}</Label>
          <View style={styles.wrap}>{(cats.data || []).map((c) => <Chip key={c.id} label={catName(c, lang)} on={f.category === c.slug} onPress={() => set('category', c.slug)} testID={`immo-f-cat-${c.slug}`} color={IMMO_COLOR} />)}</View>
          <Label>{tr(lang, 'Commune', 'Area')}</Label>
          <View style={styles.wrap}>{(locs.data || []).filter((l) => l.level === 'commune').map((l) => <Chip key={l.id} label={l.name} on={f.location === l.slug} onPress={() => set('location', l.slug)} testID={`immo-f-loc-${l.slug}`} color={IMMO_COLOR} />)}</View>
          <Label>{tr(lang, 'Budget (F CFA)', 'Budget (F CFA)')}</Label>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput testID="immo-f-min" keyboardType="numeric" placeholder="Min" placeholderTextColor={colors.textMuted} value={f.min_price || ''} onChangeText={(v) => setF({ ...f, min_price: v.replace(/\D/g, '') })} style={styles.input} />
            <TextInput testID="immo-f-max" keyboardType="numeric" placeholder="Max" placeholderTextColor={colors.textMuted} value={f.max_price || ''} onChangeText={(v) => setF({ ...f, max_price: v.replace(/\D/g, '') })} style={styles.input} />
          </View>
          <Label>{tr(lang, 'Chambres (min.)', 'Bedrooms (min.)')}</Label>
          <View style={styles.wrap}>{['1', '2', '3', '4', '5'].map((n) => <Chip key={n} label={`${n}+`} on={f.bedrooms === n} onPress={() => set('bedrooms', n)} testID={`immo-f-bed-${n}`} color={IMMO_COLOR} />)}</View>
          <Label>{tr(lang, 'Meublé', 'Furnished')}</Label>
          <View style={styles.wrap}>{[['true', 'Meublé', 'Furnished'], ['false', 'Non meublé', 'Unfurnished']].map(([k, fr, en]) => <Chip key={k} label={tr(lang, fr, en)} on={f.furnished === k} onPress={() => set('furnished', k)} testID={`immo-f-furn-${k}`} color={IMMO_COLOR} />)}</View>
          <Label>{tr(lang, 'Trier par', 'Sort by')}</Label>
          <View style={styles.wrap}>{SORTS.filter(([k]) => hasPlace || k !== 'distance').map(([k, fr, en]) => <Chip key={k} label={tr(lang, fr, en)} on={(f.sort || (hasPlace ? 'distance' : 'newest')) === k} onPress={() => setF({ ...f, sort: k })} testID={`immo-f-sort-${k}`} color={IMMO_COLOR} />)}</View>
        </ScrollView>
        <View style={styles.sheetFoot}>
          <Button label={tr(lang, 'Effacer', 'Clear')} variant="ghost" onPress={() => setF({ transaction: f.transaction })} testID="immo-filter-clear" />
          <View style={{ flex: 1 }}><Button label={tr(lang, 'Voir les résultats', 'Show results')} color={IMMO_COLOR} textColor="#fff" onPress={() => onApply(f)} testID="immo-filter-apply" /></View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export default function ImmoSearch() {
  const { lang, country } = useApp();
  const { lat, lng, place: placeLabel, radius_km, ...initial } = useLocalSearchParams<Params>();
  const [filters, setFilters] = useState<Filters>(initial);
  const [place, setPlace] = useState<NearPlace | null>(lat && lng ? { lat: Number(lat), lng: Number(lng), label: placeLabel || tr(lang, 'Lieu choisi', 'Chosen place') } : null);
  const [km, setKm] = useState(Number(radius_km) || 5);
  const [fallback, setFallback] = useState(false);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<ImmoProperty[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'more'>('loading');
  const [mode, setMode] = useState<'list' | 'map'>('list');
  const [sheet, setSheet] = useState(false);
  const reqId = useRef(0);
  const near = place ? { lat: place.lat.toFixed(6), lng: place.lng.toFixed(6), radius_km: km, sort: filters.sort || 'distance' } : {};
  const qs = immoQuery({ country: country?.code || 'CI', q: q.trim() || undefined, ...filters, ...near });

  const load = useCallback(async (offset: number) => {
    const id = ++reqId.current;
    setState(offset ? 'more' : 'loading');
    try {
      const page = await api<ImmoPage>(`/immo/properties?${qs}&limit=${mode === 'map' ? 50 : PAGE}&offset=${offset}`);
      if (id !== reqId.current) return;
      setItems((old) => (offset ? [...old, ...page.items] : page.items));
      setTotal(page.total);
      setFallback(!!page.nearest_fallback);
      setState('ready');
    } catch {
      if (id === reqId.current) setState('error');
    }
  }, [qs, mode]);

  useEffect(() => { const t = setTimeout(() => load(0), 300); return () => clearTimeout(t); }, [load]);
  const active = Object.entries(filters).filter(([k, v]) => v && k !== 'sort').length;

  return (
    <SafeAreaView edges={['top']} style={styles.root} testID="immo-search-screen">
      <View style={styles.top}>
        <Touchable onPress={() => router.back()} testID="immo-search-back" hitSlop={10}><X color={colors.text} /></Touchable>
        <View style={styles.searchBox}>
          <Search size={17} color={colors.textMuted} />
          <TextInput testID="immo-search-input" value={q} onChangeText={setQ} placeholder={tr(lang, 'Titre, quartier, référence…', 'Title, area, reference…')} placeholderTextColor={colors.textMuted} style={styles.searchInput} returnKeyType="search" />
        </View>
        <Touchable onPress={() => setSheet(true)} testID="immo-filter-open" style={styles.iconBtn}>
          <SlidersHorizontal size={18} color={colors.text} />
          {active ? <View style={styles.dot}><AppText size={10} weight="bold" color="#fff">{active}</AppText></View> : null}
        </Touchable>
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, gap: 8 }}>
        <NearbyPicker value={place} lang={lang} country={country?.code || 'CI'} onChange={(p) => { setPlace(p); if (p) setFilters((f) => ({ ...f, location: undefined })); }} />
        {place ? <RadiusChips value={km} lang={lang} onChange={setKm} /> : null}
        {place && fallback && state === 'ready' && items.length ? (
          <View style={styles.fallback} testID="immo-nearest-fallback"><AppText size={13}>{tr(lang, `Aucun bien à moins de ${km} km de ${place.label} — voici les plus proches.`, `Nothing within ${km} km of ${place.label} — showing the closest properties.`)}</AppText></View>
        ) : null}
      </View>
      <View style={styles.bar}>
        <AppText size={13} color={colors.textMuted} testID="immo-result-count">{state === 'loading' ? tr(lang, 'Recherche…', 'Searching…') : `${total} ${tr(lang, total === 1 ? 'bien' : 'biens', total === 1 ? 'property' : 'properties')}${place && !fallback ? tr(lang, ` à moins de ${km} km`, ` within ${km} km`) : ''}`}</AppText>
        <Touchable testID="immo-mode-toggle" onPress={() => setMode(mode === 'list' ? 'map' : 'list')} style={styles.modeBtn}>
          {mode === 'list' ? <MapIcon size={15} color={IMMO_COLOR} /> : <List size={15} color={IMMO_COLOR} />}
          <AppText size={13} weight="semibold" color={IMMO_COLOR}>{mode === 'list' ? tr(lang, 'Carte', 'Map') : tr(lang, 'Liste', 'List')}</AppText>
        </Touchable>
      </View>
      {state === 'error' && !items.length ? <ErrorView onRetry={() => load(0)} /> : state === 'loading' && !items.length ? (
        <View style={{ padding: 16, gap: 12 }}><Skeleton h={250} r={radius.lg} /><Skeleton h={250} r={radius.lg} /></View>
      ) : mode === 'map' ? (
        <View style={{ padding: 16 }}><ImmoMap items={items} height={520} center={place ? { lat: place.lat, lng: place.lng } : undefined} /></View>
      ) : (
        <FlatList data={items} keyExtractor={(p) => p.id} {...LIST_PERF} testID="immo-results-list"
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
          renderItem={({ item }) => <PropertyCard p={item} />}
          onEndReachedThreshold={0.4}
          onEndReached={() => { if (state === 'ready' && items.length < total) load(items.length); }}
          ListEmptyComponent={<StateView testID="immo-empty" title={tr(lang, 'Aucun bien trouvé', 'No properties found')} body={tr(lang, 'Essayez une autre commune ou élargissez votre budget.', 'Try another area or widen your budget.')} />}
          ListFooterComponent={state === 'more' ? <Skeleton h={120} r={radius.lg} /> : undefined} />
      )}
      <FilterSheet open={sheet} value={filters} hasPlace={!!place} onClose={() => setSheet(false)} onApply={(f) => { setFilters(f); setSheet(false); }} />
    </SafeAreaView>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 6 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, minWidth: 0, outlineStyle: 'none' as any, color: colors.text, fontFamily: fonts.regular, fontSize: 14 },
  iconBtn: { width: 46, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  dot: { position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: IMMO_COLOR, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12 },
  fallback: { padding: 12, borderRadius: radius.md, backgroundColor: 'rgba(251,191,36,0.14)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.4)' },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: IMMO_COLOR },
  sheet: { flex: 1, backgroundColor: colors.bg },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { flex: 1, minWidth: 0, width: 0, height: 46, outlineStyle: 'none' as any, borderRadius: radius.md, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, fontFamily: fonts.regular },
  sheetFoot: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: colors.border },
}));
