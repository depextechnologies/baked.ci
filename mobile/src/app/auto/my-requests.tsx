import { router } from 'expo-router';
import { CalendarClock, Car } from 'lucide-react-native';
import { Image } from 'expo-image';
import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AutoScreen } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { ErrorView, Skeleton } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { AUTO_COLOR, fcfa, notify, tr } from '@/lib/auto';
import { api } from '@/lib/api';
import { sizedUri } from '@/lib/img';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { colors, hexA, radius, themed } from '@/theme';

type Lead = { id: string; reference: string; status: string; kind: string; route: string; vehicle: string; year: number; images: string[]; offer_amount?: number | null;
  location?: { name: string } | null; partner?: { slug: string; display_name: string; phone?: string | null } | null };

const ST: Record<string, [string, string, string]> = {
  new: ['Reçue par BAKED', 'Received by BAKED', '#0EA5E9'], assigned: ['Transmise à un pro', 'Passed to a pro', AUTO_COLOR], in_progress: ['En cours', 'In progress', '#F59E0B'],
  offer_made: ['Offre reçue', 'Offer received', '#10B981'], listed: ['Mise en vente', 'Listed', '#10B981'], closed: ['Clôturée', 'Closed', '#71717A'], rejected: ['Non retenue', 'Declined', '#EF4444'], cancelled: ['Annulée', 'Cancelled', '#71717A'],
};

type Drive = { id: string; reference: string; status: string; requested_date: string; requested_time: string; scheduled_date?: string | null; scheduled_time?: string | null;
  vehicle?: { slug: string; title: string; image?: string | null } | null; partner?: { slug: string; display_name: string; phone?: string | null } | null };
const TD: Record<string, [string, string, string]> = {
  requested: ['Demande envoyée', 'Requested', '#0EA5E9'], confirmed: ['Confirmé', 'Confirmed', '#10B981'], completed: ['Effectué', 'Completed', '#71717A'], declined: ['Indisponible', 'Declined', '#EF4444'], cancelled: ['Annulé', 'Cancelled', '#71717A'],
};

function Drives() {
  const { lang } = useApp();
  const { data, error, reload } = useFetch<Drive[]>('/auto/test-drives/mine', []);
  if (error) return <ErrorView onRetry={reload} />;
  if (!data) return <Skeleton h={90} r={radius.lg} />;
  const cancel = (x: Drive) => notify(tr(lang, 'Annuler cet essai ?', 'Cancel this test drive?'), undefined, { label: tr(lang, 'Annuler l\'essai', 'Cancel test drive'), onPress: () => api(`/auto/test-drives/${x.id}/cancel`, { method: 'POST' }).then(reload).catch(() => {}) });
  return <View style={{ gap: 10 }} testID="my-test-drives">
    <AppText weight="bold" size={17}>{tr(lang, 'Mes essais', 'My test drives')}</AppText>
    {!data.length ? <AppText size={13} color={colors.textMuted} testID="td-empty">{tr(lang, "Aucun essai réservé. Réservez-en un depuis la fiche d'un véhicule.", 'No test drives yet. Book one from any vehicle page.')}</AppText> : data.map((x) => {
      const [fr, en, c] = TD[x.status] || TD.requested;
      const day = new Date(`${x.scheduled_date || x.requested_date}T12:00:00`).toLocaleDateString(lang === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
      return (
        <View key={x.id} style={styles.card} testID={`td-card-${x.reference}`}>
          <View style={styles.img}>{x.vehicle?.image ? <Image source={sizedUri(x.vehicle.image, 90)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <AppText weight="bold">{x.reference}</AppText>
              <View style={[styles.badge, { backgroundColor: hexA(c, 0.15) }]}><AppText size={11} weight="semibold" color={c} testID={`td-status-${x.reference}`}>{tr(lang, fr, en)}</AppText></View>
            </View>
            {x.vehicle ? <Touchable onPress={() => router.push(`/auto/vehicle/${x.vehicle!.slug}` as any)}><AppText size={13} numberOfLines={1}>{x.vehicle.title}</AppText></Touchable> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><CalendarClock size={13} color={x.status === 'confirmed' ? AUTO_COLOR : colors.textMuted} /><AppText size={13} weight="semibold" color={x.status === 'confirmed' ? AUTO_COLOR : colors.text} testID={`td-when-${x.reference}`}>{day} · {x.scheduled_time || x.requested_time}</AppText></View>
            {x.partner ? <Touchable onPress={() => x.partner?.phone && Linking.openURL(`tel:${x.partner.phone}`)}><AppText size={12} color={colors.textMuted}>{x.partner.display_name}{x.partner.phone ? ` · ${x.partner.phone}` : ''}</AppText></Touchable> : null}
            {['requested', 'confirmed'].includes(x.status) ? <Touchable onPress={() => cancel(x)} testID={`td-cancel-${x.reference}`}><AppText size={12} color={colors.textMuted} style={{ textDecorationLine: 'underline' }}>{tr(lang, 'Annuler', 'Cancel')}</AppText></Touchable> : null}
          </View>
        </View>
      );
    })}
  </View>;
}

function List() {
  const { lang } = useApp();
  const { data, error, reload } = useFetch<Lead[]>('/auto/owner-leads/mine', []);
  if (error) return <ErrorView onRetry={reload} />;
  if (!data) return <Skeleton h={100} r={radius.lg} />;
  if (!data.length) return <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }} testID="auto-requests-empty"><Car size={28} color={colors.textMuted} /><AppText color={colors.textMuted}>{tr(lang, 'Aucune demande pour le moment.', 'No requests yet.')}</AppText></View>;
  return <>{data.map((x) => {
    const [fr, en, c] = ST[x.status] || ST.new;
    return (
      <View key={x.id} style={styles.card} testID={`auto-request-${x.reference}`}>
        <View style={styles.img}>{x.images[0] ? <Image source={sizedUri(x.images[0], 90)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <AppText weight="bold">{x.reference}</AppText>
            <View style={[styles.badge, { backgroundColor: hexA(c, 0.15) }]}><AppText size={11} weight="semibold" color={c} testID={`auto-request-status-${x.reference}`}>{tr(lang, fr, en)}</AppText></View>
          </View>
          <AppText size={12} color={colors.textMuted}>{x.kind === 'trade_in' ? tr(lang, 'Reprise', 'Trade-in') : tr(lang, 'Vente', 'Sale')} · {x.vehicle} {x.year} · {x.location?.name}</AppText>
          {x.offer_amount ? <AppText size={13} weight="bold" color={AUTO_COLOR}>{tr(lang, 'Offre : ', 'Offer: ')}{fcfa(x.offer_amount)}</AppText> : null}
          {x.partner ? <Touchable onPress={() => router.push(`/auto/dealer/${x.partner!.slug}` as any)}><AppText size={13} color={AUTO_COLOR} weight="semibold">{tr(lang, 'Professionnel : ', 'Professional: ')}{x.partner.display_name}</AppText></Touchable> : null}
          {x.partner?.phone ? <Touchable onPress={() => Linking.openURL(`tel:${x.partner!.phone}`)}><AppText size={12} color={colors.textMuted}>{x.partner.phone}</AppText></Touchable> : null}
        </View>
      </View>
    );
  })}</>;
}

export default function MyVehicleRequests() {
  const { lang } = useApp();
  const { isAuthed } = useSession();
  return (
    <AutoScreen title={tr(lang, 'Mes demandes bAUTO', 'My bAUTO requests')} testID="auto-my-requests">
      {isAuthed ? <Drives /> : null}
      {isAuthed ? <AppText weight="bold" size={17}>{tr(lang, 'Ventes & reprises', 'Sell & trade-in')}</AppText> : null}
      {isAuthed ? <List /> : <Button label={tr(lang, 'Se connecter', 'Sign in')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.push('/login?redirect=/auto/my-requests' as any)} testID="auto-requests-login" />}
      <Button label={tr(lang, '+ Nouvelle demande', '+ New request')} variant="secondary" onPress={() => router.push('/auto/sell' as any)} testID="auto-requests-new" />
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  img: { width: 78, height: 68, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.bg },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
}));
