import { router } from 'expo-router';
import { ClipboardList, Search } from 'lucide-react-native';
import React from 'react';

import { ChoiceCard, ImmoScreen } from '@/components/immo/ImmoScreen';
import { AppText } from '@/components/ui/AppText';
import { tr } from '@/lib/immo';
import { useApp } from '@/state/AppContext';
import { colors } from '@/theme';

export default function OwnerOptions() {
  const { lang } = useApp();
  return (
    <ImmoScreen title={tr(lang, 'Propriétaire', 'Owner')} testID="immo-owner">
      <AppText weight="black" size={24}>{tr(lang, 'Comment souhaitez-vous procéder ?', 'How would you like to proceed?')}</AppText>
      <AppText size={14} color={colors.textMuted}>{tr(lang, "Votre bien n'est jamais publié directement : un partenaire vérifié s'en occupe.", 'Your property is never published directly: a verified partner handles it.')}</AppText>
      <ChoiceCard testID="immo-owner-submit" icon={ClipboardList} title={tr(lang, 'Confier mon bien à BAKED', 'Let BAKED handle it')} onPress={() => router.push('/immo/owner-submit')}
        text={tr(lang, "Décrivez votre bien en 2 minutes, BAKED le confie à un partenaire qui vous recontacte.", 'Describe your property in 2 minutes; BAKED passes it to a partner who contacts you.')} />
      <ChoiceCard testID="immo-owner-find" icon={Search} title={tr(lang, 'Trouver un agent moi-même', 'Find an agent myself')} onPress={() => router.push('/immo/agencies')}
        text={tr(lang, 'Parcourez les agences vérifiées, leurs avis et annonces, et contactez-les.', 'Browse verified agencies, their reviews and listings, and contact them.')} />
    </ImmoScreen>
  );
}
