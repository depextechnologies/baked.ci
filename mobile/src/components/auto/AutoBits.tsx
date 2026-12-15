import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ArrowLeft, BadgeCheck, Fuel, Gauge, GitCompare, Heart, MapPin, Settings2 } from 'lucide-react-native';
import React from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { sizedUri } from '@/lib/img';
import { AUTO_COLOR, kmTxt, lbl, priceTxt, toggleCompare, tr, useFavourites, useLocalList, type AutoCard } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { colors, hexA, radius, themed } from '@/theme';
import { AppText } from '../ui/AppText';
import { Touchable } from '../ui/Button';

export function AutoScreen({ title, testID, children, scroll = true, right }: { title: string; testID: string; children: React.ReactNode; scroll?: boolean; right?: React.ReactNode }) {
  return (
    <SafeAreaView style={styles.root} edges={['top']} testID={testID}>
      <View style={styles.bar}>
        <Touchable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} testID={`${testID}-back`} style={styles.back}><ArrowLeft size={20} color={colors.text} /></Touchable>
        <AppText weight="bold" size={16} numberOfLines={1} style={{ flex: 1 }}>{title}</AppText>
        {right}
      </View>
      {scroll ? <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 14 }} keyboardShouldPersistTaps="handled">{children}</ScrollView> : children}
    </SafeAreaView>
  );
}

export function FavButton({ id, size = 16, testID }: { id: string; size?: number; testID: string }) {
  const { lang } = useApp();
  const { isAuthed } = useSession();
  const fav = useFavourites(isAuthed);
  const on = fav.has(id);
  const press = () => {
    if (!isAuthed) { Alert.alert(tr(lang, 'Connexion requise', 'Sign in required'), tr(lang, 'Connectez-vous pour enregistrer des favoris.', 'Sign in to save favourites.'), [{ text: 'OK' }, { text: tr(lang, 'Se connecter', 'Sign in'), onPress: () => router.push('/login?redirect=/auto/favourites' as any) }]); return; }
    fav.toggle(id);
  };
  return <Touchable onPress={press} hitSlop={8} testID={testID} style={styles.round}><Heart size={size} color={on ? AUTO_COLOR : '#111'} fill={on ? AUTO_COLOR : 'transparent'} /></Touchable>;
}

function Fact({ icon: I, value }: { icon: any; value: string }) {
  return <View style={styles.fact}><I size={12} color={colors.textMuted} /><AppText size={11} color={colors.textSoft}>{value}</AppText></View>;
}

function VehicleCardView({ v, width, testID }: { v: AutoCard; width?: number; testID?: string }) {
  const { lang } = useApp();
  const cmp = useLocalList('compare');
  const inCmp = cmp.includes(v.slug);
  return (
    <Touchable testID={testID || `auto-card-${v.reference}`} onPress={() => router.push(`/auto/vehicle/${v.slug}` as any)} scale={0.98} style={[styles.card, width ? { width } : null]}>
      <View style={styles.media}>
        {v.image ? <Image source={sizedUri(v.image, width || 360)} recyclingKey={v.id} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} /> : null}
        <View style={styles.badges}>
          <View style={[styles.badge, { backgroundColor: 'rgba(0,0,0,0.72)' }]}><AppText weight="bold" size={10} color="#fff">{lbl(lang, 'condition', v.condition)}</AppText></View>
          {v.is_sample ? <View style={[styles.badge, { backgroundColor: '#FBBF24' }]}><AppText weight="bold" size={10} color="#000">{tr(lang, 'Exemple', 'Sample')}</AppText></View> : null}
        </View>
        <View style={styles.actions}>
          <FavButton id={v.id} size={15} testID={`auto-card-fav-${v.reference}`} />
          <Touchable hitSlop={8} testID={`auto-card-compare-${v.reference}`} style={[styles.round, inCmp && { backgroundColor: AUTO_COLOR }]}
            onPress={() => { if (!toggleCompare(v.slug)) Alert.alert(tr(lang, '4 véhicules maximum à comparer', 'You can compare up to 4 vehicles')); }}>
            <GitCompare size={15} color={inCmp ? '#fff' : '#111'} />
          </Touchable>
        </View>
      </View>
      <View style={styles.body}>
        <AppText weight="semibold" size={14} numberOfLines={1}>{v.title}</AppText>
        <AppText weight="black" size={16} color={AUTO_COLOR} testID={`auto-card-price-${v.reference}`}>{priceTxt(v, lang)}</AppText>
        <View style={styles.facts}>
          {v.year_manufactured ? <AppText size={11} color={colors.textSoft}>{v.year_manufactured}</AppText> : null}
          {v.mileage_km != null ? <Fact icon={Gauge} value={kmTxt(v.mileage_km)} /> : null}
          {v.fuel_type ? <Fact icon={Fuel} value={lbl(lang, 'fuel_type', v.fuel_type)} /> : null}
          {v.transmission ? <Fact icon={Settings2} value={lbl(lang, 'transmission', v.transmission)} /> : null}
        </View>
        <View style={styles.facts}>
          {v.location ? <Fact icon={MapPin} value={v.location} /> : null}
          {v.partner?.is_verified ? <View style={[styles.fact, { marginLeft: 'auto' }]}><BadgeCheck size={13} color={AUTO_COLOR} /><AppText size={11} color={AUTO_COLOR}>{tr(lang, 'Vérifié', 'Verified')}</AppText></View> : null}
        </View>
      </View>
    </Touchable>
  );
}
export const VehicleCard = React.memo(VehicleCardView);

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  card: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  media: { height: 165, backgroundColor: colors.surface2 },
  badges: { position: 'absolute', top: 10, left: 10, right: 84, flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  actions: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', gap: 6 },
  round: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: hexA('#FFFFFF', 0.92) },
  body: { padding: 12, gap: 4 },
  facts: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 3 },
}));
