import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Linking, Alert, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { courierService } from '../services/api';

export default function CourierDeliveryDetailScreen({ deliveryId, onBack }) {
  const [delivery, setDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [showOtpBox, setShowOtpBox] = useState(false);

  const fetchDetail = async () => {
    try {
      const res = await courierService.getMyDeliveries();
      const item = res.deliveries.find((d) => d.id === deliveryId);
      setDelivery(item);
    } catch (err) {
      console.log('Error fetching delivery detail', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [deliveryId]);

  const handleUpdateStatus = async (newStatus) => {
    if (newStatus === 'delivered') {
      setShowOtpBox(true);
      return;
    }

    setUpdating(true);
    try {
      await courierService.updateDeliveryStatus(deliveryId, newStatus);
      Alert.alert('Succès', `Statut mis à jour : ${newStatus.toUpperCase()}`);
      fetchDetail();
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Impossible de mettre à jour le statut.');
    } finally {
      setUpdating(false);
    }
  };

  const handleVerifyOtpAndDeliver = async () => {
    if (!otpInput || otpInput.length !== 4) {
      Alert.alert('Code OTP requis', 'Veuillez demander et saisir le code à 4 chiffres fourni par le destinataire.');
      return;
    }

    setUpdating(true);
    try {
      const res = await courierService.completeDeliveryWithOtp(deliveryId, {
        otp_code: otpInput,
      });

      Alert.alert(
        '🎉 Livraison Validée !',
        `Vos gains de ${res.courier_earnings} FCFA (85%) ont été ajoutés à votre portefeuille. Solde actuel : ${res.current_balance} FCFA`
      );
      setShowOtpBox(false);
      fetchDetail();
    } catch (err) {
      Alert.alert('Échec OTP', err.response?.data?.message || 'Code OTP incorrect.');
    } finally {
      setUpdating(false);
    }
  };

  const handleOpenNavigation = (lat, lng, label) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    Linking.openURL(url);
  };

  const handleCall = (phone) => {
    if (phone) {
      Linking.openURL(`tel:${phone}`);
    }
  };

  if (loading || !delivery) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  const leafletHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
      <style> body, html, #map { height: 100%; margin: 0; padding: 0; } </style>
    </head>
    <body>
      <div id="map"></div>
      <script>
        var map = L.map('map').setView([${delivery.pickup_latitude}, ${delivery.pickup_longitude}], 13);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

        L.marker([${delivery.pickup_latitude}, ${delivery.pickup_longitude}])
          .addTo(map).bindPopup("<b>📍 Point de Ramassage</b><br>${delivery.pickup_address}").openPopup();

        L.marker([${delivery.dropoff_latitude}, ${delivery.dropoff_longitude}])
          .addTo(map).bindPopup("<b>🏁 Point de Dépôt</b><br>${delivery.dropoff_address}");
      </script>
    </body>
    </html>
  `;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backText}>&larr; Retour</Text>
        </TouchableOpacity>
        <Text style={styles.headerCode}>{delivery.tracking_code}</Text>
      </View>

      {/* Route Map WebView */}
      <View style={styles.mapContainer}>
        <WebView originWhitelist={['*']} source={{ html: leafletHTML }} style={styles.webview} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Navigation Shortcut Buttons */}
        <View style={styles.navRow}>
          <TouchableOpacity
            style={styles.navBtn}
            onPress={() => handleOpenNavigation(delivery.pickup_latitude, delivery.pickup_longitude, 'Pickup')}>
            <Text style={styles.navBtnText}>🗺️ GPS vers Départ</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.navBtn, { backgroundColor: '#3b82f6' }]}
            onPress={() => handleOpenNavigation(delivery.dropoff_latitude, delivery.dropoff_longitude, 'Dropoff')}>
            <Text style={styles.navBtnText}>🗺️ GPS vers Arrivée</Text>
          </TouchableOpacity>
        </View>

        {/* Status Actions Bar */}
        <Text style={styles.sectionTitle}>⚡ Actions Étape de Livraison</Text>

        <View style={styles.statusButtonsContainer}>
          <TouchableOpacity
            style={[styles.statusBtn, delivery.status === 'picked_up' && styles.statusBtnActive]}
            onPress={() => handleUpdateStatus('picked_up')}
            disabled={updating || delivery.status === 'delivered'}>
            <Text style={styles.statusBtnText}>📦 Colis Ramassé</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.statusBtn, delivery.status === 'in_transit' && styles.statusBtnActive]}
            onPress={() => handleUpdateStatus('in_transit')}
            disabled={updating || delivery.status === 'delivered'}>
            <Text style={styles.statusBtnText}>🛵 En Transit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.statusBtn, styles.statusBtnDelivered, delivery.status === 'delivered' && styles.statusBtnActive]}
            onPress={() => handleUpdateStatus('delivered')}
            disabled={updating || delivery.status === 'delivered'}>
            <Text style={styles.statusBtnText}>
              {delivery.status === 'delivered' ? '✓ Livré (OTP Validé)' : '🔐 Valider Livraison par OTP'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* OTP Input Card Modal */}
        {showOtpBox && delivery.status !== 'delivered' && (
          <View style={styles.otpCard}>
            <Text style={styles.otpCardTitle}>🔐 Saisir le Code OTP Destinataire</Text>
            <Text style={styles.otpCardSub}>
              Demandez le code secret à 4 chiffres reçu par {delivery.recipient_name} pour valider la remise.
            </Text>
            <TextInput
              style={styles.otpInput}
              placeholder="Ex: 7492"
              placeholderTextColor="#64748b"
              keyboardType="number-pad"
              maxLength={4}
              value={otpInput}
              onChangeText={setOtpInput}
            />

            <View style={styles.otpActionsRow}>
              <TouchableOpacity style={styles.cancelOtpBtn} onPress={() => setShowOtpBox(false)}>
                <Text style={styles.cancelOtpText}>Annuler</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.confirmOtpBtn} onPress={handleVerifyOtpAndDeliver} disabled={updating}>
                {updating ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.confirmOtpText}>Valider & Créditer Gains 💸</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Direct Phone Call Section */}
        <View style={styles.callBox}>
          <Text style={styles.callBoxTitle}>📞 Contacts Rapides (Appel Direct)</Text>

          <TouchableOpacity style={styles.callActionBtn} onPress={() => handleCall(delivery.recipient_phone)}>
            <Text style={styles.callActionText}>📞 Appeler Destinataire ({delivery.recipient_name})</Text>
          </TouchableOpacity>

          {delivery.client && (
            <TouchableOpacity style={styles.secondaryCallBtn} onPress={() => handleCall(delivery.client.phone)}>
              <Text style={styles.secondaryCallText}>📞 Appeler Client ({delivery.client.name})</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Route Overview */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>📍 Point de Collecte :</Text>
          <Text style={styles.infoText}>{delivery.pickup_address}</Text>

          <Text style={[styles.infoTitle, { marginTop: 10 }]}>🏁 Point de Livraison :</Text>
          <Text style={styles.infoText}>{delivery.dropoff_address}</Text>

          <Text style={[styles.infoTitle, { marginTop: 10 }]}>💰 Vos Gains sur cette course (85%) :</Text>
          <Text style={styles.feeText}>{round(delivery.delivery_fee * 0.85)} FCFA (Frais total : {delivery.delivery_fee} FCFA)</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function round(val) {
  return Math.round(val);
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    paddingTop: 40,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#1e293b',
    borderRadius: 8,
  },
  backText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  headerCode: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 16,
  },
  mapContainer: {
    height: 200,
    marginHorizontal: 20,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
  },
  webview: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  navRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  navBtn: {
    flex: 1,
    backgroundColor: '#10b981',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  navBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  sectionTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  statusButtonsContainer: {
    gap: 8,
    marginBottom: 16,
  },
  statusBtn: {
    backgroundColor: '#1e293b',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  statusBtnDelivered: {
    backgroundColor: '#10b981',
    borderColor: '#10b981',
  },
  statusBtnActive: {
    borderColor: '#38bdf8',
    borderWidth: 2,
  },
  statusBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  otpCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#10b981',
  },
  otpCardTitle: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  otpCardSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginBottom: 12,
  },
  otpInput: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 12,
    color: '#ffffff',
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 6,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 12,
  },
  otpActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelOtpBtn: {
    flex: 1,
    backgroundColor: '#334155',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelOtpText: {
    color: '#cbd5e1',
    fontWeight: 'bold',
    fontSize: 12,
  },
  confirmOtpBtn: {
    flex: 2,
    backgroundColor: '#10b981',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  confirmOtpText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  callBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  callBoxTitle: {
    color: '#10b981',
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  callActionBtn: {
    backgroundColor: '#10b981',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  callActionText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 13,
  },
  secondaryCallBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryCallText: {
    color: '#38bdf8',
    fontWeight: 'bold',
    fontSize: 12,
  },
  infoCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  infoTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  infoText: {
    color: '#ffffff',
    fontSize: 13,
    marginTop: 2,
  },
  feeText: {
    color: '#10b981',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 2,
  },
});
