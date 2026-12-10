import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { CheckCircle2, ImagePlus, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ImmoScreen } from '@/components/immo/ImmoScreen';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { useFetch } from '@/hooks/useFetch';
import { ApiError, api, apiUpload } from '@/lib/api';
import { sizedUri } from '@/lib/img';
import { IMMO_COLOR, catName, tr, type ImmoCategory, type ImmoLocation } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { colors, fonts, radius, themed } from '@/theme';

function Input(props: React.ComponentProps<typeof TextInput> & { testID: string }) {
  return <TextInput placeholderTextColor={colors.textMuted} {...props} style={[styles.input, props.multiline && { height: 120, textAlignVertical: 'top', paddingTop: 12 }]} />;
}
const Label = ({ children }: { children: string }) => <AppText size={11} weight="bold" color={colors.textMuted} style={{ letterSpacing: 1, marginTop: 6 }}>{children.toUpperCase()}</AppText>;

async function uploadAsset(a: ImagePicker.ImagePickerAsset): Promise<string> {
  const form = new FormData();
  const type = a.mimeType || 'image/jpeg';
  if (Platform.OS === 'web') form.append('file', (a as any).file || (await (await fetch(a.uri)).blob()), a.fileName || 'photo.jpg');
  else form.append('file', { uri: a.uri, name: a.fileName || `photo.${type.split('/')[1] || 'jpg'}`, type } as any);
  return (await apiUpload<{ url: string }>('/immo/owner-leads/uploads', form)).url;
}

export default function OwnerSubmit() {
  const { lang, country } = useApp();
  const { customer, isAuthed } = useSession();
  const cats = useFetch<ImmoCategory[]>('/immo/categories', []);
  const locs = useFetch<ImmoLocation[]>(`/immo/locations?country=${country?.code || 'CI'}`, [country?.code]);
  const [f, setF] = useState({ name: customer?.name || '', phone: customer?.phone || '+225', whatsapp: '', email: customer?.email || '', category_id: '', transaction_type: 'sale', location_id: '', address_text: '', price: '', description: '', contact_method: 'phone' });
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ reference: string; tracked: boolean } | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((c) => ({ ...c, [k]: v }));

  const addPhotos = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 12 - images.length, quality: 0.7 });
    if (r.canceled) return;
    for (const a of r.assets.slice(0, 12 - images.length)) {
      setUploading((n) => n + 1);
      try { const url = await uploadAsset(a); setImages((c) => [...c, url]); } catch { setErr(tr(lang, 'Photo refusée (JPG, PNG ou WEBP, 8 Mo max)', 'Photo rejected (JPG, PNG or WEBP, 8 MB max)')); }
      setUploading((n) => n - 1);
    }
  };

  const submit = async () => {
    setErr('');
    if (f.name.trim().length < 2 || f.phone.replace(/\D/g, '').length < 8) return setErr(tr(lang, 'Indiquez votre nom et un téléphone valide.', 'Enter your name and a valid phone.'));
    if (!f.category_id || !f.location_id) return setErr(tr(lang, 'Choisissez le type de bien et la commune.', 'Choose the property type and commune.'));
    if (f.address_text.trim().length < 3 || f.description.trim().length < 20) return setErr(tr(lang, "Ajoutez l'adresse et une description (20 caractères min.).", 'Add the address and a description (20+ characters).'));
    setBusy(true);
    try {
      const body = { ...f, images, whatsapp: f.whatsapp || null, email: f.email.trim() || null, price: f.price ? Number(f.price) : null, source: 'app' };
      setDone(await api('/immo/owner-leads', { method: 'POST', body }));
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 429 ? tr(lang, 'Trop de demandes, réessayez plus tard.', 'Too many requests, try again later.') : tr(lang, 'Envoi impossible, vérifiez les champs.', 'Could not send, check the fields.'));
    } finally { setBusy(false); }
  };

  if (done) return (
    <ImmoScreen title={tr(lang, 'Demande envoyée', 'Request sent')} testID="immo-owner-success">
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }}>
        <CheckCircle2 size={56} color={IMMO_COLOR} />
        <AppText weight="black" size={22}>{tr(lang, 'Merci !', 'Thank you!')}</AppText>
        <AppText size={14} color={colors.textMuted} style={{ textAlign: 'center' }}>{tr(lang, 'BAKED confie votre bien à un partenaire vérifié qui vous contactera.', 'BAKED will pass your property to a verified partner who will contact you.')}</AppText>
        <View style={styles.ref}><AppText size={11} color={colors.textMuted}>{tr(lang, 'RÉFÉRENCE', 'REFERENCE')}</AppText><AppText weight="black" size={22} testID="immo-owner-reference">{done.reference}</AppText></View>
        <AppText size={12} color={colors.textMuted} style={{ textAlign: 'center' }} testID="immo-owner-sms-note">{tr(lang, 'Vous recevrez un SMS dès que votre bien est confié à un partenaire, puis quand il est en ligne.', "You'll get an SMS when your property is assigned to a partner, and again when it goes live.")}</AppText>
        {done.tracked ? <Button label={tr(lang, 'Suivre ma demande', 'Track my request')} color={IMMO_COLOR} textColor="#fff" onPress={() => router.replace('/immo/my-requests')} testID="immo-owner-track" />
          : <AppText size={12} color={colors.textMuted} style={{ textAlign: 'center' }}>{tr(lang, 'Connectez-vous la prochaine fois pour suivre vos demandes.', 'Sign in next time to track your requests.')}</AppText>}
      </View>
    </ImmoScreen>
  );

  const communes = (locs.data || []).filter((l) => l.level === 'commune');
  return (
    <ImmoScreen title={tr(lang, 'Confier mon bien', 'Submit my property')} testID="immo-owner-form">
      <AppText size={13} color={colors.textMuted}>{tr(lang, 'Informations privées : seuls BAKED et le partenaire choisi les verront.', 'Private: only BAKED and the chosen partner will see this.')}</AppText>
      {!isAuthed ? <Touchable onPress={() => router.push('/login?redirect=/immo/owner-submit' as any)} style={styles.hint} testID="immo-owner-login"><AppText size={13}>{tr(lang, 'Connectez-vous pour suivre votre demande →', 'Sign in to track your request →')}</AppText></Touchable> : null}
      <Label>{tr(lang, 'Vos coordonnées', 'Your details')}</Label>
      <Input value={f.name} onChangeText={set('name')} placeholder={tr(lang, 'Nom complet', 'Full name')} testID="immo-owner-name" />
      <Input value={f.phone} onChangeText={set('phone')} placeholder={tr(lang, 'Téléphone', 'Phone')} keyboardType="phone-pad" testID="immo-owner-phone" />
      <Input value={f.whatsapp} onChangeText={set('whatsapp')} placeholder={tr(lang, 'WhatsApp (si différent)', 'WhatsApp (if different)')} keyboardType="phone-pad" testID="immo-owner-whatsapp" />
      <Input value={f.email} onChangeText={set('email')} placeholder="Email" keyboardType="email-address" autoCapitalize="none" testID="immo-owner-email" />
      <Label>{tr(lang, 'Contact préféré', 'Preferred contact')}</Label>
      <View style={styles.row}>{[['phone', tr(lang, 'Appel', 'Call')], ['whatsapp', 'WhatsApp'], ['email', 'Email']].map(([k, l]) => <Chip key={k} label={l} on={f.contact_method === k} onPress={() => set('contact_method')(k)} color={IMMO_COLOR} testID={`immo-owner-contact-${k}`} />)}</View>
      <Label>{tr(lang, 'Votre bien', 'Your property')}</Label>
      <View style={styles.row}>{[['sale', tr(lang, 'Vendre', 'Sell')], ['rent', tr(lang, 'Louer', 'Rent')]].map(([k, l]) => <Chip key={k} label={l} on={f.transaction_type === k} onPress={() => set('transaction_type')(k)} color={IMMO_COLOR} testID={`immo-owner-tx-${k}`} />)}</View>
      <View style={styles.row}>{(cats.data || []).map((c) => <Chip key={c.id} label={catName(c, lang)} on={f.category_id === c.id} onPress={() => set('category_id')(c.id)} color={IMMO_COLOR} testID={`immo-owner-cat-${c.slug}`} />)}</View>
      <Label>{tr(lang, 'Commune', 'Commune')}</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{communes.map((c) => <Chip key={c.id} label={c.name} on={f.location_id === c.id} onPress={() => set('location_id')(c.id)} color={IMMO_COLOR} testID={`immo-owner-loc-${c.slug}`} />)}</ScrollView>
      <Input value={f.address_text} onChangeText={set('address_text')} placeholder={tr(lang, 'Adresse (quartier, repère…)', 'Address (area, landmark…)')} testID="immo-owner-address" />
      <Input value={f.price} onChangeText={(v) => set('price')(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={f.transaction_type === 'rent' ? tr(lang, 'Loyer souhaité (F CFA / mois)', 'Expected rent (F CFA / month)') : tr(lang, 'Prix souhaité (F CFA)', 'Expected price (F CFA)')} testID="immo-owner-price" />
      <Input value={f.description} onChangeText={set('description')} multiline placeholder={tr(lang, 'Pièces, surface, état, points forts…', 'Rooms, size, condition, highlights…')} testID="immo-owner-description" />
      <Label>{tr(lang, 'Photos', 'Photos')}</Label>
      <View style={styles.row}>
        {images.map((u) => (
          <View key={u} style={styles.thumb}><Image source={sizedUri(u, 80)} style={StyleSheet.absoluteFill} contentFit="cover" />
            <Touchable onPress={() => setImages((c) => c.filter((x) => x !== u))} style={styles.rm} testID="immo-owner-photo-remove"><X size={12} color="#fff" /></Touchable></View>
        ))}
        {Array.from({ length: uploading }).map((_, i) => <View key={i} style={[styles.thumb, styles.center]}><ActivityIndicator color={IMMO_COLOR} /></View>)}
        {images.length + uploading < 12 ? <Touchable onPress={addPhotos} style={[styles.thumb, styles.center, styles.add]} testID="immo-owner-photo-add"><ImagePlus size={20} color={colors.textMuted} /></Touchable> : null}
      </View>
      {err ? <AppText size={13} color={colors.danger} testID="immo-owner-error">{err}</AppText> : null}
      <Button label={tr(lang, 'Envoyer ma demande', 'Send my request')} color={IMMO_COLOR} textColor="#fff" loading={busy} onPress={submit} testID="immo-owner-submit-btn" />
    </ImmoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, color: colors.text, fontFamily: fonts.regular, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  hint: { padding: 12, borderRadius: radius.md, backgroundColor: colors.surface },
  thumb: { width: 76, height: 76, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface },
  center: { alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border },
  rm: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  ref: { marginTop: 8, alignItems: 'center', padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, minWidth: 200 },
}));
