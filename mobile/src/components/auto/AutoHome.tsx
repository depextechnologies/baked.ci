import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Calculator, Car, GitCompare, Handshake, Heart, Repeat, Search, Store } from 'lucide-react-native';
import React from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAccountSummary } from '@/hooks/useAccountSummary';
import { useFetch } from '@/hooks/useFetch';
import { useModuleNav } from '@/hooks/useModuleNav';
import { sizedUri } from '@/lib/img';
import { AUTO_COLOR, autoQuery, nm, tr, useLocalList, type AutoBrand, type AutoCard, type AutoPartner, type Named } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { colors, hexA, radius, themed } from '@/theme';
import { BellButton } from '../home/MainHeader';
import { ModuleLogo } from '../ModuleLogo';
import { AppText } from '../ui/AppText';
import { Touchable } from '../ui/Button';
import { ErrorView, Skeleton } from '../ui/StateView';
import { VehicleCard } from './AutoBits';

type Home = { banners: { id: string; title_fr: string; title_en?: string; subtitle_fr?: string; subtitle_en?: string; image: string }[]; categories: (Named & { image?: string })[];
  brands: AutoBrand[]; featured: AutoCard[]; latest: AutoCard[]; certified: AutoCard[]; partners: AutoPartner[] };

function Section({ title, onAll, children, testID }: { title: string; onAll?: () => void; children: React.ReactNode; testID: string }) {
  const { lang } = useApp();
  return (
    <View style={{ gap: 10 }} testID={testID}>
      <View style={styles.secHead}><AppText weight="bold" size={18}>{title}</AppText>
        {onAll ? <Touchable onPress={onAll} testID={`${testID}-all`}><AppText size={13} color={AUTO_COLOR} weight="semibold">{tr(lang, 'Tout voir', 'See all')}</AppText></Touchable> : null}</View>
      {children}
    </View>
  );
}

function Rail({ items, testID }: { items: AutoCard[]; testID: string }) {
  return <FlatList horizontal data={items} keyExtractor={(v) => v.id} showsHorizontalScrollIndicator={false} testID={testID}
    contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }} renderItem={({ item }) => <VehicleCard v={item} width={260} />} />;
}

function Actions() {
  const { lang } = useApp();
  const go = (p: string) => router.push(p as any);
  const small = [[Store, tr(lang, 'Pros', 'Dealers'), '/auto/dealers', 'dealers'], [Repeat, tr(lang, 'Reprise', 'Trade-in'), '/auto/sell?kind=trade_in', 'tradein'],
    [Calculator, tr(lang, 'Mensualités', 'Payments'), '/auto/finance', 'finance'], [Heart, tr(lang, 'Favoris', 'Saved'), '/auto/favourites', 'favs']] as const;
  return (
    <View style={{ paddingHorizontal: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[[Car, tr(lang, 'Acheter', 'Buy a vehicle'), '/auto/vehicles', 'buy'], [Handshake, tr(lang, 'Vendre', 'Sell my vehicle'), '/auto/sell', 'sell']].map(([I, l, p, id]: any) => (
          <Touchable key={id} onPress={() => go(p)} testID={`auto-action-${id}`} style={styles.big} scale={0.97}>
            <View style={styles.bigIcon}><I size={20} color="#fff" /></View><AppText weight="bold" size={15}>{l}</AppText>
          </Touchable>))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {small.map(([I, l, p, id]) => (
          <Touchable key={id} onPress={() => go(p)} testID={`auto-action-${id}`} style={styles.small} scale={0.96}>
            <I size={18} color={AUTO_COLOR} /><AppText size={11} weight="semibold" numberOfLines={1}>{l}</AppText>
          </Touchable>))}
      </View>
    </View>
  );
}

export function AutoHome() {
  const { lang } = useApp();
  const { width } = useWindowDimensions();
  const { goMainHome } = useModuleNav();
  const { unread } = useAccountSummary();
  const d = useFetch<Home>('/auto/home', []);
  const cmp = useLocalList('compare');
  const b = d.data?.banners[0];
  const search = (f: Record<string, string> = {}) => router.push(`/auto/vehicles?${autoQuery(f)}` as any);
  return (
    <ScrollView testID="module-home-auto" contentContainerStyle={{ paddingBottom: 110, gap: 24 }} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={d.loading && !!d.data} onRefresh={d.reload} tintColor={AUTO_COLOR} colors={[AUTO_COLOR]} />}>
      <View style={styles.header}>
        <Touchable testID="module-logo-home" onPress={goMainHome} hitSlop={10} accessibilityRole="button" accessibilityLabel="BAKED home"><ModuleLogo module="auto" size={32} testID="module-header-logo" /></Touchable>
        <View style={{ flex: 1 }} />
        {cmp.length ? <Touchable onPress={() => router.push('/auto/compare' as any)} testID="auto-home-compare" style={styles.cmp}><GitCompare size={15} color="#fff" /><AppText size={12} weight="bold" color="#fff">{cmp.length}</AppText></Touchable> : null}
        <BellButton unread={unread} />
      </View>
      <View style={[styles.hero, { height: Math.min(260, width * 0.62) }]} testID="auto-hero">
        {b ? <Image source={sizedUri(b.image, width)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <LinearGradient colors={['rgba(0,0,0,0.15)', 'rgba(0,0,0,0.85)']} style={StyleSheet.absoluteFill} />
        <View style={{ padding: 18, gap: 6, marginTop: 'auto' }}>
          <AppText weight="black" size={24} color="#fff" testID="auto-hero-title">{b ? tr(lang, b.title_fr, b.title_en || b.title_fr) : tr(lang, 'Votre prochaine voiture', 'Your next car')}</AppText>
          {b?.subtitle_fr ? <AppText size={13} color="rgba(255,255,255,0.8)">{tr(lang, b.subtitle_fr, b.subtitle_en || b.subtitle_fr)}</AppText> : null}
          <Touchable onPress={() => search()} testID="auto-search-entry" style={styles.search}><Search size={17} color="#777" /><AppText size={14} color="#777">{tr(lang, 'Marque, modèle, ex. Toyota RAV4', 'Brand, model, e.g. Toyota RAV4')}</AppText></Touchable>
        </View>
      </View>
      <Actions />
      {d.error && !d.data ? <ErrorView onRetry={d.reload} /> : null}
      {!d.data && !d.error ? <View style={{ paddingHorizontal: 16, gap: 12 }}><Skeleton h={120} /><Skeleton h={220} /></View> : null}
      {d.data ? <>
        <Section title={tr(lang, 'Catégories', 'Categories')} testID="auto-categories">
          <FlatList horizontal data={d.data.categories} keyExtractor={(c) => c.slug} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
            renderItem={({ item }) => (
              <Touchable onPress={() => search({ category: item.slug })} testID={`auto-cat-${item.slug}`} style={styles.cat} scale={0.96}>
                {item.image ? <Image source={sizedUri(item.image, 150)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                <LinearGradient colors={['transparent', 'rgba(0,0,0,0.8)']} style={StyleSheet.absoluteFill} />
                <AppText weight="bold" size={13} color="#fff" style={{ position: 'absolute', left: 10, bottom: 8 }}>{nm(item, lang)}</AppText>
              </Touchable>)} />
        </Section>
        <Section title={tr(lang, 'Marques populaires', 'Popular brands')} testID="auto-brands">
          <View style={styles.brands}>{d.data.brands.map((br) => (
            <Touchable key={br.slug} onPress={() => search({ brand: br.slug })} testID={`auto-brand-${br.slug}`} style={styles.brand}><AppText size={12} weight="semibold" numberOfLines={1}>{br.name}</AppText></Touchable>))}</View>
        </Section>
        {d.data.featured.length ? <Section title={tr(lang, 'À la une', 'Featured')} onAll={() => search()} testID="auto-rail-featured"><Rail items={d.data.featured} testID="auto-featured-list" /></Section> : null}
        <Section title={tr(lang, 'Derniers arrivages', 'Latest arrivals')} onAll={() => search({ sort: 'latest' })} testID="auto-rail-latest"><Rail items={d.data.latest} testID="auto-latest-list" /></Section>
        {d.data.certified.length ? <Section title={tr(lang, 'Occasions certifiées', 'Certified pre-owned')} onAll={() => search({ condition: 'certified' })} testID="auto-rail-certified"><Rail items={d.data.certified} testID="auto-certified-list" /></Section> : null}
        <Section title={tr(lang, 'Professionnels vérifiés', 'Verified professionals')} onAll={() => router.push('/auto/dealers' as any)} testID="auto-partners">
          <View style={{ paddingHorizontal: 16, gap: 8 }}>{d.data.partners.slice(0, 4).map((p) => (
            <Touchable key={p.slug} onPress={() => router.push(`/auto/dealer/${p.slug}` as any)} testID={`auto-partner-${p.slug}`} style={styles.partner}>
              <View style={styles.avatar}><AppText weight="bold" color="#fff">{p.display_name[0]}</AppText></View>
              <View style={{ flex: 1 }}><AppText weight="semibold" size={14} numberOfLines={1}>{p.display_name}</AppText><AppText size={12} color={colors.textMuted}>{p.kind === 'dealer' ? tr(lang, 'Concessionnaire', 'Dealership') : tr(lang, 'Courtier', 'Broker')}</AppText></View>
            </Touchable>))}</View>
        </Section>
        <Touchable onPress={() => router.push('/auto/finance' as any)} testID="auto-finance-cta" style={styles.finance}><Calculator size={26} color="#fff" />
          <View style={{ flex: 1 }}><AppText weight="bold" size={15} color="#fff">{tr(lang, 'Estimez vos mensualités', 'Estimate monthly payments')}</AppText><AppText size={11} color="rgba(255,255,255,0.75)">{tr(lang, 'Simulation indicative : BAKED ne propose pas de crédit.', 'Indicative only: BAKED does not provide loans.')}</AppText></View></Touchable>
      </> : null}
    </ScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  cmp: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 32, borderRadius: 16, backgroundColor: AUTO_COLOR },
  hero: { marginHorizontal: 16, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#111', justifyContent: 'flex-end' },
  search: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 16, backgroundColor: '#fff' },
  big: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  bigIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: AUTO_COLOR },
  small: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: radius.lg, backgroundColor: hexA(AUTO_COLOR, 0.1) },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  cat: { width: 130, height: 90, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface2 },
  brands: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  brand: { width: '31.5%', height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  partner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: AUTO_COLOR },
  finance: { marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: radius.xl, backgroundColor: '#8E1F24' },
}));
