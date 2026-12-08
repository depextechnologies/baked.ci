import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { IMMO_COLOR, fmtPrice, type ImmoProperty } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { AppText } from '../ui/AppText';

const ABIDJAN = { latitude: 5.345, longitude: -4.01, latitudeDelta: 0.22, longitudeDelta: 0.22 };

// Price-pin map of results; approximate listings show a soft circle instead of an exact pin.
export function ImmoMap({ items, height = 420, single = false, center }: { items: ImmoProperty[]; height?: number; single?: boolean; center?: { lat: number; lng: number } }) {
  const { lang } = useApp();
  const pts = items.filter((p) => p.lat != null && p.lng != null);
  const first = pts[0];
  const region = single && first ? { latitude: first.lat!, longitude: first.lng!, latitudeDelta: 0.03, longitudeDelta: 0.03 } : center ? { latitude: center.lat, longitude: center.lng, latitudeDelta: 0.08, longitudeDelta: 0.08 } : ABIDJAN;
  return (
    <View style={[styles.wrap, { height }]} testID={single ? 'immo-detail-map' : 'immo-results-map'}>
      <MapView key={center ? `${center.lat},${center.lng}` : 'all'} style={StyleSheet.absoluteFill} initialRegion={region} toolbarEnabled={false} scrollEnabled={!single} zoomEnabled={!single}>
        {pts.map((p) => (single && !p.exact_location ? (
          <Circle key={p.id} center={{ latitude: p.lat!, longitude: p.lng! }} radius={700} strokeColor={IMMO_COLOR} fillColor="rgba(166,89,255,0.18)" />
        ) : (
          <Marker key={p.id} coordinate={{ latitude: p.lat!, longitude: p.lng! }} onPress={() => !single && router.push(`/immo/property/${p.slug}`)} tracksViewChanges={false}>
            <View style={styles.pin}><AppText weight="bold" size={11} color="#fff">{single ? '●' : fmtPrice(p, lang).replace(' F CFA', '').split(' / ')[0]}</AppText></View>
          </Marker>
        )))}
        {center ? <Marker coordinate={{ latitude: center.lat, longitude: center.lng }} pinColor="#1D9BF0" testID="immo-map-center" /> : null}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#111' },
  pin: { backgroundColor: IMMO_COLOR, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 2, borderColor: '#fff' },
});
