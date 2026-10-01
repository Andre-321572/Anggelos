import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { clientService } from '../services/api';

export default function ClientTrackingScreen({ deliveryId, onBack }) {
  const [delivery, setDelivery] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchDetail = async () => {
    try {
      const res = await clientService.getDeliveryDetail(deliveryId);
      setDelivery(res.delivery);
    } catch (err) {
      console.log('Error fetching delivery detail', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
    const interval = setInterval(fetchDetail, 5000); // Polling every 5 seconds for live tracking
    return () => clearInterval(interval);
  }, [deliveryId]);

  const handleCall = (phoneNumber) => {
    if (phoneNumber) {
      Linking.openURL(`tel:${phoneNumber}`);
    }
  };

  if (loading || !delivery) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#10b981" />
        <Text style={styles.loadingText}>Chargement de la carte et du suivi...</Text>
      </View>
    );
  }

  const courier = delivery.courier;
  const courierProfile = courier?.courier_profile;

  // Render Leaflet OpenStreetMap HTML content for WebView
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

        // Pickup Marker
        L.marker([${delivery.pickup_latitude}, ${delivery.pickup_longitude}])
          .addTo(map).bindPopup("<b>📍 Retrait</b><br>${delivery.pickup_address}").openPopup();

        // Dropoff Marker
        L.marker([${delivery.dropoff_latitude}, ${delivery.dropoff_longitude}])
          .addTo(map).bindPopup("<b>🏁 Arrivée</b><br>${delivery.dropoff_address}");

        ${courierProfile && courierProfile.current_latitude ? `
          L.circleMarker([${courierProfile.current_latitude}, ${courierProfile.current_longitude}], {
            color: '#10b981', radius: 10
          }).addTo(map).bindPopup("<b>🛵 Livreur ${courier.name}</b>");
        ` : ''}
      </script>
    </body>
    </html>
  `;

  return (
    <View style={styles.container}>
      {/* Top Navigation */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backText}>&larr; Retour</Text>
        </TouchableOpacity>
        <Text style={styles.headerCode}>{delivery.tracking_code}</Text>
      </View>

      {/* Leaflet OpenStreetMap View */}
      <View style={styles.mapContainer}>
        <WebView originWhitelist={['*']} source={{ html: leafletHTML }} style={styles.webview} />
      </View>

      {/* Tracking Details & Action Panel */}
      <ScrollView contentContainerStyle={styles.detailCard}>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Statut Actuel :</Text>
          <View style={styles.statusBadge}>
            <Text style={styles.statusBadgeText}>{delivery.status.toUpperCase()}</Text>
          </View>
        </View>

        {/* Courier Section */}
        {courier ? (
          <View style={styles.courierBox}>
            <View style={styles.courierInfo}>
              <Text style={styles.courierName}>🛵 {courier.name}</Text>
              <Text style={styles.courierVehicle}>
                {courierProfile?.vehicle_type || 'Moto'} &bull; Plaque: {courierProfile?.vehicle_plate || 'TG-4892'}
              </Text>
            </View>
            <TouchableOpacity style={styles.callBtn} onPress={() => handleCall(courier.phone)}>
              <Text style={styles.callBtnText}>📞 Appeler Livreur</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.noCourierBox}>
            <Text style={styles.noCourierText}>⏳ Recherche d'un livreur disponible à proximité...</Text>
          </View>
        )}

        {/* OTP Code Box */}
        {delivery.otp_code && (
          <View style={styles.otpBox}>
            <Text style={styles.otpTitle}>🔐 CODE SECRET DE LIVRAISON (OTP)</Text>
            <Text style={styles.otpCode}>{delivery.otp_code}</Text>
            <Text style={styles.otpNotice}>
              Communiquez ce code à 4 chiffres au destinataire ({delivery.recipient_name}). Le livreur devra le saisir pour valider la remise du colis.
            </Text>
          </View>
        )}

        {/* Recipient Section */}
        <View style={styles.recipientBox}>
          <Text style={styles.recipientTitle}>👤 Destinataire : {delivery.recipient_name}</Text>
          <Text style={styles.recipientPhone}>Tél: {delivery.recipient_phone}</Text>
          <TouchableOpacity style={styles.secondaryCallBtn} onPress={() => handleCall(delivery.recipient_phone)}>
            <Text style={styles.secondaryCallText}>📞 Appeler Destinataire</Text>
          </TouchableOpacity>
        </View>

        {/* Route Details */}
        <Text style={styles.routeHeader}>📍 Retrait : {delivery.pickup_address}</Text>
        <Text style={styles.routeHeader}>🏁 Arrivée : {delivery.dropoff_address}</Text>
        <Text style={styles.feeText}>Tarif de livraison : {delivery.delivery_fee} FCFA</Text>

        {/* Proof of Delivery (POD) Details */}
        {delivery.status === 'delivered' && (
          <View style={styles.podBox}>
            <Text style={styles.podTitle}>📜 Preuve de Livraison Numérique (POD)</Text>

            {delivery.pod_photo_path && (
              <View style={styles.podItem}>
                <Text style={styles.podItemLabel}>📷 Photo de dépôt du colis :</Text>
                <TouchableOpacity onPress={() => Linking.openURL(`http://localhost:8000/storage/${delivery.pod_photo_path}`)}>
                  <Text style={styles.podLinkText}>Voir la photo du colis ↗</Text>
                </TouchableOpacity>
              </View>
            )}

            {delivery.recipient_signature_path && (
              <View style={styles.podItem}>
                <Text style={styles.podItemLabel}>✍️ Signature tactile destinataire :</Text>
                <TouchableOpacity onPress={() => Linking.openURL(`http://localhost:8000/storage/${delivery.recipient_signature_path}`)}>
                  <Text style={styles.podLinkText}>Voir la signature ↗</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 5-Star Rating & Review Form */}
            <View style={styles.ratingSection}>
              <Text style={styles.ratingTitle}>⭐ Évaluer la prestation du livreur</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity
                    key={star}
                    onPress={async () => {
                      try {
                        await clientService.rateDelivery(delivery.id, star);
                        Alert.alert('Merci !', `Vous avez attribué ${star} étoile(s) à cette livraison.`);
                        fetchDetail();
                      } catch (err) {
                        Alert.alert('Erreur', 'Impossible d\'enregistrer l\'évaluation.');
                      }
                    }}
                  >
                    <Text style={styles.starIcon}>
                      {delivery.rating && delivery.rating >= star ? '⭐' : '☆'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {delivery.rating && (
                <Text style={styles.ratingStatusText}>
                  Note enregistrée : {delivery.rating} / 5 ⭐
                </Text>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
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
  loadingText: {
    color: '#10b981',
    marginTop: 12,
    fontSize: 14,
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
    height: 250,
    marginHorizontal: 20,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
  },
  webview: {
    flex: 1,
  },
  detailCard: {
    padding: 20,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  statusLabel: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  statusBadge: {
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusBadgeText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 11,
  },
  courierBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  courierName: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  courierVehicle: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  callBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  callBtnText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 12,
  },
  noCourierBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.2)',
  },
  noCourierText: {
    color: '#fbbf24',
    fontSize: 12,
    textAlign: 'center',
  },
  otpBox: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#10b981',
    alignItems: 'center',
  },
  otpTitle: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  otpCode: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 8,
    marginVertical: 4,
  },
  otpNotice: {
    color: '#94a3b8',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 2,
  },
  recipientBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  recipientTitle: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  recipientPhone: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
    marginBottom: 10,
  },
  secondaryCallBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryCallText: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 12,
  },
  routeHeader: {
    color: '#cbd5e1',
    fontSize: 13,
    marginBottom: 6,
  },
  feeText: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 16,
    marginTop: 10,
  },
  podBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  podTitle: {
    color: '#38bdf8',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  podItem: {
    marginBottom: 10,
  },
  podItemLabel: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 2,
  },
  podLinkText: {
    color: '#10b981',
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  ratingSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#334155',
    alignItems: 'center',
  },
  ratingTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 6,
  },
  starIcon: {
    fontSize: 28,
  },
  ratingStatusText: {
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
});
