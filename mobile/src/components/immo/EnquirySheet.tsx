import { CalendarDays, CheckCircle2, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { ApiError, api } from '@/lib/api';
import { IMMO_COLOR, tr, type ImmoProperty } from '@/lib/immo';
import { colors, radius, themed } from '@/theme';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function Field(props: React.ComponentProps<typeof TextInput> & { testID: string }) {
  return <TextInput placeholderTextColor={colors.textMuted} {...props} style={[styles.input, props.multiline && { height: 110, textAlignVertical: 'top', paddingTop: 12 }]} />;
}

export function EnquirySheet({ p, agency, visitFirst, lang, onClose }: { p?: ImmoProperty; agency?: { slug: string; display_name: string }; visitFirst?: boolean; lang: string; onClose: () => void }) {
  const name0 = agency?.display_name || p?.agency?.display_name;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+225');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState(p ? tr(lang, `Bonjour, je suis intéressé(e) par votre annonce ${p.reference}. Est-elle toujours disponible ?`, `Hello, I'm interested in your listing ${p.reference}. Is it still available?`) : visitFirst ? tr(lang, 'Bonjour, je souhaite prendre rendez-vous pour parler de mon bien.', "Hello, I'd like to book an appointment to discuss my property.") : tr(lang, 'Bonjour, je souhaite des informations.', "Hello, I'd like some information."));
  const [visit, setVisit] = useState(!!visitFirst);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setErr('');
    if (name.trim().length < 2 || phone.replace(/\D/g, '').length < 8 || message.trim().length < 10) {
      setErr(tr(lang, 'Indiquez votre nom, un téléphone valide et un message (10 caractères min.).', 'Enter your name, a valid phone and a message (10+ characters).'));
      return;
    }
    if (visit && date && (!DATE_RE.test(date) || date < new Date().toISOString().slice(0, 10))) { setErr(tr(lang, 'Date au format AAAA-MM-JJ', 'Date must be YYYY-MM-DD')); return; }
    setBusy(true);
    try {
      await api(p ? `/immo/properties/${p.slug}/enquiries` : `/immo/agencies/${agency!.slug}/enquiries`, { method: 'POST', body: { name: name.trim(), phone: phone.trim(), email: email.trim() || null, message: message.trim(), wants_visit: visit, preferred_date: visit && date ? date : null, source: 'app' } });
      setSent(true);
    } catch (e) {
      const s = e instanceof ApiError ? e.status : 0;
      setErr(s === 422 && visit ? tr(lang, "Choisissez une date valide à partir d'aujourd'hui (AAAA-MM-JJ).", 'Choose a valid date from today (YYYY-MM-DD).') : s === 429 ? tr(lang, 'Trop de demandes, réessayez plus tard.', 'Too many requests, try again later.') : tr(lang, 'Envoi impossible, réessayez.', 'Could not send, please try again.'));
    } finally { setBusy(false); }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={styles.sheet} testID="immo-enquiry-sheet">
          <View style={styles.head}>
            <AppText weight="bold" size={18}>{visitFirst ? tr(lang, 'Prendre rendez-vous', 'Book an appointment') : tr(lang, 'Envoyer un message', 'Send a message')}</AppText>
            <Touchable onPress={onClose} testID="immo-enquiry-close" style={styles.close}><X size={18} color={colors.text} /></Touchable>
          </View>
          {sent ? (
            <View style={styles.done} testID="immo-enquiry-success">
              <CheckCircle2 size={44} color={IMMO_COLOR} />
              <AppText weight="bold" size={17}>{tr(lang, 'Message envoyé', 'Message sent')}</AppText>
              <AppText size={13} color={colors.textMuted} style={{ textAlign: 'center' }}>{tr(lang, `${name0 || "L'agence"} vous recontactera rapidement.`, `${name0 || 'The agency'} will get back to you soon.`)}</AppText>
              <View style={{ alignSelf: 'stretch', marginTop: 12 }}><Button label={tr(lang, 'Fermer', 'Close')} onPress={onClose} testID="immo-enquiry-done" /></View>
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
              <Field value={name} onChangeText={setName} placeholder={tr(lang, 'Votre nom', 'Your name')} testID="immo-enq-name" />
              <Field value={phone} onChangeText={setPhone} placeholder={tr(lang, 'Téléphone', 'Phone')} keyboardType="phone-pad" testID="immo-enq-phone" />
              <Field value={email} onChangeText={setEmail} placeholder={tr(lang, 'Email (facultatif)', 'Email (optional)')} keyboardType="email-address" autoCapitalize="none" testID="immo-enq-email" />
              <Field value={message} onChangeText={setMessage} multiline testID="immo-enq-message" />
              <View style={styles.visit}>
                <CalendarDays size={18} color={IMMO_COLOR} />
                <AppText size={14} style={{ flex: 1 }}>{tr(lang, 'Je souhaite visiter', "I'd like to visit")}</AppText>
                <Switch value={visit} onValueChange={setVisit} trackColor={{ true: IMMO_COLOR, false: colors.border }} testID="immo-enq-visit" />
              </View>
              {visit ? <Field value={date} onChangeText={setDate} placeholder={tr(lang, 'Date souhaitée (AAAA-MM-JJ)', 'Preferred date (YYYY-MM-DD)')} testID="immo-enq-date" /> : null}
              {err ? <AppText size={13} color={colors.danger} testID="immo-enq-error">{err}</AppText> : null}
              <Button label={tr(lang, 'Envoyer', 'Send')} color={IMMO_COLOR} textColor="#fff" loading={busy} onPress={submit} testID="immo-enq-submit" />
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { maxHeight: '88%', backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, color: colors.text, fontSize: 15 },
  visit: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface },
  done: { alignItems: 'center', gap: 8, paddingVertical: 24 },
}));
