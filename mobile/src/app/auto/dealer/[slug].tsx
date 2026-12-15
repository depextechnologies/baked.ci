import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, Clock, MapPin, MessageCircle, Phone } from 'lucide-react-native';
import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AutoScreen, VehicleCard } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ErrorView, Skeleton, StateView } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { sizedUri } from '@/lib/img';
import { AUTO_COLOR, lbl, tr, type AutoCard, type AutoPartner } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { colors, radius, themed } from '@/theme';

export default function AutoDealer() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { lang } = useApp();
  const d = useFetch<AutoPartner & { vehicles: AutoCard[] }>(`/auto/dealers/${slug}`, [slug]);
  const p = d.data;
  return (
    <AutoScreen title={p?.display_name || 'bAUTO'} testID="auto-dealer">
      {d.error && !p ? <ErrorView onRetry={d.reload} /> : null}
      {!p && !d.error ? <Skeleton h={180} /> : null}
      {p ? <>
        <View style={styles.cover}>
          {p.cover ? <Image source={sizedUri(p.cover, 400)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View style={styles.shade} />
          <View style={{ padding: 16, marginTop: 'auto', gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><AppText weight="black" size={20} color="#fff" testID="auto-dealer-name" style={{ flexShrink: 1 }}>{p.display_name}</AppText>{p.is_verified ? <BadgeCheck size={20} color={AUTO_COLOR} /> : null}</View>
            <AppText size={12} color="rgba(255,255,255,0.8)">{lbl(lang, 'kind', p.kind)}{p.is_verified ? ` · ${tr(lang, 'Vérifié par BAKED', 'Verified by BAKED')}` : ''}</AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {p.phone ? <View style={{ flex: 1 }}><Button label={tr(lang, 'Appeler', 'Call')} variant="secondary" icon={<Phone size={16} color={colors.text} />} onPress={() => Linking.openURL(`tel:${p.phone}`)} testID="auto-dealer-call" /></View> : null}
          {p.whatsapp ? <View style={{ flex: 1 }}><Button label="WhatsApp" color="#25D366" textColor="#fff" icon={<MessageCircle size={16} color="#fff" />} onPress={() => Linking.openURL(`https://wa.me/${p.whatsapp!.replace(/\D/g, '')}?text=${encodeURIComponent(tr(lang, 'Bonjour, je vous contacte depuis bAUTO.', "Hello, I'm contacting you from bAUTO."))}`)} testID="auto-dealer-whatsapp" /></View> : null}
        </View>
        {(p as any).accepts_requests ? <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button label={tr(lang, 'Vendre via ce pro', 'Sell via this pro')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.push(`/auto/sell?partner=${p.slug}` as any)} testID="auto-dealer-sell" />
          <Button label={tr(lang, 'Reprise', 'Trade-in')} variant="secondary" onPress={() => router.push(`/auto/sell?kind=trade_in&partner=${p.slug}` as any)} testID="auto-dealer-tradein" />
          <Button label={tr(lang, 'Être rappelé', 'Callback')} variant="secondary" onPress={() => router.push(`/auto/sell?partner=${p.slug}&contact=callback` as any)} testID="auto-dealer-callback" />
        </View> : null}
        {p.bio_fr ? <AppText size={14} color={colors.textSoft}>{tr(lang, p.bio_fr, p.bio_en || p.bio_fr)}</AppText> : null}
        <View style={{ gap: 6 }}>
          {p.address_text ? <View style={styles.line}><MapPin size={15} color={colors.textMuted} /><AppText size={13}>{p.address_text}</AppText></View> : null}
          {p.business_hours ? <View style={styles.line}><Clock size={15} color={colors.textMuted} /><AppText size={13}>{p.business_hours}</AppText></View> : null}
        </View>
        <AppText weight="bold" size={17}>{tr(lang, `Véhicules en vente (${p.vehicles.length})`, `Vehicles for sale (${p.vehicles.length})`)}</AppText>
        {p.vehicles.length ? p.vehicles.map((v) => <VehicleCard key={v.id} v={v} />) : <StateView title={tr(lang, 'Aucun véhicule pour le moment', 'No vehicles right now')} testID="auto-dealer-no-vehicles" />}
      </> : null}
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  cover: { height: 170, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#111' },
  shade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
}));
