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
} from 'react-native';
import { clientService } from '../services/api';

export default function ClientHomeScreen({ user, onSelectDelivery, onLogout, onOpenProfile }) {
  const [activeTab, setActiveTab] = useState('create'); // 'create', 'history'
  const [loading, setLoading] = useState(false);
  const [deliveries, setDeliveries] = useState([]);

  // Form state
  const [pickupAddress, setPickupAddress] = useState('Grand Marché de Lomé');
  const [pickupLat, setPickupLat] = useState('6.1264');
  const [pickupLng, setPickupLng] = useState('1.2163');

  const [dropoffAddress, setDropoffAddress] = useState('Quartier Lébéné, Lomé');
  const [dropoffLat, setDropoffLat] = useState('6.1550');
  const [dropoffLng, setDropoffLng] = useState('1.2290');

  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [parcelDesc, setParcelDesc] = useState('');
  const [vehicleType, setVehicleType] = useState('Motorcycle');
  const [pricingEstimate, setPricingEstimate] = useState(null);
  const [estimating, setEstimating] = useState(false);

  const fetchPricingEstimate = async () => {
    if (!pickupLat || !pickupLng || !dropoffLat || !dropoffLng) return;
    setEstimating(true);
    try {
      const estimate = await clientService.estimatePrice({
        pickup_latitude: parseFloat(pickupLat),
        pickup_longitude: parseFloat(pickupLng),
        dropoff_latitude: parseFloat(dropoffLat),
        dropoff_longitude: parseFloat(dropoffLng),
        vehicle_type: vehicleType,
      });
      setPricingEstimate(estimate);
    } catch (err) {
      console.log('Error estimating price', err);
    } finally {
      setEstimating(false);
    }
  };

  useEffect(() => {
    fetchPricingEstimate();
  }, [vehicleType, pickupLat, pickupLng, dropoffLat, dropoffLng]);

  const loadHistory = async () => {
    try {
      const res = await clientService.getMyDeliveries();
      setDeliveries(res.deliveries || []);
    } catch (err) {
      console.log('Error loading deliveries', err);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleCreateDelivery = async () => {
    if (!pickupAddress || !dropoffAddress || !recipientName || !recipientPhone) {
      Alert.alert('Champs Requis', 'Veuillez renseigner les adresses et le destinataire.');
      return;
    }

    setLoading(true);
    try {
      const res = await clientService.createDelivery({
        pickup_address: pickupAddress,
        pickup_latitude: parseFloat(pickupLat),
        pickup_longitude: parseFloat(pickupLng),
        dropoff_address: dropoffAddress,
        dropoff_latitude: parseFloat(dropoffLat),
        dropoff_longitude: parseFloat(dropoffLng),
        recipient_name: recipientName,
        recipient_phone: recipientPhone,
        parcel_description: parcelDesc || 'Colis Express',
        vehicle_type: vehicleType,
      });

      Alert.alert('Succès !', `Commande ${res.delivery.tracking_code} créée (Tarif: ${res.delivery.delivery_fee} FCFA)`);
      loadHistory();
      onSelectDelivery(res.delivery.id);
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Erreur lors de la commande.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Bonjour, {user.name}</Text>
          <Text style={styles.headerSubtitle}>Espace Client / Expéditeur</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <TouchableOpacity
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.2)',
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 6,
            }}
            onPress={onOpenProfile}
          >
            <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '600' }}>👤 Profil</Text>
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
          <Text style={[styles.tabText, activeTab === 'create' && styles.activeTabText]}>➕ Nouvelle Course</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'history' && styles.activeTab]}
          onPress={() => {
            setActiveTab('history');
            loadHistory();
          }}>
          <Text style={[styles.tabText, activeTab === 'history' && styles.activeTabText]}>📦 Mes Livraisons</Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'create' ? (
        <ScrollView contentContainerStyle={styles.formScroll}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>📍 Point de Collecte (Départ)</Text>
            <Text style={styles.label}>Adresse / Quartier de départ</Text>
            <TextInput style={styles.input} value={pickupAddress} onChangeText={setPickupAddress} />

            <Text style={styles.cardTitle}>🏁 Point de Livraison (Arrivée)</Text>
            <Text style={styles.label}>Adresse / Quartier de destination</Text>
            <TextInput style={styles.input} value={dropoffAddress} onChangeText={setDropoffAddress} />

            <Text style={styles.label}>Moyen de Déplacement Souhaité</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {['Motorcycle', 'Bicycle', 'Car', 'Van'].map((v) => (
                <TouchableOpacity
                  key={v}
                  style={{
                    backgroundColor: vehicleType === v ? '#10b981' : '#334155',
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 8,
                  }}
                  onPress={() => setVehicleType(v)}>
                  <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>{v}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Dynamic Price Estimation Widget */}
            {estimating ? (
              <ActivityIndicator color="#10b981" style={{ marginVertical: 12 }} />
            ) : pricingEstimate ? (
              <View style={styles.estimateBox}>
                <Text style={styles.estimateTitle}>💰 Tarification Dynamique Estimée</Text>
                <Text style={styles.estimateFee}>{pricingEstimate.total_fee} FCFA</Text>
                <Text style={styles.estimateSub}>
                  Distance estimée : {pricingEstimate.distance_km} km | Durée : ~{pricingEstimate.estimated_duration_minutes} min
                </Text>
                {pricingEstimate.breakdown.is_rush_hour && (
                  <Text style={styles.rushHourBadge}>⚡ Heure de Pointe (+20%)</Text>
                )}
              </View>
            ) : null}

            <Text style={styles.cardTitle}>👤 Destinataire du Colis</Text>
            <Text style={styles.label}>Nom du Destinataire</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: Ablavi Johnson"
              placeholderTextColor="#64748b"
              value={recipientName}
              onChangeText={setRecipientName}
            />

            <Text style={styles.label}>Téléphone du Destinataire (Appel)</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: +22899887766"
              placeholderTextColor="#64748b"
              keyboardType="phone-pad"
              value={recipientPhone}
              onChangeText={setRecipientPhone}
            />

            <Text style={styles.label}>Description du Colis (Taille, contenu)</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: Documents, Pli fermé, Cartons"
              placeholderTextColor="#64748b"
              value={parcelDesc}
              onChangeText={setParcelDesc}
            />

            <TouchableOpacity style={styles.submitBtn} onPress={handleCreateDelivery} disabled={loading}>
              {loading ? <ActivityIndicator color="#0f172a" /> : <Text style={styles.submitText}>Commander la Livraison</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={deliveries}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContainer}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.deliveryCard} onPress={() => onSelectDelivery(item.id)}>
              <View style={styles.deliveryHeader}>
                <Text style={styles.trackingCode}>{item.tracking_code}</Text>
                <View style={[styles.statusBadge, item.status === 'delivered' ? styles.statusDelivered : styles.statusPending]}>
                  <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
                </View>
              </View>
              <Text style={styles.routeText}>📍 {item.pickup_address}</Text>
              <Text style={styles.routeText}>🏁 {item.dropoff_address}</Text>
              <View style={styles.deliveryFooter}>
                <Text style={styles.feeText}>{item.delivery_fee} FCFA</Text>
                <Text style={styles.detailLink}>Suivre sur Carte &rarr;</Text>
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
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardTitle: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 6,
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
  estimateBox: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 14,
    marginVertical: 12,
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
    fontSize: 24,
    fontWeight: '900',
  },
  estimateSub: {
    color: '#94a3b8',
    fontSize: 11,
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
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  submitText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 15,
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingBottom: 40,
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
  statusPending: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
  },
  statusDelivered: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  statusText: {
    color: '#ffffff',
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
