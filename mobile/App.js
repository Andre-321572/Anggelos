import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, SafeAreaView, StatusBar, ActivityIndicator, Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import OnboardingScreen from './src/screens/OnboardingScreen';
import AuthScreen from './src/screens/AuthScreen';
import CourierKycPendingScreen from './src/screens/CourierKycPendingScreen';
import CourierHomeScreen from './src/screens/CourierHomeScreen';
import CourierDeliveryDetailScreen from './src/screens/CourierDeliveryDetailScreen';
import ClientHomeScreen from './src/screens/ClientHomeScreen';
import ClientTrackingScreen from './src/screens/ClientTrackingScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ChatScreen from './src/screens/ChatScreen';
import CallScreen from './src/screens/CallScreen';
import MessageBanner from './src/components/MessageBanner';
import { authService, restoreSession, setAuthToken } from './src/services/api';
import { useCourierLocationSharing } from './src/services/courierLocation';
import { useKeepScreenAwake } from './src/services/keepAwake';
import { useAutoUpdate } from './src/services/autoUpdate';
import { presentNewOrderAlert, registerForPushNotifications } from './src/services/notifications';
import { useChatInbox } from './src/services/chatInbox';
import { showAvailableOrders, useNewOrderWatcher } from './src/services/orderWatcher';
import { vibrate } from './src/utils/device';
import { formatFcfa, vehicleLabel } from './src/utils/labels';

// Parcours d'accueil déjà vu sur ce téléphone
const ONBOARDING_KEY = 'anggelos_onboarding_done';

export default function App() {
  useAutoUpdate();

  const [currentUser, setCurrentUser] = useState(null);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [booting, setBooting] = useState(true);
  const [courierOnline, setCourierOnline] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(true);
  // Discussion ouverte (id de la course), appel en cours, bandeau « nouveau message »
  const [chatDeliveryId, setChatDeliveryId] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [banner, setBanner] = useState(null);
  const handledCalls = useRef(new Set());
  const seenMessages = useRef(new Map());

  const isApprovedCourier =
    currentUser?.role === 'courier' && currentUser?.courier_profile?.status === 'approved';

  // Disponibilité du livreur, reprise du serveur à chaque connexion
  useEffect(() => {
    setCourierOnline(!!currentUser?.courier_profile?.is_online);
  }, [currentUser?.id]);

  // Alertes : le jeton du téléphone est lié au compte connecté
  useEffect(() => {
    if (currentUser?.id) registerForPushNotifications();
  }, [currentUser?.id]);

  // Le livreur partage sa position tant qu'il est en ligne ou sur une course ; l'écran reste
  // allumé pendant ce temps (écran éteint, Android met l'application en pause)
  const courierWorking = isApprovedCourier && (courierOnline || !!selectedDeliveryId);
  const courierLocation = useCourierLocationSharing(courierWorking);
  useKeepScreenAwake(courierWorking);

  // Messages et appels entre le livreur et le client, tant que l'application est ouverte
  const canChat = !!currentUser && (currentUser.role === 'client' || isApprovedCourier);
  const { inbox, unreadFor, refresh: refreshInbox } = useChatInbox(canChat);

  // Appel reçu : l'écran d'appel s'ouvre par-dessus tout le reste
  const incomingCall = inbox.incoming_call;
  useEffect(() => {
    if (!incomingCall || activeCall || handledCalls.current.has(incomingCall.id)) return;
    handledCalls.current.add(incomingCall.id);
    setBanner(null);
    setActiveCall({ key: `in-${incomingCall.id}`, mode: 'incoming', call: incomingCall });
  }, [incomingCall?.id, !!activeCall]);

  // Nouveau message reçu hors de la discussion : bandeau en haut de l'écran
  useEffect(() => {
    let latest = null;
    inbox.unread.forEach((item) => {
      const seen = seenMessages.current.get(item.delivery_id) || 0;
      if (item.last_id > seen) {
        seenMessages.current.set(item.delivery_id, item.last_id);
        if (item.delivery_id !== chatDeliveryId && (!latest || item.last_id > latest.last_id)) latest = item;
      }
    });
    if (latest) {
      setBanner({ key: `${latest.delivery_id}-${latest.last_id}`, deliveryId: latest.delivery_id, from: latest.from, preview: latest.preview });
      vibrate(250);
    }
  }, [inbox]);

  // Nouvelle course proche pour le livreur en ligne et libre : sonnerie, vibration et bandeau,
  // quel que soit l'écran ouvert (l'application doit être ouverte tant que Firebase n'est pas installé)
  useNewOrderWatcher(isApprovedCourier && courierOnline && !selectedDeliveryId, (orders) => {
    const order = orders[0];
    const distance = order.distance_to_pickup_km != null ? `à ${String(Number(order.distance_to_pickup_km).toFixed(1)).replace('.', ',')} km · ` : '';
    const title = orders.length > 1 ? `${orders.length} nouvelles courses près de vous` : 'Nouvelle course près de vous';
    const text = `${distance}${vehicleLabel(order.vehicle_type)} · ${formatFcfa(order.delivery_fee)} · ${order.pickup_address || ''}`;
    presentNewOrderAlert(title, text).then((rang) => {
      if (!rang) vibrate([0, 400, 200, 400, 200, 600]);
    });
    setBanner({ key: `order-${order.id}`, kind: 'order', from: title, preview: text, action: 'Voir' });
  });

  const openBanner = () => {
    if (!banner) return;
    if (banner.kind === 'order') {
      // Retour à l'accueil du livreur, sur la liste des courses disponibles
      setBanner(null);
      setShowProfile(false);
      showAvailableOrders(true);
      return;
    }
    openChat(banner.deliveryId);
  };

  const openChat = (deliveryId) => {
    setBanner(null);
    setChatDeliveryId(deliveryId);
  };

  const closeChat = () => {
    setChatDeliveryId(null);
    refreshInbox();
  };

  // Appel lancé depuis la discussion ou l'écran de la course
  const startCall = ({ deliveryId, otherName, otherPhone }) => {
    if (activeCall) return;
    setActiveCall({ key: `out-${Date.now()}`, mode: 'outgoing', deliveryId, otherName, otherPhone });
  };

  // Reprendre la session enregistrée sur le téléphone, et savoir si l'accueil a déjà été vu
  useEffect(() => {
    Promise.all([
      restoreSession().catch(() => null),
      AsyncStorage.getItem(ONBOARDING_KEY).catch(() => '1'),
    ])
      .then(([user, seen]) => {
        // Une personne déjà connectée connaît l'application : pas d'accueil, même après déconnexion
        if (user) {
          setCurrentUser(user);
          if (seen !== '1') AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => {});
        }
        setOnboardingDone(!!user || seen === '1');
      })
      .finally(() => setBooting(false));
  }, []);

  const finishOnboarding = () => {
    setOnboardingDone(true);
    AsyncStorage.setItem(ONBOARDING_KEY, '1').catch(() => {});
  };

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    setSelectedDeliveryId(null);
    setShowProfile(false);
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (e) {
      // Hors connexion : on oublie quand même la session locale
    }
    setAuthToken(null);
    setCurrentUser(null);
    setSelectedDeliveryId(null);
    setShowProfile(false);
    setChatDeliveryId(null);
    setActiveCall(null);
    setBanner(null);
  };

  const handleRefreshUser = async () => {
    try {
      const res = await authService.getMe();
      setCurrentUser(res.user);
    } catch (e) {
      console.log('Error refreshing user status', e);
    }
  };

  // Render View depending on Role & Authentication State
  const renderContent = () => {
    if (booting) {
      return (
        <View style={styles.splash}>
          <Image source={require('./assets/logo.png')} style={styles.splashLogo} resizeMode="contain" />
          <ActivityIndicator size="large" color="#0052cc" />
        </View>
      );
    }

    if (!currentUser && !onboardingDone) {
      return <OnboardingScreen onDone={finishOnboarding} />;
    }

    if (!currentUser) {
      return <AuthScreen onLoginSuccess={handleLoginSuccess} />;
    }

    if (showProfile) {
      return (
        <ProfileScreen
          user={currentUser}
          onBack={() => setShowProfile(false)}
          onLogout={handleLogout}
          onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
        />
      );
    }

    // Role Livreur
    if (currentUser.role === 'courier') {
      const courierProfile = currentUser.courier_profile || {};

      if (courierProfile.status !== 'approved') {
        return (
          <CourierKycPendingScreen
            user={currentUser}
            onRefresh={handleRefreshUser}
            onLogout={handleLogout}
          />
        );
      }

      if (selectedDeliveryId) {
        return (
          <CourierDeliveryDetailScreen
            deliveryId={selectedDeliveryId}
            location={courierLocation}
            onBack={() => setSelectedDeliveryId(null)}
            chatUnread={unreadFor(selectedDeliveryId)}
            onOpenChat={() => openChat(selectedDeliveryId)}
            onCall={startCall}
          />
        );
      }

      return (
        <CourierHomeScreen
          user={currentUser}
          isOnline={courierOnline}
          onOnlineChange={setCourierOnline}
          location={courierLocation}
          onSelectDelivery={(id) => setSelectedDeliveryId(id)}
          onLogout={handleLogout}
          onOpenProfile={() => setShowProfile(true)}
        />
      );
    }

    // Role Client
    if (selectedDeliveryId) {
      return (
        <ClientTrackingScreen
          deliveryId={selectedDeliveryId}
          onBack={() => setSelectedDeliveryId(null)}
          chatUnread={unreadFor(selectedDeliveryId)}
          onOpenChat={() => openChat(selectedDeliveryId)}
          onCall={startCall}
        />
      );
    }

    return (
      <ClientHomeScreen
        user={currentUser}
        onSelectDelivery={(id) => setSelectedDeliveryId(id)}
        onLogout={handleLogout}
        onOpenProfile={() => setShowProfile(true)}
      />
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8fafc" />
      {renderContent()}

      {canChat && !activeCall && (
        <MessageBanner
          banner={banner}
          onOpen={openBanner}
          onHide={() => setBanner(null)}
        />
      )}

      {canChat && !!chatDeliveryId && (
        <ChatScreen key={chatDeliveryId} deliveryId={chatDeliveryId} onClose={closeChat} onCall={startCall} />
      )}

      {canChat && !!activeCall && (
        <CallScreen
          key={activeCall.key}
          session={activeCall}
          onFinished={refreshInbox}
          onClose={() => setActiveCall(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  splashLogo: {
    width: 160,
    height: 160,
    marginBottom: 24,
  },
});
