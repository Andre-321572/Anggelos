import React, { useState, useEffect, useRef } from 'react';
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
  RefreshControl,
  DeviceEventEmitter,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { courierService } from '../services/api';
import { LOCATION_SENT_EVENT, LOCATION_STATUS_TEXT } from '../services/courierLocation';
import { canKeepScreenAwake } from '../services/keepAwake';
import { useNewOrderListener } from '../services/notifications';
import { NEW_ORDERS_EVENT } from '../services/orderWatcher';
import Icon from '../components/Icon';
import StatusBarBlue from '../components/StatusBarBlue';
import { colors, common, shadow } from '../theme';
import {
  formatFcfa,
  isMoving,
  statusColor,
  statusIcon,
  statusLabel,
  statusSoft,
  vehicleIcon,
  vehicleLabel,
} from '../utils/labels';

const PAYOUT_PROVIDERS = ['Mixx by Yas', 'Moov Money'];
// Anciens noms d'opérateurs enregistrés avant le changement de marque
const LEGACY_PROVIDERS = { 'T-Money': 'Mixx by Yas', Flooz: 'Moov Money' };
const POLL_INTERVAL_MS = 15000;
// Courses refusées par ce livreur : elles ne lui sont plus affichées
const DISMISSED_KEY = 'anggelos_dismissed_orders';
const DISMISSED_MAX = 200;

const TABS = [
  { key: 'available', label: 'Courses', icon: 'box' },
  { key: 'my_deliveries', label: 'Mes courses', icon: 'clipboard-list' },
  { key: 'wallet', label: 'Gains', icon: 'wallet' },
];

const PAYOUT_STATUS = {
  pending: { label: 'En attente', color: colors.warning, soft: colors.warningSoft },
  approved: { label: 'Versé', color: colors.success, soft: colors.successSoft },
  paid: { label: 'Versé', color: colors.success, soft: colors.successSoft },
  rejected: { label: 'Refusé', color: colors.danger, soft: colors.dangerSoft },
};

export default function CourierHomeScreen({
  user,
  isOnline,
  onOnlineChange,
  location,
  onSelectDelivery,
  onLogout,
  onOpenProfile,
}) {
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [accepting, setAccepting] = useState(null);
  const [tab, setTab] = useState('available'); // 'available', 'my_deliveries', 'wallet'
  const [availableOrders, setAvailableOrders] = useState([]);
  const [availableInfo, setAvailableInfo] = useState({ message: null, radiusKm: null, busy: false });
  const [dismissed, setDismissed] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  // Portefeuille
  const [wallet, setWallet] = useState(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [mmProvider, setMmProvider] = useState(PAYOUT_PROVIDERS[0]);
  const [mmNumber, setMmNumber] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const loadData = async ({ silent = false } = {}) => {
    const currentTab = tabRef.current;
    if (!silent) setLoading(true);
    try {
      if (currentTab === 'available') {
        const res = await courierService.getAvailableOrders();
        if (tabRef.current !== currentTab) return;
        setAvailableOrders(res.deliveries || []);
        setAvailableInfo({ message: res.message || null, radiusKm: res.radius_km || null, busy: !!res.busy });
      } else if (currentTab === 'my_deliveries') {
        const res = await courierService.getMyDeliveries();
        if (tabRef.current !== currentTab) return;
        setMyDeliveries(res.deliveries || []);
      } else if (currentTab === 'wallet') {
        const res = await courierService.getWallet();
        if (tabRef.current !== currentTab) return;
        setWallet(res);
        if (res.mobile_money_provider) {
          setMmProvider(LEGACY_PROVIDERS[res.mobile_money_provider] || res.mobile_money_provider);
        }
        if (res.mobile_money_number) setMmNumber(res.mobile_money_number);
      }
    } catch (err) {
      console.log('Error loading courier data', err?.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [tab]);

  useEffect(() => {
    AsyncStorage.getItem(DISMISSED_KEY)
      .then((raw) => raw && setDismissed(JSON.parse(raw)))
      .catch(() => {});
  }, []);

  // Alerte « nouvelle course » : on affiche tout de suite la liste à jour
  useNewOrderListener(() => {
    if (tabRef.current === 'available') loadData({ silent: true });
    else setTab('available');
  });

  // Course repérée par la surveillance de l'application (bandeau touché : on ouvre la liste)
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(NEW_ORDERS_EVENT, ({ show } = {}) => {
      if (tabRef.current === 'available') loadData({ silent: true });
      else if (show) setTab('available');
    });
    // Position fraîche envoyée (mise en ligne, retour dans l'application) : liste actualisée
    const located = DeviceEventEmitter.addListener(LOCATION_SENT_EVENT, () => {
      if (tabRef.current === 'available') loadData({ silent: true });
    });
    return () => {
      subscription.remove();
      located.remove();
    };
  }, []);

  const handleRejectOrder = (id) => {
    const next = [id, ...dismissed.filter((d) => d !== id)].slice(0, DISMISSED_MAX);
    setDismissed(next);
    AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(next)).catch(() => {});
  };

  // Nouvelles courses proches : actualisation automatique tant que le livreur est en ligne
  useEffect(() => {
    if (tab !== 'available' || !isOnline) return undefined;
    const timer = setInterval(() => loadData({ silent: true }), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [tab, isOnline]);

  // Dès que la première position est envoyée, les courses proches deviennent visibles
  const hasSentLocation = !!location?.lastSentAt;
  useEffect(() => {
    if (hasSentLocation && tab === 'available') loadData({ silent: true });
  }, [hasSentLocation]);

  const refresh = async () => {
    setRefreshing(true);
    await loadData({ silent: true });
    setRefreshing(false);
  };

  const handleToggleOnline = async () => {
    setTogglingOnline(true);
    try {
      const res = await courierService.toggleOnline();
      onOnlineChange(res.is_online);
      if (tab === 'available') loadData({ silent: true });
    } catch (err) {
      Alert.alert(
        err.response?.status === 409 ? 'Course en cours' : 'Erreur',
        err.response?.data?.message || err.message || 'Impossible de changer de statut.'
      );
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleAcceptOrder = async (id) => {
    setAccepting(id);
    try {
      const res = await courierService.acceptDelivery(id);
      onSelectDelivery(res.delivery.id);
    } catch (err) {
      Alert.alert('Course indisponible', err.response?.data?.message || err.message || 'Impossible d\'accepter cette livraison.');
      loadData({ silent: true });
    } finally {
      setAccepting(null);
    }
  };

  const handleSaveWalletSettings = async () => {
    if (!mmNumber) {
      Alert.alert('Numéro requis', 'Saisissez votre numéro Mobile Money (Mixx by Yas ou Moov Money).');
      return;
    }
    try {
      await courierService.updateWalletSettings(mmProvider, mmNumber);
      Alert.alert('Enregistré', 'Votre numéro Mobile Money est enregistré.');
      loadData();
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Impossible d\'enregistrer le numéro.');
    }
  };

  const handleRequestPayout = async () => {
    const amount = parseFloat(payoutAmount);
    if (!amount || amount < 500) {
      Alert.alert('Montant invalide', 'Le montant minimum de retrait est de 500 FCFA.');
      return;
    }

    setSubmittingPayout(true);
    try {
      const res = await courierService.requestPayout(amount);
      Alert.alert('Demande envoyée', res.message);
      setPayoutAmount('');
      loadData();
    } catch (err) {
      Alert.alert('Retrait impossible', err.response?.data?.message || 'Erreur lors de la demande de retrait.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  const locationProblem = isOnline ? LOCATION_STATUS_TEXT[location?.status] : null;
  const showLocationWarning = ['denied', 'unavailable', 'error'].includes(location?.status);
  const myVehicle = user?.courier_profile?.vehicle_type;
  const isMover = isMoving(myVehicle);
  const visibleOrders = availableOrders.filter((o) => !dismissed.includes(o.id));
  const initial = (user?.name || '?').trim().charAt(0).toUpperCase();

  const renderEmpty = () => {
    const isAvailable = tab === 'available';

    // Une course est déjà en cours : pas de nouvelle course avant de l'avoir livrée
    if (isAvailable && availableInfo.busy) {
      return (
        <View style={styles.emptyBox}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.warningSoft }]}>
            <Icon name="route" size={24} color={colors.warning} />
          </View>
          <Text style={styles.emptyTitle}>Course en cours</Text>
          <Text style={styles.emptyText}>
            {availableInfo.message || 'Terminez votre course en cours pour recevoir de nouvelles courses.'}
          </Text>
          <TouchableOpacity style={[styles.outlineBtn, { marginTop: 16, paddingHorizontal: 18 }]} onPress={() => setTab('my_deliveries')}>
            <Text style={styles.outlineBtnText}>Voir ma course en cours</Text>
            <Icon name="arrow-right" size={12} color={colors.primary} />
          </TouchableOpacity>
        </View>
      );
    }

    const waitingText = isMover
      ? 'Les demandes de déménagement de toute la ville apparaîtront ici automatiquement.'
      : 'Les nouvelles courses proches de vous apparaîtront ici automatiquement.';

    return (
      <View style={styles.emptyBox}>
        <View style={styles.emptyIcon}>
          <Icon name={isAvailable ? (isOnline ? 'satellite-dish' : 'power-off') : 'clipboard-list'} size={26} color={colors.primary} />
        </View>
        <Text style={styles.emptyTitle}>
          {isAvailable ? (isOnline ? 'Aucune course pour le moment' : 'Vous êtes hors ligne') : 'Aucune course acceptée'}
        </Text>
        <Text style={styles.emptyText}>
          {isAvailable ? availableInfo.message || waitingText : 'Les courses que vous acceptez apparaîtront ici.'}
        </Text>
      </View>
    );
  };

  const renderOrder = ({ item }) => {
    const move = isMoving(item.vehicle_type);
    return (
    <View style={styles.orderCard}>
      <View style={styles.orderTop}>
        <View>
          <Text style={styles.trackingCode}>{item.tracking_code}</Text>
          {tab === 'available' ? (
            <View style={styles.metaRow}>
              <Icon name="location-arrow" size={11} color={colors.primary} />
              <Text style={styles.metaText}>
                {item.distance_to_pickup_km != null ? `à ${item.distance_to_pickup_km} km de vous` : 'Dans votre ville'}
              </Text>
            </View>
          ) : (
            <View style={[styles.statusBadge, { backgroundColor: statusSoft(item.status) }]}>
              <Icon name={statusIcon(item.status)} size={10} color={statusColor(item.status)} />
              <Text style={[styles.statusBadgeText, { color: statusColor(item.status) }]}>{statusLabel(item.status)}</Text>
            </View>
          )}
        </View>
        <Text style={styles.feeText}>{formatFcfa(item.delivery_fee)}</Text>
      </View>

      <View style={styles.route}>
        <View style={styles.routeRow}>
          <Icon name="circle" size={10} color={colors.pickup} style={styles.routeIcon} />
          <View style={{ flex: 1 }}>
            <Text style={styles.routeLabel}>{move ? 'Chargement' : 'Ramassage'}</Text>
            <Text style={styles.routeText} numberOfLines={2}>{item.pickup_address}</Text>
          </View>
        </View>
        <View style={styles.routeLine} />
        <View style={styles.routeRow}>
          <Icon name="map-marker-alt" size={12} color={colors.dropoff} style={styles.routeIcon} />
          <View style={{ flex: 1 }}>
            <Text style={styles.routeLabel}>{move ? 'Nouvelle adresse' : 'Livraison'}</Text>
            <Text style={styles.routeText} numberOfLines={2}>{item.dropoff_address}</Text>
          </View>
        </View>
      </View>

      <View style={styles.chipsRow}>
        <View style={styles.infoChip}>
          <Icon name={vehicleIcon(item.vehicle_type)} size={11} color={colors.textMuted} />
          <Text style={styles.infoChipText}>{vehicleLabel(item.vehicle_type)}</Text>
        </View>
        {!!item.parcel_description && (
          <View style={[styles.infoChip, { flexShrink: 1 }]}>
            <Icon name={move ? 'couch' : 'box'} size={11} color={colors.textMuted} />
            <Text style={styles.infoChipText} numberOfLines={1}>{item.parcel_description}</Text>
          </View>
        )}
      </View>

      {!!item.recipient_phone && (
        <View style={styles.recipientRow}>
          <Icon name="user" size={11} color={colors.textMuted} />
          <Text style={styles.recipientText}>{item.recipient_name} · {item.recipient_phone}</Text>
        </View>
      )}

      {tab === 'available' ? (
        <View style={styles.decisionRow}>
          <TouchableOpacity
            style={styles.rejectBtn}
            onPress={() => handleRejectOrder(item.id)}
            disabled={accepting !== null}
            accessibilityLabel="Refuser la course">
            <Icon name="times" size={14} color={colors.danger} />
            <Text style={styles.rejectBtnText}>Refuser</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.primaryBtn, styles.acceptBtn]}
            onPress={() => handleAcceptOrder(item.id)}
            disabled={accepting !== null}>
            {accepting === item.id ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Icon name="check" size={14} color={colors.white} />
                <Text style={styles.primaryBtnText}>Accepter</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.outlineBtn} onPress={() => onSelectDelivery(item.id)}>
          <Text style={styles.outlineBtnText}>Gérer la livraison</Text>
          <Icon name="arrow-right" size={12} color={colors.primary} />
        </TouchableOpacity>
      )}
    </View>
    );
  };

  const renderWallet = () => (
    <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      <View style={styles.balanceCard}>
        <View style={styles.balanceTop}>
          <Text style={styles.balanceLabel}>Solde disponible</Text>
          <Icon name="wallet" size={18} color="rgba(255,255,255,0.8)" />
        </View>
        <Text style={styles.balanceAmount}>{formatFcfa(wallet?.balance)}</Text>
        <Text style={styles.balanceSub}>85 % du prix de chaque course livrée</Text>
      </View>

      <View style={styles.ratingCard}>
        <View style={styles.ratingStars}>
          {[1, 2, 3, 4, 5].map((star) => {
            const value = wallet?.rating_average || 0;
            const icon = value >= star ? 'star' : value >= star - 0.5 ? 'star-half-alt' : 'star';
            return (
              <Icon key={star} name={icon} regular={value < star - 0.5} size={16} color={value >= star - 0.5 ? '#f59e0b' : colors.textSoft} />
            );
          })}
        </View>
        <Text style={styles.ratingValue}>
          {wallet?.rating_count
            ? `${String(wallet.rating_average).replace('.', ',')} / 5 · ${wallet.rating_count} avis`
            : 'Pas encore de note'}
        </Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Icon name="chart-line" size={14} color={colors.primary} />
          <Text style={styles.statValue}>{formatFcfa(wallet?.total_earnings)}</Text>
          <Text style={styles.statLabel}>Total gagné</Text>
        </View>
        <View style={styles.statCard}>
          <Icon name="check-circle" size={14} color={colors.success} />
          <Text style={styles.statValue}>{wallet?.completed_deliveries_count || 0}</Text>
          <Text style={styles.statLabel}>Courses livrées</Text>
        </View>
        <View style={styles.statCard}>
          <Icon name="money-bill-wave" size={14} color={colors.warning} />
          <Text style={styles.statValue}>{formatFcfa(wallet?.cash_on_hand)}</Text>
          <Text style={styles.statLabel}>Espèces à reverser</Text>
        </View>
      </View>

      <View style={[styles.card, { marginTop: 14 }]}>
        <View style={styles.cardTitleRow}>
          <Icon name="mobile-alt" size={14} color={colors.primary} />
          <Text style={styles.cardTitle}>Numéro Mobile Money</Text>
        </View>
        <Text style={styles.cardHint}>Vos retraits sont versés sur ce numéro.</Text>
        <View style={styles.segment}>
          {PAYOUT_PROVIDERS.map((prov) => (
            <TouchableOpacity
              key={prov}
              style={[styles.segmentItem, mmProvider === prov && styles.segmentItemActive]}
              onPress={() => setMmProvider(prov)}>
              <Text style={[styles.segmentText, mmProvider === prov && styles.segmentTextActive]}>{prov}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={common.input}
          placeholder="Ex. 90 12 34 56"
          placeholderTextColor={colors.textSoft}
          keyboardType="phone-pad"
          value={mmNumber}
          onChangeText={setMmNumber}
        />
        <TouchableOpacity style={[styles.outlineBtn, { marginTop: 12 }]} onPress={handleSaveWalletSettings}>
          <Icon name="save" size={13} color={colors.primary} />
          <Text style={styles.outlineBtnText}>Enregistrer le numéro</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { marginTop: 14 }]}>
        <View style={styles.cardTitleRow}>
          <Icon name="hand-holding-usd" size={14} color={colors.primary} />
          <Text style={styles.cardTitle}>Retirer mes gains</Text>
        </View>
        <Text style={styles.cardHint}>Minimum 500 FCFA.</Text>
        <TextInput
          style={common.input}
          placeholder="Montant en FCFA"
          placeholderTextColor={colors.textSoft}
          keyboardType="number-pad"
          value={payoutAmount}
          onChangeText={setPayoutAmount}
        />
        <TouchableOpacity
          style={[styles.primaryBtn, (!wallet || wallet.balance < 500) && styles.btnDisabled]}
          onPress={handleRequestPayout}
          disabled={submittingPayout || !wallet || wallet.balance < 500}>
          {submittingPayout ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <>
              <Icon name="paper-plane" size={13} color={colors.white} />
              <Text style={styles.primaryBtnText}>Demander le versement</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Historique des retraits</Text>
      {wallet?.payout_requests?.length ? (
        wallet.payout_requests.map((p) => {
          const st = PAYOUT_STATUS[p.status] || { label: p.status, color: colors.textMuted, soft: colors.bg };
          return (
            <View key={p.id} style={styles.historyItem}>
              <View style={styles.historyIcon}>
                <Icon name="arrow-up" size={12} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.historyAmount}>{formatFcfa(p.amount)}</Text>
                <Text style={styles.historySub}>
                  {p.provider} · {p.phone_number} · {new Date(p.created_at).toLocaleDateString('fr-FR')}
                </Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: st.soft, marginTop: 0 }]}>
                <Text style={[styles.statusBadgeText, { color: st.color }]}>{st.label}</Text>
              </View>
            </View>
          );
        })
      ) : (
        <Text style={styles.mutedCenter}>Aucune demande de retrait pour le moment.</Text>
      )}
    </ScrollView>
  );

  return (
    <View style={common.screen}>
      <StatusBarBlue />
      {/* En-tête */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerName} numberOfLines={1}>{user.name}</Text>
          <View style={styles.headerSubRow}>
            <Icon name={vehicleIcon(myVehicle)} size={11} color="rgba(255,255,255,0.85)" />
            <Text style={styles.headerSub}>{isMover ? 'Déménageur' : `Livreur · ${vehicleLabel(myVehicle) || 'Validé'}`}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.headerBtn} onPress={onOpenProfile} accessibilityLabel="Profil">
          <Icon name="user" size={15} color={colors.white} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerBtn} onPress={onLogout} accessibilityLabel="Déconnexion">
          <Icon name="sign-out-alt" size={15} color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* Disponibilité */}
      <View style={styles.onlineCard}>
        <View style={[styles.onlineIcon, { backgroundColor: isOnline ? colors.successSoft : colors.bg }]}>
          <Icon name={isOnline ? 'satellite-dish' : 'power-off'} size={16} color={isOnline ? colors.success : colors.textSoft} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.onlineTitle}>{isOnline ? 'En ligne' : 'Hors ligne'}</Text>
          <Text style={styles.onlineSub}>
            {!isOnline
              ? 'Activez pour recevoir des courses'
              : isMover
                ? 'Déménagements dans toute la ville'
                : location?.status === 'sharing'
                  ? `Position partagée · rayon ${availableInfo.radiusKm || 5} km`
                  : locationProblem || 'Prêt à recevoir des courses'}
          </Text>
          {isOnline && (
            <Text style={styles.onlineHint}>
              {canKeepScreenAwake()
                ? 'Écran maintenu allumé : laissez Anggelos ouvert pour être sonné à chaque course.'
                : 'Laissez Anggelos ouvert et l\'écran allumé pour être sonné à chaque course.'}
            </Text>
          )}
        </View>
        {togglingOnline ? (
          <ActivityIndicator color={colors.success} />
        ) : (
          <Switch
            value={isOnline}
            onValueChange={handleToggleOnline}
            trackColor={{ false: '#cbd5e1', true: '#6ee7b7' }}
            thumbColor={isOnline ? colors.success : '#f8fafc'}
          />
        )}
      </View>

      {isOnline && showLocationWarning && (
        <View style={styles.warningBox}>
          <Icon name="exclamation-triangle" size={13} color={colors.warning} />
          <Text style={styles.warningText}>{locationProblem}</Text>
        </View>
      )}

      {/* Onglets */}
      <View style={styles.tabs}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity key={t.key} style={[styles.tab, active && styles.tabActive]} onPress={() => setTab(t.key)}>
              <Icon name={t.icon} size={13} color={active ? colors.white : colors.textMuted} />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : tab === 'wallet' ? (
        renderWallet()
      ) : (
        <FlatList
          data={tab === 'available' ? visibleOrders : myDeliveries}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />}
          ListEmptyComponent={renderEmpty}
          renderItem={renderOrder}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    ...common.header,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 46,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  headerName: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  headerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  headerSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '500',
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineCard: {
    ...common.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginTop: -30,
  },
  onlineIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  onlineSub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  onlineHint: {
    color: colors.success,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 15,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    padding: 12,
    backgroundColor: colors.warningSoft,
  },
  warningText: {
    flex: 1,
    color: colors.warning,
    fontSize: 12,
    fontWeight: '500',
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 6,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.white,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  orderCard: {
    ...common.card,
    marginBottom: 12,
  },
  orderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  trackingCode: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  metaText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  feeText: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 4,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  route: {
    backgroundColor: colors.input,
    padding: 12,
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  routeIcon: {
    width: 14,
    textAlign: 'center',
    marginTop: 3,
  },
  routeLine: {
    width: 2,
    height: 14,
    backgroundColor: colors.border,
    marginLeft: 6,
    marginVertical: 2,
  },
  routeLabel: {
    color: colors.textSoft,
    fontSize: 11,
    fontWeight: '600',
  },
  routeText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 1,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  infoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: colors.bg,
  },
  infoChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  recipientText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 14,
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  ratingCard: {
    ...common.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  ratingStars: {
    flexDirection: 'row',
    gap: 3,
  },
  ratingValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  btnDisabled: {
    backgroundColor: '#94a3b8',
  },
  decisionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  acceptBtn: {
    flex: 2,
    marginTop: 0,
  },
  rejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: colors.dangerSoft,
    backgroundColor: '#fff5f5',
  },
  rejectBtnText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: '700',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 14,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  outlineBtnText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  balanceCard: {
    backgroundColor: colors.primary,
    padding: 20,
    ...shadow,
  },
  balanceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
  },
  balanceAmount: {
    color: colors.white,
    fontSize: 30,
    fontWeight: '800',
    marginTop: 6,
  },
  balanceSub: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  statCard: {
    ...common.card,
    flex: 1,
    padding: 12,
    gap: 4,
  },
  statValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 4,
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: 11,
  },
  card: {
    ...common.card,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  cardHint: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 3,
    marginBottom: 10,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 8,
  },
  segmentItemActive: {
    backgroundColor: colors.card,
    ...shadow,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.primary,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 10,
  },
  historyItem: {
    ...common.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginBottom: 8,
  },
  historyIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyAmount: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  historySub: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  mutedCenter: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 12,
  },
});
