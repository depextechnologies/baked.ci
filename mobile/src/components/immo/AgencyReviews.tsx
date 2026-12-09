import { router } from 'expo-router';
import { Star } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { useFetch } from '@/hooks/useFetch';
import { ApiError, api } from '@/lib/api';
import { IMMO_COLOR, tr, type ImmoAgency } from '@/lib/immo';
import { useSession } from '@/state/SessionContext';
import { colors, fonts, radius, themed } from '@/theme';

type Review = { id: string; customer_name: string; rating: number; comment?: string | null; created_at: string };

export function AgencyReviews({ a, lang, onChanged }: { a: ImmoAgency; lang: string; onChanged: () => void }) {
  const { isAuthed } = useSession();
  const { data, reload } = useFetch<Review[]>(`/immo/agencies/${a.slug}/reviews`, [a.slug]);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const submit = async () => {
    setBusy(true); setMsg('');
    try { await api(`/immo/agencies/${a.slug}/reviews`, { method: 'POST', body: { rating, comment } }); setMsg(tr(lang, 'Merci pour votre avis !', 'Thanks for your review!')); setComment(''); reload(); onChanged(); }
    catch (e) { setMsg(e instanceof ApiError && e.status === 409 ? tr(lang, "Les agences d'exemple ne peuvent pas être notées.", "Sample agencies can't be reviewed.") : tr(lang, 'Envoi impossible, réessayez.', 'Could not send, try again.')); }
    finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 8 }} testID="immo-reviews">
      <AppText weight="bold" size={17}>{tr(lang, 'Avis clients', 'Customer reviews')}</AppText>
      {a.is_sample ? <AppText size={13} color={colors.textMuted} testID="immo-review-sample">{tr(lang, "Agence d'exemple : les avis sont désactivés.", 'Sample agency: reviews are disabled.')}</AppText> : isAuthed ? (
        <View style={styles.box} testID="immo-review-form">
          <View style={{ flexDirection: 'row', gap: 6 }}>{[1, 2, 3, 4, 5].map((n) => <Touchable key={n} onPress={() => setRating(n)} testID={`immo-review-star-${n}`} hitSlop={4}><Star size={26} color="#FBBF24" fill={n <= rating ? '#FBBF24' : 'transparent'} /></Touchable>)}</View>
          <TextInput value={comment} onChangeText={setComment} placeholder={tr(lang, 'Votre expérience (facultatif)', 'Your experience (optional)')} placeholderTextColor={colors.textMuted} multiline style={styles.input} testID="immo-review-comment" />
          <Button label={tr(lang, 'Publier mon avis', 'Post my review')} color={IMMO_COLOR} textColor="#fff" disabled={!rating} loading={busy} onPress={submit} testID="immo-review-submit" />
          {msg ? <AppText size={12} color={colors.textMuted} testID="immo-review-msg">{msg}</AppText> : null}
        </View>
      ) : <Touchable onPress={() => router.push(`/login?redirect=/immo/agency/${a.slug}` as any)} testID="immo-review-login"><AppText size={13} color={IMMO_COLOR} weight="semibold">{tr(lang, 'Connectez-vous pour laisser un avis', 'Sign in to leave a review')}</AppText></Touchable>}
      {(data || []).map((r) => (
        <View key={r.id} style={styles.box} testID={`immo-review-${r.id}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><AppText weight="bold" size={13}>{r.customer_name}</AppText><AppText size={12} color="#FBBF24">{'★'.repeat(r.rating)}</AppText></View>
          {r.comment ? <AppText size={13} color={colors.textSoft}>{r.comment}</AppText> : null}
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  box: { gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  input: { minHeight: 64, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingTop: 10, color: colors.text, fontFamily: fonts.regular, fontSize: 14, textAlignVertical: 'top' },
}));
