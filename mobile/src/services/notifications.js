import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import Constants from 'expo-constants';
import { authService } from './api';

// Canaux Android (identiques à ceux de PushNotificationService côté serveur)
export const CHANNEL_NEW_ORDERS = 'courses';
export const CHANNEL_DEFAULT = 'default';

/**
 * Le module d'alertes n'existe que dans les APK construits avec expo-notifications.
 * Sur un APK plus ancien (mis à jour sans nouveau build), l'importer ferait planter
 * l'application : on le charge seulement s'il est présent, sinon tout fonctionne
 * sans alertes.
 */
let cached;
function getNotifications() {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    if (requireOptionalNativeModule('ExpoPushTokenManager')) {
      cached = require('expo-notifications');
      // Notification affichée même quand l'application est ouverte
      cached.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }
  } catch (e) {
    cached = null;
  }
  return cached;
}

async function createChannels(Notifications) {
  if (Platform.OS !== 'android') return;

  // Nouvelles courses : sifflet, vibration longue, visible sur l'écran verrouillé
  await Notifications.setNotificationChannelAsync(CHANNEL_NEW_ORDERS, {
    name: 'Nouvelles courses',
    description: 'Alerte sonore quand une course ou un déménagement vous est proposé.',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'course.wav',
    vibrationPattern: [0, 400, 200, 400, 200, 600],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
  });

  await Notifications.setNotificationChannelAsync(CHANNEL_DEFAULT, {
    name: 'Suivi des livraisons',
    description: 'Course acceptée, colis récupéré, colis livré…',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
  });
}

/**
 * Demande l'autorisation, récupère le jeton Expo du téléphone et l'envoie au
 * serveur. Sans Firebase configuré dans l'APK, le jeton n'est pas disponible :
 * l'application continue de fonctionner, sans alertes.
 */
export async function registerForPushNotifications() {
  const Notifications = getNotifications();
  if (!Notifications) return null;

  try {
    await createChannels(Notifications);

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await authService.savePushToken(token);
    return token;
  } catch (e) {
    console.log('Notifications indisponibles', e?.message);
    return null;
  }
}

/**
 * Appelle onNewOrder quand une alerte « nouvelle course » arrive pendant que
 * l'application est ouverte, ou quand le livreur touche cette alerte.
 */
export function useNewOrderListener(onNewOrder) {
  const callback = useRef(onNewOrder);
  callback.current = onNewOrder;

  useEffect(() => {
    const Notifications = getNotifications();
    if (!Notifications) return undefined;

    const isNewOrder = (notification) => notification?.request?.content?.data?.type === 'new_order';

    const received = Notifications.addNotificationReceivedListener((notification) => {
      if (isNewOrder(notification)) callback.current();
    });
    const opened = Notifications.addNotificationResponseReceivedListener((response) => {
      if (isNewOrder(response?.notification)) callback.current();
    });

    return () => {
      received.remove();
      opened.remove();
    };
  }, []);
}

/**
 * Sonnerie « nouvelle course » déclenchée par l'application ouverte (notification
 * locale sur le canal des courses : son course.wav et vibration). Fonctionne sans
 * Firebase. Renvoie false si le module d'alertes est absent de l'APK installé.
 */
export async function presentNewOrderAlert(title, body) {
  const Notifications = getNotifications();
  if (!Notifications) return false;

  try {
    await createChannels(Notifications);
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'course.wav', data: { type: 'new_order' } },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_NEW_ORDERS } : null,
    });
    return true;
  } catch (e) {
    console.log('Alerte locale impossible', e?.message);
    return false;
  }
}
