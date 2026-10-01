import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Switch,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { courierService } from '../services/api';

export default function CourierHomeScreen({ user, onSelectDelivery, onLogout, onOpenProfile }) {
  const [isOnline, setIsOnline] = useState(user?.courier_profile?.is_online || false);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('available'); // 'available', 'my_deliveries', 'wallet'
  const [availableOrders, setAvailableOrders] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);

  // Wallet state
  const [wallet, setWallet] = useState(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [mmProvider, setMmProvider] = useState('T-Money');
  const [mmNumber, setMmNumber] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'available') {
        const res = await courierService.getAvailableOrders();
        setAvailableOrders(res.deliveries || []);
      } else if (tab === 'my_deliveries') {
        const res = await courierService.getMyDeliveries();
        setMyDeliveries(res.deliveries || []);
      } else if (tab === 'wallet') {
        const res = await courierService.getWallet();
        setWallet(res);
        if (res.mobile_money_provider) setMmProvider(res.mobile_money_provider);
        if (res.mobile_money_number) setMmNumber(res.mobile_money_number);
      }
    } catch (err) {
      console.log('Error loading courier data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [tab]);

  const handleToggleOnline = async () => {
    try {
      const res = await courierService.toggleOnline();
      setIsOnline(res.is_online);
      Alert.alert('Statut', res.message);
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Impossible de changer de statut.');
    }
  };

  const handleAcceptOrder = async (id) => {
    try {
      const res = await courierService.acceptDelivery(id);
      Alert.alert('Course Acceptée !', `Livraison ${res.delivery.tracking_code} assignée.`);
      onSelectDelivery(res.delivery.id);
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Impossible d\'accepter cette livraison.');
    }
  };

  const handleSaveWalletSettings = async () => {
    if (!mmNumber) {
      Alert.alert('Erreur', 'Veuillez saisir votre numéro Mobile Money (T-Money, Flooz, etc.)');
      return;
    }
    try {
      await courierService.updateWalletSettings(mmProvider, mmNumber);
      Alert.alert('Succès', 'Identifiants Mobile Money enregistrés !');
      loadData();
    } catch (err) {
      Alert.alert('Erreur', 'Impossible d\'enregistrer les identifiants.');
    }
  };

  const handleRequestPayout = async () => {
    const amount = parseFloat(payoutAmount);
    if (!amount || amount < 500) {
      Alert.alert('Montant Invalide', 'Le montant minimum de retrait est de 500 FCFA.');
      return;
    }

    setSubmittingPayout(true);
    try {
      const res = await courierService.requestPayout(amount);
      Alert.alert('Demande Soumise 💸', res.message);
      setPayoutAmount('');
      loadData();
    } catch (err) {
      Alert.alert('Échec du retrait', err.response?.data?.message || 'Erreur lors de la demande de retrait.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header & Online Switch */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerName}>🛵 {user.name}</Text>
          <Text style={styles.headerRole}>Livreur Indépendant Validé</Text>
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

      {/* Availability Status Bar */}
      <View style={[styles.onlineBar, isOnline ? styles.onlineActive : styles.onlineInactive]}>
        <View style={styles.onlineTextGroup}>
          <Text style={styles.onlineTitle}>Disponibilité : {isOnline ? 'EN LIGNE' : 'HORS LIGNE'}</Text>
          <Text style={styles.onlineSub}>
            {isOnline ? 'Prêt à recevoir des commandes proches' : 'Passez en ligne pour recevoir des courses'}
          </Text>
        </View>
        <Switch value={isOnline} onValueChange={handleToggleOnline} trackColor={{ false: '#334155', true: '#10b981' }} />
      </View>

      {/* Tabs */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, tab === 'available' && styles.activeTab]}
          onPress={() => setTab('available')}>
          <Text style={[styles.tabText, tab === 'available' && styles.activeTabText]}>📦 Courses</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, tab === 'my_deliveries' && styles.activeTab]}
          onPress={() => setTab('my_deliveries')}>
          <Text style={[styles.tabText, tab === 'my_deliveries' && styles.activeTabText]}>🚀 Mes Courses</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, tab === 'wallet' && styles.activeTab]}
          onPress={() => setTab('wallet')}>
          <Text style={[styles.tabText, tab === 'wallet' && styles.activeTabText]}>💰 Gains</Text>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {loading ? (
        <ActivityIndicator color="#10b981" style={{ marginTop: 40 }} />
      ) : tab === 'wallet' ? (
        <ScrollView contentContainerStyle={styles.walletScroll}>
          {/* Balance Card */}
          <View style={styles.balanceCard}>
            <Text style={styles.balanceLabel}>Solde Disponible (85%)</Text>
            <Text style={styles.balanceAmount}>{wallet?.balance || 0} FCFA</Text>
            <Text style={styles.balanceSub}>
              Total Cumulé : {wallet?.total_earnings || 0} FCFA &bull; {wallet?.completed_deliveries_count || 0} courses effectuées
            </Text>
          </View>

          {/* Mobile Money Settings Form */}
          <View style={styles.walletCard}>
            <Text style={styles.cardHeader}>📱 Configuration Mobile Money</Text>
            <Text style={styles.label}>Opérateur Mobile</Text>
            <View style={styles.optionsRow}>
              {['T-Money', 'Flooz', 'Orange Money', 'Wave'].map((prov) => (
                <TouchableOpacity
                  key={prov}
                  style={[styles.chip, mmProvider === prov && styles.chipActive]}
                  onPress={() => setMmProvider(prov)}>
                  <Text style={[styles.chipText, mmProvider === prov && styles.chipTextActive]}>{prov}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Numéro de Téléphone Récepteur</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: +228 90 12 34 56"
              placeholderTextColor="#64748b"
              keyboardType="phone-pad"
              value={mmNumber}
              onChangeText={setMmNumber}
            />

            <TouchableOpacity style={styles.saveSettingsBtn} onPress={handleSaveWalletSettings}>
              <Text style={styles.saveSettingsText}>💾 Enregistrer Numéro Mobile Money</Text>
            </TouchableOpacity>
          </View>

          {/* Request Cash-out Payout Form */}
          <View style={styles.walletCard}>
            <Text style={styles.cardHeader}>💸 Demande de Retrait (Cash-out)</Text>
            <Text style={styles.label}>Montant du Retrait (FCFA)</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: 5000"
              placeholderTextColor="#64748b"
              keyboardType="number-pad"
              value={payoutAmount}
              onChangeText={setPayoutAmount}
            />

            <TouchableOpacity
              style={styles.payoutBtn}
              onPress={handleRequestPayout}
              disabled={submittingPayout || !wallet || wallet.balance < 500}>
              {submittingPayout ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.payoutBtnText}>Virer vers mon Mobile Money 🚀</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Payout History List */}
          <Text style={styles.sectionHeader}>📋 Historique des Demandes de Retrait</Text>
          {wallet?.payout_requests && wallet.payout_requests.length > 0 ? (
            wallet.payout_requests.map((p) => (
              <View key={p.id} style={styles.payoutHistoryItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.payoutHistoryAmount}>{p.amount} FCFA</Text>
                  <Text style={styles.payoutHistorySub}>
                    {p.provider} ({p.phone_number}) &bull; {new Date(p.created_at).toLocaleDateString()}
                  </Text>
                </View>
                <View style={[styles.payoutStatusBadge, p.status === 'approved' ? styles.statusApproved : styles.statusPending]}>
                  <Text style={styles.payoutStatusText}>{p.status.toUpperCase()}</Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>Aucune demande de retrait effectuée.</Text>
          )}
        </ScrollView>
      ) : (
        <FlatList
          data={tab === 'available' ? availableOrders : myDeliveries}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContainer}
          renderItem={({ item }) => (
            <View style={styles.orderCard}>
              <View style={styles.orderHeader}>
                <Text style={styles.trackingCode}>{item.tracking_code}</Text>
                <Text style={styles.feeBadge}>{item.delivery_fee} FCFA</Text>
              </View>

              <Text style={styles.routeText}>📍 Collecte : {item.pickup_address}</Text>
              <Text style={styles.routeText}>🏁 Livraison : {item.dropoff_address}</Text>
              <Text style={styles.clientText}>👤 Destinataire : {item.recipient_name} ({item.recipient_phone})</Text>

              {tab === 'available' ? (
                <TouchableOpacity style={styles.acceptBtn} onPress={() => handleAcceptOrder(item.id)}>
                  <Text style={styles.acceptBtnText}>⚡ Accepter la Course</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.detailBtn} onPress={() => onSelectDelivery(item.id)}>
                  <Text style={styles.detailBtnText}>Gérer la Livraison &rarr;</Text>
                </TouchableOpacity>
              )}
            </View>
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
    marginBottom: 14,
  },
  headerName: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerRole: {
    color: '#10b981',
    fontSize: 12,
  },
  logoutBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#1e293b',
    borderRadius: 8,
  },
  logoutText: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: 'bold',
  },
  onlineBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 20,
    padding: 14,
    borderRadius: 16,
    marginBottom: 16,
  },
  onlineActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: '#10b981',
  },
  onlineInactive: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
  },
  onlineTextGroup: {
    flex: 1,
  },
  onlineTitle: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  onlineSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  tabsContainer: {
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
    fontSize: 11,
    fontWeight: '600',
  },
  activeTabText: {
    color: '#0f172a',
    fontWeight: 'bold',
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  orderCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  trackingCode: {
    color: '#38bdf8',
    fontWeight: 'bold',
    fontSize: 14,
  },
  feeBadge: {
    backgroundColor: '#10b981',
    color: '#0f172a',
    fontWeight: 'bold',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    fontSize: 12,
  },
  routeText: {
    color: '#cbd5e1',
    fontSize: 12,
    marginBottom: 4,
  },
  clientText: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  acceptBtn: {
    backgroundColor: '#10b981',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  acceptBtnText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 13,
  },
  detailBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  detailBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  walletScroll: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  balanceCard: {
    backgroundColor: '#10b981',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  balanceLabel: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: 'bold',
  },
  balanceAmount: {
    color: '#0f172a',
    fontSize: 32,
    fontWeight: '900',
    marginVertical: 4,
  },
  balanceSub: {
    color: '#064e3b',
    fontSize: 11,
    fontWeight: '600',
  },
  walletCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeader: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  label: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 6,
    marginTop: 6,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chipActive: {
    backgroundColor: '#10b981',
    borderColor: '#10b981',
  },
  chipText: {
    color: '#94a3b8',
    fontSize: 11,
  },
  chipTextActive: {
    color: '#0f172a',
    fontWeight: 'bold',
  },
  input: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 12,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 12,
  },
  saveSettingsBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  saveSettingsText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  payoutBtn: {
    backgroundColor: '#10b981',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  payoutBtnText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 13,
  },
  sectionHeader: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 10,
    marginBottom: 10,
  },
  payoutHistoryItem: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  payoutHistoryAmount: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  payoutHistorySub: {
    color: '#94a3b8',
    fontSize: 11,
  },
  payoutStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusPending: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
  },
  statusApproved: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  payoutStatusText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  emptyText: {
    color: '#64748b',
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'center',
    marginVertical: 12,
  },
});
