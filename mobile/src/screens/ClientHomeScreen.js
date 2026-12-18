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
import LocationPicker, { MOVING_FIELDS, PARCEL_FIELDS } from '../components/LocationPicker';
import Icon from '../components/Icon';
import StatusBarBlue from '../components/StatusBarBlue';
import { colors, common, shadow } from '../theme';
import {
  MOVING_VEHICLE,
  PARCEL_VEHICLES,
  PAYMENT_METHODS,
  PAYMENT_ICONS,
  formatFcfa,
  statusColor,
  statusIcon,
  statusLabel,
  statusSoft,
  vehicleIcon,
  vehicleLabel,
} from '../utils/labels';

const DEFAULT_PAYMENT_METHODS = [
  { code: 'cash', label: PAYMENT_METHODS.cash, available: true },
  { code: 'mixx', label: PAYMENT_METHODS.mixx, available: false },
  { code: 'moov', label: PAYMENT_METHODS.moov, available: false },
];

// Les deux services proposés au client
const SERVICES = [
  { key: 'parcel', label: 'Colis', icon: 'box', sub: 'Moto, voiture ou van' },
  { key: 'moving', label: 'Déménagement', icon: 'truck-moving', sub: 'Camion et déménageurs' },
];

const TABS = [
  { key: 'create', label: 'Nouvelle course', icon: 'plus' },
  { key: 'history', label: 'Mes livraisons', icon: 'box' },
];

export default function ClientHomeScreen({ user, onSelectDelivery, onLogout, onOpenProfile }) {
  const [activeTab, setActiveTab] = useState('create'); // 'create', 'history'
  const [loading, setLoading] = useState(false);
  const [deliveries, setDeliveries] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  // Commande
  const [service, setService] = useState('parcel'); // 'parcel', 'moving'
  const [parcelVehicle, setParcelVehicle] = useState('Motorcycle');
  const [pickup, setPickup] = useState(null);
  const [dropoff, setDropoff] = useState(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [parcelDesc, setParcelDesc] = useState('');
  const [paymentMethods, setPaymentMethods] = useState(DEFAULT_PAYMENT_METHODS);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [pricingEstimate, setPricingEstimate] = useState(null);
  const [estimating, setEstimating] = useState(false);

  const moving = service === 'moving';
  const vehicleType = moving ? MOVING_VEHICLE : parcelVehicle;

  // Pour un déménagement, la personne à contacter à l'arrivée est en général le client lui-même
  const chooseService = (key) => {
    const ownName = user?.name || '';
    const ownPhone = user?.phone || '';
    setService(key);
    if (key === 'moving') {
      if (!recipientName.trim()) setRecipientName(ownName);
      if (!recipientPhone.trim()) setRecipientPhone(ownPhone);
    } else if (recipientName === ownName && recipientPhone === ownPhone) {
      // Retour aux colis : on ne garde pas le client comme destinataire par défaut
      setRecipientName('');
      setRecipientPhone('');
    }
  };

  const handlePointChange = (field, point) => {
    if (field === 'pickup') setPickup(point);
    else setDropoff(point);
  };

  // Estimation du prix dès que le trajet ou le véhicule change
  useEffect(() => {
    if (!pickup || !dropoff) {
      setPricingEstimate(null);
      return undefined;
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
    if (!pickup) return moving ? 'Indiquez votre adresse actuelle.' : 'Choisissez le point de départ.';
    if (!dropoff) return moving ? 'Indiquez la nouvelle adresse.' : 'Choisissez le point d\'arrivée.';
    if (pickup.resolving || dropoff.resolving) return 'Patientez, recherche de l\'adresse en cours…';
    if (!recipientName.trim()) return moving ? 'Indiquez le nom de la personne à contacter.' : 'Indiquez le nom du destinataire.';
    if (recipientPhone.replace(/\D/g, '').length < 8) {
      return moving
        ? 'Indiquez le numéro de la personne à contacter (8 chiffres minimum).'
        : 'Indiquez le numéro du destinataire (8 chiffres minimum).';
    }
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
        parcel_description: parcelDesc.trim() || (moving ? 'Déménagement' : 'Colis'),
        vehicle_type: vehicleType,
        payment_method: paymentMethod,
      });

      // On garde le départ (souvent le même) et on vide le reste
      setDropoff(null);
      setRecipientName(moving ? user?.name || '' : '');
      setRecipientPhone(moving ? user?.phone || '' : '');
      setParcelDesc('');
      loadHistory();
      onSelectDelivery(res.delivery.id);
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || err.message || 'Erreur lors de la commande.');
    } finally {
      setLoading(false);
    }
  };

  const selectedVehicle = PARCEL_VEHICLES.find((v) => v.value === parcelVehicle);
  const firstName = (user?.name || '').split(' ')[0];

  return (
    <View style={common.screen}>
      <StatusBarBlue />

      {/* En-tête */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Bonjour {firstName}</Text>
          <Text style={styles.headerSub}>{moving ? 'Où déménagez-vous ?' : 'Que livrons-nous aujourd\'hui ?'}</Text>
        </View>
        <TouchableOpacity style={styles.headerBtn} onPress={onOpenProfile} accessibilityLabel="Profil">
          <Icon name="user" size={15} color={colors.white} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerBtn} onPress={onLogout} accessibilityLabel="Déconnexion">
          <Icon name="sign-out-alt" size={15} color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* Onglets */}
      <View style={styles.tabs}>
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => {
                setActiveTab(t.key);
                if (t.key === 'history') loadHistory();
              }}>
              <Icon name={t.icon} size={13} color={active ? colors.white : colors.textMuted} />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeTab === 'create' ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Service : colis ou déménagement */}
          <View style={styles.serviceRow}>
            {SERVICES.map((sv) => {
              const selected = service === sv.key;
              return (
                <TouchableOpacity
                  key={sv.key}
                  style={[styles.serviceCard, selected && styles.serviceCardActive]}
                  onPress={() => chooseService(sv.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}>
                  <View style={[styles.serviceIcon, selected && styles.serviceIconActive]}>
                    <Icon name={sv.icon} size={18} color={selected ? colors.white : colors.primary} />
                  </View>
                  <Text style={[styles.serviceLabel, selected && styles.serviceLabelActive]}>{sv.label}</Text>
                  <Text style={styles.serviceSub}>{sv.sub}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {moving ? (
            <View style={styles.movingInfo}>
              <Icon name="people-carry" size={18} color={colors.primary} />
              <Text style={styles.movingInfoText}>
                Un déménageur avec son camion charge vos affaires à votre adresse actuelle et les dépose à la nouvelle.
              </Text>
            </View>
          ) : (
            /* 1. Véhicule */
            <View style={styles.card}>
              <SectionTitle number={1} title="Véhicule" />
              <View style={styles.vehicleRow}>
                {PARCEL_VEHICLES.map((v) => {
                  const selected = parcelVehicle === v.value;
                  return (
                    <TouchableOpacity
                      key={v.value}
                      style={[styles.vehicleCard, selected && styles.vehicleCardActive]}
                      onPress={() => setParcelVehicle(v.value)}>
                      <Icon name={v.icon} size={22} color={selected ? colors.primary : colors.textSoft} />
                      <Text style={[styles.vehicleLabel, selected && styles.vehicleLabelActive]}>{v.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {selectedVehicle && <Text style={styles.hint}>{selectedVehicle.hint}</Text>}
            </View>
          )}

          {/* Trajet */}
          <View style={styles.card}>
            <SectionTitle
              number={moving ? 1 : 2}
              title={moving ? 'Adresse actuelle et nouvelle adresse' : 'Départ et arrivée'}
            />
            <LocationPicker
              pickup={pickup}
              dropoff={dropoff}
              onChange={handlePointChange}
              fields={moving ? MOVING_FIELDS : PARCEL_FIELDS}
            />
          </View>

          {/* Destinataire, ou contact sur place pour un déménagement */}
          <View style={styles.card}>
            <SectionTitle number={moving ? 2 : 3} title={moving ? 'Contact et affaires' : 'Destinataire'} />
            <Text style={common.label}>{moving ? 'Personne à contacter *' : 'Nom du destinataire *'}</Text>
            <TextInput
              style={common.input}
              placeholder="Ex. Ablavi Johnson"
              placeholderTextColor={colors.textSoft}
              value={recipientName}
              onChangeText={setRecipientName}
            />

            <Text style={common.label}>{moving ? 'Téléphone *' : 'Téléphone du destinataire *'}</Text>
            <TextInput
              style={common.input}
              placeholder="Ex. 90 12 34 56"
              placeholderTextColor={colors.textSoft}
              keyboardType="phone-pad"
              value={recipientPhone}
              onChangeText={setRecipientPhone}
            />
            {!moving && (
              <View style={styles.noteRow}>
                <Icon name="lock" size={11} color={colors.textSoft} />
                <Text style={styles.noteText}>Le livreur ne voit ce numéro qu'après avoir récupéré le colis.</Text>
              </View>
            )}

            <Text style={common.label}>{moving ? 'Que faut-il déménager ?' : 'Description du colis'}</Text>
            <TextInput
              style={[common.input, moving && styles.multiline]}
              placeholder={moving ? 'Ex. studio, lit, frigo, télévision, 10 cartons' : 'Ex. documents, repas, carton moyen'}
              placeholderTextColor={colors.textSoft}
              value={parcelDesc}
              onChangeText={setParcelDesc}
              multiline={moving}
            />
          </View>

          {/* 4. Paiement */}
          <View style={styles.card}>
            <SectionTitle number={moving ? 3 : 4} title="Paiement à l'arrivée" />
            <Text style={[styles.hint, { textAlign: 'left', marginTop: 0, marginBottom: 10 }]}>
              {moving
                ? 'Les frais sont réglés au déménageur une fois vos affaires déposées.'
                : 'Les frais sont réglés au livreur à la livraison.'}
            </Text>
            {paymentMethods.map((m) => {
              const selected = paymentMethod === m.code;
              return (
                <TouchableOpacity
                  key={m.code}
                  style={[styles.paymentRow, selected && styles.paymentRowActive, !m.available && styles.paymentRowDisabled]}
                  disabled={!m.available}
                  onPress={() => setPaymentMethod(m.code)}>
                  <Icon name={PAYMENT_ICONS[m.code] || 'money-bill-wave'} size={15} color={selected ? colors.primary : colors.textMuted} />
                  <Text style={[styles.paymentLabel, !m.available && { color: colors.textSoft }]}>{m.label}</Text>
                  {!m.available ? (
                    <Text style={styles.soonTag}>Bientôt</Text>
                  ) : (
                    <Icon name={selected ? 'check-circle' : 'circle'} regular={!selected} size={16} color={selected ? colors.primary : colors.textSoft} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Prix + lancement */}
          {estimating ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
          ) : pricingEstimate ? (
            <View style={styles.estimateBox}>
              <View>
                <Text style={styles.estimateLabel}>{moving ? 'Prix du déménagement' : 'Prix de la course'}</Text>
                <Text style={styles.estimateSub}>
                  {pricingEstimate.distance_km} km · environ {pricingEstimate.estimated_duration_minutes} min
                </Text>
                {pricingEstimate.breakdown?.is_rush_hour && (
                  <View style={styles.rushRow}>
                    <Icon name="bolt" size={10} color={colors.warning} />
                    <Text style={styles.rushText}>Tarif heure de pointe</Text>
                  </View>
                )}
              </View>
              <Text style={styles.estimateFee}>{formatFcfa(pricingEstimate.total_fee)}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.submitBtn, (loading || missingFields()) && styles.submitBtnDisabled]}
            onPress={handleCreateDelivery}
            disabled={loading}>
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Icon name={moving ? 'truck-moving' : 'paper-plane'} size={15} color={colors.white} />
                <Text style={styles.submitText}>
                  {moving ? 'Demander un déménageur' : 'Lancer la course'}
                  {pricingEstimate ? ` · ${formatFcfa(pricingEstimate.total_fee)}` : ''}
                </Text>
              </>
            )}
          </TouchableOpacity>
          <Text style={styles.submitHint}>
            {moving
              ? 'Tous les déménageurs disponibles de la ville reçoivent votre demande immédiatement.'
              : 'Les livreurs proches de votre point de départ reçoivent la course immédiatement.'}
          </Text>
        </ScrollView>
      ) : (
        <FlatList
          data={deliveries}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshHistory} colors={[colors.primary]} />}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIcon}>
                <Icon name="box-open" size={26} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>Aucune livraison</Text>
              <Text style={styles.emptyText}>Vos courses apparaîtront ici.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.deliveryCard} onPress={() => onSelectDelivery(item.id)}>
              <View style={styles.deliveryTop}>
                <Text style={styles.trackingCode}>{item.tracking_code}</Text>
                <View style={[styles.statusBadge, { backgroundColor: statusSoft(item.status) }]}>
                  <Icon name={statusIcon(item.status)} size={10} color={statusColor(item.status)} />
                  <Text style={[styles.statusText, { color: statusColor(item.status) }]}>{statusLabel(item.status)}</Text>
                </View>
              </View>
              <View style={styles.routeRow}>
                <Icon name="circle" size={9} color={colors.pickup} style={styles.routeIcon} />
                <Text style={styles.routeText} numberOfLines={1}>{item.pickup_address}</Text>
              </View>
              <View style={styles.routeRow}>
                <Icon name="map-marker-alt" size={11} color={colors.dropoff} style={styles.routeIcon} />
                <Text style={styles.routeText} numberOfLines={1}>{item.dropoff_address}</Text>
              </View>
              <View style={styles.deliveryFooter}>
                <View style={styles.footerLeft}>
                  <Icon name={vehicleIcon(item.vehicle_type)} size={12} color={colors.textMuted} />
                  <Text style={styles.feeText}>{formatFcfa(item.delivery_fee)} · {vehicleLabel(item.vehicle_type)}</Text>
                </View>
                <View style={styles.footerLeft}>
                  <Text style={styles.detailLink}>Suivre</Text>
                  <Icon name="chevron-right" size={11} color={colors.primary} />
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

function SectionTitle({ number, title }) {
  return (
    <View style={styles.sectionTitleRow}>
      <View style={styles.sectionNumber}>
        <Text style={styles.sectionNumberText}>{number}</Text>
      </View>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    ...common.header,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 20,
  },
  headerTitle: {
    color: colors.white,
    fontSize: 19,
    fontWeight: '800',
  },
  headerSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    marginTop: 2,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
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
  card: {
    ...common.card,
    marginBottom: 14,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  sectionNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionNumberText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  serviceRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  serviceCard: {
    flex: 1,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  serviceCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  serviceIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  serviceIconActive: {
    backgroundColor: colors.primary,
  },
  serviceLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  serviceLabelActive: {
    color: colors.primary,
    fontWeight: '800',
  },
  serviceSub: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  movingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 14,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  movingInfoText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  multiline: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  vehicleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  vehicleCard: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.input,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  vehicleCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  vehicleLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  vehicleLabelActive: {
    color: colors.primary,
    fontWeight: '800',
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 10,
    textAlign: 'center',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  noteText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 11,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    marginBottom: 8,
  },
  paymentRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  paymentRowDisabled: {
    backgroundColor: colors.input,
  },
  paymentLabel: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  soonTag: {
    color: colors.warning,
    backgroundColor: colors.warningSoft,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  estimateBox: {
    ...common.card,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  estimateLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  estimateSub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 3,
  },
  estimateFee: {
    color: colors.primary,
    fontSize: 24,
    fontWeight: '900',
  },
  rushRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  rushText: {
    color: colors.warning,
    fontSize: 11,
    fontWeight: '700',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 14,
    ...shadow,
  },
  submitBtnDisabled: {
    opacity: 0.55,
  },
  submitText: {
    color: colors.white,
    fontWeight: '800',
    fontSize: 16,
  },
  submitHint: {
    color: colors.textSoft,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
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
    marginBottom: 4,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  deliveryCard: {
    ...common.card,
    marginBottom: 12,
  },
  deliveryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  trackingCode: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 3,
  },
  routeIcon: {
    width: 14,
    textAlign: 'center',
  },
  routeText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
  },
  deliveryFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  feeText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
  detailLink: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
