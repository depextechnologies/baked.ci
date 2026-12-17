import { Image } from 'expo-image';
import { router } from 'expo-router';
import { PlusCircle, Search } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { useAccountSummary } from '@/hooks/useAccountSummary';
import { useFetch } from '@/hooks/useFetch';
import { useModuleNav } from '@/hooks/useModuleNav';
import { sizedUri } from '@/lib/img';
import { IMMO_COLOR, catName, immoQuery, tr, type ImmoCategory, type ImmoLocation, type ImmoPage } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors, hexA, radius, themed } from '@/theme';
import { BellButton } from '../home/MainHeader';
import { ModuleLogo } from '../ModuleLogo';
import { AppText } from '../ui/AppText';
import { Touchable } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { ErrorView, Skeleton } from '../ui/StateView';
import { NearbyPicker } from './NearbyPicker';
import { PropertyCard } from './PropertyCard';

const HOOD_IMG = 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=400&q=60&auto=format&fit=crop';

function Section({ title, onAll, children, testID }: { title: string; onAll?: () => void; children: React.ReactNode; testID: string }) {
  const { lang } = useApp();
  return (
    <View style={{ gap: 10 }} testID={testID}>
      <View style={styles.secHead}>
        <AppText weight="bold" size={18}>{title}</AppText>
        {onAll ? <Touchable onPress={onAll} testID={`${testID}-all`}><AppText size={13} color={IMMO_COLOR} weight="semibold">{tr(lang, 'Tout voir', 'See all')}</AppText></Touchable> : null}
      </View>
      {children}
    </View>
  );
}

// bIMMO native home: header, sale/rent switch, search entry, categories, neighbourhoods, featured and latest listings.
export function ImmoHome() {
  const { lang, country } = useApp();
  const { goMainHome } = useModuleNav();
  const { unread } = useAccountSummary();
  const cc = country?.code || 'CI';
  const [tx, setTx] = useState<'rent' | 'sale'>('rent');
  const cats = useFetch<ImmoCategory[]>('/immo/categories', []);
  const hoods = useFetch<ImmoLocation[]>(`/immo/locations?country=${cc}&popular=true`, [cc]);
  const featured = useFetch<ImmoPage>(`/immo/properties?${immoQuery({ country: cc, featured: true, limit: 8 })}`, [cc]);
  const latest = useFetch<ImmoPage>(`/immo/properties?${immoQuery({ country: cc, transaction: tx, limit: 6 })}`, [cc, tx]);
  const search = (f: Record<string, string> = {}) => router.push(`/immo/search?${immoQuery({ transaction: tx, ...f })}`);
  const refreshing = featured.loading && !!featured.data;

  return (
    <ScrollView testID="module-home-immo" contentContainerStyle={{ paddingBottom: 96, gap: 24 }} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { featured.reload(); latest.reload(); cats.reload(); hoods.reload(); }} tintColor={IMMO_COLOR} colors={[IMMO_COLOR]} />}>
      <View style={styles.header}>
        <Touchable testID="module-logo-home" onPress={goMainHome} hitSlop={10} accessibilityRole="button" accessibilityLabel="BAKED home">
          <ModuleLogo module="immo" size={32} testID="module-header-logo" />
        </Touchable>
        <View style={{ flex: 1 }} />
        <Touchable testID="immo-list-property-btn" onPress={() => router.push('/immo/list-property')} style={styles.listBtn}>
          <PlusCircle size={15} color={IMMO_COLOR} /><AppText size={12} weight="bold">{tr(lang, 'Publier mon bien', 'List your property')}</AppText>
        </Touchable>
        <BellButton unread={unread} />
      </View>

      <View style={styles.pad}>
        <AppText weight="black" size={28} style={{ lineHeight: 34 }}>{tr(lang, 'Trouvez votre prochain chez-vous', 'Find your next home')}</AppText>
        <AppText size={14} color={colors.textMuted} style={{ marginTop: 6 }}>{tr(lang, 'Biens vérifiés à Abidjan, avec des agences de confiance.', 'Verified properties in Abidjan, from trusted agencies.')}</AppText>
        <View style={styles.switch} testID="immo-tx-switch">
          {(['rent', 'sale'] as const).map((k) => (
            <Touchable key={k} testID={`immo-tx-${k}`} onPress={() => setTx(k)} style={[styles.switchBtn, tx === k && { backgroundColor: IMMO_COLOR }]}>
              <AppText weight="bold" size={14} color={tx === k ? '#fff' : colors.textSoft}>{k === 'rent' ? tr(lang, 'Louer', 'Rent') : tr(lang, 'Acheter', 'Buy')}</AppText>
            </Touchable>
          ))}
        </View>
        <View style={{ marginTop: 12 }}>
          <NearbyPicker value={null} lang={lang} country={cc} onChange={(p) => p && search({ lat: p.lat.toFixed(6), lng: p.lng.toFixed(6), place: p.label, radius_km: '5' })} />
        </View>
        <Touchable testID="immo-search-entry" onPress={() => search()} style={styles.searchBox}>
          <Search size={18} color={colors.textMuted} />
          <AppText size={14} color={colors.textMuted}>{tr(lang, 'Type de bien, référence…', 'Property type, reference…')}</AppText>
        </Touchable>
      </View>

      <View style={{ gap: 10 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} testID="immo-categories">
          {(cats.data || []).map((c) => <Chip key={c.id} label={catName(c, lang)} onPress={() => search({ category: c.slug })} testID={`immo-cat-${c.slug}`} />)}
        </ScrollView>
      </View>

      <Section title={tr(lang, 'Quartiers populaires', 'Popular neighbourhoods')} testID="immo-hoods">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
          {(hoods.data || []).filter((h) => h.level === 'commune').map((h) => (
            <Touchable key={h.id} testID={`immo-hood-${h.slug}`} onPress={() => search({ location: h.slug })} style={styles.hood}>
              <Image source={sizedUri(h.image || HOOD_IMG, 140)} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View style={styles.hoodShade} />
              <AppText weight="bold" size={14} color="#fff">{h.name}</AppText>
            </Touchable>
          ))}
        </ScrollView>
      </Section>

      <Section title={tr(lang, 'À la une', 'Featured')} onAll={() => search({ featured: 'true' })} testID="immo-featured">
        {featured.error ? <ErrorView onRetry={featured.reload} /> : !featured.data ? <View style={styles.pad}><Skeleton h={260} r={radius.lg} /></View> : (
          <FlatList horizontal data={featured.data.items} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} renderItem={({ item }) => <PropertyCard p={item} width={280} />} />
        )}
      </Section>

      <Section title={tx === 'rent' ? tr(lang, 'Nouvelles locations', 'New rentals') : tr(lang, 'Nouveaux biens à vendre', 'New for sale')} onAll={() => search()} testID="immo-latest">
        <View style={[styles.pad, { gap: 12 }]}>
          {latest.error ? <ErrorView onRetry={latest.reload} /> : !latest.data ? <Skeleton h={260} r={radius.lg} /> : latest.data.items.map((p) => <PropertyCard key={p.id} p={p} />)}
        </View>
      </Section>
    </ScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  listBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, marginRight: 8, borderRadius: 999, borderWidth: 1, borderColor: hexA(IMMO_COLOR, 0.5), backgroundColor: hexA(IMMO_COLOR, 0.1) },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingTop: 6 },
  pad: { paddingHorizontal: 16 },
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  switch: { flexDirection: 'row', marginTop: 18, padding: 4, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  switchBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 999 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingHorizontal: 16, height: 48, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: hexA(IMMO_COLOR, 0.35) },
  hood: { width: 130, height: 90, borderRadius: radius.md, overflow: 'hidden', justifyContent: 'flex-end', padding: 10, backgroundColor: colors.surface2 },
  hoodShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
}));
