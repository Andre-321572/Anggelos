import { Alert, Linking, PermissionsAndroid, Platform, Vibration } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * Autorisation du micro (notes vocales et appels). Renvoie true si le micro est utilisable.
 * Sans autorisation, explique comment l'activer dans les réglages du téléphone.
 */
export async function ensureMicPermission(purpose = 'voice') {
  if (Platform.OS !== 'android') return true;
  const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;

  try {
    if (await PermissionsAndroid.check(permission)) return true;
    const result = await PermissionsAndroid.request(permission, {
      title: 'Autoriser le micro',
      message:
        purpose === 'call'
          ? 'Anggelos a besoin du micro pour que votre correspondant vous entende pendant l\'appel.'
          : 'Anggelos a besoin du micro pour enregistrer vos notes vocales.',
      buttonPositive: 'Autoriser',
      buttonNegative: 'Refuser',
    });
    if (result === PermissionsAndroid.RESULTS.GRANTED) return true;
  } catch (e) {
    // Demande impossible : on considère le micro comme refusé
  }

  Alert.alert(
    'Micro non autorisé',
    'Autorisez le micro pour Anggelos dans les réglages du téléphone (Applications → Anggelos → Autorisations).',
    [
      { text: 'Plus tard', style: 'cancel' },
      { text: 'Ouvrir les réglages', onPress: () => Linking.openSettings().catch(() => {}) },
    ]
  );
  return false;
}

// La vibration n'est utilisée que si l'APK installé la déclare (sinon Android refuse et l'app plante)
let vibrationAllowed = null;
async function canVibrate() {
  if (Platform.OS !== 'android') return true;
  if (vibrationAllowed === null) {
    try {
      vibrationAllowed = await PermissionsAndroid.check('android.permission.VIBRATE');
    } catch (e) {
      vibrationAllowed = false;
    }
  }
  return vibrationAllowed;
}

export async function vibrate(pattern, repeat = false) {
  if (await canVibrate()) Vibration.vibrate(pattern, repeat);
}

export async function stopVibration() {
  if (await canVibrate()) Vibration.cancel();
}

// Écran allumé pendant un appel (module présent dans l'APK avec Expo ; ignoré s'il manque)
const KeepAwake = requireOptionalNativeModule('ExpoKeepAwake');
const KEEP_AWAKE_TAG = 'anggelos-call';

export function keepScreenOn(on) {
  try {
    const result = on ? KeepAwake?.activate?.(KEEP_AWAKE_TAG) : KeepAwake?.deactivate?.(KEEP_AWAKE_TAG);
    result?.catch?.(() => {});
  } catch (e) {
    // Sans ce module, l'écran suit simplement sa mise en veille habituelle
  }
}
