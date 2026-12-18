import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { chatService } from './api';

// Appels entrants et messages non lus, interrogés toutes les 4 s tant que l'application
// est ouverte. (Application fermée : il faudra les alertes Firebase pour être prévenu.)
const INBOX_MS = 4000;
const EMPTY = { incoming_call: null, unread: [], total_unread: 0 };

export function useChatInbox(enabled) {
  const [inbox, setInbox] = useState(EMPTY);
  const refreshRef = useRef(() => {});

  useEffect(() => {
    if (!enabled) {
      setInbox(EMPTY);
      refreshRef.current = () => {};
      return undefined;
    }

    let stopped = false;
    let busy = false;
    const tick = async () => {
      if (busy || stopped || AppState.currentState !== 'active') return;
      busy = true;
      try {
        const data = await chatService.inbox();
        if (!stopped) setInbox({ ...EMPTY, ...data });
      } catch (e) {
        // Réseau coupé : nouvel essai au prochain passage
      } finally {
        busy = false;
      }
    };

    refreshRef.current = tick;
    tick();
    const timer = setInterval(tick, INBOX_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });

    return () => {
      stopped = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [enabled]);

  const unreadFor = (deliveryId) => inbox.unread.find((u) => u.delivery_id === deliveryId)?.count || 0;

  return { inbox, unreadFor, refresh: () => refreshRef.current() };
}
