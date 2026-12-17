import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

// Mises à jour à distance (eas update).
// Au lancement, le module natif télécharge en arrière-plan la dernière version publiée
// (app.json → updates.checkAutomatically = ON_LOAD). On vérifie aussi à chaque retour
// dans l'application. Dès qu'une version est téléchargée, l'app redémarre pour l'appliquer,
// sans attendre que l'utilisateur la ferme. La session reste enregistrée sur le téléphone.
export function useAutoUpdate() {
  const { isUpdatePending } = Updates.useUpdates();

  useEffect(() => {
    if (isUpdatePending) {
      Updates.reloadAsync().catch(() => {});
    }
  }, [isUpdatePending]);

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
