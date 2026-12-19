import { router } from 'expo-router';
import { Heart } from 'lucide-react-native';
import React from 'react';
import { Alert, Platform, StyleSheet, type ViewStyle } from 'react-native';

import { useModuleFavourites } from '@/lib/favourites';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';
import { hexA } from '@/theme';
import { Touchable } from './ui/Button';

const COLOR = { immo: '#A659FF', auto: '#FF4C52' } as const;

export function FavHeart({ module, id, size = 16, testID, style, dark }: { module: 'immo' | 'auto'; id: string; size?: number; testID: string; style?: ViewStyle; dark?: boolean }) {
  const { lang } = useApp();
  const { isAuthed } = useSession();
  const fav = useModuleFavourites(module, isAuthed);
  const on = fav.has(id);
  const press = () => {
    if (isAuthed) return fav.toggle(id);
    const go = () => router.push(`/login?redirect=/${module}/favourites` as any);
    const title = lang === 'en' ? 'Sign in required' : 'Connexion requise';
    const body = lang === 'en' ? 'Sign in to save favourites.' : 'Connectez-vous pour enregistrer des favoris.';
    if (Platform.OS === 'web') { if (window.confirm(`${title}\n${body}`)) go(); return; }
    Alert.alert(title, body, [{ text: lang === 'en' ? 'Cancel' : 'Annuler', style: 'cancel' }, { text: lang === 'en' ? 'Sign in' : 'Se connecter', onPress: go }]);
  };
  const c = COLOR[module];
  return (
    <Touchable onPress={press} hitSlop={8} testID={testID} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={[styles.round, { backgroundColor: dark ? 'rgba(0,0,0,0.45)' : hexA('#FFFFFF', 0.92), width: size + 18, height: size + 18, borderRadius: (size + 18) / 2 }, style]}>
      <Heart size={size} color={on ? c : dark ? '#fff' : '#111'} fill={on ? c : 'transparent'} />
    </Touchable>
  );
}

const styles = StyleSheet.create({ round: { alignItems: 'center', justifyContent: 'center' } });
