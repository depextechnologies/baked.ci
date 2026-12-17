import { router } from 'expo-router';
import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Touchable } from '@/components/ui/Button';
import { IMMO_COLOR } from '@/lib/immo';
import { colors, hexA, radius, themed } from '@/theme';

export function ImmoScreen({ title, testID, children, scroll = true }: { title: string; testID: string; children: React.ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={styles.root} edges={['top']} testID={testID}>
      <View style={styles.bar}>
        <Touchable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} testID={`${testID}-back`} style={styles.back}><ArrowLeft size={20} color={colors.text} /></Touchable>
        <AppText weight="bold" size={16} numberOfLines={1} style={{ flex: 1 }}>{title}</AppText>
      </View>
      {scroll ? <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }} keyboardShouldPersistTaps="handled">{children}</ScrollView> : children}
    </SafeAreaView>
  );
}

export function ChoiceCard({ icon: I, title, text, onPress, testID }: { icon: any; title: string; text: string; onPress: () => void; testID: string }) {
  return (
    <Touchable onPress={onPress} testID={testID} style={styles.card} scale={0.98}>
      <View style={styles.icon}><I size={22} color={IMMO_COLOR} /></View>
      <View style={{ flex: 1, gap: 4 }}>
        <AppText weight="bold" size={16}>{title}</AppText>
        <AppText size={13} color={colors.textMuted} style={{ lineHeight: 18 }}>{text}</AppText>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Touchable>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  icon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: hexA(IMMO_COLOR, 0.14) },
}));
