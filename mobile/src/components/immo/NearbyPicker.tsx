import { Crosshair, MapPin, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Touchable } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { IMMO_COLOR, tr } from '@/lib/immo';
import { detectCurrentAddress } from '@/lib/location';
import { autocomplete, newSessionToken, placeDetails, type Prediction } from '@/lib/places';
import { colors, fonts, radius, themed } from '@/theme';

export type NearPlace = { lat: number; lng: number; label: string };
export const RADII = [1, 3, 5, 10, 20];

// Address / place search (Google Places) with a "Near me" button for bIMMO.
export function NearbyPicker({ value, lang, country, onChange }: { value: NearPlace | null; lang: string; country: string; onChange: (p: NearPlace | null) => void }) {
  const [text, setText] = useState(value?.label || '');
  const [preds, setPreds] = useState<Prediction[]>([]);
  const [locating, setLocating] = useState(false);
  const [err, setErr] = useState('');
  const token = useRef(newSessionToken());
  const typing = useRef(false);
  useEffect(() => { setText(value?.label || ''); }, [value?.label]);

  useEffect(() => {
    if (!typing.current || text.trim().length < 2) { setPreds([]); return undefined; }
    const id = setTimeout(() => { autocomplete(text, country, lang, token.current).then(setPreds).catch(() => setPreds([])); }, 300);
    return () => clearTimeout(id);
  }, [text, country, lang]);

  const choose = async (p: Prediction) => {
    typing.current = false; setPreds([]); setText(p.main); setErr('');
    try {
      const a = await placeDetails(p.placeId, country, lang, token.current);
      token.current = newSessionToken();
      if (a.latitude == null) throw new Error('no location');
      onChange({ lat: a.latitude, lng: a.longitude, label: p.main });
    } catch { setErr(tr(lang, 'Lieu introuvable, essayez une autre adresse.', 'Place not found, try another address.')); }
  };

  const nearMe = async () => {
    setErr(''); setLocating(true);
    const r = await detectCurrentAddress(country, lang, tr(lang, 'Ma position', 'My location'));
    setLocating(false);
    if (r.status !== 'ok') { setErr(r.status === 'denied' ? tr(lang, 'Autorisez la localisation pour utiliser « Près de moi ».', 'Allow location access to use “Near me”.') : tr(lang, 'Position indisponible, réessayez.', 'Location unavailable, try again.')); return; }
    typing.current = false;
    onChange({ lat: r.address.latitude, lng: r.address.longitude, label: r.address.line1 || r.address.label });
  };

  return (
    <View style={{ gap: 6 }} testID="immo-nearby-picker">
      <View style={styles.box}>
        <MapPin size={17} color={IMMO_COLOR} />
        <TextInput testID="immo-location-input" value={text} onChangeText={(v) => { typing.current = true; setText(v); setErr(''); }} placeholder={tr(lang, 'Adresse, quartier, lieu…', 'Address, area, place…')} placeholderTextColor={colors.textMuted} style={styles.input} returnKeyType="search" />
        {value ? <Touchable onPress={() => { typing.current = false; setText(''); onChange(null); }} testID="immo-location-clear" hitSlop={8}><X size={16} color={colors.textMuted} /></Touchable> : null}
        <Touchable onPress={nearMe} testID="immo-near-me" style={styles.near} disabled={locating}>
          {locating ? <ActivityIndicator size="small" color="#fff" /> : <Crosshair size={15} color="#fff" />}
          <AppText size={12} weight="bold" color="#fff">{tr(lang, 'Près de moi', 'Near me')}</AppText>
        </Touchable>
      </View>
      {preds.length ? (
        <View style={styles.list} testID="immo-location-suggestions">
          {preds.slice(0, 5).map((p, i) => (
            <Touchable key={p.placeId} onPress={() => choose(p)} style={styles.row} testID={`immo-location-suggestion-${i}`}>
              <MapPin size={15} color={IMMO_COLOR} />
              <View style={{ flex: 1 }}><AppText size={14} weight="semibold" numberOfLines={1}>{p.main}</AppText>{p.secondary ? <AppText size={12} color={colors.textMuted} numberOfLines={1}>{p.secondary}</AppText> : null}</View>
            </Touchable>
          ))}
        </View>
      ) : null}
      {err ? <AppText size={12} color={colors.danger} testID="immo-location-error">{err}</AppText> : null}
    </View>
  );
}

export function RadiusChips({ value, lang, onChange }: { value: number; lang: string; onChange: (r: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.radius} testID="immo-radius">
      <AppText size={12} color={colors.textMuted}>{tr(lang, 'Rayon', 'Within')}</AppText>
      {RADII.map((r) => <Chip key={r} label={`${r} km`} on={value === r} onPress={() => onChange(r)} color={IMMO_COLOR} testID={`immo-radius-${r}`} />)}
    </ScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingLeft: 12, paddingRight: 4, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, minWidth: 0, outlineStyle: 'none' as any, color: colors.text, fontFamily: fonts.regular, fontSize: 14 },
  near: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 40, paddingHorizontal: 12, borderRadius: radius.md - 2, backgroundColor: IMMO_COLOR },
  list: { borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  radius: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 },
}));
