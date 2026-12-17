import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
} from 'react-native';
import { clientService, paymentService } from '../services/api';
import LocationPicker from '../components/LocationPicker';
import { VEHICLES, PAYMENT_METHODS, formatFcfa, statusLabel, statusColor, vehicleLabel } from '../utils/labels';

const DEFAULT_PAYMENT_METHODS = [
  { code: 'cash', label: PAYMENT_METHODS.cash, available: true },
  { code: 'mixx', label: PAYMENT_METHODS.mixx, available: false },
  { code: 'moov', label: PAYMENT_METHODS.moov, available: false },
];

export default function ClientHomeScreen({ user, onSelectDelivery, onLogout, onOpenProfile }) {
  const [activeTab, setActiveTab] = useState('create'); // 'create', 'history'
  const [loading, setLoading] = useState(false);
  const [deliveries, setDeliveries] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  // Commande
  const [vehicleType, setVehicleType] = useState('Motorcycle');
  const [pickup, setPickup] = useState(null);
  const [dropoff, setDropoff] = useState(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [parcelDesc, setParcelDesc] = useState('');
  const [paymentMethods, setPaymentMethods] = useState(DEFAULT_PAYMENT_METHODS);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [pricingEstimate, setPricingEstimate] = useState(null);
  const [estimating, setEstimating] = useState(false);

  const handlePointChange = (field, point) => {
    if (field === 'pickup') setPickup(point);
    else setDropoff(point);
  };

  // Estimation du prix dès que le trajet ou le véhicule change
  useEffect(() => {
    if (!pickup || !dropoff) {
      setPricingEstimate(null);
      return;
    }

    let cancelled = false;
    setEstimating(true);
    clientService
      .estimatePrice({
        pickup_latitude: pickup.latitude,
        pickup_longitude: pickup.longitude,
        dropoff_latitude: dropoff.latitude,
        dropoff_longitude: dropoff.longitude,
        vehicle_type: vehicleType,
      })
      .then((estimate) => !cancelled && setPricingEstimate(estimate))
      .catch((err) => console.log('Error estimating price', err?.message))
      .finally(() => !cancelled && setEstimating(false));

    return () => {
      cancelled = true;
    };
  }, [vehicleType, pickup?.latitude, pickup?.longitude, dropoff?.latitude, dropoff?.longitude]);

  const loadHistory = async () => {
    try {
      const res = await clientService.getMyDeliveries();
      setDeliveries(res.deliveries || []);
    } catch (err) {
      console.log('Error loading deliveries', err?.message);
    }
  };

  useEffect(() => {
    loadHistory();
    paymentService
      .getMethods()
      .then((res) => res.methods?.length && setPaymentMethods(res.methods))
      .catch(() => {});
  }, []);

  const refreshHistory = async () => {
    setRefreshing(true);
    await loadHistory();
    setRefreshing(false);
  };

  const missingFields = () => {
    if (!pickup) return 'Choisissez le point de départ.';
    if (!dropoff) return 'Choisissez le point d\'arrivée.';
    if (pickup.resolving || dropoff.resolving) return 'Patientez, recherche de l\'adresse en cours…';
    if (!recipientName.trim()) return 'Indiquez le nom du destinataire.';
    if (recipientPhone.replace(/\D/g, '').length < 8) return 'Indiquez le numéro du destinataire (8 chiffres minimum).';
    return null;
  };

  const handleCreateDelivery = async () => {
    const problem = missingFields();
    if (problem) {
      Alert.alert('Commande incomplète', problem);
      return;
    }

    setLoading(true);
    try {
      const res = await clientService.createDelivery({
        pickup_address: pickup.address,
        pickup_latitude: pickup.latitude,
        pickup_longitude: pickup.longitude,
        dropoff_address: dropoff.address,
        dropoff_latitude: dropoff.latitude,
        dropoff_longitude: dropoff.longitude,
        recipient_name: recipientName.trim(),
        recipient_phone: recipientPhone.trim(),
        parcel_description: parcelDesc.trim() || 'Colis',
        vehicle_type: vehicleType,
        payment_method: paymentMethod,
      });

      // On garde le départ (souvent le même) et on vide le reste
      setDropoff(null);
      setRecipientName('');
      setRecipientPhone('');
      setParcelDesc('');
      loadHistory();
      onSelectDelivery(res.delivery.id);
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || err.message || 'Erreur lors de la commande.');
    } finally {
      setLoading(false);
    }
  };

  const selectedVehicle = VEHICLES.find((v) => v.value === vehicleType);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Bonjour, {user.name}</Text>
          <Text style={styles.headerSubtitle}>Que livrons-nous aujourd'hui ?</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <TouchableOpacity style={styles.profileBtn} onPress={onOpenProfile}>
            <Text style={styles.profileText}>👤 Profil</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
            <Text style={styles.logoutText}>Déconnexion</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'create' && styles.activeTab]}
          onPress={() => setActiveTab('create')}>
          <Text style={[styles.tabText, activeTab === 'create' && styles.activeTabText]}>➕ Nouvelle course</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'history' && styles.activeTab]}
          onPress={() => {
            setActiveTab('history');
            loadHistory();
          }}>
          <Text style={[styles.tabText, activeTab === 'history' && styles.activeTabText]}>📦 Mes livraisons</Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'create' ? (
        <ScrollView contentContainerStyle={styles.formScroll} keyboardShouldPersistTaps="handled">
          {/* 1. Véhicule */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>1. Choisissez le véhicule</Text>
            <View style={styles.vehicleRow}>
              {VEHICLES.map((v) => {
                const selected = vehicleType === v.value;
                return (
                  <TouchableOpacity
                    key={v.value}
                    style={[styles.vehicleCard, selected && styles.vehicleCardActive]}
                    onPress={() => setVehicleType(v.value)}>
                    <Text style={styles.vehicleEmoji}>{v.emoji}</Text>
                    <Text style={[styles.vehicleLabel, selected && styles.vehicleLabelActive]}>{v.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {selectedVehicle && <Text style={styles.vehicleHint}>{selectedVehicle.hint}</Text>}
          </View>

          {/* 2. Trajet */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>2. Départ et arrivée</Text>
            <LocationPicker pickup={pickup} dropoff={dropoff} onChange={handlePointChange} />
          </View>

          {/* 3. Destinataire */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>3. Destinataire</Text>
            <Text style={styles.label}>Nom du destinataire *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex : Ablavi Johnson"
              placeholderTextColor="#64748b"
              value={recipientName}
              onChangeText={setRecipientName}
            />

            <Text style={styles.label}>Téléphone du destinataire *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex : 90 12 34 56"
              placeholderTextColor="#64748b"
              keyboardType="phone-pad"
              value={recipientPhone}
              onChangeText={setRecipientPhone}
            />
            <Text style={styles.privacyNote}>
              🔒 Le livreur ne voit ce numéro qu'après avoir récupéré le colis.
            </Text>

            <Text style={styles.label}>Description du colis</Text>
            <TextInput
              style={styles.input}
              placeholder="ex : Documents, repas, carton moyen"
              placeholderTextColor="#64748b"
              value={parcelDesc}
              onChangeText={setParcelDesc}
            />
          </View>

          {/* 4. Paiement */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>4. Paiement à l'arrivée</Text>
            <Text style={styles.paymentIntro}>Les frais sont réglés au livreur à la livraison.</Text>
            {paymentMethods.map((m) => {
              const selected = paymentMethod === m.code;
              return (
                <TouchableOpacity
                  key={m.code}
                  style={[styles.paymentRow, selected && styles.paymentRowActive, !m.available && styles.paymentRowDisabled]}
                  disabled={!m.available}
                  onPress={() => setPaymentMethod(m.code)}>
                  <View style={[styles.radio, selected && styles.radioActive]} />
                  <Text style={[styles.paymentLabel, !m.available && styles.paymentLabelDisabled]}>{m.label}</Text>
                  {!m.available && <Text style={styles.soonTag}>Bientôt</Text>}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Prix + lancement */}
          {estimating ? (
            <ActivityIndicator color="#10b981" style={{ marginVertical: 12 }} />
          ) : pricingEstimate ? (
            <View style={styles.estimateBox}>
              <Text style={styles.estimateTitle}>Prix de la course</Text>
              <Text style={styles.estimateFee}>{formatFcfa(pricingEstimate.total_fee)}</Text>
              <Text style={styles.estimateSub}>
                {pricingEstimate.distance_km} km · environ {pricingEstimate.estimated_duration_minutes} min
              </Text>
              {pricingEstimate.breakdown?.is_rush_hour && (
                <Text style={styles.rushHourBadge}>⚡ Tarif heure de pointe</Text>
              )}
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.submitBtn, (loading || missingFields()) && styles.submitBtnDisabled]}
            onPress={handleCreateDelivery}
            disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#0f172a" />
            ) : (
              <Text style={styles.submitText}>
                {pricingEstimate ? `Lancer la course · ${formatFcfa(pricingEstimate.total_fee)}` : 'Lancer la course'}
              </Text>
            )}
          </TouchableOpacity>
          <Text style={styles.submitHint}>
            Les livreurs proches de votre point de départ reçoivent la course immédiatement.
          </Text>
        </ScrollView>
      ) : (
        <FlatList
          data={deliveries}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshHistory} tintColor="#10b981" />}
          ListEmptyComponent={<Text style={styles.emptyText}>Aucune livraison pour le moment.</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.deliveryCard} onPress={() => onSelectDelivery(item.id)}>
              <View style={styles.deliveryHeader}>
                <Text style={styles.trackingCode}>{item.tracking_code}</Text>
                <View style={[styles.statusBadge, { backgroundColor: `${statusColor(item.status)}33` }]}>
                  <Text style={[styles.statusText, { color: statusColor(item.status) }]}>{statusLabel(item.status)}</Text>
                </View>
              </View>
              <Text style={styles.routeText} numberOfLines={1}>🟢 {item.pickup_address}</Text>
              <Text style={styles.routeText} numberOfLines={1}>🔴 {item.dropoff_address}</Text>
              <View style={styles.deliveryFooter}>
                <Text style={styles.feeText}>
                  {formatFcfa(item.delivery_fee)} · {vehicleLabel(item.vehicle_type)}
                </Text>
                <Text style={styles.detailLink}>Suivre &rarr;</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    paddingTop: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#10b981',
    fontSize: 12,
  },
  profileBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  profileText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  logoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(244, 63, 94, 0.1)',
    borderRadius: 8,
  },
  logoutText: {
    color: '#f43f5e',
    fontSize: 12,
    fontWeight: 'bold',
  },
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: 20,
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: '#10b981',
  },
  tabText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  activeTabText: {
    color: '#0f172a',
    fontWeight: 'bold',
  },
  formScroll: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 14,
  },
  cardTitle: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  vehicleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  vehicleCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#0f172a',
    borderWidth: 2,
    borderColor: '#334155',
  },
  vehicleCardActive: {
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  vehicleEmoji: {
    fontSize: 28,
  },
  vehicleLabel: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  vehicleLabelActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  vehicleHint: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 10,
    textAlign: 'center',
  },
  label: {
    color: '#cbd5e1',
    fontSize: 12,
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#334155',
  },
  privacyNote: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 6,
  },
  paymentIntro: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 8,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0f172a',
    marginBottom: 8,
  },
  paymentRowActive: {
    borderColor: '#10b981',
  },
  paymentRowDisabled: {
    opacity: 0.5,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#64748b',
  },
  radioActive: {
    borderColor: '#10b981',
    backgroundColor: '#10b981',
  },
  paymentLabel: {
    flex: 1,
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  paymentLabelDisabled: {
    color: '#94a3b8',
  },
  soonTag: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: 'bold',
  },
  estimateBox: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 14,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#10b981',
    alignItems: 'center',
  },
  estimateTitle: {
    color: '#10b981',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  estimateFee: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '900',
  },
  estimateSub: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
  },
  rushHourBadge: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: 'bold',
    marginTop: 4,
  },
  submitBtn: {
    backgroundColor: '#10b981',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 16,
  },
  submitHint: {
    color: '#64748b',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 8,
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  emptyText: {
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 40,
  },
  deliveryCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  deliveryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  trackingCode: {
    color: '#10b981',
    fontWeight: 'bold',
    fontSize: 14,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  routeText: {
    color: '#cbd5e1',
    fontSize: 12,
    marginVertical: 2,
  },
  deliveryFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  feeText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  detailLink: {
    color: '#10b981',
    fontSize: 12,
    fontWeight: 'bold',
  },
});
