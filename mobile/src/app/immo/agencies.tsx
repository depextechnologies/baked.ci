import React, { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AgencyCard } from '@/components/immo/AgencyBits';
import { ImmoScreen } from '@/components/immo/ImmoScreen';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ErrorView, Skeleton } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { IMMO_COLOR, catName, immoQuery, tr, type ImmoAgency, type ImmoCategory, type ImmoLocation } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors, fonts, radius, themed } from '@/theme';

export default function Agencies() {
  const { lang, country } = useApp();
  const [loc, setLoc] = useState('');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const cats = useFetch<ImmoCategory[]>('/immo/categories', []);
  const locs = useFetch<ImmoLocation[]>(`/immo/locations?country=${country?.code || 'CI'}`, [country?.code]);
  const qs = immoQuery({ location: loc || undefined, category: cat || undefined, q: q.trim() || undefined });
  const { data, error, reload } = useFetch<ImmoAgency[]>(`/immo/agencies?${qs}`, [qs]);
  const communes = (locs.data || []).filter((l) => l.level === 'commune');

  const header = (
    <View style={{ gap: 10, paddingBottom: 6 }}>
      <AppText size={13} color={colors.textMuted}>{tr(lang, 'Les transactions et paiements se font directement avec le partenaire, hors BAKED.', 'Deals and payments happen directly with the partner, outside BAKED.')}</AppText>
      <TextInput value={q} onChangeText={setQ} placeholder={tr(lang, 'Rechercher une agence…', 'Search an agency…')} placeholderTextColor={colors.textMuted} style={styles.input} testID="immo-agencies-q" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label={tr(lang, 'Toutes communes', 'All communes')} on={!loc} onPress={() => setLoc('')} color={IMMO_COLOR} testID="immo-agencies-loc-all" />
        {communes.map((c) => <Chip key={c.slug} label={c.name} on={loc === c.slug} onPress={() => setLoc(loc === c.slug ? '' : c.slug)} color={IMMO_COLOR} testID={`immo-agencies-loc-${c.slug}`} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label={tr(lang, 'Toutes spécialités', 'All specialities')} on={!cat} onPress={() => setCat('')} color={IMMO_COLOR} testID="immo-agencies-cat-all" />
        {(cats.data || []).map((c) => <Chip key={c.slug} label={catName(c, lang)} on={cat === c.slug} onPress={() => setCat(cat === c.slug ? '' : c.slug)} color={IMMO_COLOR} testID={`immo-agencies-cat-${c.slug}`} />)}
      </ScrollView>
    </View>
  );

  return (
    <ImmoScreen title={tr(lang, 'Agences & courtiers', 'Agencies & brokers')} testID="immo-agencies" scroll={false}>
      {error ? <ErrorView onRetry={reload} /> : (
        <FlatList data={data || []} keyExtractor={(a) => a.slug} ListHeaderComponent={header}
          renderItem={({ item }) => <AgencyCard a={item} lang={lang} />} ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListEmptyComponent={!data ? <Skeleton h={120} r={radius.lg} /> : <AppText color={colors.textMuted} style={{ textAlign: 'center', padding: 24 }} testID="immo-agencies-empty">{tr(lang, 'Aucune agence ne correspond.', 'No agency matches.')}</AppText>}
          contentContainerStyle={{ padding: 16, paddingBottom: 48 }} initialNumToRender={6} windowSize={5} keyboardShouldPersistTaps="handled" />
      )}
    </ImmoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  input: { height: 46, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, color: colors.text, fontFamily: fonts.regular, fontSize: 14 },
}));
