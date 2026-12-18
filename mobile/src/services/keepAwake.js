import { useEffect } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';

// Livreur en ligne : l'écran du téléphone reste allumé tant qu'Anggelos est ouvert.
// Écran éteint, Android met l'application en pause : plus de position envoyée, plus de
// recherche de courses, donc aucune sonnerie. Les applications de livraison font de même.
// (Le module est chargé avec précaution, comme les notifications : un APK qui ne l'aurait
// pas continue de fonctionner, simplement sans cette fonction.)
const TAG = 'anggelos-courier-online';

let keepAwake;

function loadKeepAwake() {
  if (keepAwake !== undefined) return keepAwake;
  keepAwake = null;
  try {
    if (requireOptionalNativeModule('ExpoKeepAwake')) {
      keepAwake = require('expo-keep-awake');
    }
  } catch (e) {
    keepAwake = null;
  }
  return keepAwake;
}

export const canKeepScreenAwake = () => !!loadKeepAwake();

export function useKeepScreenAwake(active) {
  useEffect(() => {
    if (!active) return undefined;
    const module = loadKeepAwake();
    if (!module) return undefined;

    module.activateKeepAwakeAsync(TAG).catch(() => {});
    return () => {
      Promise.resolve()
        .then(() => module.deactivateKeepAwake(TAG))
        .catch(() => {});
    };
  }, [active]);
}
