import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, FileCheck2, ImagePlus, Paperclip, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AutoScreen } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { useFetch } from '@/hooks/useFetch';
import { ApiError, api, apiUpload } from '@/lib/api';
import { AUTO_CHIP, AUTO_COLOR, AUTO_OPTIONS, lbl, tr, type AutoPartner } from '@/lib/auto';
import { sizedUri } from '@/lib/img';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { colors, fonts, radius, themed } from '@/theme';

type Brand = { id: string; slug: string; name: string; models: { id: string; name: string }[] };
type Loc = { id: string; slug: string; name: string; level: string };

function Input(props: React.ComponentProps<typeof TextInput> & { testID: string }) {
  return <TextInput placeholderTextColor={colors.textMuted} {...props} style={[styles.input, props.multiline && { height: 110, textAlignVertical: 'top', paddingTop: 12 }]} />;
}
const Label = ({ children }: { children: string }) => <AppText size={11} weight="bold" color={colors.textMuted} style={{ letterSpacing: 1, marginTop: 6 }}>{children.toUpperCase()}</AppText>;

function fileForm(uri: string, name: string, type: string, raw?: any) {
  const form = new FormData();
  if (Platform.OS === 'web' && raw) form.append('file', raw, name);
  else form.append('file', { uri, name, type } as any);
  return form;
}

export default function AutoSell() {
  const { lang } = useApp();
  const { customer, isAuthed } = useSession();
  const q = useLocalSearchParams<{ kind?: string; partner?: string; vehicle?: string; contact?: string }>();
  const brands = useFetch<Brand[]>('/auto/brands', []);
  const locs = useFetch<Loc[]>('/immo/locations', []);
  const partner = useFetch<AutoPartner>(q.partner ? `/auto/dealers/${q.partner}` : null, [q.partner]);
  const [kind, setKind] = useState(q.kind === 'trade_in' ? 'trade_in' : 'sell');
  const [f, setF] = useState({ name: customer?.name || '', phone: customer?.phone || '+225', whatsapp: '', email: customer?.email || '', contact_method: q.contact === 'callback' ? 'callback' : 'phone', callback_time: '',
    brand_id: '', model_id: '', model_text: '', year: '', mileage_km: '', fuel_type: '', transmission: '', location_id: '', asking_price: '', description: '', trade_in_wish: '' });
  const [images, setImages] = useState<string[]>([]);
  const [card, setCard] = useState<{ ref: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ reference: string; route: string } | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((c) => ({ ...c, [k]: v }));
  const direct = !!(q.partner && (partner.data as any)?.accepts_requests);
  const title = kind === 'trade_in' ? tr(lang, 'Reprise de mon véhicule', 'Trade in my vehicle') : tr(lang, 'Vendre mon véhicule', 'Sell my vehicle');

  if (!isAuthed) return (
    <AutoScreen title={title} testID="auto-sell-login">
      <AppText color={colors.textMuted}>{tr(lang, 'Connectez-vous : votre demande est suivie dans votre compte BAKED.', 'Sign in: your request is tracked in your BAKED account.')}</AppText>
      <Button label={tr(lang, 'Se connecter', 'Sign in')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.push('/login?redirect=/auto/sell' as any)} testID="auto-sell-login-btn" />
    </AutoScreen>
  );
  if (done) return (
    <AutoScreen title={tr(lang, 'Demande envoyée', 'Request sent')} testID="auto-sell-success">
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }}>
        <CheckCircle2 size={56} color={AUTO_COLOR} />
        <AppText size={14} color={colors.textMuted} style={{ textAlign: 'center' }}>{done.route === 'direct' ? tr(lang, 'Le professionnel a reçu votre demande et va vous contacter.', 'The professional has your request and will contact you.') : tr(lang, 'BAKED confie votre véhicule à un professionnel vérifié qui vous contactera.', 'BAKED will pass your vehicle to a verified professional who will contact you.')}</AppText>
        <View style={styles.ref}><AppText size={11} color={colors.textMuted}>{tr(lang, 'RÉFÉRENCE', 'REFERENCE')}</AppText><AppText weight="black" size={22} testID="auto-sell-reference">{done.reference}</AppText></View>
        <AppText size={12} color={colors.textMuted} style={{ textAlign: 'center' }}>{tr(lang, 'SMS à chaque étape : transmission, offre, clôture.', 'SMS at each step: passed on, offer, closed.')}</AppText>
        <Button label={tr(lang, 'Suivre ma demande', 'Track my request')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.replace('/auto/my-requests' as any)} testID="auto-sell-track" />
      </View>
    </AutoScreen>
  );

  const addPhotos = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10 - images.length, quality: 0.7 });
    if (r.canceled) return;
    for (const a of r.assets.slice(0, 10 - images.length)) {
      setUploading((n) => n + 1);
      try {
        const type = a.mimeType || 'image/jpeg';
        const raw = Platform.OS === 'web' ? (a as any).file || (await (await fetch(a.uri)).blob()) : undefined;
        const { url } = await apiUpload<{ url: string }>('/auto/owner-leads/uploads', fileForm(a.uri, a.fileName || `photo.${type.split('/')[1] || 'jpg'}`, type, raw));
        setImages((c) => [...c, url]);
      } catch { setErr(tr(lang, 'Photo refusée (JPG, PNG ou WEBP, 8 Mo max)', 'Photo rejected (JPG, PNG or WEBP, 8 MB max)')); }
      setUploading((n) => n - 1);
    }
  };
  const addCard = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    try { setCard(await apiUpload<{ ref: string; name: string }>('/auto/owner-leads/documents', fileForm(a.uri, a.name, a.mimeType || 'application/pdf', (a as any).file))); }
    catch { setErr(tr(lang, 'Fichier refusé (PDF ou image, 10 Mo max)', 'File rejected (PDF or image, 10 MB max)')); }
  };

  const submit = async () => {
    setErr('');
    if (!f.brand_id || !f.location_id || !f.year || f.mileage_km === '') return setErr(tr(lang, 'Choisissez la marque, la commune, l\'année et le kilométrage.', 'Choose the brand, commune, year and mileage.'));
    if (!images.length) return setErr(tr(lang, 'Ajoutez au moins une photo.', 'Add at least one photo.'));
    if (f.description.trim().length < 20) return setErr(tr(lang, 'Description : 20 caractères minimum.', 'Description: at least 20 characters.'));
    if (kind === 'trade_in' && !q.vehicle && !f.trade_in_wish.trim()) return setErr(tr(lang, 'Indiquez le véhicule souhaité en échange.', 'Tell us the vehicle you want in exchange.'));
    if (f.contact_method === 'callback' && !f.callback_time.trim()) return setErr(tr(lang, 'Indiquez quand vous rappeler.', 'Tell us when to call you back.'));
    setBusy(true);
    try {
      const body = { ...f, kind, route: direct ? 'direct' : 'baked', partner_slug: direct ? q.partner : null, images, registration_card_ref: card?.ref || null,
        trade_in_vehicle_slug: kind === 'trade_in' ? q.vehicle || null : null, model_id: f.model_id || null, fuel_type: f.fuel_type || null, transmission: f.transmission || null,
        whatsapp: f.whatsapp || null, email: f.email.trim() || null, year: Number(f.year), mileage_km: Number(f.mileage_km), asking_price: f.asking_price ? Number(f.asking_price) : null, source: 'app' };
      setDone(await api('/auto/owner-leads', { method: 'POST', body }));
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 429 ? tr(lang, 'Trop de demandes, réessayez plus tard.', 'Too many requests, try again later.') : (e as any)?.message || tr(lang, 'Envoi impossible, vérifiez les champs.', 'Could not send, check the fields.'));
    } finally { setBusy(false); }
  };

  const brand = (brands.data || []).find((b) => b.id === f.brand_id);
  const communes = (locs.data || []).filter((l) => l.level === 'commune');
  const chips = (k: keyof typeof f, items: [string, string][], id: string) => <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{items.map(([v, l]) => <Chip key={v} label={l} on={f[k] === v} onPress={() => set(k)(f[k] === v ? '' : v)} color={AUTO_CHIP} testID={`auto-sell-${id}-${v}`} />)}</ScrollView>;
  const opts = (g: string): [string, string][] => Object.keys(AUTO_OPTIONS[g]).map((k) => [k, lbl(lang, g, k)]);
  return (
    <AutoScreen title={title} testID="auto-sell-form">
      <AppText size={13} color={colors.textMuted} testID="auto-sell-recipient">{direct ? tr(lang, `Envoyé directement à ${partner.data?.display_name || 'ce professionnel'}. BAKED suit la demande.`, `Sent straight to ${partner.data?.display_name || 'this professional'}. BAKED monitors it.`) : tr(lang, 'BAKED choisit un professionnel vérifié près de chez vous.', 'BAKED picks a verified professional near you.')}</AppText>
      <View style={styles.row}>{[['sell', tr(lang, 'Vendre', 'Sell')], ['trade_in', tr(lang, 'Reprise', 'Trade-in')]].map(([k, l]) => <Chip key={k} label={l} on={kind === k} onPress={() => setKind(k)} color={AUTO_CHIP} testID={`auto-sell-kind-${k}`} />)}</View>
      <Label>{tr(lang, 'Marque', 'Brand')}</Label>
      {chips('brand_id', (brands.data || []).map((b) => [b.id, b.name]), 'brand')}
      {brand?.models.length ? <>{chips('model_id', brand.models.map((m) => [m.id, m.name]), 'model')}</> : null}
      {!f.model_id ? <Input value={f.model_text} onChangeText={set('model_text')} placeholder={tr(lang, 'Modèle', 'Model')} testID="auto-sell-model-text" /> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Input value={f.year} onChangeText={(v) => set('year')(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder={tr(lang, 'Année', 'Year')} testID="auto-sell-year" /></View>
        <View style={{ flex: 1 }}><Input value={f.mileage_km} onChangeText={(v) => set('mileage_km')(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={tr(lang, 'Kilométrage', 'Mileage (km)')} testID="auto-sell-mileage" /></View>
      </View>
      {chips('fuel_type', opts('fuel_type'), 'fuel')}
      {chips('transmission', opts('transmission'), 'gearbox')}
      <Label>{tr(lang, 'Commune', 'Commune')}</Label>
      {chips('location_id', communes.map((c) => [c.id, c.name]), 'loc')}
      <Input value={f.asking_price} onChangeText={(v) => set('asking_price')(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={tr(lang, 'Prix souhaité (FCFA)', 'Asking price (FCFA)')} testID="auto-sell-price" />
      <Input value={f.description} onChangeText={set('description')} multiline placeholder={tr(lang, 'État, entretien, options…', 'Condition, servicing, options…')} testID="auto-sell-description" />
      <Label>{tr(lang, 'Photos', 'Photos')}</Label>
      <View style={styles.row}>
        {images.map((u) => <View key={u} style={styles.thumb}><Image source={sizedUri(u, 80)} style={StyleSheet.absoluteFill} contentFit="cover" />
          <Touchable onPress={() => setImages((c) => c.filter((x) => x !== u))} style={styles.rm} testID="auto-sell-photo-remove"><X size={12} color="#fff" /></Touchable></View>)}
        {Array.from({ length: uploading }).map((_, i) => <View key={i} style={[styles.thumb, styles.center]}><ActivityIndicator color={AUTO_COLOR} /></View>)}
        {images.length + uploading < 10 ? <Touchable onPress={addPhotos} style={[styles.thumb, styles.center, styles.add]} testID="auto-sell-photo-add"><ImagePlus size={20} color={colors.textMuted} /></Touchable> : null}
      </View>
      <Touchable onPress={addCard} style={styles.hint} testID="auto-sell-regcard">
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{card ? <FileCheck2 size={16} color="#10B981" /> : <Paperclip size={16} color={colors.textMuted} />}
          <AppText size={13}>{card ? card.name : tr(lang, 'Carte grise (facultatif, privée)', 'Registration card (optional, private)')}</AppText></View>
      </Touchable>
      {kind === 'trade_in' ? <><Label>{tr(lang, 'Véhicule souhaité en échange', 'Vehicle wanted in exchange')}</Label>
        {q.vehicle ? <AppText size={13} color={AUTO_COLOR} testID="auto-sell-wanted">{tr(lang, 'Véhicule choisi dans le catalogue', 'Vehicle picked from the catalogue')}</AppText> : null}
        <Input value={f.trade_in_wish} onChangeText={set('trade_in_wish')} placeholder={tr(lang, 'Ex. SUV automatique récent', 'E.g. recent automatic SUV')} testID="auto-sell-trade-wish" /></> : null}
      <Label>{tr(lang, 'Vos coordonnées', 'Your details')}</Label>
      <Input value={f.name} onChangeText={set('name')} placeholder={tr(lang, 'Nom complet', 'Full name')} testID="auto-sell-name" />
      <Input value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder={tr(lang, 'Téléphone', 'Phone')} testID="auto-sell-phone" />
      <Input value={f.whatsapp} onChangeText={set('whatsapp')} keyboardType="phone-pad" placeholder={tr(lang, 'WhatsApp (si différent)', 'WhatsApp (if different)')} testID="auto-sell-whatsapp" />
      <View style={styles.row}>{[['phone', tr(lang, 'Appel', 'Call')], ['whatsapp', 'WhatsApp'], ['email', 'Email'], ['callback', tr(lang, 'Être rappelé', 'Callback')]].map(([k, l]) => <Chip key={k} label={l} on={f.contact_method === k} onPress={() => set('contact_method')(k)} color={AUTO_CHIP} testID={`auto-sell-contact-${k}`} />)}</View>
      {f.contact_method === 'callback' ? <Input value={f.callback_time} onChangeText={set('callback_time')} placeholder={tr(lang, 'Quand vous rappeler ?', 'When should we call you back?')} testID="auto-sell-callback-time" /> : null}
      {err ? <AppText size={13} color={colors.danger} testID="auto-sell-error">{err}</AppText> : null}
      <Button label={tr(lang, 'Envoyer ma demande', 'Send my request')} color={AUTO_COLOR} textColor="#fff" loading={busy} onPress={submit} testID="auto-sell-submit" />
      <AppText size={11} color={colors.textMuted}>{tr(lang, 'BAKED ne prend aucun paiement : tout se conclut hors ligne avec le professionnel.', 'BAKED takes no payment: everything is completed offline with the professional.')}</AppText>
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, color: colors.text, fontFamily: fonts.regular, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  hint: { padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  thumb: { width: 76, height: 76, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface },
  center: { alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border },
  rm: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  ref: { marginTop: 8, alignItems: 'center', padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, minWidth: 200 },
}));
