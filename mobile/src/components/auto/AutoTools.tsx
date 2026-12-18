import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AutoScreen, VehicleCard } from '@/components/auto/AutoBits';
import { AppText } from '@/components/ui/AppText';
import { Button, Touchable } from '@/components/ui/Button';
import { Skeleton, StateView } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { AUTO_COLOR, clearCompare, emi, favVersion, useFavourites, fcfa, kmTxt, lbl, priceTxt, toggleCompare, tr, useLocalList, type AutoCard, type AutoDetail } from '@/lib/auto';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { colors, radius, themed } from '@/theme';

export function CompareScreen() {
  const { lang } = useApp();
  const ids = useLocalList('compare');
  const d = useFetch<AutoDetail[]>(ids.length ? `/auto/vehicles/compare?ids=${ids.join(',')}` : null, [ids.join(',')]);
  const rows = ids.map((s) => d.data?.find((v) => v.slug === s)).filter(Boolean) as AutoDetail[];
  const lines: [string, (v: AutoDetail) => string | number | null | undefined][] = [
    [tr(lang, 'Prix', 'Price'), (v) => priceTxt(v, lang)], [tr(lang, 'Année', 'Year'), (v) => v.year_manufactured], [tr(lang, 'Km', 'Mileage'), (v) => kmTxt(v.mileage_km)],
    [tr(lang, 'État', 'Condition'), (v) => lbl(lang, 'condition', v.condition)], [tr(lang, 'Carburant', 'Fuel'), (v) => lbl(lang, 'fuel_type', v.fuel_type)],
    [tr(lang, 'Boîte', 'Gearbox'), (v) => lbl(lang, 'transmission', v.transmission)], [tr(lang, 'Puissance', 'Power'), (v) => (v.power_hp ? `${v.power_hp} ch` : null)],
    [tr(lang, 'Places', 'Seats'), (v) => v.seats], [tr(lang, 'Garantie', 'Warranty'), (v) => (v.warranty_months ? `${v.warranty_months} m` : null)],
    [tr(lang, 'Équipements', 'Features'), (v) => v.features.length], [tr(lang, 'Vendeur', 'Seller'), (v) => v.partner?.display_name], [tr(lang, 'Commune', 'Area'), (v) => v.location],
  ];
  return (
    <AutoScreen title={tr(lang, 'Comparer', 'Compare')} testID="auto-compare" right={ids.length ? <Touchable onPress={clearCompare} testID="auto-compare-clear"><AppText size={13} color={AUTO_COLOR} weight="semibold">{tr(lang, 'Vider', 'Clear')}</AppText></Touchable> : null}>
      {!ids.length ? <StateView title={tr(lang, 'Rien à comparer', 'Nothing to compare')} body={tr(lang, 'Ajoutez jusqu’à 4 véhicules avec le bouton comparer.', 'Add up to 4 vehicles with the compare button.')} testID="auto-compare-empty" /> : null}
      {ids.length && !d.data ? <Skeleton h={300} /> : null}
      {rows.length ? <ScrollView horizontal testID="auto-compare-table">
        <View>
          <View style={styles.tr}><View style={styles.th} />{rows.map((v) => (
            <View key={v.slug} style={styles.col}><Touchable onPress={() => router.push(`/auto/vehicle/${v.slug}` as any)}><AppText weight="bold" size={13} numberOfLines={2}>{v.title}</AppText></Touchable>
              <Touchable onPress={() => toggleCompare(v.slug)} testID={`auto-compare-remove-${v.reference}`}><AppText size={12} color={AUTO_COLOR}>{tr(lang, 'Retirer', 'Remove')}</AppText></Touchable></View>))}</View>
          {lines.map(([l, f]) => {
            const vals = rows.map((v) => String(f(v) ?? '—'));
            const diff = new Set(vals).size > 1;
            return <View key={l} style={styles.tr}><View style={styles.th}><AppText size={12} color={colors.textMuted}>{l}</AppText></View>
              {vals.map((x, i) => <View key={i} style={styles.col}><AppText size={13} weight={diff ? 'bold' : 'regular'}>{x}</AppText></View>)}</View>;
          })}
        </View>
      </ScrollView> : null}
    </AutoScreen>
  );
}

export function FinanceScreen() {
  const { lang } = useApp();
  const { price } = useLocalSearchParams<{ price?: string }>();
  const [f, setF] = useState({ price: String(Number(price) || 15000000), down: '3000000', rate: '9', months: '48' });
  const num = (k: keyof typeof f) => Number(f[k].replace(',', '.')) || 0;
  const bad = num('price') <= 0 || num('down') > num('price') || num('months') < 1 || num('months') > 120 || num('rate') > 60;
  const r = useMemo(() => emi(num('price'), num('down'), num('rate'), num('months')), [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const field = (k: keyof typeof f, l: string) => (
    <View key={k} style={{ gap: 4 }}><AppText size={13} weight="semibold">{l}</AppText>
      <TextInput value={f[k]} onChangeText={(t) => setF({ ...f, [k]: t.replace(/[^\d.,]/g, '') })} keyboardType="decimal-pad" style={styles.input} testID={`auto-emi-${k}`} /></View>);
  return (
    <AutoScreen title={tr(lang, 'Calculateur de mensualités', 'Payment calculator')} testID="auto-finance">
      {field('price', tr(lang, 'Prix du véhicule (FCFA)', 'Vehicle price (FCFA)'))}
      {field('down', tr(lang, 'Apport (FCFA)', 'Down payment (FCFA)'))}
      {field('rate', tr(lang, "Taux d'intérêt annuel (%)", 'Annual interest rate (%)'))}
      {field('months', tr(lang, 'Durée (mois)', 'Duration (months)'))}
      <View style={styles.result} testID="auto-emi-result">
        {bad ? <AppText size={13} color="#EF4444" testID="auto-emi-error">{tr(lang, "Vérifiez les valeurs : l'apport ne peut pas dépasser le prix, durée 1 à 120 mois.", 'Check the values: down payment cannot exceed the price, 1 to 120 months.')}</AppText> : <>
          <AppText size={13} color={colors.textMuted}>{tr(lang, 'Mensualité estimée', 'Estimated monthly payment')}</AppText>
          <AppText weight="black" size={30} color={AUTO_COLOR} testID="auto-emi-monthly">{fcfa(r.monthly)}</AppText>
          {[[tr(lang, 'Montant emprunté', 'Principal'), r.principal], [tr(lang, 'Intérêts', 'Interest'), r.interest], [tr(lang, 'Total remboursé', 'Total repayment'), r.total]].map(([l, v]) => (
            <View key={String(l)} style={styles.line}><AppText size={13} color={colors.textMuted}>{l}</AppText><AppText size={13} weight="semibold">{fcfa(Number(v))}</AppText></View>))}</>}
      </View>
      <AppText size={12} color={colors.textMuted} testID="auto-emi-disclaimer">{tr(lang, 'Estimation indicative uniquement : ni offre de prêt, ni approbation, ni taux garanti. BAKED ne propose pas de crédit.', 'Indicative estimate only: not a loan offer, approval or guaranteed rate. BAKED does not provide loans.')}</AppText>
    </AutoScreen>
  );
}

export function FavouritesScreen() {
  const { lang } = useApp();
  const { isAuthed } = useSession();
  useFavourites(isAuthed);
  const d = useFetch<{ items: AutoCard[] }>(isAuthed ? '/auto/favourites' : null, [isAuthed]);
  const ids = favVersion();
  const items = d.data?.items.filter((v) => ids.split(',').includes(v.id));
  return (
    <AutoScreen title={tr(lang, 'Mes favoris', 'Saved vehicles')} testID="auto-favourites">
      {!isAuthed ? <><StateView title={tr(lang, 'Connectez-vous', 'Sign in')} body={tr(lang, 'Enregistrez vos véhicules préférés sur tous vos appareils.', 'Save your favourite vehicles across devices.')} testID="auto-favourites-login" />
        <Button label={tr(lang, 'Se connecter', 'Sign in')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.push('/login?redirect=/auto/favourites' as any)} testID="auto-favourites-login-btn" /></> : null}
      {isAuthed && !d.data ? <Skeleton h={200} /> : null}
      {items?.map((v) => <VehicleCard key={v.id} v={v} />)}
      {items && !items.length ? <StateView title={tr(lang, 'Aucun favori', 'No saved vehicles')} body={tr(lang, 'Touchez le cœur sur une annonce pour l’enregistrer.', 'Tap the heart on a listing to save it.')} testID="auto-favourites-empty" /> : null}
      {items && !items.length ? <Button label={tr(lang, 'Voir les véhicules', 'Browse vehicles')} color={AUTO_COLOR} textColor="#fff" onPress={() => router.push('/auto/vehicles' as any)} testID="auto-favourites-browse" /> : null}
    </AutoScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  th: { width: 96, paddingVertical: 10, paddingRight: 8 },
  col: { width: 150, paddingVertical: 10, paddingRight: 10, gap: 4 },
  input: { height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface, fontSize: 15 },
  result: { padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6 },
}));
