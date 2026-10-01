import React, { useState } from 'react';
import { StyleSheet, View, SafeAreaView, StatusBar } from 'react-native';

import AuthScreen from './src/screens/AuthScreen';
import CourierKycPendingScreen from './src/screens/CourierKycPendingScreen';
import CourierHomeScreen from './src/screens/CourierHomeScreen';
import CourierDeliveryDetailScreen from './src/screens/CourierDeliveryDetailScreen';
import ClientHomeScreen from './src/screens/ClientHomeScreen';
import ClientTrackingScreen from './src/screens/ClientTrackingScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { authService } from './src/services/api';

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState(null);
  const [showProfile, setShowProfile] = useState(false);

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    setSelectedDeliveryId(null);
    setShowProfile(false);
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (e) {
      // Ignore
    }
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
});
