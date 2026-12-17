import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking, ActivityIndicator, Alert, Share } from 'react-native';
import { WebView } from 'react-native-webview';
import { clientService } from '../services/api';
import { MAP_ORIGIN } from '../services/geo';
import { PAYMENT_METHODS, PAYMENT_STATUS, formatFcfa, statusColor, statusLabel, vehicleLabel } from '../utils/labels';

const POLL_MS = 5000;
const CLOSED = ['delivered', 'cancelled'];

export default function ClientTrackingScreen({ deliveryId, onBack }) {
  const [delivery, setDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const webRef = useRef(null);

  const fetchDetail = async () => {
    try {
      const res = await clientService.getDeliveryDetail(deliveryId);
      setDelivery(res.delivery);
    } catch (err) {
      console.log('Error fetching delivery detail', err?.message);
    } finally {
      setLoading(false);
    }
  };

  // Suivi en direct tant que la course n'est pas terminée
  const isClosed = CLOSED.includes(delivery?.status);
  useEffect(() => {
    fetchDetail();
    if (isClosed) return undefined;
    const interval = setInterval(fetchDetail, POLL_MS);
    return () => clearInterval(interval);
  }, [deliveryId, isClosed]);

  // La carte est construite une fois ; seule la position du livreur est mise à jour
  const mapHtml = useMemo(() => (delivery ? buildTrackingMap(delivery) : null), [delivery?.id]);

  const courier = delivery?.courier;
  const courierProfile = courier?.courier_profile;
  const courierLat = courierProfile?.current_latitude;
  const courierLng = courierProfile?.current_longitude;
  const showCourierOnMap = !!courier && !isClosed && courierLat != null && courierLng != null;

  useEffect(() => {
    if (!mapReady || !webRef.current) return;
    const point = showCourierOnMap ? [Number(courierLat), Number(courierLng)] : null;
    webRef.current.injectJavaScript(`window.setCourier(${JSON.stringify(point)}); true;`);
  }, [mapReady, showCourierOnMap, courierLat, courierLng]);

  const handleCall = (phoneNumber) => {
    if (phoneNumber) Linking.openURL(`tel:${phoneNumber}`);
  };

  const shareCode = () => {
    Share.share({
      message: `Bonjour ${delivery.recipient_name}, votre colis Anggelos (${delivery.tracking_code}) arrive. Code de remise à donner au livreur : ${delivery.otp_code}`,
    }).catch(() => {});
  };

  const cancelDelivery = () => {
    Alert.alert('Annuler la course ?', 'La recherche de livreur sera arrêtée.', [
      { text: 'Non', style: 'cancel' },
      {
        text: 'Oui, annuler',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await clientService.cancelDelivery(delivery.id);
            fetchDetail();
          } catch (err) {
            Alert.alert('Annulation impossible', err.response?.data?.message || err.message);
            fetchDetail();
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  };

  const rate = async (star) => {
    try {
      await clientService.rateDelivery(delivery.id, star);
      Alert.alert('Merci !', `Vous avez donné ${star} étoile(s) à cette livraison.`);
      fetchDetail();
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Impossible d\'enregistrer l\'évaluation.');
    }
  };

  if (loading || !delivery) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#10b981" />
        <Text style={styles.loadingText}>Chargement du suivi…</Text>
        {!loading && (
          <TouchableOpacity style={[styles.backBtn, { marginTop: 16 }]} onPress={onBack}>
            <Text style={styles.backText}>&larr; Retour</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const status = delivery.status;
  const storageUrl = (path) => `${MAP_ORIGIN}/storage/${path}`;

  return (
    <View style={styles.container}>
      {/* Top Navigation */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backText}>&larr; Retour</Text>
        </TouchableOpacity>
        <Text style={styles.headerCode}>{delivery.tracking_code}</Text>
      </View>

      <View style={styles.mapContainer}>
        <WebView
          ref={webRef}
          originWhitelist={['*']}
          source={{ html: mapHtml, baseUrl: MAP_ORIGIN }}
          onMessage={(event) => event.nativeEvent.data === 'ready' && setMapReady(true)}
          style={styles.webview}
        />
      </View>

      <ScrollView contentContainerStyle={styles.detailCard}>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: statusColor(status) }]} />
          <Text style={[styles.statusText, { color: statusColor(status) }]}>{statusLabel(status)}</Text>
        </View>

        {/* Livreur */}
        {status === 'pending' ? (
          <View style={styles.searchingBox}>
            <ActivityIndicator color="#fbbf24" />
            <Text style={styles.searchingText}>
              Recherche d'un livreur ({vehicleLabel(delivery.vehicle_type)}) près du point de départ…
            </Text>
            <TouchableOpacity style={styles.cancelBtn} onPress={cancelDelivery} disabled={cancelling}>
              {cancelling ? <ActivityIndicator color="#f43f5e" /> : <Text style={styles.cancelText}>Annuler la course</Text>}
            </TouchableOpacity>
          </View>
        ) : courier ? (
          <View style={styles.courierBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.courierName}>🛵 {courier.name}</Text>
              <Text style={styles.courierVehicle}>
                {vehicleLabel(courierProfile?.vehicle_type)}
                {courierProfile?.vehicle_plate ? ` · ${courierProfile.vehicle_plate}` : ''}
              </Text>
            </View>
            {!isClosed && (
              <TouchableOpacity style={styles.callBtn} onPress={() => handleCall(courier.phone)}>
                <Text style={styles.callBtnText}>📞 Appeler</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {/* Code de remise */}
        {!!delivery.otp_code && !isClosed && (
          <View style={styles.otpBox}>
            <Text style={styles.otpTitle}>CODE DE REMISE</Text>
            <Text style={styles.otpCode}>{delivery.otp_code}</Text>
            <Text style={styles.otpNotice}>
              Transmettez ce code à {delivery.recipient_name} : le livreur le lui demandera avant de remettre le colis.
            </Text>
            <TouchableOpacity style={styles.shareBtn} onPress={shareCode}>
              <Text style={styles.shareText}>📤 Envoyer le code au destinataire</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Paiement */}
        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Frais de livraison</Text>
          <Text style={styles.feeText}>{formatFcfa(delivery.delivery_fee)}</Text>
          {delivery.payment_method ? (
            <Text style={styles.infoSub}>
              {PAYMENT_METHODS[delivery.payment_method] || delivery.payment_method} ·{' '}
              {PAYMENT_STATUS[delivery.payment_status] || delivery.payment_status}
            </Text>
          ) : (
            <Text style={styles.infoSub}>Facturé au marchand</Text>
          )}
        </View>

        {/* Destinataire et trajet */}
        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Destinataire</Text>
          <Text style={styles.infoMain}>{delivery.recipient_name} · {delivery.recipient_phone}</Text>
          <Text style={[styles.infoLabel, { marginTop: 10 }]}>Trajet</Text>
          <Text style={styles.routeText}>🟢 {delivery.pickup_address}</Text>
          <Text style={styles.routeText}>🔴 {delivery.dropoff_address}</Text>
        </View>

        {/* Preuve de livraison et évaluation */}
        {status === 'delivered' && (
          <View style={styles.podBox}>
            <Text style={styles.podTitle}>✓ Colis remis</Text>

            {!!delivery.pod_photo_path && (
              <TouchableOpacity onPress={() => Linking.openURL(storageUrl(delivery.pod_photo_path))}>
                <Text style={styles.podLinkText}>📷 Voir la photo de remise ↗</Text>
              </TouchableOpacity>
            )}
            {!!delivery.recipient_signature_path && (
              <TouchableOpacity onPress={() => Linking.openURL(storageUrl(delivery.recipient_signature_path))}>
                <Text style={styles.podLinkText}>✍️ Voir la signature ↗</Text>
              </TouchableOpacity>
            )}

            <View style={styles.ratingSection}>
              <Text style={styles.ratingTitle}>Notez votre livreur</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => rate(star)}>
                    <Text style={styles.starIcon}>{delivery.rating >= star ? '⭐' : '☆'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {!!delivery.rating && <Text style={styles.ratingStatusText}>Note enregistrée : {delivery.rating} / 5</Text>}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

// Texte sûr dans la page de la carte (les adresses sont saisies par les utilisateurs)
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsString = (value) => JSON.stringify(escapeHtml(value)).replace(/</g, '\\u003c');

function buildTrackingMap(delivery) {
  const pickup = [Number(delivery.pickup_latitude), Number(delivery.pickup_longitude)];
  const dropoff = [Number(delivery.dropoff_latitude), Number(delivery.dropoff_longitude)];

  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>html, body, #map { height: 100%; margin: 0; padding: 0; }</style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    var pickup = ${JSON.stringify(pickup)};
    var dropoff = ${JSON.stringify(dropoff)};
    L.circleMarker(pickup, { radius: 10, color: '#fff', weight: 3, fillColor: '#10b981', fillOpacity: 1 })
      .addTo(map).bindPopup('<b>Départ</b><br>' + ${jsString(delivery.pickup_address)});
    L.circleMarker(dropoff, { radius: 10, color: '#fff', weight: 3, fillColor: '#f43f5e', fillOpacity: 1 })
      .addTo(map).bindPopup('<b>Arrivée</b><br>' + ${jsString(delivery.dropoff_address)});
    var line = L.polyline([pickup, dropoff], { color: '#0052cc', weight: 3, dashArray: '6 8' }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [30, 30], maxZoom: 16 });

    var courier = null;
    var courierIcon = L.divIcon({ html: '<div style="font-size:26px;line-height:26px">🛵</div>', className: '', iconSize: [26, 26], iconAnchor: [13, 13] });
    var followed = false;
    window.setCourier = function (point) {
      if (!point) {
        if (courier) { map.removeLayer(courier); courier = null; }
        return;
      }
      if (!courier) {
        courier = L.marker(point, { icon: courierIcon }).addTo(map);
      } else {
        courier.setLatLng(point);
      }
      if (!followed) {
        map.fitBounds(L.latLngBounds([pickup, dropoff, point]), { padding: [30, 30], maxZoom: 16 });
        followed = true;
      }
    };
    window.ReactNativeWebView.postMessage('ready');
  </script>
</body>
</html>`;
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
    paddingBottom: 40,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  searchingBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    alignItems: 'center',
    gap: 10,
  },
  searchingText: {
    color: '#fbbf24',
    fontSize: 13,
    textAlign: 'center',
  },
  cancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#f43f5e',
  },
  cancelText: {
    color: '#f43f5e',
    fontWeight: 'bold',
    fontSize: 12,
  },
  courierBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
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
    fontSize: 12,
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
  shareBtn: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#1e293b',
  },
  shareText: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 12,
  },
  infoBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  infoLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  infoMain: {
    color: '#ffffff',
    fontSize: 13,
    marginTop: 2,
  },
  infoSub: {
    color: '#cbd5e1',
    fontSize: 12,
    marginTop: 2,
  },
  feeText: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 18,
    marginTop: 2,
  },
  routeText: {
    color: '#cbd5e1',
    fontSize: 13,
    marginTop: 4,
  },
  podBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  podTitle: {
    color: '#10b981',
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  podLinkText: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  ratingSection: {
    marginTop: 8,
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
