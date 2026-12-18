import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, CalendarClock, Calculator, Check, ClipboardCheck, GitCompare, Info, MessageCircle, Phone, Share2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { FlatList, Linking, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AutoScreen, FavButton, VehicleCard } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { ErrorView, Skeleton } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { sizedUri } from '@/lib/img';
import { AUTO_COLOR, kmTxt, lbl, nm, notify, priceTxt, pushRecent, shareLink, toggleCompare, tr, useLocalList, waUrl, type AutoDetail } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { colors, hexA, radius, themed } from '@/theme';

const SOURCE: Record<string, [string, string]> = { declared: ['Déclaré par le vendeur', 'Declared by the seller'], report: ["Rapport d'inspection fourni", 'Inspection report provided'], certified: ['Inspecté / certifié', 'Inspected / certified'] };

function Spec({ l, v }: { l: string; v?: string | number | null }) {
  if (v == null || v === '') return null;
  return <View style={styles.spec}><AppText size={13} color={colors.textMuted}>{l}</AppText><AppText size={13} weight="semibold" style={{ flexShrink: 1, textAlign: 'right' }}>{String(v)}</AppText></View>;
}

function Gallery({ images }: { images: string[] }) {
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  return (
    <View testID="auto-gallery">
      <FlatList horizontal pagingEnabled data={images} keyExtractor={(u, k) => u + k} showsHorizontalScrollIndicator={false}
        onScroll={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))} scrollEventThrottle={64}
        renderItem={({ item }) => <Image source={sizedUri(item, width)} style={{ width, height: width * 0.68 }} contentFit="cover" transition={120} />} />
      <View style={styles.counter}><AppText size={11} weight="bold" color="#fff">{i + 1}/{images.length}</AppText></View>
    </View>
  );
}

export default function AutoVehicleScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { lang } = useApp();
  const d = useFetch<AutoDetail>(`/auto/vehicles/${slug}`, [slug]);
  const cmp = useLocalList('compare');
  useEffect(() => { if (d.data) pushRecent(d.data.slug); }, [d.data]);
  const v = d.data;
  if (d.error && !v) return <AutoScreen title="bAUTO" testID="auto-vehicle"><ErrorView onRetry={d.reload} /></AutoScreen>;
  if (!v) return <AutoScreen title="bAUTO" testID="auto-vehicle"><Skeleton h={260} /><Skeleton h={120} /></AutoScreen>;
  const p = v.partner;
  const yn = (b?: boolean | null) => (b == null ? null : b ? tr(lang, 'Oui', 'Yes') : tr(lang, 'Non', 'No'));
  return (
    <AutoScreen title={v.title} testID="auto-vehicle" scroll={false} right={<FavButton id={v.id} testID="auto-vehicle-fav" />}>
      <ScrollView contentContainerStyle={{ paddingBottom: 170 }}>
        <Gallery images={v.images} />
        <View style={{ padding: 16, gap: 16 }}>
          <View style={styles.badges}>
            <View style={styles.tag}><AppText size={11} weight="bold">{lbl(lang, 'condition', v.condition)}</AppText></View>
            {v.is_certified ? <View style={[styles.tag, { backgroundColor: AUTO_COLOR }]}><AppText size={11} weight="bold" color="#fff">{tr(lang, 'Certifié', 'Certified')}</AppText></View> : null}
            {v.is_sample ? <View style={[styles.tag, { backgroundColor: '#FBBF24' }]} testID="auto-sample-badge"><AppText size={11} weight="bold" color="#000">{tr(lang, "Annonce d'exemple", 'Sample listing')}</AppText></View> : null}
            <AppText size={11} color={colors.textMuted}>Réf. {v.reference}</AppText>
          </View>
          <AppText weight="black" size={22} testID="auto-vehicle-title">{v.title}</AppText>
          <AppText weight="black" size={24} color={AUTO_COLOR} testID="auto-price">{priceTxt(v, lang)}{v.price_type === 'negotiable' ? <AppText size={12} color={colors.textMuted}>{`  ${tr(lang, 'négociable', 'negotiable')}`}</AppText> : null}</AppText>
          <View style={styles.row}>
            {[[GitCompare, cmp.includes(v.slug) ? tr(lang, 'Retirer', 'Remove') : tr(lang, 'Comparer', 'Compare'), () => { if (!toggleCompare(v.slug)) notify(tr(lang, '4 véhicules maximum', 'Up to 4 vehicles')); }, 'compare'],
              [Share2, tr(lang, 'Partager', 'Share'), () => shareLink(`${v.title} · ${priceTxt(v, lang)}`, `https://baked.ci/auto/vehicles/${v.slug}`, tr(lang, 'Lien copié', 'Link copied')), 'share'],
              [Calculator, tr(lang, 'Mensualités', 'Payments'), () => router.push(`/auto/finance?price=${v.price || ''}` as any), 'finance']].map(([I, l, fn, id]: any) => (
              <Touchable key={id} onPress={fn} testID={`auto-${id}`} style={styles.pill}><I size={15} color={colors.text} /><AppText size={12} weight="semibold">{l}</AppText></Touchable>))}
          </View>
          {v.description_fr ? <AppText size={14} color={colors.textSoft} style={{ lineHeight: 21 }} testID="auto-description">{tr(lang, v.description_fr, v.description_en || v.description_fr)}</AppText> : null}
          <View testID="auto-specs"><AppText weight="bold" size={17} style={{ marginBottom: 4 }}>{tr(lang, 'Caractéristiques', 'Specifications')}</AppText>
            <Spec l={tr(lang, 'Année', 'Year')} v={v.year_manufactured} /><Spec l={tr(lang, 'Kilométrage', 'Mileage')} v={kmTxt(v.mileage_km)} />
            <Spec l={tr(lang, 'Carburant', 'Fuel')} v={lbl(lang, 'fuel_type', v.fuel_type)} /><Spec l={tr(lang, 'Boîte', 'Transmission')} v={lbl(lang, 'transmission', v.transmission)} />
            <Spec l={tr(lang, 'Carrosserie', 'Body')} v={lbl(lang, 'body_type', v.body_type)} /><Spec l={tr(lang, 'Catégorie', 'Category')} v={nm(v.category, lang)} />
            <Spec l={tr(lang, 'Couleur', 'Colour')} v={v.colour} /><Spec l={tr(lang, 'Moteur', 'Engine')} v={v.engine_cc ? `${v.engine_cc} cc` : null} />
            <Spec l={tr(lang, 'Puissance', 'Power')} v={v.power_hp ? `${v.power_hp} ch` : null} /><Spec l={tr(lang, 'Places', 'Seats')} v={v.seats} />
            <Spec l={tr(lang, 'Portes', 'Doors')} v={v.doors} /><Spec l={tr(lang, 'Propriétaires', 'Owners')} v={v.previous_owners} />
            <Spec l={tr(lang, 'Garantie', 'Warranty')} v={v.warranty_months ? tr(lang, `${v.warranty_months} mois`, `${v.warranty_months} months`) : v.warranty_text} />
            <Spec l={tr(lang, "Carnet d'entretien", 'Service history')} v={yn(v.service_history)} /><Spec l={tr(lang, 'Accidents', 'Accidents')} v={v.accident_history} />
            <Spec l="VIN" v={v.vin_masked} />
          </View>
          {v.features.length ? <View testID="auto-features" style={{ gap: 6 }}><AppText weight="bold" size={17}>{tr(lang, 'Équipements', 'Features')}</AppText>
            <View style={styles.feats}>{v.features.map((f) => <View key={f.slug} style={styles.feat}><Check size={14} color={AUTO_COLOR} /><AppText size={13}>{nm(f, lang)}</AppText></View>)}</View></View> : null}
          {v.inspection_source !== 'none' ? <View style={styles.note} testID="auto-inspection"><ClipboardCheck size={18} color={AUTO_COLOR} /><AppText size={13} style={{ flex: 1 }}>{tr(lang, ...SOURCE[v.inspection_source])}</AppText></View> : null}
          {p ? <Touchable onPress={() => router.push(`/auto/dealer/${p.slug}` as any)} style={styles.partner} testID="auto-partner-link">
            <View style={styles.avatar}><AppText weight="bold" color="#fff">{p.display_name[0]}</AppText></View>
            <View style={{ flex: 1 }}><View style={styles.row}><AppText weight="semibold" numberOfLines={1}>{p.display_name}</AppText>{p.is_verified ? <BadgeCheck size={15} color={AUTO_COLOR} /> : null}</View>
              <AppText size={12} color={colors.textMuted}>{lbl(lang, 'kind', p.kind)} · {p.address_text}</AppText></View></Touchable> : null}
          {['active', 'changes_pending'].includes(v.status) ? <Button label={tr(lang, 'Réserver un essai', 'Book a test drive')} color={AUTO_COLOR} textColor="#fff" icon={<CalendarClock size={16} color="#fff" />} onPress={() => router.push(`/auto/test-drive?vehicle=${v.slug}` as any)} testID="auto-testdrive-btn" /> : null}
          <Button label={tr(lang, 'Échanger ma voiture contre celle-ci', 'Trade in my car for this one')} variant="secondary" onPress={() => router.push(`/auto/sell?kind=trade_in&vehicle=${v.slug}${p && !v.is_sample ? `&partner=${p.slug}` : ''}` as any)} testID="auto-tradein-link" />
          <View style={styles.note}><Info size={15} color={colors.textMuted} /><AppText size={12} color={colors.textMuted} style={{ flex: 1 }}>{tr(lang, "Vente conclue directement avec le vendeur. Ne versez jamais d'acompte avant d'avoir vu le véhicule.", 'The sale is completed with the seller. Never pay a deposit before seeing the vehicle.')}</AppText></View>
          {v.similar?.length ? <View style={{ gap: 10 }}><AppText weight="bold" size={17}>{tr(lang, 'Similaires', 'Similar vehicles')}</AppText>{v.similar.slice(0, 3).map((s) => <VehicleCard key={s.id} v={s} />)}</View> : null}
        </View>
      </ScrollView>
      <View style={styles.cta} testID="auto-cta-bar">
        {p?.phone ? <View style={{ flex: 1 }}><Button label={tr(lang, 'Appeler', 'Call')} variant="secondary" icon={<Phone size={16} color={colors.text} />} onPress={() => Linking.openURL(`tel:${p.phone}`)} testID="auto-call" /></View> : null}
        {p?.whatsapp ? <View style={{ flex: 1.3 }}><Button label="WhatsApp" color="#25D366" textColor="#fff" icon={<MessageCircle size={16} color="#fff" />} onPress={() => Linking.openURL(waUrl(p.whatsapp!, v, lang))} testID="auto-whatsapp" /></View> : null}
      </View>
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  counter: { position: 'absolute', right: 12, bottom: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.7)' },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.surface2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  spec: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  feats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  feat: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: hexA(AUTO_COLOR, 0.08) },
  partner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  avatar: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: AUTO_COLOR },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, padding: 16, paddingBottom: 28, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
