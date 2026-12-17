import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { courierService } from './api';

// Envoi au serveur : au plus toutes les 15 s quand le livreur bouge, et au moins
// une fois par minute à l'arrêt (le serveur ignore une position de plus de 10 min).
const MIN_SEND_INTERVAL_MS = 15000;
const HEARTBEAT_MS = 60000;

/**
 * Partage la position GPS du livreur tant que `active` est vrai (en ligne ou en course).
 * Fonctionne quand l'application est ouverte (premier plan).
 *
 * Renvoie { status, lastSentAt } :
 *   status : idle | starting | sharing | denied | unavailable | error
 */
export function useCourierLocationSharing(active) {
  const [state, setState] = useState({ status: 'idle', lastSentAt: null });

  useEffect(() => {
    if (!active) {
      setState({ status: 'idle', lastSentAt: null });
      return undefined;
    }

    let cancelled = false;
    let subscription = null;
    let heartbeat = null;
    let latest = null;
    let lastSent = 0;
    let sending = false;

    const update = (patch) => {
      if (!cancelled) setState((prev) => ({ ...prev, ...patch }));
    };

    const send = async () => {
      if (!latest || sending || cancelled) return;
      sending = true;
      lastSent = Date.now();
      try {
        await courierService.updateLocation(latest.latitude, latest.longitude);
        update({ status: 'sharing', lastSentAt: Date.now() });
      } catch (e) {
        update({ status: 'error' });
      } finally {
        sending = false;
      }
    };

    const remember = (pos) => {
      latest = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    };

    (async () => {
      update({ status: 'starting' });
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (status !== 'granted') {
          update({ status: 'denied' });
          return;
        }

        // Premier envoi immédiat (dernière position connue si le GPS tarde)
        const first =
          (await Location.getLastKnownPositionAsync({ maxAge: 120000 })) ||
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (cancelled) return;
        if (first) {
          remember(first);
          await send();
        }

        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 10000, distanceInterval: 25 },
          (pos) => {
            remember(pos);
            if (Date.now() - lastSent >= MIN_SEND_INTERVAL_MS) send();
          }
        );
        if (cancelled) {
          subscription.remove();
          return;
        }

        heartbeat = setInterval(() => {
          if (Date.now() - lastSent >= HEARTBEAT_MS) send();
        }, HEARTBEAT_MS / 2);
      } catch (e) {
        // GPS désactivé dans les réglages du téléphone, par exemple
        update({ status: 'unavailable' });
      }
    })();

    return () => {
      cancelled = true;
      if (subscription) subscription.remove();
      if (heartbeat) clearInterval(heartbeat);
    };
  }, [active]);

  return state;
}

export const LOCATION_STATUS_TEXT = {
  starting: 'Activation du GPS…',
  sharing: 'Position partagée',
  denied: 'Localisation refusée : autorisez-la dans les réglages du téléphone pour recevoir des courses.',
  unavailable: 'GPS désactivé : activez la localisation du téléphone pour recevoir des courses.',
  error: 'Envoi de la position impossible : vérifiez votre connexion Internet.',
};
