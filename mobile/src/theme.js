// Thème clair commun à toute l'application (couleurs Anggelos du site web)

export const colors = {
  bg: '#f1f5f9',
  card: '#ffffff',
  border: '#e2e8f0',
  input: '#f8fafc',

  text: '#0f172a',
  textMuted: '#64748b',
  textSoft: '#94a3b8',

  primary: '#0052cc',
  primaryDark: '#003399',
  primarySoft: '#e8f0fe',

  success: '#059669',
  successSoft: '#d1fae5',
  warning: '#b45309',
  warningSoft: '#fef3c7',
  danger: '#dc2626',
  dangerSoft: '#fee2e2',

  pickup: '#059669',
  dropoff: '#dc2626',
  white: '#ffffff',
};

export const shadow = {
  shadowColor: '#0f172a',
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

// Éléments récurrents : en-tête bleu, cartes blanches, champs de saisie
export const common = {
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  // La barre d'état Android est au-dessus de l'écran (non transparente) : <StatusBarBlue />
  header: {
    backgroundColor: colors.primary,
    paddingTop: 16,
    paddingBottom: 18,
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  input: {
    backgroundColor: colors.input,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
};
