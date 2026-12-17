import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Linking, Alert, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { courierService, paymentService } from '../services/api';
import { MAP_ORIGIN } from '../services/geo';
import { PAYMENT_METHODS, formatFcfa, statusColor, statusLabel, vehicleLabel } from '../utils/labels';

const ATTEMPT_PROBLEM = {
  failed: 'La dernière demande a été refusée.',
  expired: 'La dernière demande a expiré sans être validée.',
  cancelled: 'La dernière demande a été annulée par le payeur.',
};
const PAYMENT_POLL_MS = 5000;

export default function CourierDeliveryDetailScreen({ deliveryId, onBack }) {
  const [delivery, setDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [otpInput, setOtpInput] = useState('');

  // Encaissement
  const [mobileMethods, setMobileMethods] = useState([]);
  const [showMobileMoney, setShowMobileMoney] = useState(false);
  const [mmMethod, setMmMethod] = useState(null);
  const [mmPhone, setMmPhone] = useState('');
  const [latestAttempt, setLatestAttempt] = useState(null);
  const [paying, setPaying] = useState(false);

  const fetchDetail = async () => {
    try {
      const res = await courierService.getMyDeliveries();
      const item = (res.deliveries || []).find((d) => d.id === deliveryId);
      setDelivery(item || null);
      return item;
    } catch (err) {
      console.log('Error fetching delivery detail', err?.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const applyPaymentState = (payment) => {
    if (!payment) return;
    setDelivery((d) => (d ? { ...d, payment_method: payment.payment_method, payment_status: payment.payment_status, paid_at: payment.paid_at } : d));
    setLatestAttempt(payment.latest_attempt || null);
  };

  const refreshPayment = async () => {
    try {
      const res = await courierService.getPaymentStatus(deliveryId);
      applyPaymentState(res.payment);
    } catch (err) {
      console.log('Error fetching payment status', err?.message);
    }
  };

  useEffect(() => {
    fetchDetail().then((item) => {
      if (item && ['picked_up', 'in_transit'].includes(item.status)) refreshPayment();
    });
    paymentService
      .getMethods()
      .then((res) => {
        const available = (res.methods || []).filter((m) => m.code !== 'cash' && m.available);
        setMobileMethods(available);
        if (available.length) setMmMethod(available[0].code);
      })
      .catch(() => {});
  }, [deliveryId]);

  // Numéro du payeur pré-rempli avec celui du destinataire (visible après la récupération)
  useEffect(() => {
    if (delivery?.recipient_phone && !mmPhone) setMmPhone(delivery.recipient_phone);
    if (delivery?.payment_method && ['mixx', 'moov'].includes(delivery.payment_method)) {
      setMmMethod((current) => (mobileMethods.some((m) => m.code === delivery.payment_method) ? delivery.payment_method : current));
    }
  }, [delivery?.recipient_phone, delivery?.payment_method, mobileMethods.length]);

  // Paiement Mobile Money en attente : on vérifie régulièrement s'il a été validé
  const paymentPending = delivery?.payment_status === 'pending';
  useEffect(() => {
    if (!paymentPending) return undefined;
    const timer = setInterval(refreshPayment, PAYMENT_POLL_MS);
    return () => clearInterval(timer);
  }, [paymentPending]);

  const changeStatus = async (newStatus, successMessage) => {
    setUpdating(true);
    try {
      await courierService.updateDeliveryStatus(deliveryId, newStatus);
      const item = await fetchDetail();
      if (item && ['picked_up', 'in_transit'].includes(item.status)) refreshPayment();
      if (successMessage) Alert.alert('C\'est noté', successMessage);
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || err.message || 'Impossible de mettre à jour le statut.');
    } finally {
      setUpdating(false);
    }
  };

  const confirmPickup = () => {
    Alert.alert('Colis récupéré ?', 'Confirmez que vous avez le colis en main.', [
      { text: 'Pas encore', style: 'cancel' },
      {
        text: 'Oui, je l\'ai',
        onPress: () => changeStatus('picked_up', 'Les coordonnées du destinataire sont maintenant affichées.'),
      },
    ]);
  };

  const confirmCash = () => {
    Alert.alert(
      'Espèces reçues ?',
      `Confirmez avoir reçu ${formatFcfa(delivery.delivery_fee)} en espèces. Ce montant sera ajouté à vos espèces à reverser.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Oui, reçu',
          onPress: async () => {
            setPaying(true);
            try {
              const res = await courierService.confirmCashPayment(deliveryId);
              applyPaymentState(res.payment);
            } catch (err) {
              Alert.alert('Encaissement impossible', err.response?.data?.message || err.message);
            } finally {
              setPaying(false);
            }
          },
        },
      ]
    );
  };

  const requestMobileMoney = async () => {
    if (!mmMethod) return;
    if (mmPhone.replace(/\D/g, '').length < 8) {
      Alert.alert('Numéro requis', 'Saisissez le numéro Mobile Money du payeur (8 chiffres).');
      return;
    }

    setPaying(true);
    try {
      const res = await courierService.requestMobileMoneyPayment(deliveryId, mmMethod, mmPhone);
      applyPaymentState(res.payment);
      setShowMobileMoney(false);
      Alert.alert('Demande envoyée', 'Le payeur doit valider le paiement sur son téléphone avec son code secret.');
    } catch (err) {
      Alert.alert('Paiement impossible', err.response?.data?.message || err.message);
    } finally {
      setPaying(false);
    }
  };

  const handleVerifyOtpAndDeliver = async () => {
    if (!otpInput || otpInput.length !== 4) {
      Alert.alert('Code requis', 'Demandez au destinataire son code à 4 chiffres et saisissez-le.');
      return;
    }

    setUpdating(true);
    try {
      const res = await courierService.completeDeliveryWithOtp(deliveryId, {
        otp_code: otpInput,
      });

      Alert.alert(
        '🎉 Livraison validée !',
        `${formatFcfa(res.courier_earnings)} ajoutés à vos gains. Solde : ${formatFcfa(res.current_balance)}.`
      );
      setOtpInput('');
      fetchDetail();
    } catch (err) {
      Alert.alert('Validation impossible', err.response?.data?.message || err.message || 'Code incorrect.');
    } finally {
      setUpdating(false);
    }
  };

  const handleOpenNavigation = (lat, lng) => {
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
  };

  const handleCall = (phone) => {
    if (phone) Linking.openURL(`tel:${phone}`);
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  if (!delivery) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.infoText}>Course introuvable.</Text>
        <TouchableOpacity style={[styles.backBtn, { marginTop: 16 }]} onPress={onBack}>
          <Text style={styles.backText}>&larr; Retour</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const status = delivery.status;
  const goingToPickup = status === 'accepted';
  const atDestinationStep = status === 'picked_up' || status === 'in_transit';
  const billedToMerchant = !delivery.payment_method;
  const isPaid = delivery.payment_status === 'paid';
  const canValidate = atDestinationStep && (billedToMerchant || isPaid);
  const earnings = Math.round((delivery.delivery_fee || 0) * 0.85);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backText}>&larr; Retour</Text>
        </TouchableOpacity>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.headerCode}>{delivery.tracking_code}</Text>
          <Text style={[styles.headerStatus, { color: statusColor(status) }]}>{statusLabel(status)}</Text>
        </View>
      </View>

      <View style={styles.mapContainer}>
        <WebView
          originWhitelist={['*']}
          source={{ html: buildRouteMap(delivery), baseUrl: MAP_ORIGIN }}
          style={styles.webview}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Étape 1 : récupérer le colis */}
        {goingToPickup && (
          <View style={styles.stepCard}>
            <Text style={styles.stepTitle}>Étape 1 · Récupérer le colis</Text>
            <Text style={styles.infoTitle}>🟢 Point de ramassage</Text>
            <Text style={styles.infoText}>{delivery.pickup_address}</Text>
            {!!delivery.parcel_description && <Text style={styles.mutedText}>📦 {delivery.parcel_description}</Text>}

            <View style={styles.navRow}>
              <TouchableOpacity
                style={styles.navBtn}
                onPress={() => handleOpenNavigation(delivery.pickup_latitude, delivery.pickup_longitude)}>
                <Text style={styles.navBtnText}>🗺️ Itinéraire</Text>
              </TouchableOpacity>
              {!!delivery.client?.phone && (
                <TouchableOpacity style={[styles.navBtn, styles.navBtnAlt]} onPress={() => handleCall(delivery.client.phone)}>
                  <Text style={styles.navBtnText}>📞 Appeler l'expéditeur</Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.lockedNote}>
              🔒 L'adresse exacte et le numéro du destinataire s'affichent après la récupération du colis.
            </Text>

            <TouchableOpacity style={styles.primaryBtn} onPress={confirmPickup} disabled={updating}>
              {updating ? <ActivityIndicator color="#0f172a" /> : <Text style={styles.primaryBtnText}>📦 J'ai récupéré le colis</Text>}
            </TouchableOpacity>
          </View>
        )}

        {/* Étape 2 : livrer, encaisser, valider */}
        {atDestinationStep && (
          <>
            <View style={styles.stepCard}>
              <Text style={styles.stepTitle}>Étape 2 · Livrer au destinataire</Text>
              <Text style={styles.infoTitle}>🔴 Adresse de livraison</Text>
              <Text style={styles.infoText}>{delivery.dropoff_address}</Text>

              {!!delivery.recipient_phone && (
                <View style={styles.recipientBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recipientName}>👤 {delivery.recipient_name}</Text>
                    <Text style={styles.recipientPhone}>{delivery.recipient_phone}</Text>
                  </View>
                  <TouchableOpacity style={styles.callBtn} onPress={() => handleCall(delivery.recipient_phone)}>
                    <Text style={styles.callBtnText}>📞 Appeler</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.navRow}>
                <TouchableOpacity
                  style={styles.navBtn}
                  onPress={() => handleOpenNavigation(delivery.dropoff_latitude, delivery.dropoff_longitude)}>
                  <Text style={styles.navBtnText}>🗺️ Itinéraire</Text>
                </TouchableOpacity>
                {status === 'picked_up' && (
                  <TouchableOpacity
                    style={[styles.navBtn, styles.navBtnAlt]}
                    onPress={() => changeStatus('in_transit')}
                    disabled={updating}>
                    <Text style={styles.navBtnText}>🛵 Je suis en route</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Encaissement des frais */}
            <View style={styles.stepCard}>
              <Text style={styles.stepTitle}>Étape 3 · Encaisser {formatFcfa(delivery.delivery_fee)}</Text>

              {billedToMerchant ? (
                <Text style={styles.paidText}>✓ Course facturée au marchand : rien à encaisser.</Text>
              ) : isPaid ? (
                <Text style={styles.paidText}>✓ Frais encaissés ({PAYMENT_METHODS[delivery.payment_method] || delivery.payment_method})</Text>
              ) : paymentPending ? (
                <View style={styles.pendingBox}>
                  <ActivityIndicator color="#f59e0b" />
                  <Text style={styles.pendingText}>
                    En attente de validation sur le téléphone du payeur ({PAYMENT_METHODS[delivery.payment_method]}). Cette page se met à jour toute seule.
                  </Text>
                </View>
              ) : (
                <>
                  <Text style={styles.mutedText}>
                    Le client a choisi : {PAYMENT_METHODS[delivery.payment_method] || delivery.payment_method}
                  </Text>
                  {latestAttempt && ATTEMPT_PROBLEM[latestAttempt.status] && (
                    <Text style={styles.warningText}>⚠️ {ATTEMPT_PROBLEM[latestAttempt.status]} Vous pouvez réessayer.</Text>
                  )}

                  <TouchableOpacity style={styles.primaryBtn} onPress={confirmCash} disabled={paying}>
                    {paying && !showMobileMoney ? (
                      <ActivityIndicator color="#0f172a" />
                    ) : (
                      <Text style={styles.primaryBtnText}>💵 Espèces reçues</Text>
                    )}
                  </TouchableOpacity>

                  {mobileMethods.length > 0 ? (
                    !showMobileMoney ? (
                      <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowMobileMoney(true)}>
                        <Text style={styles.secondaryBtnText}>📱 Payer par Mobile Money</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.mmBox}>
                        <View style={styles.chipsRow}>
                          {mobileMethods.map((m) => (
                            <TouchableOpacity
                              key={m.code}
                              style={[styles.chip, mmMethod === m.code && styles.chipActive]}
                              onPress={() => setMmMethod(m.code)}>
                              <Text style={[styles.chipText, mmMethod === m.code && styles.chipTextActive]}>{m.label}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <Text style={styles.inputLabel}>Numéro du payeur</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="phone-pad"
                          placeholder="ex : 90 12 34 56"
                          placeholderTextColor="#64748b"
                          value={mmPhone}
                          onChangeText={setMmPhone}
                        />
                        <View style={styles.navRow}>
                          <TouchableOpacity style={[styles.navBtn, styles.cancelBtn]} onPress={() => setShowMobileMoney(false)}>
                            <Text style={styles.cancelText}>Annuler</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.navBtn, { flex: 2 }]} onPress={requestMobileMoney} disabled={paying}>
                            {paying ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.navBtnText}>Envoyer la demande</Text>}
                          </TouchableOpacity>
                        </View>
                      </View>
                    )
                  ) : (
                    <Text style={styles.mutedText}>Mobile Money bientôt disponible : encaissez en espèces.</Text>
                  )}
                </>
              )}
            </View>

            {/* Code de remise */}
            <View style={[styles.stepCard, !canValidate && styles.stepCardDisabled]}>
              <Text style={styles.stepTitle}>Étape 4 · Code de remise</Text>
              <Text style={styles.mutedText}>
                {canValidate
                  ? 'Demandez au destinataire le code à 4 chiffres que l\'expéditeur lui a transmis, puis remettez le colis.'
                  : 'Disponible une fois les frais encaissés.'}
              </Text>
              <TextInput
                style={styles.otpInput}
                placeholder="• • • •"
                placeholderTextColor="#64748b"
                keyboardType="number-pad"
                maxLength={4}
                value={otpInput}
                onChangeText={setOtpInput}
                editable={canValidate}
              />
              <TouchableOpacity
                style={[styles.primaryBtn, !canValidate && styles.primaryBtnDisabled]}
                onPress={handleVerifyOtpAndDeliver}
                disabled={updating || !canValidate}>
                {updating ? <ActivityIndicator color="#0f172a" /> : <Text style={styles.primaryBtnText}>✓ Valider la livraison</Text>}
              </TouchableOpacity>
            </View>
          </>
        )}

        {status === 'delivered' && (
          <View style={styles.stepCard}>
            <Text style={styles.stepTitle}>✓ Livraison terminée</Text>
            <Text style={styles.infoText}>{delivery.dropoff_address}</Text>
            <Text style={styles.feeText}>{formatFcfa(earnings)} de gains</Text>
          </View>
        )}

        {status === 'cancelled' && (
          <View style={styles.stepCard}>
            <Text style={[styles.stepTitle, { color: '#f43f5e' }]}>Course annulée</Text>
            <Text style={styles.mutedText}>Cette course a été annulée, rien à faire.</Text>
          </View>
        )}

        {/* Récapitulatif */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Trajet</Text>
          <Text style={styles.infoText}>🟢 {delivery.pickup_address}</Text>
          <Text style={styles.infoText}>🔴 {delivery.dropoff_address}</Text>
          <Text style={[styles.infoTitle, { marginTop: 10 }]}>Vos gains sur cette course (85 %)</Text>
          <Text style={styles.feeText}>
            {formatFcfa(earnings)} <Text style={styles.mutedInline}>sur {formatFcfa(delivery.delivery_fee)} · {vehicleLabel(delivery.vehicle_type)}</Text>
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

// Texte sûr dans la page de la carte (les adresses sont saisies par les clients)
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsString = (value) => JSON.stringify(escapeHtml(value)).replace(/</g, '\\u003c');

function buildRouteMap(delivery) {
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
      .addTo(map).bindPopup('<b>Ramassage</b><br>' + ${jsString(delivery.pickup_address)});
    L.circleMarker(dropoff, { radius: 10, color: '#fff', weight: 3, fillColor: '#f43f5e', fillOpacity: 1 })
      .addTo(map).bindPopup('<b>Livraison</b><br>' + ${jsString(delivery.dropoff_address)});
    var line = L.polyline([pickup, dropoff], { color: '#0052cc', weight: 3, dashArray: '6 8' }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [30, 30], maxZoom: 16 });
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
  headerStatus: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  mapContainer: {
    height: 190,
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
    paddingBottom: 40,
  },
  stepCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  stepCardDisabled: {
    opacity: 0.55,
  },
  stepTitle: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  navRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  navBtn: {
    flex: 1,
    backgroundColor: '#3b82f6',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnAlt: {
    backgroundColor: '#334155',
  },
  navBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  cancelBtn: {
    backgroundColor: '#334155',
  },
  cancelText: {
    color: '#cbd5e1',
    fontWeight: 'bold',
    fontSize: 12,
  },
  lockedNote: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 12,
  },
  primaryBtn: {
    backgroundColor: '#10b981',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryBtnDisabled: {
    backgroundColor: '#334155',
  },
  primaryBtnText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 14,
  },
  secondaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  secondaryBtnText: {
    color: '#38bdf8',
    fontWeight: 'bold',
    fontSize: 13,
  },
  recipientBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#10b981',
  },
  recipientName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  recipientPhone: {
    color: '#cbd5e1',
    fontSize: 13,
    marginTop: 2,
  },
  callBtn: {
    backgroundColor: '#10b981',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  callBtnText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 12,
  },
  paidText: {
    color: '#10b981',
    fontSize: 13,
    fontWeight: 'bold',
  },
  pendingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pendingText: {
    flex: 1,
    color: '#fbbf24',
    fontSize: 12,
  },
  warningText: {
    color: '#fbbf24',
    fontSize: 12,
    marginTop: 6,
  },
  mmBox: {
    marginTop: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  chip: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chipActive: {
    backgroundColor: '#38bdf8',
    borderColor: '#38bdf8',
  },
  chipText: {
    color: '#cbd5e1',
    fontSize: 12,
  },
  chipTextActive: {
    color: '#0f172a',
    fontWeight: 'bold',
  },
  inputLabel: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 12,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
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
    marginTop: 10,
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
    marginBottom: 2,
  },
  infoText: {
    color: '#ffffff',
    fontSize: 13,
    marginTop: 2,
  },
  mutedText: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
  },
  mutedInline: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '400',
  },
  feeText: {
    color: '#10b981',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 2,
  },
});
