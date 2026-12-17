import React from 'react';
import { StatusBar } from 'react-native';
import { colors } from '../theme';

// Barre d'état bleue (texte blanc) pour les écrans à en-tête bleu
export default function StatusBarBlue() {
  return <StatusBar barStyle="light-content" backgroundColor={colors.primary} />;
}
