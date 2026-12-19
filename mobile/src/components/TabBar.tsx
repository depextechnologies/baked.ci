import { router } from 'expo-router';
import { ClipboardList, Compass, Grid3x3, Heart, House, LayoutGrid, User } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { MODULES } from '@/lib/modules';
import { useApp } from '@/state/AppContext';
import { useModuleNav } from '@/hooks/useModuleNav';
import { accentText, colors, themed } from '@/theme';
import { AppText } from './ui/AppText';
import { Touchable } from './ui/Button';

const ITEMS = [
  { name: 'index', icon: House, label: 'tab.home' },
  { name: 'explore', icon: Compass, label: 'tab.explore' },
  { name: 'switcher', icon: LayoutGrid, label: 'tab.switcher' },
  { name: 'activity', icon: ClipboardList, label: 'tab.activity' },
  { name: 'profile', icon: User, label: 'tab.profile' },
] as const;

type Props = { state: { index: number; routes: { key: string; name: string }[] }; navigateToTab: (key: string) => void; insets: { bottom: number } };

export function TabBar({ state, navigateToTab, insets }: Props) {
  const { t, activeContext, lang } = useApp();
  // bIMMO / bAUTO have no cart or orders: Explore becomes Categories and Activity becomes the module's Favourites.
  const listing = activeContext === 'immo' || activeContext === 'auto';
  const LISTING: Record<string, { icon: any; label: string; to: string }> = listing ? {
    explore: { icon: Grid3x3, label: lang === 'en' ? 'Categories' : 'Catégories', to: activeContext === 'immo' ? '/immo/search' : '/auto/vehicles' },
    activity: { icon: Heart, label: lang === 'en' ? 'Favourites' : 'Favoris', to: `/${activeContext}/favourites` },
  } : {};
  const { goMainHome } = useModuleNav();
  const accent = activeContext === 'baked' ? colors.accent : MODULES[activeContext].color;
  const current = state.routes[state.index]?.name;

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]} testID="tab-bar">
      {ITEMS.map(({ name, icon: BaseIcon, label }) => {
        const swap = LISTING[name];
        const Icon = swap?.icon || BaseIcon;
        const route = state.routes.find((r) => r.name === name);
        if (name === 'switcher') {
          return (
            <View key={name} style={styles.item}>
              <Touchable testID="tab-switcher" accessibilityRole="button" accessibilityLabel={t(label)} onPress={goMainHome} style={[styles.fab, { borderColor: accent }]} scale={0.92}>
                <Icon color={colors.text} size={24} />
              </Touchable>
              <AppText size={11} weight="medium" color={colors.textMuted} style={{ marginTop: 4 }}>{t(label)}</AppText>
            </View>
          );
        }
        const focused = current === name;
        const tint = focused ? accentText(accent) : colors.textMuted;
        return (
          <Touchable key={name} testID={swap ? `tab-${name === 'explore' ? 'categories' : 'favourites'}` : `tab-${name === 'index' ? 'home' : name}`} accessibilityRole="tab" accessibilityState={{ selected: focused }}
            onPress={() => (swap ? router.push(swap.to as any) : route && navigateToTab(route.key))} style={styles.item}>
            <Icon color={tint} size={23} strokeWidth={focused ? 2.4 : 2} />
            <AppText size={11} weight={focused ? 'semibold' : 'medium'} color={tint} style={{ marginTop: 4 }}>{swap ? swap.label : t(label)}</AppText>
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.tabBar, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minHeight: 52 },
  fab: {
    width: 58, height: 58, borderRadius: 29, marginTop: -26, backgroundColor: colors.surface2, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.shadow, shadowOpacity: 0.6, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 10,
  },
}));
