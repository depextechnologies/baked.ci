import { router } from 'expo-router';
import React from 'react';

import { ImmoScreen } from '@/components/immo/ImmoScreen';
import { PropertyCard } from '@/components/immo/PropertyCard';
import { Button } from '@/components/ui/Button';
import { Skeleton, StateView } from '@/components/ui/StateView';
import { useFetch } from '@/hooks/useFetch';
import { favouritesVersion, useModuleFavourites } from '@/lib/favourites';
import { IMMO_COLOR, tr, type ImmoProperty } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { useSession } from '@/state/SessionContext';

export default function ImmoFavourites() {
  const { lang } = useApp();
  const { isAuthed } = useSession();
  useModuleFavourites('immo', isAuthed);
  const d = useFetch<{ items: ImmoProperty[] }>(isAuthed ? '/immo/favourites' : null, [isAuthed]);
  const ids = favouritesVersion('immo').split(',');
  const items = d.data?.items.filter((p) => ids.includes(p.id));
  return (
    <ImmoScreen title={tr(lang, 'Mes biens favoris', 'Saved properties')} testID="immo-favourites">
      {!isAuthed ? <>
        <StateView title={tr(lang, 'Connectez-vous', 'Sign in')} body={tr(lang, 'Retrouvez vos biens préférés sur tous vos appareils.', 'Keep your favourite properties on all your devices.')} testID="immo-favourites-login" />
        <Button label={tr(lang, 'Se connecter', 'Sign in')} color={IMMO_COLOR} textColor="#fff" onPress={() => router.push('/login?redirect=/immo/favourites' as any)} testID="immo-favourites-login-btn" />
      </> : null}
      {isAuthed && !d.data ? <Skeleton h={200} /> : null}
      {items?.map((p) => <PropertyCard key={p.id} p={p} />)}
      {items && !items.length ? <StateView title={tr(lang, 'Aucun favori', 'No saved properties')} body={tr(lang, 'Touchez le cœur sur une annonce pour l’enregistrer.', 'Tap the heart on a listing to save it.')} testID="immo-favourites-empty" /> : null}
      {items && !items.length ? <Button label={tr(lang, 'Voir les biens', 'Browse properties')} color={IMMO_COLOR} textColor="#fff" onPress={() => router.push('/immo/search' as any)} testID="immo-favourites-browse" /> : null}
    </ImmoScreen>
  );
}
