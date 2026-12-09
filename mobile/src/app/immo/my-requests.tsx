import { router } from 'expo-router';
import { Home } from 'lucide-react-native';
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { ImmoScreen } from '@/components/immo/ImmoScreen';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { ErrorView, Skeleton } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { sizedUri } from '@/lib/img';
import { IMMO_COLOR, tr } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { colors, hexA, radius, themed } from '@/theme';

type Lead = { id: string; reference: string; status: string; transaction_type: string; images: string[]; created_at: string;
  category?: { name_fr: string; name_en: string } | null; location?: { name: string } | null; agency?: { slug: string; display_name: string; phone?: string | null } | null };

const ST: Record<string, [string, string, string]> = {
  new: ['Reçue', 'Received', '#0EA5E9'], assigned: ['Confiée à un partenaire', 'Assigned to a partner', IMMO_COLOR], in_progress: ['En cours', 'In progress', '#F59E0B'],
  listed: ['Annonce publiée', 'Listed', '#10B981'], closed: ['Clôturée', 'Closed', '#71717A'], rejected: ['Non retenue', 'Declined', '#EF4444'],
};

function List() {
  const { lang } = useApp();
  const { data, error, reload } = useFetch<Lead[]>('/immo/owner-leads/mine', []);
  if (error) return <ErrorView onRetry={reload} />;
  if (!data) return <Skeleton h={100} r={radius.lg} />;
  if (!data.length) return <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }} testID="immo-requests-empty"><Home size={28} color={colors.textMuted} /><AppText color={colors.textMuted}>{tr(lang, 'Aucune demande pour le moment.', 'No requests yet.')}</AppText></View>;
  return <>{data.map((x) => {
    const [fr, en, c] = ST[x.status] || ST.new;
    return (
      <View key={x.id} style={styles.card} testID={`immo-request-${x.reference}`}>
        <View style={styles.img}>{x.images[0] ? <Image source={sizedUri(x.images[0], 90)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <AppText weight="bold">{x.reference}</AppText>
            <View style={[styles.badge, { backgroundColor: hexA(c, 0.15) }]}><AppText size={11} weight="semibold" color={c} testID={`immo-request-status-${x.reference}`}>{tr(lang, fr, en)}</AppText></View>
          </View>
          <AppText size={12} color={colors.textMuted}>{x.transaction_type === 'rent' ? tr(lang, 'À louer', 'For rent') : tr(lang, 'À vendre', 'For sale')} · {lang === 'en' ? x.category?.name_en : x.category?.name_fr} · {x.location?.name}</AppText>
          {x.agency ? <Touchable onPress={() => router.push(`/immo/agency/${x.agency!.slug}`)}><AppText size={13} color={IMMO_COLOR} weight="semibold">{tr(lang, 'Partenaire : ', 'Partner: ')}{x.agency.display_name}</AppText></Touchable> : null}
        </View>
      </View>
    );
  })}</>;
}

export default function MyRequests() {
  const { lang } = useApp();
  const { isAuthed } = useSession();
  return (
    <ImmoScreen title={tr(lang, 'Mes biens confiés', 'My property requests')} testID="immo-my-requests">
      {isAuthed ? <List /> : <Button label={tr(lang, 'Se connecter', 'Sign in')} color={IMMO_COLOR} textColor="#fff" onPress={() => router.push('/login?redirect=/immo/my-requests' as any)} testID="immo-requests-login" />}
      <Button label={tr(lang, '+ Nouvelle demande', '+ New request')} variant="secondary" onPress={() => router.push('/immo/owner-submit')} testID="immo-requests-new" />
    </ImmoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  img: { width: 78, height: 68, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.bg },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
}));
