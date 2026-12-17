import React, { useState, useEffect } from 'react';
import { StyleSheet, View, SafeAreaView, StatusBar, ActivityIndicator, Image } from 'react-native';

import AuthScreen from './src/screens/AuthScreen';
import CourierKycPendingScreen from './src/screens/CourierKycPendingScreen';
import CourierHomeScreen from './src/screens/CourierHomeScreen';
import CourierDeliveryDetailScreen from './src/screens/CourierDeliveryDetailScreen';
import ClientHomeScreen from './src/screens/ClientHomeScreen';
import ClientTrackingScreen from './src/screens/ClientTrackingScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { authService, restoreSession, setAuthToken } from './src/services/api';
import { useCourierLocationSharing } from './src/services/courierLocation';
import { useAutoUpdate } from './src/services/autoUpdate';

export default function App() {
  useAutoUpdate();

  const [currentUser, setCurrentUser] = useState(null);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [booting, setBooting] = useState(true);
  const [courierOnline, setCourierOnline] = useState(false);

  const isApprovedCourier =
    currentUser?.role === 'courier' && currentUser?.courier_profile?.status === 'approved';

  // Disponibilité du livreur, reprise du serveur à chaque connexion
  useEffect(() => {
    setCourierOnline(!!currentUser?.courier_profile?.is_online);
  }, [currentUser?.id]);

  // Le livreur partage sa position tant qu'il est en ligne ou sur une course
  const courierLocation = useCourierLocationSharing(
    isApprovedCourier && (courierOnline || !!selectedDeliveryId)
  );

  // Reprendre la session enregistrée sur le téléphone
  useEffect(() => {
    restoreSession()
      .then((user) => {
        if (user) setCurrentUser(user);
      })
      .finally(() => setBooting(false));
  }, []);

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
            onBack={() => setSelectedDeliveryId(null)}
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
