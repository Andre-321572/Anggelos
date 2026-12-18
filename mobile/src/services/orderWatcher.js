import { useEffect, useRef } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { courierService } from './api';
import { LOCATION_SENT_EVENT } from './courierLocation';

// Surveille les courses proches pour le livreur en ligne, quel que soit l'écran ouvert
// (portefeuille, profil, historique…). Chaque course n'est signalée qu'une fois.
// Application fermée : seules les alertes Firebase peuvent prévenir le livreur.
const WATCH_MS = 10000;
const DISMISSED_KEY = 'anggelos_dismissed_orders'; // courses écartées par le livreur (écran d'accueil)

// Événement écouté par l'accueil du livreur : { show: true } ouvre la liste des courses disponibles
export const NEW_ORDERS_EVENT = 'anggelos:new-orders';
export const showAvailableOrders = (show = true) => DeviceEventEmitter.emit(NEW_ORDERS_EVENT, { show });

export function useNewOrderWatcher(enabled, onNewOrders) {
  const callback = useRef(onNewOrders);
  callback.current = onNewOrders;

  useEffect(() => {
    if (!enabled) return undefined;

    const seen = new Set();
    let stopped = false;
    let busy = false;

    const tick = async () => {
      if (busy || stopped || AppState.currentState !== 'active') return;
      busy = true;
      try {
        const [res, rawDismissed] = await Promise.all([
          courierService.getAvailableOrders(),
          AsyncStorage.getItem(DISMISSED_KEY).catch(() => null),
        ]);
        let dismissed = [];
        try {
          dismissed = rawDismissed ? JSON.parse(rawDismissed) : [];
        } catch (e) {
          dismissed = [];
        }
        const orders = (res.deliveries || []).filter((d) => !dismissed.includes(d.id));
        const fresh = orders.filter((d) => !seen.has(d.id));
        orders.forEach((d) => seen.add(d.id));
        if (!stopped && fresh.length) {
          showAvailableOrders(false); // liste à jour si elle est affichée
          callback.current(fresh);
        }
      } catch (e) {
        // Réseau coupé : nouvel essai au prochain passage
      } finally {
        busy = false;
      }
    };

    tick();
    const timer = setInterval(tick, WATCH_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    // Position fraîche reçue par le serveur (mise en ligne, retour dans l'application) :
    // les courses proches sont recherchées aussitôt
    const located = DeviceEventEmitter.addListener(LOCATION_SENT_EVENT, tick);

    return () => {
      stopped = true;
      clearInterval(timer);
      subscription.remove();
      located.remove();
    };
  }, [enabled]);
}
