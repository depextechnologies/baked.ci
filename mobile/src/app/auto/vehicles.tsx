import { router, useLocalSearchParams } from 'expo-router';
import { Search, SlidersHorizontal, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AutoScreen, VehicleCard } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Touchable } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { StateView } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/lib/api';
import { AUTO_CHIP as AUTO_COLOR, AUTO_OPTIONS, autoQuery, lbl, nm, tr, type AutoBrand, type AutoCard, type AutoPage, type Named } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { colors, radius, themed } from '@/theme';

const SORTS = [['latest', 'Plus récents', 'Latest'], ['price_asc', 'Prix ↑', 'Price ↑'], ['price_desc', 'Prix ↓', 'Price ↓'], ['mileage', 'Km ↓', 'Lowest km'], ['year', 'Année', 'Newest']];

function ChipRow({ group, value, onPick, lang }: { group: string; value?: string; onPick: (v: string) => void; lang: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {Object.keys(AUTO_OPTIONS[group]).map((k) => <Chip key={k} label={lbl(lang, group, k)} on={value === k} color={AUTO_COLOR} onPress={() => onPick(value === k ? '' : k)} testID={`auto-f-${group}-${k}`} />)}
    </ScrollView>
  );
}

function NumInput({ k, initial, placeholder, onCommit }: { k: string; initial: string; placeholder: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(initial);
  const commit = () => onCommit(v.replace(/\D/g, ''));
  return <TextInput value={v} onChangeText={setV} keyboardType="number-pad" returnKeyType="done" placeholder={placeholder} placeholderTextColor={colors.textMuted} onSubmitEditing={commit} onBlur={commit} style={styles.num} testID={`auto-f-${k}`} />;
}

export default function AutoVehicles() {
  const { lang } = useApp();
  const params = useLocalSearchParams<Record<string, string>>();
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(params).filter(([, v]) => typeof v === 'string')) as Record<string, string>);
  const [q, setQ] = useState(f.q || '');
  const [more, setMore] = useState(false);
  const [items, setItems] = useState<AutoCard[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const brands = useFetch<AutoBrand[]>('/auto/brands', []);
  const cats = useFetch<Named[]>('/auto/categories', []);
  const key = autoQuery(f);
  useEffect(() => {
    let live = true;
    setBusy(true);
    api<AutoPage>(`/auto/vehicles?${key}&page=${page}&page_size=20`, { auth: false })
      .then((d) => { if (!live) return; setTotal(d.total); setItems((cur) => (page === 1 || !cur ? d.items : [...cur, ...d.items])); })
      .catch(() => live && setItems((cur) => cur || [])).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [key, page]);
  const set = (k: string, v: string) => { setPage(1); setItems(null); setF((cur) => { const n = { ...cur, [k]: v }; if (!v) delete n[k]; if (k === 'brand') delete n.model; return n; }); };
  const reset = () => { setQ(''); setPage(1); setItems(null); setF({}); };
  const active = Object.keys(f).filter((k) => k !== 'sort').length;
  const models = brands.data?.find((b) => b.slug === f.brand)?.models || [];

  const header = (
    <View style={{ gap: 10, paddingBottom: 6 }}>
      <View style={styles.search}>
        <Search size={17} color={colors.textMuted} />
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => set('q', q.trim())} returnKeyType="search" placeholder={tr(lang, 'Marque, modèle, commune…', 'Brand, model, area…')} placeholderTextColor={colors.textMuted} style={styles.input} testID="auto-search-input" />
        {q ? <Touchable onPress={() => { setQ(''); set('q', ''); }} testID="auto-search-clear"><X size={16} color={colors.textMuted} /></Touchable> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label={`${tr(lang, 'Filtres', 'Filters')}${active ? ` (${active})` : ''}`} on={more} color={AUTO_COLOR} icon={<SlidersHorizontal size={14} color={more ? AUTO_COLOR : colors.text} />} onPress={() => setMore(!more)} testID="auto-filters-toggle" />
        {SORTS.map(([k, fr, en]) => <Chip key={k} label={tr(lang, fr, en)} on={(f.sort || 'latest') === k} color={AUTO_COLOR} onPress={() => set('sort', k)} testID={`auto-sort-${k}`} />)}
      </ScrollView>
      <ChipRow group="condition" value={f.condition} onPick={(v) => set('condition', v)} lang={lang} />
      {more ? <View style={{ gap: 10 }} testID="auto-filters">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {(brands.data || []).map((b) => <Chip key={b.slug} label={b.name} on={f.brand === b.slug} color={AUTO_COLOR} onPress={() => set('brand', f.brand === b.slug ? '' : b.slug)} testID={`auto-f-brand-${b.slug}`} />)}
        </ScrollView>
        {models.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {models.map((m) => <Chip key={m.slug} label={m.name} on={f.model === m.slug} color={AUTO_COLOR} onPress={() => set('model', f.model === m.slug ? '' : m.slug)} testID={`auto-f-model-${m.slug}`} />)}
        </ScrollView> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {(cats.data || []).map((c) => <Chip key={c.slug} label={nm(c, lang)} on={f.category === c.slug} color={AUTO_COLOR} onPress={() => set('category', f.category === c.slug ? '' : c.slug)} testID={`auto-f-cat-${c.slug}`} />)}
        </ScrollView>
        <ChipRow group="fuel_type" value={f.fuel_type} onPick={(v) => set('fuel_type', v)} lang={lang} />
        <ChipRow group="transmission" value={f.transmission} onPick={(v) => set('transmission', v)} lang={lang} />
        <ChipRow group="body_type" value={f.body_type} onPick={(v) => set('body_type', v)} lang={lang} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[['min_price', tr(lang, 'Prix min', 'Min price')], ['max_price', tr(lang, 'Prix max', 'Max price')], ['max_km', tr(lang, 'Km max', 'Max km')]].map(([k, l]) => (
            <NumInput key={k} k={k} initial={f[k] || ''} placeholder={l} onCommit={(v) => { if (v !== (f[k] || '')) set(k, v); }} />))}
        </View>
      </View> : null}
      <View style={styles.countRow}>
        <AppText size={13} color={colors.textMuted} testID="auto-results-count">{items ? tr(lang, `${total} véhicule(s)`, `${total} vehicle(s)`) : '…'}</AppText>
        {active ? <Touchable onPress={reset} testID="auto-filters-reset"><AppText size={13} weight="semibold" color={AUTO_COLOR}>{tr(lang, 'Réinitialiser', 'Reset')}</AppText></Touchable> : null}
      </View>
    </View>
  );

  return (
    <AutoScreen title={tr(lang, 'Véhicules', 'Vehicles')} testID="auto-vehicles" scroll={false}
      right={<Touchable onPress={() => router.push('/auto/compare' as any)} testID="auto-vehicles-compare"><AppText size={13} weight="semibold" color={AUTO_COLOR}>{tr(lang, 'Comparer', 'Compare')}</AppText></Touchable>}>
      <FlatList data={items || []} keyExtractor={(v) => v.id} ListHeaderComponent={header} contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 12 }}
        renderItem={({ item }) => <VehicleCard v={item} />} onEndReachedThreshold={0.4}
        onEndReached={() => { if (!busy && items && items.length < total) setPage((p) => p + 1); }}
        ListEmptyComponent={items ? <StateView title={tr(lang, 'Aucun véhicule', 'No vehicles')} body={tr(lang, 'Essayez d’élargir vos filtres.', 'Try widening your filters.')} testID="auto-results-empty" /> : <ActivityIndicator color={AUTO_COLOR} style={{ marginTop: 30 }} />}
        ListFooterComponent={busy && items?.length ? <ActivityIndicator color={AUTO_COLOR} /> : undefined} />
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, color: colors.text, fontSize: 14 },
  num: { flex: 1, minWidth: 0, width: 0, height: 42, borderRadius: radius.md, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.surface, fontSize: 13 },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
}));
