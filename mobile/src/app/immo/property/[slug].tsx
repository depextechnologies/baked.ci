import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, BadgeCheck, Bath, BedDouble, Check, ChevronRight, Mail, MapPin, MessageCircle, Phone, Ruler, Share2, Sofa } from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnquirySheet } from '@/components/immo/EnquirySheet';
import { ImmoMap } from '@/components/immo/ImmoMap';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { ErrorView, Skeleton } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { sizedUri } from '@/lib/img';
import { IMMO_COLOR, trackTap, catName, fmtPrice, pickTitle, tr, type ImmoProperty } from '@/lib/immo';
import { FavHeart } from '@/components/FavHeart';
import { useApp } from '@/state/AppContext';
import { colors, hexA, radius, themed } from '@/theme';

type Amenity = { slug: string; name_fr: string; name_en: string };

function Fact({ icon: I, label, value, testID }: { icon: any; label: string; value: string; testID: string }) {
  return (
    <View style={styles.fact} testID={testID}>
      <I size={18} color={IMMO_COLOR} />
      <AppText weight="bold" size={15}>{value}</AppText>
      <AppText size={11} color={colors.textMuted}>{label}</AppText>
    </View>
  );
}

export default function PropertyDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { lang } = useApp();
  const { width } = useWindowDimensions();
  const [idx, setIdx] = useState(0);
  const [enquire, setEnquire] = useState(false);
  const { data: p, error, reload } = useFetch<ImmoProperty>(`/immo/properties/${slug}`, [slug]);
  const am = useFetch<Amenity[]>('/immo/amenities', []);

  if (error) return <SafeAreaView style={styles.root}><ErrorView onRetry={reload} /></SafeAreaView>;
  if (!p) return <SafeAreaView style={[styles.root, { padding: 16, gap: 12 }]}><Skeleton h={300} r={radius.lg} /><Skeleton h={120} /></SafeAreaView>;

  const title = pickTitle(p, lang);
  const desc = (lang === 'en' && p.description_en) || p.description_fr;
  const names = new Map((am.data || []).map((a) => [a.slug, lang === 'en' ? a.name_en : a.name_fr]));
  const phone = p.agency?.phone?.replace(/\s/g, '');
  const waRaw = (p.agency?.whatsapp || p.agency?.phone || '').replace(/\D/g, '');
  const wa = waRaw.length === 10 ? `225${waRaw}` : waRaw;
  const msg = encodeURIComponent(tr(lang, `Bonjour, je suis intéressé(e) par « ${title} » (réf. ${p.reference}) vu sur BAKED.`, `Hello, I'm interested in "${title}" (ref. ${p.reference}) seen on BAKED.`));

  return (
    <View style={styles.root} testID="immo-detail-screen">
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <View>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} testID="immo-gallery"
            scrollEventThrottle={64} onScroll={(e) => setIdx(Math.round(e.nativeEvent.contentOffset.x / width))}>
            {(p.images.length ? p.images : [null]).map((src, i) => (
              <View key={i} style={{ width, height: 300, backgroundColor: colors.surface2 }}>
                {src ? <Image source={sizedUri(src, width)} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} /> : null}
              </View>
            ))}
          </ScrollView>
          <SafeAreaView edges={['top']} style={styles.overlay}>
            <Touchable testID="immo-detail-back" onPress={() => router.back()} style={styles.round}><ArrowLeft size={20} color="#fff" /></Touchable>
            <View style={{ flex: 1 }} />
            <FavHeart module="immo" id={p.id} size={18} dark testID="immo-detail-fav" style={{ marginRight: 8 }} />
            <Touchable testID="immo-detail-share" onPress={() => Share.share({ message: `${title} — ${fmtPrice(p, lang)}\n${process.env.EXPO_PUBLIC_WEB_ORIGIN || "https://baked.ci"}/immo/property/${p.slug}` })} style={styles.round}><Share2 size={18} color="#fff" /></Touchable>
          </SafeAreaView>
          {p.images.length > 1 ? <View style={styles.counter}><AppText size={12} color="#fff" testID="immo-gallery-count">{idx + 1}/{p.images.length}</AppText></View> : null}
        </View>

        <View style={styles.body}>
          <View style={styles.tags}>
            <View style={[styles.tag, { backgroundColor: IMMO_COLOR }]}><AppText weight="bold" size={11} color="#fff">{p.transaction_type === 'sale' ? tr(lang, 'À VENDRE', 'FOR SALE') : tr(lang, 'À LOUER', 'FOR RENT')}</AppText></View>
            {p.category ? <View style={[styles.tag, { backgroundColor: hexA(IMMO_COLOR, 0.14) }]}><AppText weight="bold" size={11} color={IMMO_COLOR}>{catName(p.category, lang).toUpperCase()}</AppText></View> : null}
            <AppText size={11} color={colors.textMuted} style={{ marginLeft: 'auto' }}>{tr(lang, 'Réf.', 'Ref.')} {p.reference}</AppText>
          </View>
          <AppText weight="black" size={26} color={IMMO_COLOR} testID="immo-detail-price">{fmtPrice(p, lang)}</AppText>
          {p.price_negotiable ? <AppText size={12} color={colors.textMuted}>{tr(lang, 'Prix négociable', 'Price negotiable')}</AppText> : null}
          <AppText weight="bold" size={20} style={{ marginTop: 6 }} testID="immo-detail-title">{title}</AppText>
          <View style={styles.row}><MapPin size={15} color={colors.textMuted} /><AppText size={14} color={colors.textMuted}>{p.address_text || p.location?.name}</AppText></View>

          <View style={styles.facts}>
            {p.bedrooms ? <Fact icon={BedDouble} label={tr(lang, 'Chambres', 'Bedrooms')} value={`${p.bedrooms}`} testID="immo-fact-bedrooms" /> : null}
            {p.bathrooms ? <Fact icon={Bath} label={tr(lang, 'Salles de bain', 'Bathrooms')} value={`${p.bathrooms}`} testID="immo-fact-bathrooms" /> : null}
            {p.area_m2 ? <Fact icon={Ruler} label={tr(lang, 'Surface', 'Floor area')} value={`${p.area_m2} m²`} testID="immo-fact-area" /> : null}
            {p.land_area_m2 ? <Fact icon={Ruler} label={tr(lang, 'Terrain', 'Land')} value={`${p.land_area_m2} m²`} testID="immo-fact-land" /> : null}
            {p.furnished != null ? <Fact icon={Sofa} label={tr(lang, 'Ameublement', 'Furnishing')} value={p.furnished ? tr(lang, 'Meublé', 'Furnished') : tr(lang, 'Vide', 'Unfurnished')} testID="immo-fact-furnished" /> : null}
          </View>

          {desc ? <><AppText weight="bold" size={17} style={styles.h}>{tr(lang, 'Description', 'Description')}</AppText><AppText size={14} color={colors.textSoft} style={{ lineHeight: 21 }} testID="immo-detail-desc">{desc}</AppText></> : null}

          {p.amenities?.length ? (
            <>
              <AppText weight="bold" size={17} style={styles.h}>{tr(lang, 'Équipements', 'Amenities')}</AppText>
              <View style={styles.amenities} testID="immo-detail-amenities">
                {p.amenities.map((a) => <View key={a} style={styles.amenity}><Check size={14} color={IMMO_COLOR} /><AppText size={13}>{names.get(a) || a}</AppText></View>)}
              </View>
            </>
          ) : null}

          <AppText weight="bold" size={17} style={styles.h}>{tr(lang, 'Localisation', 'Location')}</AppText>
          {!p.exact_location ? <AppText size={12} color={colors.textMuted} style={{ marginBottom: 8 }}>{tr(lang, 'Zone approximative — l’adresse exacte est communiquée par l’agence.', 'Approximate area — the agency shares the exact address.')}</AppText> : null}
          <ImmoMap items={[p]} height={200} single />

          {p.agency ? (
            <Touchable style={styles.agency} testID="immo-detail-agency" onPress={() => router.push(`/immo/agency/${p.agency!.slug}`)}>
              <View style={styles.avatar}><AppText weight="black" size={18} color="#fff">{p.agency.display_name.slice(0, 1)}</AppText></View>
              <View style={{ flex: 1 }}>
                <View style={styles.row}><AppText weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{p.agency.display_name}</AppText>{p.agency.is_verified ? <BadgeCheck size={16} color={IMMO_COLOR} /> : null}</View>
                <AppText size={12} color={colors.textMuted}>{p.agency.kind === 'broker' ? tr(lang, 'Agent immobilier', 'Broker') : tr(lang, 'Agence immobilière', 'Real-estate agency')}{p.agency.is_verified ? ` · ${tr(lang, 'Vérifié par BAKED', 'Verified by BAKED')}` : ''}</AppText>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </Touchable>
          ) : null}
          <AppText size={11} color={colors.textMuted} style={{ marginTop: 14, lineHeight: 16 }}>{tr(lang, 'BAKED met en relation clients et professionnels vérifiés. Ne versez jamais d’argent avant d’avoir visité le bien et vérifié les documents.', 'BAKED connects customers with verified professionals. Never pay before visiting the property and checking the documents.')}</AppText>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.cta}>
        {!p.is_sample ? <View style={{ flex: 1 }}><Button label={tr(lang, 'Message', 'Message')} variant="secondary" icon={<Mail size={16} color={colors.text} />} onPress={() => setEnquire(true)} testID="immo-cta-message" /></View> : null}
        {phone ? <View style={{ flex: 1 }}><Button label={tr(lang, 'Appeler', 'Call')} variant="secondary" icon={<Phone size={16} color={colors.text} />} onPress={() => { trackTap('call', { property: p.slug }); Linking.openURL(`tel:${phone}`); }} testID="immo-cta-call" /></View> : null}
        {wa ? <View style={{ flex: 1.2 }}><Button label="WhatsApp" color={IMMO_COLOR} textColor="#fff" icon={<MessageCircle size={16} color="#fff" />} onPress={() => { trackTap('whatsapp', { property: p.slug }); Linking.openURL(`https://wa.me/${wa}?text=${msg}`); }} testID="immo-cta-whatsapp" /></View> : null}
      </SafeAreaView>
      {enquire ? <EnquirySheet p={p} lang={lang} onClose={() => setEnquire(false)} /> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 6 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  counter: { position: 'absolute', right: 14, bottom: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' },
  body: { padding: 16, gap: 4 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  fact: { minWidth: '30%', flexGrow: 1, padding: 12, gap: 3, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  h: { marginTop: 22, marginBottom: 8 },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenity: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  agency: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: IMMO_COLOR, alignItems: 'center', justifyContent: 'center' },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border },
}));
