import { Map } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { tr, type ImmoProperty } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors } from '@/theme';
import { AppText } from '../ui/AppText';

// Native maps are not available in the web preview build.
export function ImmoMap({ items, height = 420, single = false }: { items: ImmoProperty[]; height?: number; single?: boolean; center?: { lat: number; lng: number } }) {
  const { lang } = useApp();
  return (
    <View style={[styles.wrap, { height: single ? 140 : height }]} testID={single ? 'immo-detail-map' : 'immo-results-map'}>
      <Map color={colors.textMuted} size={28} />
      <AppText size={13} color={colors.textMuted} align="center">
        {single ? tr(lang, 'Carte disponible dans l’application', 'Map available in the app') : tr(lang, `${items.length} biens sur la carte (application)`, `${items.length} properties on the map (app)`)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(128,128,128,0.3)' },
});
