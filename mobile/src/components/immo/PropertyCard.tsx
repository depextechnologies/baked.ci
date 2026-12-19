import { Image } from 'expo-image';
import { router } from 'expo-router';
import { BadgeCheck, Bath, BedDouble, MapPin, Ruler } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { FavHeart } from '@/components/FavHeart';
import { sizedUri } from '@/lib/img';
import { IMMO_COLOR, fmtDistance, fmtPrice, pickTitle, tr, type ImmoProperty } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors, hexA, radius, themed } from '@/theme';
import { AppText } from '../ui/AppText';
import { Touchable } from '../ui/Button';

function Fact({ icon: I, value }: { icon: any; value: string }) {
  return <View style={styles.fact}><I size={13} color={colors.textMuted} /><AppText size={12} color={colors.textSoft}>{value}</AppText></View>;
}

function PropertyCardView({ p, width, testID }: { p: ImmoProperty; width?: number; testID?: string }) {
  const { lang } = useApp();
  return (
    <Touchable testID={testID || `immo-card-${p.reference}`} onPress={() => router.push(`/immo/property/${p.slug}`)} scale={0.98} style={[styles.card, width ? { width } : null]}>
      <View style={styles.media}>
        {p.image ? <Image source={sizedUri(p.image, width || 360)} recyclingKey={p.id} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} /> : null}
        <View style={[styles.badge, { backgroundColor: p.transaction_type === 'sale' ? IMMO_COLOR : '#111' }]}>
          <AppText weight="bold" size={10} color="#fff" style={{ letterSpacing: 0.6 }}>{p.transaction_type === 'sale' ? tr(lang, 'À VENDRE', 'FOR SALE') : tr(lang, 'À LOUER', 'FOR RENT')}</AppText>
        </View>
        {p.distance_km != null ? <View style={styles.dist} testID={`immo-card-distance-${p.reference}`}><MapPin size={11} color="#fff" /><AppText weight="bold" size={11} color="#fff">{fmtDistance(p.distance_km)}</AppText></View> : null}
        <FavHeart module="immo" id={p.id} size={15} testID={`immo-card-fav-${p.reference}`} style={{ position: 'absolute', top: 8, right: 8 }} />
        {p.availability === 'under_offer' ? <View style={[styles.badge, styles.offer]}><AppText weight="bold" size={10} color="#fff">{tr(lang, 'SOUS OFFRE', 'UNDER OFFER')}</AppText></View> : null}
      </View>
      <View style={styles.body}>
        <AppText weight="black" size={17} color={IMMO_COLOR} testID={`immo-card-price-${p.reference}`}>{fmtPrice(p, lang)}</AppText>
        <AppText weight="semibold" size={14} numberOfLines={1}>{pickTitle(p, lang)}</AppText>
        <View style={styles.row}><MapPin size={13} color={colors.textMuted} /><AppText size={12} color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>{p.location?.name || ''}{p.category ? ` · ${lang === 'en' ? p.category.name_en : p.category.name_fr}` : ''}</AppText></View>
        <View style={styles.facts}>
          {p.bedrooms ? <Fact icon={BedDouble} value={`${p.bedrooms}`} /> : null}
          {p.bathrooms ? <Fact icon={Bath} value={`${p.bathrooms}`} /> : null}
          {p.area_m2 || p.land_area_m2 ? <Fact icon={Ruler} value={`${p.area_m2 || p.land_area_m2} m²`} /> : null}
          {p.agency?.is_verified ? <View style={[styles.fact, { marginLeft: 'auto' }]}><BadgeCheck size={14} color={IMMO_COLOR} /><AppText size={11} color={IMMO_COLOR}>{tr(lang, 'Vérifié', 'Verified')}</AppText></View> : null}
        </View>
      </View>
    </Touchable>
  );
}

export const PropertyCard = React.memo(PropertyCardView);

const styles = themed(() => StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  media: { height: 170, backgroundColor: colors.surface2 },
  dist: { position: 'absolute', bottom: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.7)' },
  badge: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  offer: { left: undefined, right: 10, top: 48, backgroundColor: hexA('#000000', 0.7) },
  body: { padding: 12, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4 },
}));
