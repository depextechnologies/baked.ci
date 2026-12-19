import { router, useLocalSearchParams } from 'expo-router';
import { CalendarCheck, Check } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AutoScreen } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Skeleton } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/lib/api';
import { AUTO_CHIP, AUTO_COLOR, tr, type AutoDetail } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { colors, fonts, radius, themed } from '@/theme';

const SLOTS = Array.from({ length: 22 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const DAYS = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i + 1); return d; });
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function TestDriveScreen() {
  const { vehicle } = useLocalSearchParams<{ vehicle: string }>();
  const { lang } = useApp();
  const { customer, isAuthed } = useSession();
  const v = useFetch<AutoDetail>(vehicle ? `/auto/vehicles/${vehicle}` : null, [vehicle]);
  const [date, setDate] = useState(iso(DAYS[0]));
  const [time, setTime] = useState('10:00');
  const [f, setF] = useState({ name: customer?.name || '', phone: customer?.phone || '', note: '' });
  const [licence, setLicence] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const title = tr(lang, 'Réserver un essai', 'Book a test drive');

  if (!isAuthed) return (
    <AutoScreen title={title} testID="td-login">
      <AppText color={colors.textMuted}>{tr(lang, 'Connectez-vous pour réserver un essai et le suivre dans votre Activité.', 'Sign in to book a test drive and follow it in your Activity.')}</AppText>
      <Button label={tr(lang, 'Se connecter', 'Sign in')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.push(`/login?redirect=${encodeURIComponent(`/auto/test-drive?vehicle=${vehicle}`)}` as any)} testID="td-login-btn" />
    </AutoScreen>
  );
  if (done) return (
    <AutoScreen title={tr(lang, 'Demande envoyée', 'Request sent')} testID="td-success">
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 30 }}>
        <CalendarCheck size={56} color={AUTO_COLOR} />
        <AppText weight="black" size={22} testID="td-reference">{done}</AppText>
        <AppText size={14} color={colors.textMuted} style={{ textAlign: 'center' }}>{tr(lang, 'Le vendeur va confirmer votre créneau. Vous recevrez un SMS.', 'The seller will confirm your slot. You will get an SMS.')}</AppText>
        <Button label={tr(lang, 'Suivre mes essais', 'Track my test drives')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.replace('/auto/my-requests' as any)} testID="td-track" />
      </View>
    </AutoScreen>
  );
  if (!v.data) return <AutoScreen title={title} testID="td-screen"><Skeleton h={80} /><Skeleton h={200} /></AutoScreen>;

  const submit = async () => {
    setErr('');
    if (f.name.trim().length < 2 || f.phone.replace(/\D/g, '').length < 8) return setErr(tr(lang, 'Indiquez votre nom et votre téléphone.', 'Enter your name and phone.'));
    setBusy(true);
    try {
      const r = await api<{ reference: string }>('/auto/test-drives', { method: 'POST', body: { vehicle_slug: vehicle, date, time, name: f.name, phone: f.phone, note: f.note || null, has_licence: licence, source: 'app' } });
      setDone(r.reference);
    } catch (e) { setErr((e as any)?.message || tr(lang, 'Envoi impossible.', 'Could not send.')); } finally { setBusy(false); }
  };
  const p = v.data.partner;
  return (
    <AutoScreen title={title} testID="td-screen">
      <View style={styles.hint}><AppText weight="bold">{v.data.title}</AppText>{p ? <AppText size={12} color={colors.textMuted}>{p.display_name}{p.address_text ? ` · ${p.address_text}` : ''}</AppText> : null}</View>
      <AppText size={11} weight="bold" color={colors.textMuted} style={styles.label}>{tr(lang, 'JOUR', 'DAY')}</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {DAYS.map((d) => <Chip key={iso(d)} label={d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} on={date === iso(d)} onPress={() => setDate(iso(d))} color={AUTO_CHIP} testID={`td-day-${iso(d)}`} />)}
      </ScrollView>
      <AppText size={11} weight="bold" color={colors.textMuted} style={styles.label}>{tr(lang, 'HEURE', 'TIME')}</AppText>
      <View style={styles.row}>{SLOTS.map((s) => <Chip key={s} label={s} on={time === s} onPress={() => setTime(s)} color={AUTO_CHIP} testID={`td-time-${s.replace(':', '')}`} />)}</View>
      <AppText size={11} weight="bold" color={colors.textMuted} style={styles.label}>{tr(lang, 'VOS COORDONNÉES', 'YOUR DETAILS')}</AppText>
      <TextInput value={f.name} onChangeText={(x) => setF((c) => ({ ...c, name: x }))} placeholder={tr(lang, 'Nom complet', 'Full name')} placeholderTextColor={colors.textMuted} style={styles.input} testID="td-name" />
      <TextInput value={f.phone} onChangeText={(x) => setF((c) => ({ ...c, phone: x }))} keyboardType="phone-pad" placeholder={tr(lang, 'Téléphone', 'Phone')} placeholderTextColor={colors.textMuted} style={styles.input} testID="td-phone" />
      <TextInput value={f.note} onChangeText={(x) => setF((c) => ({ ...c, note: x }))} multiline placeholder={tr(lang, 'Message au vendeur (facultatif)', 'Message to the seller (optional)')} placeholderTextColor={colors.textMuted} style={[styles.input, { height: 90, textAlignVertical: 'top', paddingTop: 12 }]} testID="td-note" />
      <Touchable onPress={() => setLicence((x) => !x)} style={styles.check} testID="td-licence">
        <View style={[styles.box, licence && { backgroundColor: AUTO_COLOR, borderColor: AUTO_COLOR }]}>{licence ? <Check size={14} color="#fff" /> : null}</View>
        <AppText size={13} style={{ flex: 1 }}>{tr(lang, "J'ai un permis de conduire valide et je l'apporterai.", 'I hold a valid driving licence and will bring it.')}</AppText>
      </Touchable>
      {err ? <AppText size={13} color={colors.danger} testID="td-error">{err}</AppText> : null}
      <Button label={tr(lang, "Demander l'essai", 'Request test drive')} color={AUTO_COLOR} textColor="#fff" loading={busy} disabled={!licence} onPress={submit} testID="td-submit" />
      <AppText size={11} color={colors.textMuted}>{tr(lang, 'Le vendeur confirme ou propose un autre créneau. Aucun paiement via BAKED.', 'The seller confirms or suggests another slot. No payment through BAKED.')}</AppText>
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, color: colors.text, fontFamily: fonts.regular, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  label: { letterSpacing: 1, marginTop: 6 },
  hint: { padding: 12, gap: 2, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
}));
