import { useEffect, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import * as Location from 'expo-location';
import { courierService } from './api';

// Émis quand une position fraîche vient d'arriver au serveur (mise en ligne, retour dans
// l'application) : la recherche de courses repart aussitôt, sans attendre son prochain passage.
export const LOCATION_SENT_EVENT = 'anggelos:location-sent';

// Envoi au serveur : au plus toutes les 15 s quand le livreur bouge, et au moins
// une fois par minute à l'arrêt (le serveur ignore une position de plus de 10 min).
// Pendant une course, le client suit le livreur en direct : envoi toutes les 5 s.
const MODES = {
  normal: {
    minSendMs: 15000,
    heartbeatMs: 60000,
    watch: { accuracy: Location.Accuracy.Balanced, timeInterval: 10000, distanceInterval: 25 },
  },
  live: {
    minSendMs: 5000,
    heartbeatMs: 20000,
    watch: { accuracy: Location.Accuracy.High, timeInterval: 4000, distanceInterval: 8 },
  },
};

/**
 * Partage la position GPS du livreur tant que `active` est vrai (en ligne ou en course).
 * Fonctionne quand l'application est ouverte (premier plan).
 *
 * Renvoie { status, lastSentAt, coords, live } :
 *   status : idle | starting | sharing | denied | unavailable | error
 *   coords : dernière position envoyée { latitude, longitude }
 *   live   : vrai pendant une course (envoi plus fréquent, signalé par le serveur)
 */
export function useCourierLocationSharing(active) {
  const [state, setState] = useState({ status: 'idle', lastSentAt: null, coords: null });
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!active) {
      setState({ status: 'idle', lastSentAt: null, coords: null });
      setLive(false);
      return undefined;
    }

    const mode = live ? MODES.live : MODES.normal;

    let cancelled = false;
    let subscription = null;
    let heartbeat = null;
    let appStateSub = null;
    let latest = null;
    let lastSent = 0;
    let sending = false;

    const update = (patch) => {
      if (!cancelled) setState((prev) => ({ ...prev, ...patch }));
    };

    const send = async (announce = false) => {
      if (!latest || sending || cancelled) return;
      sending = true;
      lastSent = Date.now();
      const sent = latest;
      try {
        const res = await courierService.updateLocation(sent.latitude, sent.longitude);
        update({ status: 'sharing', lastSentAt: Date.now(), coords: sent });
        if (announce && !cancelled) DeviceEventEmitter.emit(LOCATION_SENT_EVENT);
        // Le serveur indique si une course est en cours : on change de rythme d'envoi
        if (!cancelled && typeof res?.in_delivery === 'boolean' && res.in_delivery !== live) {
          setLive(res.in_delivery);
        }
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
      // Au changement de rythme (début ou fin de course), pas de retour à « Activation du GPS »
      if (!cancelled) setState((prev) => (prev.status === 'idle' ? { ...prev, status: 'starting' } : prev));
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
          await send(true);
        }

        subscription = await Location.watchPositionAsync(mode.watch, (pos) => {
          remember(pos);
          if (Date.now() - lastSent >= mode.minSendMs) send();
        });
        if (cancelled) {
          subscription.remove();
          return;
        }

        heartbeat = setInterval(() => {
          if (Date.now() - lastSent >= mode.heartbeatMs) send();
        }, mode.heartbeatMs / 2);

        // Retour dans l'application (écran rallumé, autre application quittée) : la position
        // envoyée avant la pause peut être trop ancienne, on en envoie une fraîche tout de suite
        appStateSub = AppState.addEventListener('change', async (state) => {
          if (state !== 'active' || cancelled) return;
          try {
            const pos =
              (await Location.getLastKnownPositionAsync({ maxAge: 30000 })) ||
              (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
            if (pos && !cancelled) remember(pos);
          } catch (e) {
            // GPS momentanément indisponible : la dernière position connue est renvoyée
          }
          send(true);
        });
      } catch (e) {
        // GPS désactivé dans les réglages du téléphone, par exemple
        update({ status: 'unavailable' });
      }
    })();

    return () => {
      cancelled = true;
      if (subscription) subscription.remove();
      if (heartbeat) clearInterval(heartbeat);
      if (appStateSub) appStateSub.remove();
    };
  }, [active, live]);

  return { ...state, live };
}

export const LOCATION_STATUS_TEXT = {
  starting: 'Activation du GPS…',
  sharing: 'Position partagée',
  denied: 'Localisation refusée : autorisez-la dans les réglages du téléphone pour recevoir des courses.',
  unavailable: 'GPS désactivé : activez la localisation du téléphone pour recevoir des courses.',
  error: 'Envoi de la position impossible : vérifiez votre connexion Internet.',
};
