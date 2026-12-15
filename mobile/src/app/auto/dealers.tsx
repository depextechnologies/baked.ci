import { router } from 'expo-router';
import { BadgeCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AutoScreen } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Touchable } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ErrorView, Skeleton, StateView } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { AUTO_CHIP as AUTO_COLOR, autoQuery, lbl, tr, type AutoPartner } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { colors, radius, themed } from '@/theme';

export function PartnerRow({ p }: { p: AutoPartner }) {
  const { lang } = useApp();
  return (
    <Touchable onPress={() => router.push(`/auto/dealer/${p.slug}` as any)} testID={`auto-dealer-${p.slug}`} style={styles.row} scale={0.98}>
      <View style={styles.avatar}><AppText weight="bold" size={18} color="#fff">{p.display_name[0]}</AppText></View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><AppText weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{p.display_name}</AppText>{p.is_verified ? <BadgeCheck size={15} color={AUTO_COLOR} /> : null}</View>
        <AppText size={12} color={colors.textMuted}>{lbl(lang, 'kind', p.kind)} · {p.address_text}</AppText>
        {p.active_listings != null ? <AppText size={12} weight="semibold" color={AUTO_COLOR}>{tr(lang, `${p.active_listings} véhicule(s) en vente`, `${p.active_listings} vehicle(s) for sale`)}</AppText> : null}
      </View>
    </Touchable>
  );
}

export default function AutoDealers() {
  const { lang } = useApp();
  const [f, setF] = useState<Record<string, string>>({});
  const d = useFetch<AutoPartner[]>(`/auto/dealers?${autoQuery(f)}`, [autoQuery(f)]);
  const set = (k: string, v: string) => setF((c) => { const n = { ...c, [k]: v }; if (!v || c[k] === v) delete n[k]; return n; });
  return (
    <AutoScreen title={tr(lang, 'Concessionnaires et courtiers', 'Dealers and brokers')} testID="auto-dealers">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label={tr(lang, 'Concessionnaires', 'Dealerships')} on={f.kind === 'dealer'} color={AUTO_COLOR} onPress={() => set('kind', 'dealer')} testID="auto-dealers-kind-dealer" />
        <Chip label={tr(lang, 'Courtiers', 'Brokers')} on={f.kind === 'broker'} color={AUTO_COLOR} onPress={() => set('kind', 'broker')} testID="auto-dealers-kind-broker" />
        <Chip label={tr(lang, 'Neuf', 'New')} on={f.specialization === 'new'} color={AUTO_COLOR} onPress={() => set('specialization', 'new')} testID="auto-dealers-spec-new" />
        <Chip label={tr(lang, 'Occasion', 'Used')} on={f.specialization === 'used'} color={AUTO_COLOR} onPress={() => set('specialization', 'used')} testID="auto-dealers-spec-used" />
        <Chip label={tr(lang, 'Vérifiés', 'Verified')} on={f.verified === 'true'} color={AUTO_COLOR} onPress={() => set('verified', 'true')} testID="auto-dealers-verified" />
      </ScrollView>
      {d.error && !d.data ? <ErrorView onRetry={d.reload} /> : null}
      {!d.data && !d.error ? <><Skeleton h={80} /><Skeleton h={80} /></> : null}
      {d.data?.map((p) => <PartnerRow key={p.slug} p={p} />)}
      {d.data && !d.data.length ? <StateView title={tr(lang, 'Aucun professionnel', 'No professionals')} body={tr(lang, 'Modifiez les filtres.', 'Change the filters.')} testID="auto-dealers-empty" /> : null}
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  avatar: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: AUTO_COLOR },
}));
