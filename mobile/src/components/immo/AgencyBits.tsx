import { Image } from 'expo-image';
import { router } from 'expo-router';
import { BadgeCheck, CalendarDays, Mail, MapPin, MessageCircle, Phone, Star } from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { EnquirySheet } from '@/components/immo/EnquirySheet';
import { AppText } from '@/components/ui/AppText';
import { Touchable } from '@/components/ui/Button';
import { sizedUri } from '@/lib/img';
import { IMMO_COLOR, trackTap, tr, type ImmoAgency } from '@/lib/immo';
import { colors, radius, themed } from '@/theme';

export const waNum = (a: ImmoAgency) => { const d = (a.whatsapp || a.phone || '').replace(/\D/g, ''); return d.length === 10 ? `225${d}` : d; };

export function Rating({ a, lang }: { a: ImmoAgency; lang: string }) {
  if (!a.review_count) return <AppText size={12} color={colors.textMuted} testID="immo-rating-none">{tr(lang, "Pas encore d'avis", 'No reviews yet')}</AppText>;
  return <View style={styles.row} testID="immo-rating"><Star size={13} color="#FBBF24" fill="#FBBF24" /><AppText size={12} weight="bold">{a.rating}</AppText><AppText size={12} color={colors.textMuted}>({a.review_count})</AppText></View>;
}

export function AgencyLogo({ a, size = 52 }: { a: ImmoAgency; size?: number }) {
  return <View style={[styles.logo, { width: size, height: size }]}>{a.logo ? <Image source={sizedUri(a.logo, size)} style={StyleSheet.absoluteFill} contentFit="cover" /> : <AppText weight="black" size={size / 2.4} color="#fff">{a.display_name.slice(0, 1)}</AppText>}</View>;
}

const Act = ({ icon: I, label, onPress, testID, solid }: { icon: any; label: string; onPress: () => void; testID: string; solid?: string }) => (
  <Touchable onPress={onPress} testID={testID} style={[styles.act, solid ? { backgroundColor: solid, borderColor: solid } : null]}>
    <I size={14} color={solid ? '#fff' : colors.text} /><AppText size={12} weight="semibold" color={solid ? '#fff' : colors.text}>{label}</AppText>
  </Touchable>
);

export function AgencyActions({ a, lang }: { a: ImmoAgency; lang: string }) {
  const [sheet, setSheet] = useState<null | 'msg' | 'rdv'>(null);
  const wa = waNum(a);
  return (
    <View style={styles.acts}>
      {a.phone ? <Act icon={Phone} label={tr(lang, 'Appeler', 'Call')} testID={`immo-agency-call-${a.slug}`} onPress={() => { trackTap('call', { agency: a.slug }); Linking.openURL(`tel:${a.phone?.replace(/\s/g, '')}`); }} /> : null}
      {wa ? <Act icon={MessageCircle} label="WhatsApp" solid="#25D366" testID={`immo-agency-wa-${a.slug}`} onPress={() => { trackTap('whatsapp', { agency: a.slug }); Linking.openURL(`https://wa.me/${wa}`); }} /> : null}
      {!a.is_sample ? <Act icon={Mail} label={tr(lang, 'Message', 'Message')} testID={`immo-agency-msg-${a.slug}`} onPress={() => setSheet('msg')} /> : null}
      {!a.is_sample ? <Act icon={CalendarDays} label={tr(lang, 'Rendez-vous', 'Appointment')} solid={IMMO_COLOR} testID={`immo-agency-rdv-${a.slug}`} onPress={() => setSheet('rdv')} /> : null}
      {sheet ? <EnquirySheet agency={a} visitFirst={sheet === 'rdv'} lang={lang} onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

export function AgencyCard({ a, lang }: { a: ImmoAgency; lang: string }) {
  return (
    <View style={styles.card} testID={`immo-agency-card-${a.slug}`}>
      <Touchable onPress={() => router.push(`/immo/agency/${a.slug}`)} style={[styles.row, { gap: 12 }]} scale={0.99}>
        <AgencyLogo a={a} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={styles.row}><AppText weight="bold" size={15} numberOfLines={2} style={{ flexShrink: 1 }}>{a.display_name}</AppText>{a.is_verified ? <BadgeCheck size={15} color={IMMO_COLOR} /> : null}</View>
          <View style={[styles.row, { flexWrap: 'wrap' }]}><AppText size={12} color={colors.textMuted}>{a.kind === 'broker' ? tr(lang, 'Courtier', 'Broker') : tr(lang, 'Agence', 'Agency')} · {a.active_listings ?? 0} {tr(lang, 'annonce(s)', 'listing(s)')} · </AppText><Rating a={a} lang={lang} /></View>
          {a.service_areas?.length ? <View style={styles.row}><MapPin size={11} color={colors.textMuted} /><AppText size={11} color={colors.textMuted} numberOfLines={1} style={{ flexShrink: 1 }}>{a.service_areas.map((s) => s.name).join(', ')}</AppText></View> : null}
          {a.is_sample ? <View style={styles.sample}><AppText weight="bold" size={10} color="#000">{tr(lang, 'EXEMPLE', 'SAMPLE')}</AppText></View> : null}
        </View>
      </Touchable>
      <AgencyActions a={a} lang={lang} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  logo: { borderRadius: 16, overflow: 'hidden', backgroundColor: IMMO_COLOR, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 14, gap: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  sample: { alignSelf: 'flex-start', marginTop: 2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#FBBF24' },
}));
