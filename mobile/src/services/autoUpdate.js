import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

// Mises à jour à distance (eas update).
// Au lancement, le module natif télécharge en arrière-plan la dernière version publiée
// (app.json → updates.checkAutomatically = ON_LOAD). On vérifie aussi à chaque retour
// dans l'application. Dès qu'une version est téléchargée, l'app redémarre pour l'appliquer,
// sans attendre que l'utilisateur la ferme. La session reste enregistrée sur le téléphone.

// Écrans où un redémarrage ferait perdre ce qui est en cours (formulaire, photos, course).
// Tant qu'un de ces écrans est ouvert, la mise à jour est téléchargée mais appliquée
// seulement quand la personne le quitte.
let holds = 0;
const holdListeners = new Set();
const notifyHolds = () => holdListeners.forEach((listener) => listener(holds > 0));

export function useHoldUpdates(active = true) {
  useEffect(() => {
    if (!active) return undefined;
    holds += 1;
    notifyHolds();
    return () => {
      holds -= 1;
      notifyHolds();
    };
  }, [active]);
}

export function useAutoUpdate() {
  const { isUpdatePending } = Updates.useUpdates();
  const [held, setHeld] = useState(holds > 0);

  useEffect(() => {
    holdListeners.add(setHeld);
    setHeld(holds > 0); // un écran a pu se bloquer avant cet abonnement
    return () => holdListeners.delete(setHeld);
  }, []);

  useEffect(() => {
    if (isUpdatePending && !held) {
      Updates.reloadAsync().catch(() => {});
    }
  }, [isUpdatePending, held]);

  useEffect(() => {
    // Rien à faire avec `expo start` : le code vient directement de l'ordinateur
    if (__DEV__ || !Updates.isEnabled) return undefined;

    let checking = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (result.isAvailable) {
          await Updates.fetchUpdateAsync();
        }
      } catch (e) {
        // Hors connexion ou serveur injoignable : on réessaiera au prochain retour
      } finally {
        checking = false;
      }
    };

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, []);
}
