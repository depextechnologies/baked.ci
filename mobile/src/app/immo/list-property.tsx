import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { Building2, Home, UserRound } from 'lucide-react-native';
import React from 'react';

import { ChoiceCard, ImmoScreen } from '@/components/immo/ImmoScreen';
import { AppText } from '@/components/ui/AppText';
import { WEB_ORIGIN } from '@/lib/config';
import { tr } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors } from '@/theme';

export default function ListProperty() {
  const { lang } = useApp();
  const portal = (kind: string) => WebBrowser.openBrowserAsync(`${WEB_ORIGIN}/immo/partner/register?kind=${kind}`);
  return (
    <ImmoScreen title={tr(lang, 'Publier un bien', 'List your property')} testID="immo-list-property">
      <AppText weight="black" size={26}>{tr(lang, 'Qui êtes-vous ?', 'Who are you?')}</AppText>
      <AppText size={14} color={colors.textMuted}>{tr(lang, 'Seuls les agences et courtiers approuvés publient des annonces sur bIMMO.', 'Only approved agencies and brokers publish listings on bIMMO.')}</AppText>
      <ChoiceCard testID="immo-choice-owner" icon={Home} title={tr(lang, 'Je suis propriétaire', "I'm an owner")} onPress={() => router.push('/immo/owner')}
        text={tr(lang, 'Vendez ou louez votre bien avec une agence ou un courtier vérifié.', 'Sell or rent your property through a verified agency or broker.')} />
      <ChoiceCard testID="immo-choice-broker" icon={UserRound} title={tr(lang, 'Je suis courtier / agent', "I'm a broker / agent")} onPress={() => portal('broker')}
        text={tr(lang, 'Créez votre compte partenaire et publiez vos biens depuis le portail.', 'Create your partner account and publish properties from the portal.')} />
      <ChoiceCard testID="immo-choice-agency" icon={Building2} title={tr(lang, 'Je suis une agence immobilière', "I'm a real-estate agency")} onPress={() => portal('agency')}
        text={tr(lang, 'Inscrivez votre agence et gérez annonces et contacts au même endroit.', 'Register your agency and manage listings and leads in one place.')} />
      <AppText size={13} color={colors.textMuted} onPress={() => WebBrowser.openBrowserAsync(`${WEB_ORIGIN}/immo/partner/login`)} testID="immo-choice-login">{tr(lang, 'Déjà partenaire ? Se connecter au portail →', 'Already a partner? Sign in to the portal →')}</AppText>
    </ImmoScreen>
  );
}
