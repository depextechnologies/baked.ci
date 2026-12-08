import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, BadgeCheck, MessageCircle, Phone } from 'lucide-react-native';
import React from 'react';
import { FlatList, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';

import { PropertyCard } from '@/components/immo/PropertyCard';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { ErrorView, Skeleton } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { sizedUri } from '@/lib/img';
import { IMMO_COLOR, tr, type ImmoAgency, type ImmoProperty } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors, radius, themed } from '@/theme';

type AgencyDetail = ImmoAgency & { address_text?: string | null; is_sample?: boolean; properties: ImmoProperty[] };

function Header({ a, lang }: { a: AgencyDetail; lang: string }) {
  const bio = (lang === 'en' && a.bio_en) || a.bio_fr;
  const waRaw = (a.whatsapp || a.phone || '').replace(/\D/g, '');
  const wa = waRaw.length === 10 ? `225${waRaw}` : waRaw;
  return (
    <View style={styles.head}>
      <View style={styles.row}>
        <View style={styles.logo}>{a.logo ? <Image source={sizedUri(a.logo, 72)} style={StyleSheet.absoluteFill} contentFit="cover" /> : <AppText weight="black" size={24} color="#fff">{a.display_name.slice(0, 1)}</AppText>}</View>
        <View style={{ flex: 1 }}>
          <View style={styles.row}><AppText weight="black" size={20} numberOfLines={2} style={{ flexShrink: 1 }} testID="immo-agency-name">{a.display_name}</AppText>{a.is_verified ? <BadgeCheck size={18} color={IMMO_COLOR} /> : null}</View>
          <AppText size={12} color={colors.textMuted}>{a.kind === 'broker' ? tr(lang, 'Agent immobilier', 'Broker') : tr(lang, 'Agence immobilière', 'Real-estate agency')}{a.address_text ? ` · ${a.address_text}` : ''}</AppText>
          {a.is_sample ? <View style={styles.sample}><AppText weight="bold" size={10} color="#000">{tr(lang, 'EXEMPLE', 'SAMPLE')}</AppText></View> : null}
        </View>
      </View>
      {bio ? <AppText size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>{bio}</AppText> : null}
      <View style={styles.row}>
        {a.phone ? <View style={{ flex: 1 }}><Button label={tr(lang, 'Appeler', 'Call')} variant="secondary" icon={<Phone size={16} color={colors.text} />} onPress={() => Linking.openURL(`tel:${a.phone?.replace(/\s/g, '')}`)} testID="immo-agency-call" /></View> : null}
        {wa ? <View style={{ flex: 1 }}><Button label="WhatsApp" color="#25D366" textColor="#fff" icon={<MessageCircle size={16} color="#fff" />} onPress={() => Linking.openURL(`https://wa.me/${wa}`)} testID="immo-agency-whatsapp" /></View> : null}
      </View>
      <AppText weight="bold" size={17} style={{ marginTop: 8 }}>{tr(lang, `Annonces (${a.properties.length})`, `Listings (${a.properties.length})`)}</AppText>
    </View>
  );
}

export default function AgencyScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { lang } = useApp();
  const { data, error, reload } = useFetch<AgencyDetail>(`/immo/agencies/${slug}`, [slug]);
  return (
    <SafeAreaView style={styles.root} edges={['top']} testID="immo-agency-screen">
      <View style={styles.bar}>
        <Touchable onPress={() => router.back()} testID="immo-agency-back" style={styles.back}><ArrowLeft size={20} color={colors.text} /></Touchable>
        <AppText weight="bold" size={16}>{tr(lang, 'Agence', 'Agency')}</AppText>
      </View>
      {error ? <ErrorView onRetry={reload} /> : !data ? <View style={{ padding: 16, gap: 12 }}><Skeleton h={160} r={radius.lg} /><Skeleton h={240} r={radius.lg} /></View> : (
        <FlatList
          data={data.properties}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={<Header a={data} lang={lang} />}
          renderItem={({ item }) => <View style={{ paddingHorizontal: 16, marginBottom: 14 }}><PropertyCard p={item} testID={`immo-agency-prop-${item.reference}`} /></View>}
          ListEmptyComponent={<AppText color={colors.textMuted} style={{ textAlign: 'center', padding: 24 }} testID="immo-agency-empty">{tr(lang, 'Aucune annonce en ligne pour le moment.', 'No live listings yet.')}</AppText>}
          contentContainerStyle={{ paddingBottom: 40 }}
          initialNumToRender={4}
          windowSize={5}
        />
      )}
    </SafeAreaView>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  head: { padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 64, height: 64, borderRadius: 18, overflow: 'hidden', backgroundColor: IMMO_COLOR, alignItems: 'center', justifyContent: 'center' },
  sample: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#FBBF24' },
}));
